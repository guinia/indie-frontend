import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { InteresService, UsuarioResumen } from '../../services/interes.service';
import { UserService } from '../../services/user.service';

@Component({
  selector: 'app-interested-users-modal',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './interested-users-modal.html',
  styleUrls: ['./interested-users-modal.scss']
})
export class InterestedUsersModalComponent implements OnInit, OnDestroy {
  eventId: string = '';
  users: (UsuarioResumen & { imageUrl?: string })[] = [];
  private objectUrls: string[] = [];
  isLoading = true;

  constructor(
    private dialogRef: DialogRef<InterestedUsersModalComponent>,
    @Inject(DIALOG_DATA) public data: { eventId: string },
    private interesService: InteresService,
    private userService: UserService,
    private router: Router
  ) {
    this.eventId = data?.eventId || '';
  }

  ngOnInit(): void {
    if (!this.eventId) {
      this.dialogRef.close();
      return;
    }

    this.interesService.getUsuariosInteresados(this.eventId).subscribe({
      next: (usuarios) => {
        this.users = (usuarios || []);
        this.isLoading = false;

        if (!this.users.length) {
          // No interested users: close immediately
          this.dialogRef.close();
          return;
        }

        // Load profile photos for each user
        this.users.forEach((u, idx) => {
          if (!u.id) return;
          this.userService.getFotoPerfilBlobById(u.id).subscribe({
            next: (blob: Blob) => {
              if (!blob || blob.size === 0) return;
              const url = URL.createObjectURL(blob);
              this.objectUrls.push(url);
              this.users[idx] = { ...this.users[idx], imageUrl: url } as any;
            },
            error: () => {}
          });
        });
      },
      error: () => {
        this.isLoading = false;
        this.dialogRef.close();
      }
    });
  }

  navigateToProfile(u: UsuarioResumen): void {
    if (!u) return;
    const username = (u as any).username || u.id;
    this.dialogRef.close();
    this.router.navigate(['/profile', username]);
  }

  close(): void {
    this.dialogRef.close();
  }

  ngOnDestroy(): void {
    this.objectUrls.forEach(url => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); });
    this.objectUrls = [];
  }
}
