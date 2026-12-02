import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { firstValueFrom } from 'rxjs';

import { ROLE_NAMES } from '../../../../../core/models/auth.models';
import { StaffListItem, StaffResponse } from '../../../../../core/models/staff.models';
import { AdminStaffApiService } from '../../../../../core/services/admin-staff-api.service';
import { AuthService } from '../../../../../core/services/auth.service';
import { ConfirmModalService } from '../../../../../core/services/confirm-modal.service';
import { getApiErrorMessage } from '../../../../../core/utils/api-error.utils';
import { ApiFeedbackComponent } from '../../../../../shared/components/api-feedback/api-feedback.component';
import { AdminStaffFormModalComponent } from '../../components/admin-staff-form-modal/admin-staff-form-modal.component';

import { SingleFlight } from '../../../../../core/utils/single-flight';

@Component({
  selector: 'app-admin-staff-list-page',
  imports: [ApiFeedbackComponent, AdminStaffFormModalComponent, RouterLink],
  templateUrl: './admin-staff-list-page.component.html',
  styleUrl: './admin-staff-list-page.component.scss',
})
export class AdminStaffListPageComponent implements OnInit {
  private readonly adminStaffApiService = inject(AdminStaffApiService);
  private readonly confirmModal = inject(ConfirmModalService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly staffMembers = signal<StaffListItem[]>([]);

  readonly isModalOpen = signal(false);
  readonly editingStaffId = signal<string | null>(null);
  readonly togglingStaffId = signal<string | null>(null);

  readonly isActivating = signal(false);
  readonly canActivateProfessional = computed(
    () => this.authService.isAuthenticated() && !this.authService.hasRole(ROLE_NAMES.staff),
  );

  ngOnInit(): void {
    void this.loadStaff();
    // ADR-0023: /admin/staff/new arrives here as ?crear=1.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params.has('crear')) {
        this.openCreate();
      }
    });
  }

  openCreate(): void {
    this.editingStaffId.set(null);
    this.isModalOpen.set(true);
  }

  openEdit(staffId: string): void {
    this.editingStaffId.set(staffId);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.editingStaffId.set(null);
    if (this.route.snapshot.queryParamMap.has('crear')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { crear: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  onSaved(result: StaffResponse): void {
    if (this.editingStaffId() === null) {
      // ADR-0023 T1: without services nobody can book with the new professional, so that is the next step.
      this.isModalOpen.set(false);
      void this.router.navigate(['/admin/staff', result.staffProfileId, 'edit'], { queryParams: { tab: 'servicios' } });
      return;
    }

    this.staffMembers.update((list) =>
      list.map((m) => (m.staffProfileId === result.staffProfileId ? result : m)),
    );
    this.closeModal();
  }

  /**
   * SONDA BUG-071: the API has no way to delete a professional (DELETE /admin/staff/{id} does not exist) and no design
   * decision defines it, so the action deactivates or reactivates them through the existing status endpoint. A
   * deactivated professional stops being bookable and keeps their history; nothing is deleted.
   */
  @SingleFlight()
  async toggleStaffStatus(member: StaffListItem): Promise<void> {
    const deactivating = member.isActive;
    const confirmed = await this.confirmModal.confirm({
      title: deactivating ? '¿Desactivar profesional?' : '¿Activar profesional?',
      message: deactivating
        ? `"${member.displayName}" dejará de aparecer para reservar y no podrá iniciar sesión. Su historial se conserva y podrás activarlo de nuevo.`
        : `"${member.displayName}" volverá a aparecer para reservar y podrá iniciar sesión.`,
      confirmLabel: deactivating ? 'Sí, desactivar' : 'Sí, activar',
      danger: deactivating,
      icon: deactivating ? 'trash' : 'check',
    });
    if (!confirmed) return;

    this.togglingStaffId.set(member.staffProfileId);
    this.errorMessage.set(null);

    try {
      const updated = await firstValueFrom(
        this.adminStaffApiService.updateStatus(member.staffProfileId, { isActive: !deactivating }),
      );
      this.staffMembers.update((list) =>
        list.map((m) => (m.staffProfileId === updated.staffProfileId ? { ...m, ...updated } : m)),
      );
    } catch (error) {
      this.errorMessage.set(getApiErrorMessage(error));
    } finally {
      this.togglingStaffId.set(null);
    }
  }

  @SingleFlight()
  async activateProfessional(): Promise<void> {
    const confirmed = await this.confirmModal.confirm({
      title: 'Activar mi perfil profesional',
      message:
        'Se creará tu perfil de profesional y aparecerás como reservable. Podrás configurar tu disponibilidad a continuación.',
    });
    if (!confirmed) return;

    this.isActivating.set(true);
    this.errorMessage.set(null);

    try {
      await firstValueFrom(
        this.adminStaffApiService.activateOwnProfessionalProfile({
          displayName: this.authService.currentUser()?.fullName ?? '',
          defaultAppointmentDurationMinutes: null,
        }),
      );
      const refreshedToken = await this.authService.refreshAccessToken();
      if (!refreshedToken) {
        this.errorMessage.set(
          'Tu perfil profesional fue activado, pero tu sesión expiró. Vuelve a iniciar sesión.',
        );
        return;
      }
      await this.router.navigateByUrl('/staff/availability');
    } catch (error) {
      this.errorMessage.set(getApiErrorMessage(error));
    } finally {
      this.isActivating.set(false);
    }
  }

  private async loadStaff(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      this.staffMembers.set(await firstValueFrom(this.adminStaffApiService.list()));
    } catch (error) {
      this.errorMessage.set(getApiErrorMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}
