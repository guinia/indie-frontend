import { Component, inject, ViewChild, ElementRef, OnInit } from '@angular/core';
import { ReactiveFormsModule, FormGroup, FormBuilder, Validators, AbstractControl, ValidationErrors, FormsModule } from '@angular/forms';
import { DialogRef } from '@angular/cdk/dialog';
import { PopupService } from '../../services/popup.service';
import { UserService } from '../../services/user.service';
import { Usuario } from '../../core/models/usuario.model';
import { MatInputModule } from "@angular/material/input";
import { MatIconModule } from "@angular/material/icon";
import { AuthService } from '../../core/services/auth.service';
import { SubTipoUsuario } from '../../core/models/subTipoUsuario.model';
import { Ubicacion } from '../../core/models/ubicacion.model';
import { UbicacionesService } from '../../services/ubicaciones.service';
import { LocationAutocompleteService, SugerenciaUbicacion } from '../../services/location-autocomplete.service';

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
  imports: [ReactiveFormsModule, FormsModule, MatInputModule, MatIconModule],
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
  private _pfObjUrl?: string;
  private _fotoChequeada = false;

  // Ubicaciones
  ubicaciones: Ubicacion[] = [];
  sugerencias: SugerenciaUbicacion[] = [];
  sugerenciaSeleccionada?: SugerenciaUbicacion;
  editandoId: string | null = null;
  edicionTexto: string = '';
  edicionSugerencias: SugerenciaUbicacion[] = [];
  edicionSeleccion?: SugerenciaUbicacion;

  constructor(
    private popupService: PopupService,
    private userService: UserService,
    private formBuilder: FormBuilder,
    private auth: AuthService,
    private ubicacionesService: UbicacionesService,
    private autoService: LocationAutocompleteService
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

    // Cargar ubicaciones guardadas
    this.cargarUbicaciones();
  }

  ngOnDestroy() {
    if (this._pfObjUrl) URL.revokeObjectURL(this._pfObjUrl);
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
      subTipoUsuario: ['', [Validators.required]],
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

    // Consultar y descargar foto solo una vez o cuando realmente cambie
    if (!this._fotoChequeada) {
      this.userService.tieneFotoPerfil().subscribe({
        next: (has) => {
          if (has) {
            this.userService.getMiFotoPerfilBlob().subscribe({
              next: (blob) => {
                if (!blob || blob.size === 0) { this.profileImageUrl = null; this._fotoChequeada = true; return; }
                if (this._pfObjUrl) URL.revokeObjectURL(this._pfObjUrl);
                this._pfObjUrl = URL.createObjectURL(blob);
                this.profileImageUrl = this._pfObjUrl;
                this._fotoChequeada = true;
              },
              error: () => { this.profileImageUrl = null; this._fotoChequeada = true; }
            });
          } else {
            this.profileImageUrl = null;
            this._fotoChequeada = true;
          }
        },
        error: () => { this.profileImageUrl = null; this._fotoChequeada = true; }
      });
    }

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
      ubicacion: this.currentUser.ubicacion || '',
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
      // Previsualizar localmente y subir al backend
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.profileImageUrl = e.target.result;
      };
      reader.readAsDataURL(file);

      this.userService.uploadFotoPerfil(file).subscribe({
        next: () => {
          // Volver a descargar desde el backend (blob) y mostrar
          this.userService.getMiFotoPerfilBlob().subscribe({
            next: (blob) => {
              if (this._pfObjUrl) URL.revokeObjectURL(this._pfObjUrl);
              this._pfObjUrl = URL.createObjectURL(blob);
              this.profileImageUrl = this._pfObjUrl;
              this._fotoChequeada = true;
              this.popupService.show('Foto de perfil actualizada');
            },
            error: () => this.popupService.show('Foto subida, pero no se pudo refrescar la vista')
          });
        },
        error: () => {
          this.popupService.show('No se pudo subir la foto');
        }
      });
    }
  }

  removeProfilePic() {
    this.userService.deleteFotoPerfil().subscribe({
      next: () => {
        this.profileImageUrl = null;
        this.popupService.show('Foto de perfil eliminada');
      },
      error: () => this.popupService.show('No se pudo eliminar la foto')
    });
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
      subTipoUsuario: this.subTiposUsuario.find(stu => stu.nombreSubTipoUsuario === formValue.subTipoUsuario) || null,
      descripcionUsuario: formValue.descripcionUsuario,
      ubicacion: formValue.ubicacion,
      sitioWeb: formValue.sitioWeb,
      youtubeUsuario: formValue.youtubeUsuario,
      spotifyUsuario: formValue.spotifyUsuario,
      instagramUsuario: formValue.instagramUsuario
    };

    console.log(userData);

    this.userService.updatePerfil(this.currentUser?.emailUsuario || '', userData as Usuario).subscribe({
      next: (updatedUser) => {
        this.currentUser = updatedUser;
        this.popupService.show('Datos guardados correctamente');
        // actualizar cache y publicar al resto de la app sin pedir /me nuevamente
        this.userService.publishUsuarioActual(updatedUser);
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
    const applyEnabled = (val: string) => {
      const isArtista = this.sanitize(val) === 'artista';
      if (true) {
        subCtrl.enable({ emitEvent: false });
      } 
    };
    // Aplicar estado inicial
    applyEnabled(tipoCtrl.value as any);

    tipoCtrl.valueChanges.subscribe((val: string) => {
      applyEnabled(val);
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
    console.log('isSubtipoVisible', st);
    const tipoUsuario = this.subTiposUsuario.find(stu => stu.nombreSubTipoUsuario === st.nombreSubTipoUsuario)?.nombreTipoUsuario;
    console.log('  tipoUsuario', tipoUsuario);
    const selectedTipo = this.profileForm.get('tipoUsuario')?.value;
    console.log('  selectedTipo', selectedTipo);
    if(tipoUsuario && selectedTipo && this.sanitize(tipoUsuario) === this.sanitize(selectedTipo)) {
      console.log('  isSubtipoVisible: true');
      return true;

    }
    return false;
  }

  private sanitize(v: any): string {
    return (v ?? '').toString().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // compare function usable in template [compareWith]
  compareCanon = (a: any, b: any) => this.eqCanon(a, b);

  private eqCanon(a: any, b: any): boolean {
    return this.sanitize(a) === this.sanitize(b);
  }

  // ==================== Ubicaciones (CRUD + Autocomplete) ====================
  onUbicacionInputChange() {
    const q = (this.profileForm.get('ubicacion')?.value || '').toString().trim();
    this.sugerenciaSeleccionada = undefined;
    clearTimeout((this as any)._ubicacionDebounce);
    (this as any)._ubicacionDebounce = setTimeout(() => {
      if (!q || q.length < 2) {
        this.sugerencias = [];
        return;
      }
      this.autoService.buscar(q, 8, 'ar').subscribe(list => {
        this.sugerencias = list;
      });
    }, 220);
  }

  seleccionarSugerencia(s: SugerenciaUbicacion) {
    this.sugerenciaSeleccionada = s;
    this.profileForm.get('ubicacion')?.setValue(s.displayName);
    this.sugerencias = [];
  }

  agregarUbicacion() {
    const seleccion = this.sugerenciaSeleccionada;
    const texto = (this.profileForm.get('ubicacion')?.value || '').toString().trim();
    if (!seleccion || !texto) {
      this.popupService.show('Selecciona una ubicacion de las sugerencias');
      return;
    }
    const hacerCreate = (lat?: number, lon?: number) => {
      this.ubicacionesService.crear({
        direccion: seleccion.displayName,
        latitud: lat,
        longitud: lon
      }).subscribe({
        next: (u) => {
          this.ubicaciones.unshift(u);
          this.profileForm.get('ubicacion')?.reset('');
          this.sugerenciaSeleccionada = undefined;
          this.popupService.show('Ubicacion agregada');
        },
        error: () => this.popupService.show('No se pudo agregar la ubicacion')
      });
    };
    if ((seleccion.lat == null || seleccion.lon == null) && seleccion.placeId) {
      this.autoService.resolverLatLonDePlace(seleccion.placeId).then((pos) => {
        hacerCreate(pos?.lat, pos?.lon);
      }).catch(() => hacerCreate());
    } else {
      hacerCreate(seleccion.lat, seleccion.lon);
    }
  }

  cargarUbicaciones() {
    this.ubicacionesService.listarMias().subscribe({
      next: (list) => this.ubicaciones = list || [],
      error: () => { /* silencioso */ }
    });
  }

  iniciarEdicion(u: Ubicacion) {
    this.editandoId = u.id;
    this.edicionTexto = u.direccion;
    this.edicionSugerencias = [];
    this.edicionSeleccion = undefined;
  }

  cancelarEdicion() {
    this.editandoId = null;
    this.edicionTexto = '';
    this.edicionSugerencias = [];
    this.edicionSeleccion = undefined;
  }

  onEdicionInputChange() {
    const q = (this.edicionTexto || '').trim();
    this.edicionSeleccion = undefined;
    clearTimeout((this as any)._edicionDebounce);
    (this as any)._edicionDebounce = setTimeout(() => {
      if (!q || q.length < 2) {
        this.edicionSugerencias = [];
        return;
      }
      this.autoService.buscar(q, 8, 'ar').subscribe(list => this.edicionSugerencias = list);
    }, 220);
  }

  seleccionarSugerenciaEdicion(s: SugerenciaUbicacion) {
    this.edicionSeleccion = s;
    this.edicionTexto = s.displayName;
    this.edicionSugerencias = [];
  }

  guardarEdicion(u: Ubicacion) {
    if (!this.editandoId || u.id !== this.editandoId) return;
    const sel = this.edicionSeleccion;
    const text = (this.edicionTexto || '').trim();
    if (!sel || !text) {
      this.popupService.show('Selecciona una ubicacion valida');
      return;
    }
    const realizarUpdate = (lat?: number, lon?: number) => {
      this.ubicacionesService.actualizar(this.editandoId!, {
        direccion: sel.displayName,
        latitud: lat,
        longitud: lon
      }).subscribe({
        next: (updated) => {
          const idx = this.ubicaciones.findIndex(x => x.id === updated.id);
          if (idx >= 0) this.ubicaciones[idx] = updated;
          this.cancelarEdicion();
          this.popupService.show('Ubicacion actualizada');
        },
        error: () => this.popupService.show('No se pudo actualizar la ubicacion')
      });
    };
    if ((sel.lat == null || sel.lon == null) && sel.placeId) {
      this.autoService.resolverLatLonDePlace(sel.placeId).then((pos) => {
        realizarUpdate(pos?.lat, pos?.lon);
      }).catch(() => realizarUpdate());
    } else {
      realizarUpdate(sel.lat, sel.lon);
    }
  }

  eliminarUbicacion(u: Ubicacion) {
    if (!u?.id) return;
    this.ubicacionesService.eliminar(u.id).subscribe({
      next: () => {
        this.ubicaciones = this.ubicaciones.filter(x => x.id !== u.id);
        this.popupService.show('Ubicacion eliminada');
      },
      error: () => this.popupService.show('No se pudo eliminar la ubicacion')
    });
  }
}

















