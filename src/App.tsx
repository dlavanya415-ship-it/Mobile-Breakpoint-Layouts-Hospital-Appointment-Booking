import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Search,
  Stethoscope,
  Video,
  Building2,
} from 'lucide-react';
import { loadPublicConfig } from './core/config.ts';
import { BookingDomainError } from './core/errors.ts';
import {
  assertNoHtmlAngleBrackets,
  stripControlAndCrlf,
  validateAppointmentPayload,
  type VisitMode,
} from './core/sanitizer.ts';
import { measureSyncExecution } from './core/telemetry.ts';
import {
  buildUpcomingDates,
  DEPARTMENTS,
  getAvailableSlotsForDate,
  HERO_PAVILION_IMAGE,
  SPECIALISTS,
  type DepartmentId,
  type Specialist,
} from './data/specialists.ts';
import { useResponsiveAdapter } from './hooks/useResponsiveAdapter.ts';
import { useBookingStorage, type BookedAppointment } from './hooks/useBookingStorage.ts';
import { SpecialistCard } from './components/SpecialistCard.tsx';
import { DateSwipeCarousel } from './components/DateSwipeCarousel.tsx';
import { BookingSummaryPanel } from './components/BookingSummaryPanel.tsx';
import { VisitsManager } from './components/VisitsManager.tsx';

function generateConfirmationCode(): string {
  const randomBytes = new Uint8Array(3);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randomBytes);
  } else {
    randomBytes[0] = Math.floor(Math.random() * 255);
    randomBytes[1] = Math.floor(Math.random() * 255);
    randomBytes[2] = Math.floor(Math.random() * 255);
  }
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `HV-${hex}`;
}

export default function App() {
  const config = useMemo(() => loadPublicConfig(), []);
  const layout = useResponsiveAdapter(config.minTouchTargetPx);
  const { appointments, bookedSlotKeys, addAppointment, cancelAppointment } = useBookingStorage();

  const upcomingDates = useMemo(
    () => buildUpcomingDates(config.maxAdvanceDays),
    [config.maxAdvanceDays],
  );

  const [heroImageError, setHeroImageError] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedSpecialist, setSelectedSpecialist] = useState<Specialist>(SPECIALISTS[0]);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(upcomingDates[0]?.dateIso ?? '');
  const [selectedSlot, setSelectedSlot] = useState<string>(SPECIALISTS[0].baseSlots[1] ?? '');
  const [visitMode, setVisitMode] = useState<VisitMode>('in-person');

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [insuranceMemberId, setInsuranceMemberId] = useState('');
  const [visitReason, setVisitReason] = useState('');

  const [formError, setFormError] = useState<{ message: string; field?: string } | null>(null);
  const [confirmedVisit, setConfirmedVisit] = useState<BookedAppointment | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<'specialists' | 'schedule' | 'visits'>(
    'specialists',
  );

  const patientFormRef = useRef<HTMLFormElement>(null);

  const filteredSpecialists = useMemo(() => {
    const cleanTerm = searchQuery.trim().toLowerCase();
    return SPECIALISTS.filter((doc) => {
      const deptMatch = departmentFilter === 'all' || doc.department === departmentFilter;
      if (!deptMatch) return false;
      if (!cleanTerm) return true;
      return (
        doc.name.toLowerCase().includes(cleanTerm) ||
        doc.department.toLowerCase().includes(cleanTerm) ||
        doc.subspecialty.toLowerCase().includes(cleanTerm)
      );
    });
  }, [departmentFilter, searchQuery]);

  const dateSlots = useMemo(
    () => getAvailableSlotsForDate(selectedSpecialist, selectedDateIso),
    [selectedSpecialist, selectedDateIso],
  );

  const handleSearchChange = (raw: string) => {
    try {
      assertNoHtmlAngleBrackets(raw, 'search');
      const { sanitized } = stripControlAndCrlf(raw);
      setSearchError(null);
      setSearchQuery(sanitized.slice(0, 60));
    } catch (err) {
      if (err instanceof BookingDomainError) {
        setSearchError(err.message);
      }
    }
  };

  const handleSelectSpecialist = (doc: Specialist) => {
    setSelectedSpecialist(doc);
    if (!doc.supportsTelehealth && visitMode === 'telehealth') {
      setVisitMode('in-person');
    }
    const nextSlots = getAvailableSlotsForDate(doc, selectedDateIso);
    const firstOpen = nextSlots.find(
      (slot) => !bookedSlotKeys.has(`${doc.id}|${selectedDateIso}|${slot}`),
    );
    setSelectedSlot(firstOpen ?? '');
    setFormError(null);
    setConfirmedVisit(null);
  };

  const handleSelectDate = (dateIso: string) => {
    setSelectedDateIso(dateIso);
    const nextSlots = getAvailableSlotsForDate(selectedSpecialist, dateIso);
    const firstOpen = nextSlots.find(
      (slot) => !bookedSlotKeys.has(`${selectedSpecialist.id}|${dateIso}|${slot}`),
    );
    setSelectedSlot(firstOpen ?? '');
    setFormError(null);
    setConfirmedVisit(null);
  };

  const scrollToSection = (
    id: string,
    tab?: 'specialists' | 'schedule' | 'visits',
  ) => {
    if (tab) setActiveMobileTab(tab);
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleBookingSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    try {
      const validSpecialistIds = new Set(SPECIALISTS.map((s) => s.id));
      const { result: validated } = measureSyncExecution('validation.appointment', () =>
        validateAppointmentPayload(
          {
            specialistId: selectedSpecialist.id,
            dateIso: selectedDateIso,
            timeSlot: selectedSlot,
            visitMode,
            patientName,
            patientPhone,
            patientEmail,
            insuranceMemberId,
            visitReason,
          },
          config,
          {
            validSpecialistIds,
            bookedSlotKeys,
            referenceDateIso: upcomingDates[0]?.dateIso,
          },
        ),
      );

      if (validated.visitMode === 'telehealth' && !selectedSpecialist.supportsTelehealth) {
        throw new BookingDomainError(
          'VALIDATION_ERROR',
          `${selectedSpecialist.name} sees patients in-person only.`,
          { field: 'visitMode' },
        );
      }

      const booking: BookedAppointment = {
        confirmationCode: generateConfirmationCode(),
        specialistId: selectedSpecialist.id,
        specialistName: selectedSpecialist.name,
        department: selectedSpecialist.department,
        campusWing: selectedSpecialist.campusWing,
        dateIso: validated.dateIso,
        timeSlot: validated.timeSlot,
        visitMode: validated.visitMode,
        patientName: validated.patientName,
        patientPhone: validated.patientPhone,
        patientEmail: validated.patientEmail,
        insuranceMemberId: validated.insuranceMemberId,
        visitReason: validated.visitReason,
        bookedAtIso: new Date().toISOString(),
      };

      addAppointment(booking);
      setConfirmedVisit(booking);
      setPatientReasonReset();
    } catch (err) {
      if (err instanceof BookingDomainError) {
        setFormError({ message: err.message, field: err.field });
      } else {
        setFormError({
          message: 'Unable to complete booking. Please review your details and try again.',
        });
      }
    }
  };

  function setPatientReasonReset() {
    setVisitReason('');
    const nextOpen = dateSlots.find(
      (slot) =>
        slot !== selectedSlot &&
        !bookedSlotKeys.has(`${selectedSpecialist.id}|${selectedDateIso}|${slot}`),
    );
    setSelectedSlot(nextOpen ?? '');
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Zone-Contract Top Bar: Brand — Nav Links — 1 Primary Action */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 py-2.5 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {config.hospitalName}
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#specialists"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Specialists
            </a>
            <a
              href="#schedule"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Schedule
            </a>
            <a
              href="#preparation"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Preparation
            </a>
            <a
              href="#my-visits"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              My Visits
            </a>
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('schedule', 'schedule')}
            className="adaptive-button inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] whitespace-nowrap shrink-0"
          >
            Book Visit
          </button>
        </div>
      </header>

      <main id="top" className="clinical-shell pt-6 sm:pt-8 lg:pt-10 space-y-10 sm:space-y-12">
        {/* Hero Architectural Split */}
        <section aria-label="Outpatient booking overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p className="text-xs sm:text-sm font-medium text-slate-500">
                {config.clinicCampus} <span aria-hidden="true">·</span> Same-Week Outpatient Care
              </p>

              <h1
                className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-[1.12] max-w-xl"
                style={{ textWrap: 'balance' }}
              >
                Specialist outpatient care, scheduled in minutes.
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Choose a board-certified physician, browse upcoming openings with touch-friendly
                date navigation, and reserve an in-person or encrypted video consultation without
                phone queues.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('specialists', 'specialists')}
                  className="adaptive-button inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#115E59] whitespace-nowrap"
                >
                  Choose a Specialist
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('my-visits', 'visits')}
                  className="adaptive-button inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 whitespace-nowrap tabular-nums"
                >
                  View Scheduled Visits ({appointments.length})
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-56 sm:h-72 lg:h-full lg:min-h-[340px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                {!heroImageError ? (
                  <img
                    src={HERO_PAVILION_IMAGE}
                    alt="Sunlit timber and limestone outpatient reception pavilion at Harborview Clinical"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50 p-6 text-center">
                    <Building2 className="h-10 w-10 text-[#0F766E]" aria-hidden="true" />
                    <p className="mt-3 font-display text-base font-semibold text-slate-800">
                      {config.hospitalName}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{config.clinicCampus}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column Clinical Standards Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-slate-200 py-5 text-sm">
            <div>
              <p className="font-display font-semibold text-slate-900 tabular-nums">
                6 Specialties
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Cardiology to Pediatrics
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-slate-900 tabular-nums">
                {config.maxAdvanceDays}-Day Window
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Direct calendar booking
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-slate-900">
                In-Person & Video
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Flexible visit modes
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-slate-900">
                Zero Prepayment
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Verify insurance at check-in
              </p>
            </div>
          </div>
        </section>

        {/* Step 1: Specialist Directory */}
        <section id="specialists" aria-labelledby="specialists-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h2 id="specialists-heading" className="text-2xl font-bold text-slate-900">
                01. Choose a Specialist
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Select a physician to view available appointment dates and clinic wings.
              </p>
            </div>

            <div className="w-full sm:w-72">
              <label htmlFor="specialist-search" className="sr-only">
                Search specialists or departments
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="specialist-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search doctor or specialty"
                  maxLength={60}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
              {searchError && (
                <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {searchError}
                </p>
              )}
            </div>
          </div>

          {/* Interactive Department Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter specialists by department"
            className="flex flex-wrap gap-2"
          >
            {DEPARTMENTS.map((dept) => {
              const active = departmentFilter === dept;
              return (
                <button
                  key={dept}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDepartmentFilter(dept)}
                  className={`adaptive-button min-h-[48px] rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {dept === 'all' ? 'All Specialties' : dept}
                </button>
              );
            })}
          </div>

          {filteredSpecialists.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-800">
                No clinicians match your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDepartmentFilter('all');
                  setSearchQuery('');
                  setSearchError(null);
                }}
                className="adaptive-button mt-4 inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-800"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="clinical-specialist-grid">
              {filteredSpecialists.map((doc) => {
                const slots = getAvailableSlotsForDate(doc, selectedDateIso);
                const openCount = slots.filter(
                  (slot) => !bookedSlotKeys.has(`${doc.id}|${selectedDateIso}|${slot}`),
                ).length;

                return (
                  <SpecialistCard
                    key={doc.id}
                    specialist={doc}
                    isSelected={doc.id === selectedSpecialist.id}
                    availableCount={openCount}
                    onSelect={handleSelectSpecialist}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2 & 3: Schedule & Patient Intake Workspace */}
        <section id="schedule" aria-labelledby="schedule-heading" className="space-y-5">
          <div>
            <h2 id="schedule-heading" className="text-2xl font-bold text-slate-900">
              02. Date, Time & Patient Details
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Booking with <span className="font-semibold text-slate-900">{selectedSpecialist.name}</span>{' '}
              ({selectedSpecialist.department})
            </p>
          </div>

          <div className="clinical-workspace-grid">
            <div className="space-y-6">
              {/* Visit Mode & Swipe Date Selector Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6">
                <div className="space-y-2.5">
                  <span className="block text-sm font-semibold text-slate-900">
                    Visit Format
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setVisitMode('in-person')}
                      aria-pressed={visitMode === 'in-person'}
                      className={`adaptive-button flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium whitespace-nowrap ${
                        visitMode === 'in-person'
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      In-Person Clinic Visit
                    </button>
                    <button
                      type="button"
                      disabled={!selectedSpecialist.supportsTelehealth}
                      onClick={() => setVisitMode('telehealth')}
                      aria-pressed={visitMode === 'telehealth'}
                      className={`adaptive-button flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                        visitMode === 'telehealth'
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Video className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {selectedSpecialist.supportsTelehealth
                        ? 'Telehealth Video Visit'
                        : 'Telehealth Unavailable'}
                    </button>
                  </div>
                </div>

                <DateSwipeCarousel
                  dates={upcomingDates}
                  selectedDateIso={selectedDateIso}
                  onSelectDate={handleSelectDate}
                  swipeThresholdPx={config.swipeThresholdPx}
                  layout={layout}
                />

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Available Time Slots
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {selectedDateIso}
                    </span>
                  </div>

                  {dateSlots.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                      No clinic openings on this date. Please select another day.
                    </p>
                  ) : (
                    <div className="clinical-slot-grid">
                      {dateSlots.map((slot) => {
                        const isBooked = bookedSlotKeys.has(
                          `${selectedSpecialist.id}|${selectedDateIso}|${slot}`,
                        );
                        const isSelected = selectedSlot === slot && !isBooked;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={isBooked}
                            onClick={() => {
                              setSelectedSlot(slot);
                              setFormError(null);
                            }}
                            aria-pressed={isSelected}
                            className={`adaptive-button min-h-[48px] rounded-xl border px-3 py-2.5 font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                              isBooked
                                ? 'border-slate-100 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                                : isSelected
                                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                  : 'border-slate-200 bg-white text-slate-800'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Patient Intake Form */}
              <form
                ref={patientFormRef}
                id="patient-form"
                onSubmit={handleBookingSubmit}
                noValidate
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
              >
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Patient Information
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600">
                    All fields are validated before reservation. Never enter sensitive passwords.
                  </p>
                </div>

                {confirmedVisit && (
                  <div
                    role="status"
                    className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950"
                  >
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          Appointment Confirmed · Code{' '}
                          <span className="font-mono">{confirmedVisit.confirmationCode}</span>
                        </p>
                        <p className="text-teal-900">
                          {confirmedVisit.specialistName} on {confirmedVisit.dateIso} at{' '}
                          {confirmedVisit.timeSlot} ({confirmedVisit.visitMode}).
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Unable to confirm booking</p>
                        <p className="mt-0.5">{formError.message}</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="patient-name"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Patient Full Name
                    </label>
                    <input
                      id="patient-name"
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Jordan Patel"
                      maxLength={80}
                      className={`w-full min-h-[48px] rounded-xl border bg-white px-3.5 text-sm text-slate-900 ${
                        formError?.field === 'patientName'
                          ? 'border-rose-500'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="patient-phone"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Mobile Phone
                    </label>
                    <input
                      id="patient-phone"
                      type="tel"
                      required
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      placeholder="(415) 555-0192"
                      maxLength={24}
                      className={`w-full min-h-[48px] rounded-xl border bg-white px-3.5 text-sm text-slate-900 ${
                        formError?.field === 'patientPhone'
                          ? 'border-rose-500'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="patient-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email for Confirmation
                    </label>
                    <input
                      id="patient-email"
                      type="email"
                      required
                      value={patientEmail}
                      onChange={(e) => setPatientEmail(e.target.value)}
                      placeholder="jordan.patel@example.com"
                      maxLength={120}
                      className={`w-full min-h-[48px] rounded-xl border bg-white px-3.5 text-sm text-slate-900 ${
                        formError?.field === 'patientEmail'
                          ? 'border-rose-500'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="insurance-id"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Insurance Member ID (Optional)
                    </label>
                    <input
                      id="insurance-id"
                      type="text"
                      value={insuranceMemberId}
                      onChange={(e) => setInsuranceMemberId(e.target.value)}
                      placeholder="HVC-409281"
                      maxLength={40}
                      className={`w-full min-h-[48px] rounded-xl border bg-white px-3.5 text-sm text-slate-900 ${
                        formError?.field === 'insuranceMemberId'
                          ? 'border-rose-500'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="visit-reason"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Reason for Visit
                  </label>
                  <textarea
                    id="visit-reason"
                    required
                    rows={3}
                    value={visitReason}
                    onChange={(e) => setVisitReason(e.target.value)}
                    placeholder="Briefly describe symptoms, referral context, or follow-up questions."
                    maxLength={240}
                    className={`w-full rounded-xl border bg-white p-3.5 text-sm text-slate-900 ${
                      formError?.field === 'visitReason'
                        ? 'border-rose-500'
                        : 'border-slate-300'
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  className="adaptive-button flex w-full min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#115E59]"
                >
                  Confirm Appointment Reservation
                </button>
              </form>
            </div>

            <BookingSummaryPanel
              hospitalName={config.hospitalName}
              clinicCampus={config.clinicCampus}
              specialist={selectedSpecialist}
              selectedDateIso={selectedDateIso}
              selectedSlot={selectedSlot}
              visitMode={visitMode}
              timezone={config.defaultTimezone}
              isSubmitting={false}
              canSubmit={Boolean(selectedSlot)}
              onConfirmScrollToForm={() => {
                patientFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                document.getElementById('patient-name')?.focus();
              }}
            />
          </div>
        </section>

        {/* Preparation Section */}
        <section
          id="preparation"
          aria-labelledby="preparation-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
        >
          <h2 id="preparation-heading" className="text-xl font-semibold text-slate-900">
            Pre-Visit Preparation
          </h2>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
            <div>
              <h3 className="font-semibold text-slate-900">01. Arrive 15 Minutes Early</h3>
              <p className="mt-1.5 text-slate-600 leading-relaxed">
                Bring a photo ID and your active insurance card to the {config.clinicCampus} check-in
                desk.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">02. Recent Lab & Imaging Records</h3>
              <p className="mt-1.5 text-slate-600 leading-relaxed">
                External imaging or blood panels taken within 90 days help specialists tailor your
                first consultation.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">03. Telehealth Readiness</h3>
              <p className="mt-1.5 text-slate-600 leading-relaxed">
                Join 5 minutes prior from a quiet room with camera and microphone access enabled.
              </p>
            </div>
          </div>
        </section>

        {/* Scheduled Visits */}
        <VisitsManager
          appointments={appointments}
          onCancel={cancelAppointment}
          onStartNewBooking={() => scrollToSection('specialists', 'specialists')}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 pb-24 lg:pb-8">
        <div className="mx-auto flex max-w-[1280px] flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
          <p>
            {config.hospitalName} · {config.clinicCampus}
          </p>
          <p>
            Outpatient Scheduling Portal · Emergency? Dial 911 immediately.
          </p>
        </div>
      </footer>

      {/* Mobile & Tablet Thumb-Zone Navigation Bar (< 1024px, <= 15% mobile viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => scrollToSection('specialists', 'specialists')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeMobileTab === 'specialists' ? 'text-[#0F766E]' : 'text-slate-600'
            }`}
          >
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
            <span>Specialists</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('schedule', 'schedule')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeMobileTab === 'schedule' ? 'text-[#0F766E]' : 'text-slate-600'
            }`}
          >
            <Calendar className="h-5 w-5" aria-hidden="true" />
            <span>Schedule</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('my-visits', 'visits')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium tabular-nums ${
              activeMobileTab === 'visits' ? 'text-[#0F766E]' : 'text-slate-600'
            }`}
          >
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            <span>Visits ({appointments.length})</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
