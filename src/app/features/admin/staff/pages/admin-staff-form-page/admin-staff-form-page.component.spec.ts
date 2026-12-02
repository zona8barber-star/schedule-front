import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../../environments/environment';
import { routes } from '../../../../../app.routes';
import { AuthService } from '../../../../../core/services/auth.service';
import { ConfirmModalComponent } from '../../../../../shared/components/confirm-modal/confirm-modal.component';

/** ADR-0023 (lote T), through the real routes: redirects, tabs in the URL, one save per tab and the unsaved changes modal. */
describe('AdminStaffFormPageComponent (lote T)', () => {
  const api = environment.defaultApiBaseUrl;
  const id = '11111111-1111-1111-1111-111111111111';
  const editUrl = `/admin/staff/${id}/edit`;
  const availability = `${api}/admin/staff/${id}/availability`;

  let harness: RouterTestingHarness;
  let modal: ComponentFixture<ConfirmModalComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let authenticated: boolean;

  const staff = {
    staffProfileId: id,
    userId: 'u-1',
    fullName: 'Juan Barbero',
    email: 'juan@example.com',
    phoneNumber: null,
    displayName: 'Juan',
    bio: null,
    defaultAppointmentDurationMinutes: 30,
    photoMediaAssetId: null,
    photoUrl: null,
    tipsQrMediaAssetId: null,
    tipsQrUrl: null,
    instagramUrl: null,
    facebookUrl: null,
    tikTokUrl: null,
    youtubeUrl: null,
    xUrl: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: null,
  };
  const category = { id: 'c-1', name: 'Barbería', sortOrder: 1, publicCode: 'c', isActive: true };
  const haircut = {
    id: 'g-cut',
    categoryId: 'c-1',
    categoryName: 'Barbería',
    categoryIsActive: true,
    name: 'Corte',
    sortOrder: 1,
    isActive: true,
  };
  const gets: Record<string, unknown> = {
    [`${api}/admin/staff`]: [staff],
    [`${api}/admin/staff/${id}`]: staff,
    [`${api}/admin/staff/${id}/offerings`]: { staffProfileId: id, defaultAppointmentDurationMinutes: 30, offerings: [] },
    [`${api}/admin/service-categories`]: [category],
    [`${api}/admin/general-services`]: [haircut],
    [availability]: {
      staffProfileId: id,
      defaultAppointmentDurationMinutes: 30,
      rules: [{ id: 'r1', dayOfWeek: 1, startTime: '09:00:00', endTime: '17:00:00', isActive: true }],
      unavailablePeriods: [],
    },
    [`${availability}/unavailable-periods`]: [],
  };

  /** Lets navigations, lazy pages and awaited chains settle, answering the reads of the page. */
  async function settle(): Promise<void> {
    // A lazy page may take longer to load the first time; a navigation waiting for the modal's answer is not waited for.
    const deadline = Date.now() + 3000;
    for (let round = 0; round < 12; round++) {
      if (router.currentNavigation() && !modalText() && Date.now() < deadline) {
        round = 0;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 2));
      for (const request of httpMock.match((candidate) => candidate.method === 'GET' && candidate.url in gets)) {
        request.flush(gets[request.request.url] as object);
      }
      harness.detectChanges();
      modal.detectChanges();
    }
  }

  async function go(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    await settle();
  }

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string) => page().querySelector<T>(selector);
  const tab = (slug: string) => find<HTMLButtonElement>(`[data-testid="staff-tab-${slug}"]`)!;
  const modalText = () => (modal.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ').trim();

  async function click(element: HTMLElement | null): Promise<void> {
    expect(element).not.toBeNull();
    element!.click();
    await settle();
  }

  const keepEditing = () => click((modal.nativeElement as HTMLElement).querySelector('.confirm-modal__btn--cancel'));
  const leave = () => click((modal.nativeElement as HTMLElement).querySelector('.confirm-modal__btn--danger'));

  async function type(selector: string, value: string, event = 'input'): Promise<void> {
    const input = find<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(event, { bubbles: true }));
    await settle();
  }

  async function pickFile(testId: string, file: File): Promise<void> {
    const input = find<HTMLInputElement>(`[data-testid="${testId}"]`)!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  }

  function unloadIsWarned(): boolean {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  beforeEach(async () => {
    authenticated = true;
    vi.stubGlobal('confirm', vi.fn(() => true));
    URL.createObjectURL ??= () => 'blob:preview';
    URL.revokeObjectURL ??= () => undefined;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            ensureInitialized: async () => undefined,
            isAuthenticated: () => authenticated,
            hasRole: (role: string) => role === 'Admin',
            hasAnyRole: () => true,
            currentUser: () => null,
            refreshAccessToken: async () => 'token',
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    modal = TestBed.createComponent(ConfirmModalComponent);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    expect(window.confirm).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    httpMock.verify();
  });

  // ── T1: routes and creation ─────────────────────────────────────────────────

  it('/admin/staff/new opens the list with the creation modal, and closing it cleans the URL', async () => {
    await go('/admin/staff/new');

    expect(router.url).toBe('/admin/staff?crear=1');
    expect(find('app-admin-staff-form-modal')!.textContent).toContain('Nuevo profesional');

    await click(find('.staff-modal__cancel'));
    expect(router.url).toBe('/admin/staff');
    expect(find('app-admin-staff-form-modal')).toBeNull();
  });

  it('creating from the list opens the edition in «Servicios»', async () => {
    await go('/admin/staff');
    await click(find('.staff-list__create-btn'));
    await type('#modal-fullName', 'Juan Barbero');
    await type('#modal-email', 'juan@example.com');
    await type('#modal-initialPassword', 'clave-segura-1');
    await type('#modal-displayName', 'Juan');
    await click(find('.staff-modal__submit'));
    httpMock.expectOne((request) => request.method === 'POST' && request.url === `${api}/admin/staff`).flush(staff);
    await settle();

    expect(router.url).toBe(`${editUrl}?tab=servicios`);
    expect(tab('servicios').getAttribute('aria-selected')).toBe('true');
    expect(find('app-admin-staff-offerings-section')).not.toBeNull();
  });

  it('/admin/staff/:id/availability opens «Horario», and the list links straight to each tab', async () => {
    await go(`/admin/staff/${id}/availability`);
    expect(router.url).toBe(`${editUrl}?tab=horario`);
    expect(find('#day-active-1')).not.toBeNull();

    await go('/admin/staff');
    const links = Array.from(page().querySelectorAll<HTMLAnchorElement>('a.staff-table__action-btn'), (link) => [
      link.textContent!.trim(),
      link.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Editar', `${editUrl}?tab=datos`],
      ['Disponibilidad', `${editUrl}?tab=horario`],
      ['Foto y QR', `${editUrl}?tab=foto`],
    ]);
  });

  // ── T2: tabs ────────────────────────────────────────────────────────────────

  it('shows the four tabs, keeps the active one in the URL and asks nothing without changes', async () => {
    await go(editUrl);
    const tabs = Array.from(page().querySelectorAll('[data-testid^="staff-tab-"]'), (item) => item.textContent!.trim());
    expect(tabs).toEqual(['Datos', 'Foto y QR', 'Servicios', 'Horario']);
    expect(tab('datos').getAttribute('aria-selected')).toBe('true');

    const panels: [string, string][] = [
      ['foto', '[data-testid="save-staff-media"]'],
      ['servicios', '[data-testid="save-offerings"]'],
      ['horario', '[data-testid="save-schedule"]'],
      ['datos', '[data-testid="save-staff-data"]'],
    ];
    for (const [slug, saveButton] of panels) {
      await click(tab(slug));
      expect(modalText()).toBe('');
      expect(router.url).toBe(`${editUrl}?tab=${slug}`);
      expect(tab(slug).getAttribute('aria-selected')).toBe('true');
      expect(page().querySelectorAll('[data-testid^="save-"]').length).toBe(1);
      expect(find(saveButton)).not.toBeNull();
    }
    expect(unloadIsWarned()).toBe(false);
  });

  it('opens «Datos» when the tab of the URL does not exist', async () => {
    await go(`${editUrl}?tab=otra`);
    expect(tab('datos').getAttribute('aria-selected')).toBe('true');
  });

  // ── T3: unsaved changes, and each tab saving on its own ─────────────────────

  it('«Datos»: asks before changing tab; «Seguir editando» keeps the text and «Salir sin guardar» discards it', async () => {
    await go(editUrl);
    await type('#displayName', 'Juancho');
    expect(unloadIsWarned()).toBe(true);

    await click(tab('servicios'));
    expect(modalText()).toContain('Tienes cambios sin guardar en «Datos». ¿Quieres salir sin guardar?');
    expect(modalText()).toContain('Seguir editando');
    expect(modalText()).toContain('Salir sin guardar');

    await keepEditing();
    expect(router.url).toBe(editUrl);
    expect(find<HTMLInputElement>('#displayName')!.value).toBe('Juancho');

    await click(tab('servicios'));
    await leave();
    expect(router.url).toBe(`${editUrl}?tab=servicios`);
    expect(unloadIsWarned()).toBe(false);

    await click(tab('datos'));
    expect(find<HTMLInputElement>('#displayName')!.value).toBe('Juan');
  });

  it('«Datos»: saves only the data and is clean afterwards; undoing a change by hand is clean too', async () => {
    await go(editUrl);
    await type('#displayName', 'Juancho');
    await type('#displayName', 'Juan');
    expect(unloadIsWarned()).toBe(false);

    await type('#displayName', 'Juancho');
    await click(find('[data-testid="save-staff-data"]'));
    const request = httpMock.expectOne((candidate) => candidate.method === 'PUT');
    expect(request.request.url).toBe(`${api}/admin/staff/${id}`);
    expect(request.request.body.displayName).toBe('Juancho');
    expect(unloadIsWarned()).toBe(true); // not saved until the API answers
    request.flush({ ...staff, displayName: 'Juancho' });
    await settle();

    expect(unloadIsWarned()).toBe(false);
    await click(tab('foto'));
    expect(modalText()).toBe('');
    expect(router.url).toBe(`${editUrl}?tab=foto`);
  });

  it('a failed save keeps the tab with unsaved changes', async () => {
    await go(editUrl);
    await type('#displayName', 'Juancho');
    await click(find('[data-testid="save-staff-data"]'));
    httpMock.expectOne((candidate) => candidate.method === 'PUT').flush('boom', { status: 500, statusText: 'Error' });
    await settle();

    expect(unloadIsWarned()).toBe(true);
  });

  it('asks before «Volver al listado» and before any other route', async () => {
    await go(editUrl);
    await type('#displayName', 'Juancho');

    await click(find('.staff-form-page__back'));
    expect(modalText()).toContain('«Datos»');
    await keepEditing();
    expect(router.url).toBe(editUrl);

    void router.navigateByUrl('/terminos');
    await settle();
    expect(modalText()).toContain('«Datos»');
    await keepEditing();
    expect(router.url).toBe(editUrl);

    await click(find('.staff-form-page__back'));
    await leave();
    expect(router.url).toBe('/admin/staff');
  });

  it('does not ask when the session already ended: nothing could be saved', async () => {
    await go(editUrl);
    await type('#displayName', 'Juancho');
    authenticated = false;

    void router.navigateByUrl('/terminos');
    await settle();
    expect(modalText()).toBe('');
    expect(router.url).toBe('/terminos');
  });

  it('«Foto y QR»: a chosen file is not uploaded until saving, and counts as an unsaved change', async () => {
    await go(`${editUrl}?tab=foto`);
    const photo = new File([new Uint8Array([1, 2, 3])], 'foto.jpg', { type: 'image/jpeg' });
    const qr = new File([new Uint8Array([1, 2, 3])], 'qr.pdf', { type: 'application/pdf' });
    await pickFile('photo-input', photo);
    httpMock.expectNone((candidate) => candidate.method === 'POST');

    await click(tab('datos'));
    expect(modalText()).toContain('Tienes cambios sin guardar en «Foto y QR». ¿Quieres salir sin guardar?');
    await keepEditing();
    expect(page().textContent).toContain('foto.jpg');

    await pickFile('qr-input', qr);
    await click(find('[data-testid="save-staff-media"]'));
    const withPhoto = { ...staff, photoMediaAssetId: 'm-1', photoUrl: 'https://cdn.example.com/photo.jpg' };
    httpMock.expectOne(`${api}/admin/staff/${id}/photo`).flush(withPhoto);
    await settle();
    expect(unloadIsWarned()).toBe(true); // the QR is still pending
    httpMock.expectOne(`${api}/admin/staff/${id}/tips-qr`).flush({ ...withPhoto, tipsQrMediaAssetId: 'm-2', tipsQrUrl: 'https://cdn.example.com/qr.pdf' });
    await settle();
    expect(unloadIsWarned()).toBe(false);

    // The data tab sends back the ids just uploaded: saving it never wipes the photo or the QR.
    await click(tab('datos'));
    await click(find('[data-testid="save-staff-data"]'));
    const request = httpMock.expectOne((candidate) => candidate.method === 'PUT');
    expect([request.request.body.photoMediaAssetId, request.request.body.tipsQrMediaAssetId]).toEqual(['m-1', 'm-2']);
    request.flush(staff);
    await settle();
  });

  it('«Foto y QR»: leaving while the photo uploads does not go on with the QR, nor lets the data overwrite the photo', async () => {
    await go(`${editUrl}?tab=foto`);
    await pickFile('photo-input', new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' }));
    await pickFile('qr-input', new File([new Uint8Array([1])], 'qr.png', { type: 'image/png' }));
    await click(find('[data-testid="save-staff-media"]'));
    const upload = httpMock.expectOne(`${api}/admin/staff/${id}/photo`);

    await click(tab('datos'));
    await leave();
    expect(find<HTMLButtonElement>('[data-testid="save-staff-data"]')!.disabled).toBe(true);

    upload.flush({ ...staff, photoMediaAssetId: 'm-1', photoUrl: 'https://cdn.example.com/photo.jpg' });
    await settle();
    httpMock.expectNone(`${api}/admin/staff/${id}/tips-qr`);

    await click(find('[data-testid="save-staff-data"]'));
    const request = httpMock.expectOne((candidate) => candidate.method === 'PUT');
    expect(request.request.body.photoMediaAssetId).toBe('m-1');
    request.flush(staff);
    await settle();
  });

  it('«Servicios»: marking a service or changing its minutes counts; unmarking it again does not; saving cleans', async () => {
    await go(`${editUrl}?tab=servicios`);
    const check = () => find<HTMLInputElement>('[data-service-id="g-cut"]');
    await click(check());
    expect(unloadIsWarned()).toBe(true);
    await click(check());
    expect(unloadIsWarned()).toBe(false);

    await click(check());
    await click(tab('horario'));
    expect(modalText()).toContain('«Servicios»');
    await keepEditing();
    expect(check()!.checked).toBe(true);

    const offering = {
      generalServiceId: 'g-cut',
      generalServiceName: 'Corte',
      categoryId: 'c-1',
      categoryName: 'Barbería',
      durationMinutes: 30,
      isActive: true,
      generalServiceIsActive: true,
      categoryIsActive: true,
    };
    await click(find('[data-testid="save-offerings"]'));
    httpMock
      .expectOne((candidate) => candidate.method === 'PUT' && candidate.url.endsWith('/offerings'))
      .flush({ staffProfileId: id, defaultAppointmentDurationMinutes: 30, offerings: [offering] });
    await settle();
    expect(unloadIsWarned()).toBe(false);

    await type('[data-duration-for="g-cut"]', '45');
    expect(unloadIsWarned()).toBe(true);
  });

  it('«Horario»: a changed day counts and saving cleans it', async () => {
    await go(`${editUrl}?tab=horario`);
    expect(unloadIsWarned()).toBe(false);
    await type('#start-1-0', '10:00');
    expect(unloadIsWarned()).toBe(true);
    await type('#start-1-0', '09:00');
    expect(unloadIsWarned()).toBe(false);

    await type('#start-1-0', '10:00');
    await click(tab('datos'));
    expect(modalText()).toContain('«Horario»');
    await keepEditing();
    expect(find<HTMLInputElement>('#start-1-0')!.value).toBe('10:00');

    await click(find('[data-testid="save-schedule"]'));
    httpMock
      .expectOne((candidate) => candidate.method === 'PUT' && candidate.url === `${availability}/rules`)
      .flush([{ id: 'r1', dayOfWeek: 1, startTime: '10:00:00', endTime: '17:00:00', isActive: true }]);
    await settle();
    expect(unloadIsWarned()).toBe(false);
  });

  it('«Horario»: an absence saved in its own modal does not leave the tab with changes', async () => {
    await go(`${editUrl}?tab=horario`);
    await click(find('[data-testid="schedule-absences"]'));
    await click(find('[data-testid="new-absence"]'));
    await type('#modal-startValue', '2099-01-10T09:00');
    await type('#modal-endValue', '2099-01-10T10:00');
    await click(find('.modal__actions [type="submit"]'));
    httpMock.expectOne((candidate) => candidate.method === 'POST').flush({});
    await settle();

    expect(find('.modal')).toBeNull();
    expect(unloadIsWarned()).toBe(false);
  });

  it('removes the stored photo after confirming, without leaving changes', async () => {
    gets[`${api}/admin/staff/${id}`] = { ...staff, photoMediaAssetId: 'm-1', photoUrl: 'https://cdn.example.com/photo.jpg' };
    try {
      await go(`${editUrl}?tab=foto`);
    } finally {
      gets[`${api}/admin/staff/${id}`] = staff;
    }
    await click(find('[data-testid="photo-remove"]'));
    expect(modalText()).toContain('¿Eliminar foto de perfil?');
    await leave();
    httpMock.expectOne((candidate) => candidate.method === 'DELETE' && candidate.url === `${api}/admin/staff/${id}/photo`).flush(staff);
    await settle();

    expect(find('[data-testid="photo-remove"]')).toBeNull();
    expect(unloadIsWarned()).toBe(false);
  });

  it('refuses a file over 10 MB, and «Quitar selección» leaves the tab clean', async () => {
    await go(`${editUrl}?tab=foto`);
    const big = new File(['x'], 'grande.jpg', { type: 'image/jpeg' });
    Object.defineProperty(big, 'size', { value: 10_485_761 });
    await pickFile('photo-input', big);
    expect(page().textContent).toContain('El archivo no puede superar 10 MB');
    expect(unloadIsWarned()).toBe(false);

    await pickFile('photo-input', new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    expect(unloadIsWarned()).toBe(true);
    await click(find('[data-testid="photo-clear"]'));
    expect(unloadIsWarned()).toBe(false);
  });

  it('says the professional does not exist, without tabs', async () => {
    await go('/admin/staff/no-es-guid/edit?tab=horario');
    expect(find('[data-testid="not-found-state"]')).not.toBeNull();
    expect(page().querySelectorAll('[role="tab"]').length).toBe(0);
  });
});
