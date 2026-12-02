import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AdminStaffApiService } from '../../../../../core/services/admin-staff-api.service';
import { AuthService } from '../../../../../core/services/auth.service';
import { ConfirmModalService } from '../../../../../core/services/confirm-modal.service';
import { getApiErrorMessage } from '../../../../../core/utils/api-error.utils';
import { SingleFlight } from '../../../../../core/utils/single-flight';
import { ApiFeedbackComponent } from '../../../../../shared/components/api-feedback/api-feedback.component';
import { MediaPreviewComponent } from '../../../../../shared/components/media-preview/media-preview.component';
import { StaffEditStore } from '../../staff-edit.store';

const MAX_FILE_BYTES = 10_485_760; // 10 MB

/** A file chosen and not uploaded yet, with its local preview. */
interface ChosenFile {
  file: File;
  previewUrl: string;
}

/** «Foto y QR» tab of the professional's edition (ADR-0023): files are chosen first and uploaded with the save button. */
@Component({
  selector: 'app-admin-staff-media-tab',
  imports: [ApiFeedbackComponent, MediaPreviewComponent],
  templateUrl: './admin-staff-media-tab.component.html',
  styleUrl: '../../pages/admin-staff-form-page/admin-staff-form-page.component.scss',
  host: { class: 'staff-form-page__tab-content' },
})
export class AdminStaffMediaTabComponent implements OnDestroy {
  private readonly adminStaffApiService = inject(AdminStaffApiService);
  private readonly authService = inject(AuthService);
  private readonly confirmModal = inject(ConfirmModalService);
  private readonly store = inject(StaffEditStore);
  private destroyed = false;

  readonly staff = this.store.staff.asReadonly();
  readonly isBusy = this.store.saving.asReadonly();
  readonly isUploading = signal(false);
  readonly photo = signal<ChosenFile | null>(null);
  readonly qr = signal<ChosenFile | null>(null);
  readonly photoError = signal<string | null>(null);
  readonly qrError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly hasChosenFiles = computed(() => this.photo() !== null || this.qr() !== null);

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clear('photo');
    this.clear('qr');
  }

  hasUnsavedChanges(): boolean {
    return this.hasChosenFiles();
  }

  onFileSelected(kind: 'photo' | 'qr', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    const error = kind === 'photo' ? this.photoError : this.qrError;
    error.set(null);
    this.successMessage.set(null);
    if (file.size > MAX_FILE_BYTES) {
      error.set('El archivo no puede superar 10 MB. Si subes uno nuevo reemplazará el actual.');
    } else if (file.size === 0) {
      error.set('No pudimos leer el archivo seleccionado. Intenta de nuevo.');
    } else {
      this.clear(kind);
      this[kind].set({ file, previewUrl: URL.createObjectURL(file) });
    }
    // The same file can be chosen again.
    input.value = '';
  }

  /** Forgets the chosen file; the stored one stays as it was. */
  clear(kind: 'photo' | 'qr'): void {
    const chosen = this[kind]();
    if (chosen) {
      URL.revokeObjectURL(chosen.previewUrl);
      this[kind].set(null);
    }
  }

  @SingleFlight()
  async save(): Promise<void> {
    if (!this.hasChosenFiles() || this.store.saving()) return;

    this.successMessage.set(null);
    this.store.saving.set(true);
    this.isUploading.set(true);
    try {
      // Each file is independent: one that fails stays chosen, with its error, and the other is still saved.
      const photoSaved = await this.upload('photo');
      const qrSaved = await this.upload('qr');
      if (photoSaved && qrSaved) {
        this.successMessage.set('Foto y QR guardados.');
      }
    } finally {
      this.isUploading.set(false);
      this.store.saving.set(false);
    }
  }

  @SingleFlight()
  async removePhoto(): Promise<void> {
    await this.remove('photo', '¿Eliminar foto de perfil?', 'Se eliminará la foto actual de este profesional.');
  }

  @SingleFlight()
  async removeQr(): Promise<void> {
    await this.remove('qr', '¿Eliminar QR de propinas?', 'Se eliminará el QR actual de este profesional.');
  }

  private async upload(kind: 'photo' | 'qr'): Promise<boolean> {
    const chosen = this[kind]();
    if (!chosen) return true;

    const error = kind === 'photo' ? this.photoError : this.qrError;
    const staffId = this.store.staff()!.staffProfileId;
    error.set(null);
    try {
      const refreshedAccessToken = await this.authService.refreshAccessToken();
      // Left without saving meanwhile: what was not sent yet is not sent.
      if (this.destroyed) return false;
      if (!refreshedAccessToken) {
        error.set('Tu sesión expiró. Inicia sesión nuevamente e intenta subir el archivo otra vez.');
        return false;
      }

      this.store.staff.set(
        await firstValueFrom(
          kind === 'photo'
            ? this.adminStaffApiService.uploadPhoto(staffId, chosen.file)
            : this.adminStaffApiService.uploadTipsQr(staffId, chosen.file),
        ),
      );
      this.clear(kind);
      return true;
    } catch (failure) {
      error.set(getApiErrorMessage(failure));
      return false;
    }
  }

  private async remove(kind: 'photo' | 'qr', title: string, message: string): Promise<void> {
    const confirmed = await this.confirmModal.confirm({ title, message });
    if (!confirmed || this.destroyed || this.store.saving()) return;

    const error = kind === 'photo' ? this.photoError : this.qrError;
    const staffId = this.store.staff()!.staffProfileId;
    error.set(null);
    this.successMessage.set(null);
    this.store.saving.set(true);
    try {
      this.store.staff.set(
        await firstValueFrom(
          kind === 'photo' ? this.adminStaffApiService.removePhoto(staffId) : this.adminStaffApiService.removeTipsQr(staffId),
        ),
      );
    } catch (failure) {
      error.set(getApiErrorMessage(failure));
    } finally {
      this.store.saving.set(false);
    }
  }
}
