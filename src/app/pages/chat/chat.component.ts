import { Component, OnInit, ElementRef, ViewChild, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatServiceFacade } from '../../services/chat.service';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { MensajeDto } from '../../core/models/chat.models';
import { UserService } from '../../services/user.service';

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

  // Avatares por otherUserId
  avatarMap: Record<string, string> = {};
  private _avatarObjs: string[] = [];

  constructor(
    public facade: ChatServiceFacade,
    private route: ActivatedRoute,
    private auth: AuthService,
    private userService: UserService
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
    });
  }

  ngOnDestroy(): void {
    this.uiSub?.unsubscribe?.();
    this.activeSub?.unsubscribe?.();
    this.chatsSub?.unsubscribe?.();
    try { this._avatarObjs.forEach(u => URL.revokeObjectURL(u)); } catch {}
    this._avatarObjs = [];
  }

  reload(){ this.facade.loadChats(); }

  open(id: string) { this.facade.openChat(id); }

  send() {
    const chatId = this.facade.activeChatId$.value;
    if (!chatId || !this.text.trim()) return;
    this.facade.sendMessage(chatId, this.text.trim());
    this.text = '';
    // this.facade.typing(chatId, false);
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
}
