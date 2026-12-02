import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { STAFF_DURATION_RANGE, StaffResponse } from '../../../../../core/models/staff.models';
import { AdminStaffApiService } from '../../../../../core/services/admin-staff-api.service';
import { getApiErrorMessage } from '../../../../../core/utils/api-error.utils';
import { trimmedMinLength, trimmedRequired } from '../../../../../core/utils/form-validators';
import { SingleFlight } from '../../../../../core/utils/single-flight';
import { ApiFeedbackComponent } from '../../../../../shared/components/api-feedback/api-feedback.component';
import { FieldErrorComponent } from '../../../../../shared/components/field-error/field-error.component';
import { FormA11yDirective } from '../../../../../shared/directives/form-a11y.directive';
import { StaffEditStore } from '../../staff-edit.store';

/** «Datos» tab of the professional's edition (ADR-0023). */
@Component({
  selector: 'app-admin-staff-data-tab',
  imports: [ApiFeedbackComponent, FieldErrorComponent, FormA11yDirective, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-staff-data-tab.component.html',
  styleUrl: '../../pages/admin-staff-form-page/admin-staff-form-page.component.scss',
  host: { class: 'staff-form-page__tab-content' },
})
export class AdminStaffDataTabComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly adminStaffApiService = inject(AdminStaffApiService);
  private readonly store = inject(StaffEditStore);

  readonly durationRange = STAFF_DURATION_RANGE;
  readonly submitted = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly isBusy = this.store.saving.asReadonly();

  readonly staffForm = this.formBuilder.group({
    fullName: ['', [trimmedRequired, trimmedMinLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    displayName: ['', [trimmedRequired, trimmedMinLength(2), Validators.maxLength(120)]],
    phoneNumber: ['', [Validators.maxLength(40)]],
    bio: ['', [Validators.maxLength(2000)]],
    defaultAppointmentDurationMinutes: [Number(STAFF_DURATION_RANGE.suggested), [
      Validators.required,
      Validators.min(STAFF_DURATION_RANGE.min),
      Validators.max(STAFF_DURATION_RANGE.max),
    ]],
    isActive: [true],
  });

  private savedValue = '';

  ngOnInit(): void {
    this.applyStaffToForm(this.store.staff()!);
  }

  hasUnsavedChanges(): boolean {
    return JSON.stringify(this.staffForm.getRawValue()) !== this.savedValue;
  }

  @SingleFlight()
  async submit(): Promise<void> {
    const staff = this.store.staff();
    this.submitted.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (!staff || this.store.saving()) {
      return;
    }

    if (this.staffForm.invalid) {
      this.staffForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.store.saving.set(true);
    const formValue = this.staffForm.getRawValue();

    try {
      const updated = await firstValueFrom(
        this.adminStaffApiService.update(staff.staffProfileId, {
          fullName: normalizeRequiredText(formValue.fullName),
          email: normalizeRequiredText(formValue.email),
          displayName: normalizeRequiredText(formValue.displayName),
          phoneNumber: normalizeOptionalText(formValue.phoneNumber),
          bio: normalizeOptionalText(formValue.bio),
          defaultAppointmentDurationMinutes: formValue.defaultAppointmentDurationMinutes,
          photoMediaAssetId: staff.photoMediaAssetId ?? null,
          tipsQrMediaAssetId: staff.tipsQrMediaAssetId ?? null,
          isActive: formValue.isActive ?? true,
        }),
      );

      this.store.staff.set(updated);
      this.applyStaffToForm(updated);
      this.successMessage.set('Perfil profesional actualizado correctamente.');
    } catch (error) {
      this.errorMessage.set(getApiErrorMessage(error));
    } finally {
      this.isSubmitting.set(false);
      this.store.saving.set(false);
    }
  }

  showError(controlName: keyof typeof this.staffForm.controls, errorName: string): boolean {
    const control = this.staffForm.controls[controlName];
    return control.hasError(errorName) && (control.touched || this.submitted());
  }

  private applyStaffToForm(staff: StaffResponse): void {
    this.staffForm.patchValue({
      fullName: staff.fullName,
      email: staff.email,
      displayName: staff.displayName,
      phoneNumber: staff.phoneNumber ?? '',
      bio: staff.bio ?? '',
      defaultAppointmentDurationMinutes: staff.defaultAppointmentDurationMinutes,
      isActive: staff.isActive,
    });
    this.savedValue = JSON.stringify(this.staffForm.getRawValue());
  }
}

function normalizeRequiredText(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalizedValue = value?.trim() ?? '';
  return normalizedValue ? normalizedValue : null;
}
