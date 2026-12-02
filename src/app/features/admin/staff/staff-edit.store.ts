import { Injectable, signal } from '@angular/core';

import { StaffResponse } from '../../../core/models/staff.models';

/**
 * The professional being edited, shared by the tabs of the page that provides it (ADR-0023). Saving the data sends
 * back the photo and QR ids, so it must always see the last ones and never run while a file is being saved: a tab
 * can be left with its request still running.
 */
@Injectable()
export class StaffEditStore {
  readonly staff = signal<StaffResponse | null>(null);
  /** «Datos» or «Foto y QR» has a request in progress. */
  readonly saving = signal(false);
}
