import { Component, inject, ViewChild, ElementRef, OnInit } from '@angular/core';
import { ReactiveFormsModule, FormGroup, FormBuilder, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { DialogRef } from '@angular/cdk/dialog';
import { PopupService } from '../../services/popup.service';
import { UserService } from '../../services/user.service';
import { Usuario } from '../../core/models/usuario.model';
import { MatInputModule } from "@angular/material/input";
import { MatIconModule } from "@angular/material/icon";
import { MatOption } from '@angular/material/select';
import { AuthService } from '../../core/services/auth.service';
import { SubTipoUsuario } from '../../core/models/subTipoUsuario.model';

// Custom validator para comparar contraseñas
export function matchingPasswords(controlName: string, matchingControlName: string) {
  return (formGroup: AbstractControl): ValidationErrors | null => {
    const control = formGroup.get(controlName);
    const matchingControl = formGroup.get(matchingControlName);

    if (!control || !matchingControl) {
      return null;
    }

    if (matchingControl.errors && !matchingControl.errors['matching']) {
      return null;
    }

    if (control.value !== matchingControl.value) {
      matchingControl.setErrors({ matching: true });
      return { matching: true };
    } else {
      matchingControl.setErrors(null);
      return null;
    }
  };
}

@Component({
  selector: 'app-datos-personales',
  imports: [ReactiveFormsModule, MatInputModule, MatIconModule, MatOption],
  templateUrl: './datos-personales.html',
  styleUrl: './datos-personales.scss',
  standalone: true
})
export class DatosPersonales implements OnInit {
  @ViewChild('fileInput') fileInput!: ElementRef;
  
  popupMessage: string = '';
  popupVisible: boolean = false;
  profileForm!: FormGroup;
  passwordForm!: FormGroup;
  submitted = false;
  passwordSubmitted = false;
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  profileImageUrl: string | null = null;
  currentUser: Usuario | null = null;
  showDeleteModal = false;
  subTiposUsuario: SubTipoUsuario[] = [];
  tiposUsuario: string[] = []

  constructor(
    private popupService: PopupService,
    private userService: UserService,
    private formBuilder: FormBuilder,
    private auth: AuthService
  ) {}

  private dialogRef = inject(DialogRef, {optional: true});
  
  protected closeModal() {
    this.dialogRef?.close();
  }

  ngOnInit() {
    // Initialize form
    this.initForm();
    
    // Load user data
    this.userService.getUsuarioActual().subscribe(user => {
      if (user) {
        this.currentUser = user;
        this.loadUserData();
      }
    });

     this.auth.getSubTipoUsuario().subscribe({
      next: (data) => {
        // normalizar lista proveniente del backend (trim)
        this.subTiposUsuario = (data || []).map(stu => ({
          ...stu,
          nombreTipoUsuario: (stu?.nombreTipoUsuario || '').trim(),
          nombreSubTipoUsuario: (stu?.nombreSubTipoUsuario || '').trim(),
        }));
        this.tiposUsuario = Array.from(new Set(this.subTiposUsuario.map(stu => stu.nombreTipoUsuario)));
        // Alinear valores del formulario con valores canónicos de listas
        this.normalizeSelectValues();
        this.setupTipoWatcher();
      },
      error: (err) => {
        console.error('Error al cargar SubTipos de Usuario:', err);
      }
    });

  }

  get f() { 
    return this.profileForm.controls; 
  }

  get pf() {
    return this.passwordForm.controls;
  }

  initForm() {
    this.profileForm = this.formBuilder.group({
      nombreUsuario: ['', [Validators.required, Validators.minLength(3)]],
      emailUsuario: ['', [Validators.required, Validators.email]],
      tipoUsuario: ['', [Validators.required]],
      youtubeUsuario: [''],
      spotifyUsuario: [''],
      instagramUsuario: [''],
      subTipoUsuario: [''],
      apellidoUsuario: [''],
      descripcionUsuario: [''],
      ubicacion: [''],
      sitioWeb: ['', Validators.pattern('https?://.+')],
    },
);

    this.passwordForm = this.formBuilder.group({
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required]],
      confirmPassword: ['', [Validators.required]]
    }, {
      validators: matchingPasswords('newPassword', 'confirmPassword')
    });
  }

  loadUserData() {
    if (!this.currentUser) return;

    // If there is a mock profile image, use it
    this.profileImageUrl = 'assets/logo/images/artist1.jpg';

    const defaultDescription = 'Artista y productor musical con mas de 5 anos de experiencia en la escena indie.';

    const st = (this.currentUser as any)?.subTipoUsuario ?? this.currentUser?.subTipoUsuario;
    const tipoDesdeUser = (st?.tipoUsuario?.nombreTipoUsuario || st?.nombreTipoUsuario || '').trim();
    const subDesdeUser = (st?.nombreSubTipoUsuario || '').trim();

    this.profileForm.patchValue({
      nombreUsuario: this.currentUser.nombreUsuario || '',
      apellidoUsuario: this.currentUser.apellidoUsuario || '',
      emailUsuario: this.currentUser.emailUsuario || '',
      subTipoUsuario: subDesdeUser,
      tipoUsuario: tipoDesdeUser,
      descripcionUsuario: this.currentUser.descripcionUsuario || defaultDescription,
      ubicacion: this.currentUser.ubicacion || 'Buenos Aires, Argentina',
      sitioWeb: this.currentUser.sitioWeb || 'https://www.ejemplo.com',
      youtubeUsuario: this.currentUser.youtubeUsuario || '',
      spotifyUsuario: this.currentUser.spotifyUsuario || '',
      instagramUsuario: this.currentUser.instagramUsuario || ''
    });
    // si las listas ya están, normalizamos al valor exacto de las opciones
    this.normalizeSelectValues();
  }
  getUserInitials(): string {
    if (this.currentUser?.nombreUsuario) {
      return this.currentUser.nombreUsuario.charAt(0).toUpperCase();
    }
    return 'U';
  }
  triggerFileInput() {
    this.fileInput.nativeElement.click();
  }

  onImageSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      // For demo purposes we'll just create a local URL
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.profileImageUrl = e.target.result;
        this.popupService.show('Foto de perfil actualizada');
      };
      reader.readAsDataURL(file);
    }
  }

  removeProfilePic() {
    this.profileImageUrl = null;
    this.popupService.show('Foto de perfil eliminada');
  }

  togglePasswordVisibility(field: 'current' | 'new' | 'confirm') {
    switch (field) {
      case 'current':
        this.showCurrentPassword = !this.showCurrentPassword;
        break;
      case 'new':
        this.showNewPassword = !this.showNewPassword;
        break;
      case 'confirm':
        this.showConfirmPassword = !this.showConfirmPassword;
        break;
    }
  }
  saveChanges() {
    this.submitted = true;

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const formValue = this.profileForm.value;

    console.log(formValue);
    console.log(this.subTiposUsuario);
    console.log(this.subTiposUsuario.find(stu => stu.nombreSubTipoUsuario === formValue.subTipoUsuario) || null);

    const userData = {
      id: this.currentUser?.id,
      nombreUsuario: formValue.nombreUsuario,
      apellidoUsuario: formValue.apellidoUsuario,
      emailUsuario: formValue.emailUsuario,
      subtipoUsuario: this.subTiposUsuario.find(stu => stu.nombreSubTipoUsuario === formValue.subTipoUsuario) || null,
      descripcionUsuario: formValue.descripcionUsuario,
      ubicacion: formValue.ubicacion,
      sitioWeb: formValue.sitioWeb,
      youtubeUsuario: formValue.youtubeUsuario,
      spotifyUsuario: formValue.spotifyUsuario,
      instagramUsuario: formValue.instagramUsuario
    };

    console.log(userData);

    this.userService.updatePerfil(this.currentUser?.emailUsuario || '', userData as Usuario).subscribe({
      next: async (updatedUser) => {
        this.currentUser = updatedUser;
        this.popupService.show('Datos guardados correctamente');
        await this.userService.setMe();
        this.submitted = false;
      },
      error: () => {
        this.popupService.show('Error al guardar los datos');
      }
    });
  }

  changePassword() {
    this.passwordSubmitted = true;
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    const passwordData = {
      currentPassword: this.passwordForm.value.currentPassword,
      newPassword: this.passwordForm.value.newPassword
    };

    this.userService.changePassword(this.currentUser?.emailUsuario || '', passwordData).subscribe({
      next: () => {
        this.popupService.show('Contrasena actualizada correctamente');
        this.resetForm('Password');
      },
      error: () => {
        this.popupService.show('Error al actualizar la contrasena');
      }
    });
  }

  resetForm(option?: string) {
    this.submitted = false;
    this.passwordSubmitted = false;
    this.showCurrentPassword = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;
    this.loadUserData();

    if (option === 'Password') {
      this.passwordForm.reset();
    }
  }

  showDeleteConfirmation() {
    this.showDeleteModal = true;
  }

  cancelDelete() {
    this.showDeleteModal = false;
  }

  deleteAccount() {
    // In a real application, you would delete the user account here
    this.popupService.show('Cuenta eliminada');
    this.showDeleteModal = false;
    // Redirect to login page or similar
  }

  // Ajusta los selects a los valores canónicos de las opciones disponibles
  private normalizeSelectValues() {
    const tipoCtrl = this.profileForm.get('tipoUsuario');
    const subCtrl = this.profileForm.get('subTipoUsuario');
    if (!tipoCtrl || !subCtrl) return;

    const currentTipo: string = this.sanitize(tipoCtrl.value);
    if (currentTipo && this.tiposUsuario?.length) {
      const canonicalTipo = this.tiposUsuario.find(t => this.eqCanon(t, currentTipo));
      if (canonicalTipo && canonicalTipo !== tipoCtrl.value) {
        tipoCtrl.patchValue(canonicalTipo, { emitEvent: false });
      }
    }

    const effectiveTipo: string = this.sanitize(tipoCtrl.value);
    const currentSub: string = this.sanitize(subCtrl.value);
    if (effectiveTipo && this.subTiposUsuario?.length && currentSub) {
      const candidates = this.subTiposUsuario.filter(st => this.eqCanon(st.nombreTipoUsuario, effectiveTipo));
      const canonicalSub = candidates.find(st => this.eqCanon(st.nombreSubTipoUsuario, currentSub))?.nombreSubTipoUsuario;
      if (canonicalSub && canonicalSub !== subCtrl.value) {
        subCtrl.patchValue(canonicalSub, { emitEvent: false });
      }
    }
    this.profileForm.updateValueAndValidity({ emitEvent: false });
  }

  private setupTipoWatcher() {
    const tipoCtrl = this.profileForm.get('tipoUsuario');
    const subCtrl = this.profileForm.get('subTipoUsuario');
    if (!tipoCtrl || !subCtrl) return;
    tipoCtrl.valueChanges.subscribe((val: string) => {
      const value = this.sanitize(val);
      // Si el subtipo actual no pertenece al tipo seleccionado, resetear
      const valid = this.subTiposUsuario.some(st => this.eqCanon(st.nombreTipoUsuario, value) && this.eqCanon(st.nombreSubTipoUsuario, subCtrl.value));
      if (!valid) {
        subCtrl.patchValue('', { emitEvent: false });
      }
    });
  }

  // Helpers para plantilla
  isSubtipoVisible(st: SubTipoUsuario): boolean {
    const sel = this.sanitize(this.profileForm.get('tipoUsuario')?.value);
    return this.eqCanon(st?.nombreTipoUsuario, sel);
  }

  private sanitize(v: any): string {
    return (v ?? '').toString().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // compare function usable in template [compareWith]
  compareCanon = (a: any, b: any) => this.eqCanon(a, b);

  private eqCanon(a: any, b: any): boolean {
    return this.sanitize(a) === this.sanitize(b);
  }


}

















