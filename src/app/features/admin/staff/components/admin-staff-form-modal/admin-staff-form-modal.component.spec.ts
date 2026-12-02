import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { environment } from '../../../../../../environments/environment';
import { StaffResponse } from '../../../../../core/models/staff.models';
import { AdminStaffFormModalComponent } from './admin-staff-form-modal.component';

describe('AdminStaffFormModalComponent', () => {
  let fixture: ComponentFixture<AdminStaffFormModalComponent>;
  let httpMock: HttpTestingController;
  const staffId = '11111111-1111-1111-1111-111111111111';

  function baseStaffView(): StaffResponse {
    return {
      staffProfileId: staffId,
      userId: '33333333-3333-3333-3333-333333333333',
      fullName: 'Juan Barbero',
      email: 'juan@example.com',
      phoneNumber: '123456789',
      displayName: 'Juan',
      bio: 'Barbero con 10 anos de experiencia.',
      defaultAppointmentDurationMinutes: 30,
      photoMediaAssetId: '44444444-4444-4444-4444-444444444444',
      photoUrl: 'https://cdn.example.com/photo.jpg',
      tipsQrMediaAssetId: '55555555-5555-5555-5555-555555555555',
      tipsQrUrl: 'https://cdn.example.com/qr.png',
      instagramUrl: null,
      facebookUrl: null,
      tikTokUrl: null,
      youtubeUrl: null,
      xUrl: null,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: null,
    };
  }

  async function createFixture() {
    await TestBed.configureTestingModule({
      imports: [AdminStaffFormModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminStaffFormModalComponent);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    httpMock.verify();
  });

  // ADR-0023 T4: the modal only creates; editing is the page with tabs.
  it('creates the professional and emits it', async () => {
    await createFixture();
    fixture.detectChanges();
    const saved: StaffResponse[] = [];
    fixture.componentInstance.saved.subscribe((staff) => saved.push(staff));

    fixture.componentInstance.staffForm.setValue({
      fullName: ' Juan Barbero ',
      email: 'juan@example.com',
      initialPassword: 'clave-segura-1',
      displayName: 'Juan',
      phoneNumber: '',
      isActive: true,
    });
    const submitPromise = fixture.componentInstance.submit();

    const req = httpMock.expectOne(`${environment.defaultApiBaseUrl}/admin/staff`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.fullName).toBe('Juan Barbero');
    expect(req.request.body.phoneNumber).toBeNull();
    req.flush(baseStaffView());
    await submitPromise;

    expect(saved.map((staff) => staff.staffProfileId)).toEqual([staffId]);
  });

  it('requires the initial password and sends nothing without it', async () => {
    await createFixture();
    fixture.detectChanges();
    fixture.componentInstance.staffForm.patchValue({ fullName: 'Juan Barbero', email: 'juan@example.com', displayName: 'Juan' });

    await fixture.componentInstance.submit();
    fixture.detectChanges();

    httpMock.expectNone(() => true);
    expect(fixture.nativeElement.textContent).toContain('Ingresa una contraseña inicial.');
  });
});
