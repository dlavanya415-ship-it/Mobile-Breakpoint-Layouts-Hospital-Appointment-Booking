import { CalendarCheck2, Trash2, Video, MapPin } from 'lucide-react';
import type { BookedAppointment } from '../hooks/useBookingStorage.ts';

interface VisitsManagerProps {
  appointments: readonly BookedAppointment[];
  onCancel: (confirmationCode: string) => void;
  onStartNewBooking: () => void;
}

export function VisitsManager({
  appointments,
  onCancel,
  onStartNewBooking,
}: VisitsManagerProps) {
  return (
    <section
      id="my-visits"
      aria-labelledby="my-visits-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 id="my-visits-heading" className="text-xl font-semibold text-slate-900">
            Scheduled Visits
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Confirmed appointments saved in this browser session
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {appointments.length} {appointments.length === 1 ? 'visit' : 'visits'}
        </span>
      </div>

      {appointments.length === 0 ? (
        <div className="py-10 text-center">
          <CalendarCheck2 className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-800">
            No upcoming appointments scheduled yet.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Choose a specialist, swipe or select an available date, and reserve your visit time above.
          </p>
          <button
            type="button"
            onClick={onStartNewBooking}
            className="adaptive-button mt-5 inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 whitespace-nowrap"
          >
            Browse Specialists
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {appointments.map((visit) => (
            <li
              key={visit.confirmationCode}
              className="py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
                  <span className="font-mono font-semibold text-[#0F766E]">
                    {visit.confirmationCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{visit.dateIso}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">{visit.timeSlot}</span>
                </div>

                <p className="text-base font-semibold text-slate-900">
                  {visit.specialistName}{' '}
                  <span className="font-normal text-sm text-slate-500">
                    ({visit.department})
                  </span>
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    {visit.visitMode === 'telehealth' ? (
                      <Video className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                    {visit.visitMode === 'telehealth' ? 'Telehealth Video' : visit.campusWing}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Patient: {visit.patientName}</span>
                </div>

                <p className="text-xs text-slate-500 truncate max-w-xl">
                  Reason: {visit.visitReason}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onCancel(visit.confirmationCode)}
                className="adaptive-button inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-rose-700 hover:border-rose-200 hover:bg-rose-50 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Cancel Visit
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
