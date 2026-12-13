import { useCallback, useMemo, useState } from 'react';
import type { VisitMode } from '../core/sanitizer.ts';

export interface BookedAppointment {
  confirmationCode: string;
  specialistId: string;
  specialistName: string;
  department: string;
  campusWing: string;
  dateIso: string;
  timeSlot: string;
  visitMode: VisitMode;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  insuranceMemberId: string;
  visitReason: string;
  bookedAtIso: string;
}

const STORAGE_KEY = 'harborview_clinical_appointments_v1';

function isValidStoredAppointment(item: unknown): item is BookedAppointment {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  const requiredStrings = [
    'confirmationCode',
    'specialistId',
    'specialistName',
    'department',
    'campusWing',
    'dateIso',
    'timeSlot',
    'patientName',
    'patientPhone',
    'patientEmail',
    'visitReason',
    'bookedAtIso',
  ];
  for (const key of requiredStrings) {
    if (typeof candidate[key] !== 'string' || candidate[key].includes('<') || candidate[key].includes('>')) {
      return false;
    }
  }
  return candidate.visitMode === 'in-person' || candidate.visitMode === 'telehealth';
}

function readStoredAppointments(): BookedAppointment[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidStoredAppointment).slice(0, 25);
  } catch {
    return [];
  }
}

export function useBookingStorage() {
  const [appointments, setAppointments] = useState<BookedAppointment[]>(readStoredAppointments);

  const persist = useCallback((next: BookedAppointment[]) => {
    setAppointments(next);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors while maintaining in-memory list
      }
    }
  }, []);

  const addAppointment = useCallback(
    (entry: BookedAppointment) => {
      persist([entry, ...appointments]);
    },
    [appointments, persist],
  );

  const cancelAppointment = useCallback(
    (confirmationCode: string) => {
      persist(appointments.filter((item) => item.confirmationCode !== confirmationCode));
    },
    [appointments, persist],
  );

  const bookedSlotKeys = useMemo(() => {
    return new Set(
      appointments.map((a) => `${a.specialistId}|${a.dateIso}|${a.timeSlot}`),
    );
  }, [appointments]);

  return {
    appointments,
    bookedSlotKeys,
    addAppointment,
    cancelAppointment,
  };
}
