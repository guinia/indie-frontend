import { Component, OnInit, ElementRef, ViewChild, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatServiceFacade } from '../../services/chat.service';
import { Subscription } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { MensajeDto } from '../../core/models/chat.models';
import { UserService } from '../../services/user.service';
import { SeguimientoService } from '../../services/seguimiento.service';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chat.component.html',
  styleUrls: ['./chat.component.scss']
})
export class ChatComponent implements OnInit, AfterViewInit, OnDestroy {
  text = '';
  // typing deshabilitado
  // private typingTimer: any;
  myId: string | null = null;
  @ViewChild('msgContainer') msgContainer?: ElementRef<HTMLDivElement>;

  private autoStick = true; // si está cerca del fondo, autoscroll
  private loadingMore = false;
  private prevScrollHeight = 0;
  private uiSub?: Subscription;
  private activeSub?: Subscription;
  private lastFirstId?: string;
  private chatsSub?: Subscription;
  private readSub?: Subscription;

  // Avatares por otherUserId
  avatarMap: Record<string, string> = {};
  private _avatarObjs: string[] = [];
  otherReadAt: Date | null = null;

  // Estado de bloqueo del chat activo
  isChatBlocked = false;
  blockCheckSub?: Subscription;

  constructor(
    public facade: ChatServiceFacade,
    private route: ActivatedRoute,
    private router: Router,
    private auth: AuthService,
    private userService: UserService,
    private seguimientoService: SeguimientoService
  ) {}

  ngOnInit(): void {
    this.myId = this.auth.getCurrentUserId();
    this.facade.loadChats();
    // Cargar avatares al recibir lista de chats
    this.chatsSub = this.facade.chats$.subscribe(list => {
      const chats = list || [];
      chats.forEach(c => {
        const otherId = c.otherUserId || '';
        if (!otherId || this.avatarMap[otherId]) return;
        this.userService.getFotoPerfilBlobById(otherId).subscribe({
          next: (blob: Blob) => {
            if (!blob || blob.size === 0) return;
            const url = URL.createObjectURL(blob);
            this.avatarMap[otherId] = url;
            this._avatarObjs.push(url);
          },
          error: () => { /* sin avatar */ }
        });
      });
    });
    this.readSub = this.facade.otherReadAt$.subscribe(iso => {
      this.otherReadAt = iso ? new Date(iso) : null;
    });
    const chatToOpen = this.route.snapshot.queryParamMap.get('open');
    if (chatToOpen) {
      this.facade.openChat(chatToOpen);
    }
  }

  ngAfterViewInit(): void {
    // Reaccionar a cambios de mensajes para manejar scroll
    this.uiSub = this.facade.messages$.subscribe((arr) => {
      const newFirstId = arr?.[0]?.id;
      const isPrepend = !!this.loadingMore && !!newFirstId && newFirstId !== this.lastFirstId;
      // Ejecutar tras render para tener alturas correctas
      setTimeout(() => this.handleAfterMessagesChange(isPrepend), 0);
      this.lastFirstId = newFirstId;
    });

    // Al cambiar de chat, forzar anclaje al fondo
    this.activeSub = this.facade.activeChatId$.subscribe(() => {
      this.autoStick = true;
      this.loadingMore = false;
      this.lastFirstId = undefined;
      setTimeout(() => this.scrollToBottom(), 0);
      
      // Verificar estado de bloqueo del nuevo chat
      this.checkChatBlockStatus();
    });
  }

  ngOnDestroy(): void {
    this.uiSub?.unsubscribe?.();
    this.activeSub?.unsubscribe?.();
    this.chatsSub?.unsubscribe?.();
    this.readSub?.unsubscribe?.();
    this.blockCheckSub?.unsubscribe?.();
    try { this._avatarObjs.forEach(u => URL.revokeObjectURL(u)); } catch {}
    this._avatarObjs = [];
  }

  reload(){ this.facade.loadChats(); }

  open(id: string) { this.facade.openChat(id); }

  goToProfileFromActive() {
    const active = this.getActiveChat();
    if (!active || !active.otherUsername) return;
    this.router.navigate(['/profile', active.otherUsername]);
  }

  goToProfile(c: { otherUsername: string | null }) {
    if (!c || !c.otherUsername) return;
    this.router.navigate(['/profile', c.otherUsername]);
  }

  toggleMute(sel: { chatId: string; muted?: boolean }) {
    if (!sel || !sel.chatId) return;
    const next = !sel.muted;
    this.facade.setMuted(sel.chatId, next);
    // Optimismo: actualizar copia local en la lista si ya cargada
    const list = this.facade.chats$.value || [];
    const idx = list.findIndex(c => c.chatId === sel.chatId);
    if (idx >= 0) {
      const updated = { ...list[idx], muted: next } as any;
      const clone = [...list];
      clone[idx] = updated;
      this.facade.chats$.next(clone as any);
    }
  }

  send() {
    const chatId = this.facade.activeChatId$.value;
    if (!chatId || !this.text.trim() || this.isChatBlocked) return;
    this.facade.sendMessage(chatId, this.text.trim());
    this.text = '';
    // this.facade.typing(chatId, false);
  }

  /**
   * Verificar si hay bloqueo entre el usuario actual y el otro usuario del chat
   */
  private checkChatBlockStatus() {
    const activeChat = this.getActiveChat();
    if (!activeChat?.otherUsername) {
      this.isChatBlocked = false;
      return;
    }

    // Cancelar verificación anterior si existe
    this.blockCheckSub?.unsubscribe();

    // Verificar bloqueo bidireccional
    this.blockCheckSub = this.seguimientoService.verificarBloqueBidireccional(activeChat.otherUsername).subscribe({
      next: (isBloqueado) => {
        this.isChatBlocked = isBloqueado;
      },
      error: (error) => {
        console.error('Error al verificar estado de bloqueo:', error);
        // En caso de error, asumir que no hay bloqueo para no bloquear incorrectamente
        this.isChatBlocked = false;
      }
    });
  }

  // typing deshabilitado
  // onTyping() {
  //   const chatId = this.facade.activeChatId$.value;
  //   if (!chatId) return;
  //   this.facade.typing(chatId, true);
  //   clearTimeout(this.typingTimer);
  //   this.typingTimer = setTimeout(() => this.facade.typing(chatId, false), 1500);
  // }

  onScroll(ev: Event) {
    const el = ev.target as HTMLElement | null;
    if (!el) return;
    // detectar si seguimos pegados al fondo
    const threshold =  12;
    this.autoStick = el.scrollTop + el.clientHeight >= el.scrollHeight - threshold;

    if (el.scrollTop === 0) {
      // guardamos estado para mantener anclaje tras prepender
      this.loadingMore = true;
      this.prevScrollHeight = el.scrollHeight;
      const chatId = this.facade.activeChatId$.value;
      if (chatId) this.facade.loadMore(chatId);
    }
  }

  isMine(m: MensajeDto): boolean {
    return !!m?.idEmisor?.id && m.idEmisor.id === this.myId;
  }

  isRead(m: MensajeDto): boolean {
    if (!this.isMine(m)) return false;
    if (!this.otherReadAt) return false;
    try { return new Date(m.createdAt) <= this.otherReadAt; } catch { return false; }
  }

  private handleAfterMessagesChange(isPrepend: boolean) {
    const el = this.msgContainer?.nativeElement;
    if (!el) return;

    if (isPrepend) {
      // mantener la posición de vista tras prepender mensajes
      const delta = el.scrollHeight - this.prevScrollHeight;
      el.scrollTop = delta;
      this.loadingMore = false;
      return;
    }

    if (this.autoStick) {
      this.scrollToBottom();
    }
  }

  private scrollToBottom() {
    const el = this.msgContainer?.nativeElement;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }

  // ===== Separadores de fecha =====
  showSeparator(list: MensajeDto[], idx: number): boolean {
    if (!list || idx < 0 || idx >= list.length) return false;
    if (idx === 0) return true;
    const prev = list[idx - 1];
    const curr = list[idx];
    return this.dayKey(prev.createdAt) !== this.dayKey(curr.createdAt);
  }

  dayLabel(iso: string): string {
    const d = new Date(iso);
    const today = new Date();
    const yest = new Date(); yest.setDate(today.getDate() - 1);
    const dk = this.dayKey(iso);
    if (dk === this.dayKey(today.toISOString())) return 'Hoy';
    if (dk === this.dayKey(yest.toISOString())) return 'Ayer';
    const dd = d.getDate().toString().padStart(2, '0');
    const mm = (d.getMonth() + 1).toString().padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  private dayKey(iso: string): string {
    const d = new Date(iso);
    return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
  }

  // Helpers para header del chat activo
  getActiveChat() {
    const id = this.facade.activeChatId$.value;
    const list = this.facade.chats$.value || [];
    return list.find(c => c.chatId === id) || null;
  }
}
