import { DOCUMENT } from '@angular/common';
import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { StaffResponse } from '../../../../../core/models/staff.models';
import { AdminStaffApiService } from '../../../../../core/services/admin-staff-api.service';
import { getApiErrorMessage } from '../../../../../core/utils/api-error.utils';
import { ApiFeedbackComponent } from '../../../../../shared/components/api-feedback/api-feedback.component';

import { FieldErrorComponent } from '../../../../../shared/components/field-error/field-error.component';
import { trimmedMinLength, trimmedRequired } from '../../../../../core/utils/form-validators';

import { ModalDialogDirective } from '../../../../../shared/directives/modal-dialog.directive';

import { FormA11yDirective } from '../../../../../shared/directives/form-a11y.directive';

import { SingleFlight } from '../../../../../core/utils/single-flight';

/** Creates a professional; editing is the page with tabs (ADR-0023). */
@Component({
  selector: 'app-admin-staff-form-modal',
  imports: [FormA11yDirective, ModalDialogDirective, FieldErrorComponent, ReactiveFormsModule, ApiFeedbackComponent],
  templateUrl: './admin-staff-form-modal.component.html',
  styleUrl: './admin-staff-form-modal.component.scss',
})
export class AdminStaffFormModalComponent implements OnInit, OnDestroy {
  private readonly formBuilder = inject(FormBuilder);
  private readonly adminStaffApiService = inject(AdminStaffApiService);
  private readonly document = inject(DOCUMENT);

  readonly saved = output<StaffResponse>();
  readonly cancelled = output<void>();

  readonly submitted = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly submitLabel = computed(() => (this.isSubmitting() ? 'Creando...' : 'Crear profesional'));

  readonly staffForm = this.formBuilder.group({
    fullName: ['', [trimmedRequired, trimmedMinLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    initialPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    displayName: ['', [trimmedRequired, trimmedMinLength(2), Validators.maxLength(120)]],
    phoneNumber: ['', [Validators.maxLength(40)]],
    isActive: [true],
  });

  ngOnInit(): void {
    if (this.document?.body) {
      this.document.body.style.overflow = 'hidden';
    }
  }

  ngOnDestroy(): void {
    if (this.document?.body) {
      this.document.body.style.overflow = '';
    }
  }

  @HostListener('document:keydown.escape')
  handleEscape(): void {
    this.cancel();
  }

  @SingleFlight()
  async submit(): Promise<void> {
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.staffForm.invalid) {
      this.staffForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    const formValue = this.staffForm.getRawValue();

    try {
      const result = await firstValueFrom(
        this.adminStaffApiService.create({
          fullName: normalizeRequired(formValue.fullName),
          email: normalizeRequired(formValue.email),
          displayName: normalizeRequired(formValue.displayName),
          initialPassword: normalizeRequired(formValue.initialPassword),
          phoneNumber: normalizeOptional(formValue.phoneNumber),
          bio: null,
          defaultAppointmentDurationMinutes: 0,
          photoMediaAssetId: null,
          tipsQrMediaAssetId: null,
          isActive: formValue.isActive ?? true,
        }),
      );

      this.saved.emit(result);
    } catch (error) {
      this.errorMessage.set(getApiErrorMessage(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  cancel(): void {
    if (this.isSubmitting()) {
      return;
    }
    this.cancelled.emit();
  }

  showError(
    controlName: 'fullName' | 'email' | 'initialPassword' | 'displayName' | 'phoneNumber',
    errorName: string,
  ): boolean {
    const control = this.staffForm.controls[controlName];
    return control.hasError(errorName) && (control.touched || this.submitted());
  }
}

function normalizeRequired(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

function normalizeOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed || null;
}
