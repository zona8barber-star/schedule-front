import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { HasUnsavedChanges, UnsavedChangesService } from '../services/unsaved-changes.service';

/**
 * ADR-0023 T3. With `runGuardsAndResolvers: 'paramsOrQueryParamsChange'` it also covers changing `?tab=` in the same
 * page. Without a session there is nothing to ask: the changes could not be saved anyway.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (page) =>
  !inject(AuthService).isAuthenticated() || inject(UnsavedChangesService).confirmLeave(page);
