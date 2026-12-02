import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { environment } from '../../../../../../environments/environment';
import { AdminStaffAvailabilitySectionComponent } from './admin-staff-availability-section.component';

describe('AdminStaffAvailabilitySectionComponent', () => {
  let fixture: ComponentFixture<AdminStaffAvailabilitySectionComponent>;
  let httpMock: HttpTestingController;
  const staffId = '11111111-1111-1111-1111-111111111111';
  const availabilityBase = `${environment.defaultApiBaseUrl}/admin/staff/${staffId}/availability`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminStaffAvailabilitySectionComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminStaffAvailabilitySectionComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('staffId', staffId);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads the summary and unavailable periods for the given staffId', () => {
    fixture.detectChanges();

    httpMock.expectOne(availabilityBase).flush({
      staffProfileId: staffId,
      defaultAppointmentDurationMinutes: 30,
      rules: [{ id: 'r1', dayOfWeek: 1, startTime: '09:00:00', endTime: '17:00:00', isActive: true }],
      unavailablePeriods: [],
    });
    httpMock.expectOne(`${availabilityBase}/unavailable-periods`).flush([]);

    expect(fixture.componentInstance.summary()?.rules.length).toBe(1);
  });

  it('renders absences with an em dash, like the staff screen (SONDA BUG-029)', async () => {
    const period = {
      id: 'p1',
      startsAtUtc: '2030-11-23T14:00:00Z',
      endsAtUtc: '2030-11-23T15:00:00Z',
      reason: null,
      createdAtUtc: '2030-11-01T00:00:00Z',
    };
    fixture.detectChanges();
    httpMock.expectOne(availabilityBase).flush({
      staffProfileId: staffId,
      defaultAppointmentDurationMinutes: 30,
      rules: [],
      unavailablePeriods: [period],
    });
    httpMock.expectOne(`${availabilityBase}/unavailable-periods`).flush([period]);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.componentInstance.activeTab.set('absences');
    fixture.detectChanges();

    const row = (fixture.nativeElement as HTMLElement).querySelector('.avail-page__table tbody tr')!;
    const cells = Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent!.trim());
    expect(fixture.componentInstance.formatPeriodWindow(period)).toContain(' — ');
    expect(cells).toContain('—');
  });

  it('shows an error when the schedule cannot be loaded', () => {
    fixture.detectChanges();

    httpMock.expectOne(availabilityBase).flush('boom', { status: 500, statusText: 'Error' });
    httpMock.expectOne(`${availabilityBase}/unavailable-periods`).flush([]);

    expect(fixture.componentInstance.pageErrorMessage()).toBeTruthy();
  });

  it('saveRules sends only active days as PUT /rules', async () => {
    fixture.detectChanges();
    httpMock.expectOne(availabilityBase).flush({
      staffProfileId: staffId,
      defaultAppointmentDurationMinutes: 30,
      rules: [],
      unavailablePeriods: [],
    });
    httpMock.expectOne(`${availabilityBase}/unavailable-periods`).flush([]);

    fixture.componentInstance.daysArray.at(1).controls.isActive.setValue(true);
    const savePromise = fixture.componentInstance.saveRules();

    const req = httpMock.expectOne(`${availabilityBase}/rules`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual([
      { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', isActive: true },
    ]);
    req.flush([{ id: 'r1', dayOfWeek: 1, startTime: '09:00:00', endTime: '17:00:00', isActive: true }]);

    await savePromise;
    expect(fixture.componentInstance.rulesSuccessMessage()).toBeTruthy();
  });
});
