import { Injectable, inject } from '@angular/core';

import { ConfirmModalService } from './confirm-modal.service';

/** A page that knows whether something the user changed was not saved. */
export interface HasUnsavedChanges {
  /** Visible name of the place with unsaved changes, or null when there are none. */
  unsavedChangesIn(): string | null;
}

/** ADR-0023 T3: one question, with the app's own modal, before leaving a place with unsaved changes. */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesService {
  private readonly confirmModal = inject(ConfirmModalService);
  private page: HasUnsavedChanges | null = null;

  /** The open page registers itself so signing out (which ends the session before navigating) can ask too. */
  register(page: HasUnsavedChanges): void {
    this.page = page;
  }

  unregister(page: HasUnsavedChanges): void {
    if (this.page === page) {
      this.page = null;
    }
  }

  /** True when it is fine to leave: nothing pending, or the user chose to leave without saving. */
  async confirmLeave(page: HasUnsavedChanges | null = this.page): Promise<boolean> {
    const place = page?.unsavedChangesIn() ?? null;
    if (place === null) {
      return true;
    }

    return this.confirmModal.confirm({
      title: 'Cambios sin guardar',
      message: `Tienes cambios sin guardar en «${place}». ¿Quieres salir sin guardar?`,
      confirmLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir editando',
      icon: 'alert',
    });
  }
}
