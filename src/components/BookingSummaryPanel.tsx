import { Calendar, Clock, MapPin, ShieldCheck, Video } from 'lucide-react';
import type { Specialist } from '../data/specialists.ts';
import type { VisitMode } from '../core/sanitizer.ts';

interface BookingSummaryPanelProps {
  hospitalName: string;
  clinicCampus: string;
  specialist: Specialist;
  selectedDateIso: string;
  selectedSlot: string;
  visitMode: VisitMode;
  timezone: string;
  isSubmitting: boolean;
  canSubmit: boolean;
  onConfirmScrollToForm?: () => void;
}

function formatReadableDate(dateIso: string): string {
  const parsed = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function BookingSummaryPanel({
  hospitalName,
  clinicCampus,
  specialist,
  selectedDateIso,
  selectedSlot,
  visitMode,
  timezone,
  isSubmitting,
  canSubmit,
  onConfirmScrollToForm,
}: BookingSummaryPanelProps) {
  return (
    <aside
      aria-label="Appointment summary"
      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:sticky lg:top-24"
    >
      <div className="border-b border-slate-100 pb-4">
        <p className="text-xs font-medium text-[#0F766E]">
          {hospitalName} · {clinicCampus}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-slate-900">
          Appointment Summary
        </h2>
      </div>

      <dl className="mt-4 space-y-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Clinician</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {specialist.name} · {specialist.credentials}
          </dd>
          <dd className="text-xs text-slate-600 mt-0.5">
            {specialist.department} · {specialist.subspecialty}
          </dd>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Date
            </dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">
              {formatReadableDate(selectedDateIso)}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Time
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-slate-900 tabular-nums">
              {selectedSlot || 'Choose a time'}
            </dd>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              {visitMode === 'telehealth' ? (
                <Video className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
              ) : (
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              {visitMode === 'telehealth' ? 'Encrypted Telehealth Video' : specialist.campusWing}
            </span>
            <span className="font-mono text-slate-500">{timezone.split('/')[1]?.replace('_', ' ') ?? timezone}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
            <span>No prepayment charged until check-in</span>
          </div>
        </div>
      </dl>

      {onConfirmScrollToForm && (
        <button
          type="button"
          onClick={onConfirmScrollToForm}
          disabled={!canSubmit || isSubmitting}
          className="adaptive-button mt-5 hidden lg:flex w-full min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#115E59] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
        >
          {selectedSlot ? 'Continue to Patient Details' : 'Select a Time Slot First'}
        </button>
      )}
    </aside>
  );
}
