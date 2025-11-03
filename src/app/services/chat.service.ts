import { Injectable } from '@angular/core';
import { BehaviorSubject, map, interval, Subscription } from 'rxjs';
import { ChatApiService } from '../core/services/chat-api.service';
import { ChatSocketService } from '../core/services/chat-socket.service';
import { ChatSummaryDto, MensajeDto } from '../core/models/chat.models';
import { AuthService } from '../core/services/auth.service';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ChatServiceFacade {
  chats$ = new BehaviorSubject<ChatSummaryDto[] | null>(null);
  activeChatId$ = new BehaviorSubject<string | null>(null);
  messages$ = new BehaviorSubject<MensajeDto[]>([]);
  unreadTotal$ = this.chats$.pipe(
    // Excluir chats silenciados del total de no leídos
    map(list => (list || [])
      .filter(c => !c.muted)
      .reduce((acc, c) => acc + (c.unreadCount || 0), 0))
  );
  // typing deshabilitado para ahorrar recursos
  // typing$ = new BehaviorSubject<boolean>(false);

  private pages = new Map<string, number>();
  private subs: Subscription[] = [];
  private pollSub?: Subscription;
  private activePollSub?: Subscription;
  private seenIds = new Set<string>();
  otherReadAt$ = new BehaviorSubject<string | null>(null);

  constructor(private api: ChatApiService, private ws: ChatSocketService, private auth: AuthService) {}

  loadChats() {
    this.api.listMyChats().subscribe((chs) => this.chats$.next(chs));
  }

  openChat(chatId: string) {
    // limpiar subs previos
    this.subs.forEach(s => s.unsubscribe());
    this.subs = [];
    this.activeChatId$.next(chatId);
    // cargar primera página
    this.pages.set(chatId, 0);
    this.api.listMessages(chatId, 0, 50).subscribe((page) => {
      const content = (page.content || page) as MensajeDto[];
      // Backend entrega DESC; para mostrar en pantalla en orden cronológico ASC, invertimos
      const asc = [...content].reverse();
      this.seenIds.clear();
      asc.forEach(m => this.seenIds.add(m.id));
      this.messages$.next(asc);
    });
    // suscribirse a tiempo real
    const subMsg = this.ws.subscribeMessages(chatId).subscribe((m) => {
      if (!m || !m.id) return;
      if (this.seenIds.has(m.id)) return;
      this.seenIds.add(m.id);
      this.messages$.next([...this.messages$.value, m]);
      this.api.markAsRead(chatId).subscribe(() => this.updateReadState(chatId));
      this.loadChats();
    });
    this.subs.push(subMsg);
    const subRead = this.ws.subscribeRead(chatId).subscribe(() => { this.loadChats(); this.updateReadState(chatId); });
    this.subs.push(subRead);
    // iniciar polling de mensajes cuando el chat está abierto (para entornos sin WS)
    this.activePollSub?.unsubscribe();
    const pollMs = (environment as any).chatActivePollMs ?? 4000; this.activePollSub = interval(pollMs).subscribe(() => {
      const active = this.activeChatId$.value;
      if (active === chatId) this.refreshActiveMessages();
    });
    // Tiping deshabilitado: no suscribirse a eventos de typing
    // const me = this.auth.getCurrentUserId();
    // const subTyping = this.ws.subscribeTyping(chatId).subscribe((e) => {
    //   if (!e) return;
    //   this.typing$.next(e.userId !== me && !!e.typing);
    // });
    // this.subs.push(subTyping);
    // marcar leído
    this.api.markAsRead(chatId).subscribe(() => this.updateReadState(chatId));
  }

  sendMessage(chatId: string, texto: string) {
    // Enviar SIEMPRE por REST para asegurar persistencia y ver el POST en red
    this.api.sendMessage(chatId, texto).subscribe((m) => {
      if (m && m.id && !this.seenIds.has(m.id)) {
        this.seenIds.add(m.id);
        this.messages$.next([...this.messages$.value, m]);
      }
      this.loadChats();
    });
  }

  // Tiping deshabilitado: no enviar eventos de typing
  // typing(chatId: string, isTyping: boolean) {
  //   this.ws.sendTyping(chatId, isTyping);
  // }

  loadMore(chatId: string) {
    const current = this.pages.get(chatId) ?? 0;
    const next = current + 1;
    this.api.listMessages(chatId, next, 50).subscribe((page) => {
      const content = page.content || [];
      if (content.length > 0) {
        this.pages.set(chatId, next);
        // página trae DESC (más nuevos de ese bloque primero). Convertimos a ASC
        const olderAsc = ([...(content as MensajeDto[])]).reverse();
        olderAsc.forEach(m => this.seenIds.add(m.id));
        // Prepend para mantener listado global ASC
        this.messages$.next([...olderAsc, ...this.messages$.value]);
      }
    });
  }

  startAutoRefresh(ms = 30000) {
    this.pollSub?.unsubscribe();
    this.pollSub = interval(ms).subscribe(() => this.loadChats());
  }

  private refreshActiveMessages() {
    const chatId = this.activeChatId$.value;
    if (!chatId) return;
    this.api.listMessages(chatId, 0, 50).subscribe((page) => {
      const content = (page.content || page) as MensajeDto[];
      const asc = [...content].reverse();
      const toAppend: MensajeDto[] = [];
      for (const m of asc) {
        if (!this.seenIds.has(m.id)) {
          this.seenIds.add(m.id);
          toAppend.push(m);
        }
      }
      if (toAppend.length) {
        this.messages$.next([...this.messages$.value, ...toAppend]);
        this.api.markAsRead(chatId).subscribe(() => this.updateReadState(chatId));
        this.loadChats();
      }
    });
  }

  private updateReadState(chatId: string) {
    const myId = this.auth.getCurrentUserId();
    if (!myId) return;
    this.api.getReadState(chatId).subscribe((arr: any[]) => {
      const other = (arr || []).find(x => x && x.userId && x.userId !== myId);
      this.otherReadAt$.next(other?.lastReadAt || null);
    });
  }

  setMuted(chatId: string, muted: boolean) {
    const req$ = muted ? this.api.muteChat(chatId) : this.api.unmuteChat(chatId);
    req$.subscribe(() => {
      // refrescar lista de chats para reflejar estado
      this.loadChats();
    });
  }
}




