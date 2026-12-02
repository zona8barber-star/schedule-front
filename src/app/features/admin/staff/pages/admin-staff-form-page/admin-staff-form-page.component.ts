import { Component, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AdminStaffApiService } from '../../../../../core/services/admin-staff-api.service';
import { HasUnsavedChanges, UnsavedChangesService } from '../../../../../core/services/unsaved-changes.service';
import { getApiErrorMessage } from '../../../../../core/utils/api-error.utils';
import { readOptionParam } from '../../../../../core/utils/list-query.utils';
import { isGuid, isNotFoundError } from '../../../../../core/utils/route-id.utils';
import { ApiFeedbackComponent } from '../../../../../shared/components/api-feedback/api-feedback.component';
import { NotFoundStateComponent } from '../../../../../shared/components/not-found-state/not-found-state.component';
import { AdminStaffAvailabilitySectionComponent } from '../../components/admin-staff-availability-section/admin-staff-availability-section.component';
import { AdminStaffDataTabComponent } from '../../components/admin-staff-data-tab/admin-staff-data-tab.component';
import { AdminStaffMediaTabComponent } from '../../components/admin-staff-media-tab/admin-staff-media-tab.component';
import { AdminStaffOfferingsSectionComponent } from '../../components/admin-staff-offerings-section/admin-staff-offerings-section.component';
import { StaffEditStore } from '../../staff-edit.store';

const TABS = [
  { slug: 'datos', label: 'Datos' },
  { slug: 'foto', label: 'Foto y QR' },
  { slug: 'servicios', label: 'Servicios' },
  { slug: 'horario', label: 'Horario' },
] as const;

type TabSlug = (typeof TABS)[number]['slug'];

/**
 * Edition of a professional (ADR-0023): tabs kept in `?tab=`, each one with its own save button. Only the active tab
 * exists, so leaving it without saving discards its changes; unsavedChangesGuard asks first.
 */
@Component({
  selector: 'app-admin-staff-form-page',
  imports: [
    ApiFeedbackComponent,
    AdminStaffAvailabilitySectionComponent,
    AdminStaffDataTabComponent,
    AdminStaffMediaTabComponent,
    AdminStaffOfferingsSectionComponent,
    NotFoundStateComponent,
    RouterLink,
  ],
  providers: [StaffEditStore],
  templateUrl: './admin-staff-form-page.component.html',
  styleUrl: './admin-staff-form-page.component.scss',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class AdminStaffFormPageComponent implements HasUnsavedChanges, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly adminStaffApiService = inject(AdminStaffApiService);
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly store = inject(StaffEditStore);
  private readonly queryParams = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  private readonly dataTab = viewChild(AdminStaffDataTabComponent);
  private readonly mediaTab = viewChild(AdminStaffMediaTabComponent);
  private readonly offeringsTab = viewChild(AdminStaffOfferingsSectionComponent);
  private readonly scheduleTab = viewChild(AdminStaffAvailabilitySectionComponent);

  readonly tabs = TABS;
  readonly staffId = this.route.snapshot.paramMap.get('staffId') ?? '';
  readonly staff = this.store.staff.asReadonly();
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** SONDA BUG-044: the professional of the link does not exist. */
  readonly notFound = signal(false);
  readonly activeTab = computed<TabSlug>(
    () => readOptionParam(this.queryParams(), 'tab', TABS.map((tab) => tab.slug)) || 'datos',
  );

  constructor() {
    this.unsavedChanges.register(this);
    void this.loadStaff();
  }

  ngOnDestroy(): void {
    this.unsavedChanges.unregister(this);
  }

  selectTab(tab: TabSlug): void {
    if (tab === this.activeTab()) return;
    // Replaced, not pushed: «Atrás» goes back to the list instead of through every tab visited.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  unsavedChangesIn(): string | null {
    const open = this.dataTab() ?? this.mediaTab() ?? this.offeringsTab() ?? this.scheduleTab();
    return open?.hasUnsavedChanges() ? TABS.find((tab) => tab.slug === this.activeTab())!.label : null;
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.unsavedChangesIn() !== null) {
      event.preventDefault();
    }
  }

  private async loadStaff(): Promise<void> {
    // SONDA BUG-044: an id that is not a GUID cannot exist; no request is sent.
    if (!isGuid(this.staffId)) {
      this.notFound.set(true);
      this.isLoading.set(false);
      return;
    }

    try {
      this.store.staff.set(await firstValueFrom(this.adminStaffApiService.getById(this.staffId)));
    } catch (error) {
      if (isNotFoundError(error)) {
        this.notFound.set(true);
      } else {
        this.errorMessage.set(getApiErrorMessage(error));
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
