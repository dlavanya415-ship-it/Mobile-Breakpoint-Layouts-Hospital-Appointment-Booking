import { BookingDomainError } from './errors.ts';
import type { PublicAppConfig } from './config.ts';

// Match ASCII C0 control characters, CR/LF, and DEL
const CONTROL_AND_CRLF_REGEX = /[\u0000-\u001F\u007F\r\n]/g;
const HTML_ANGLE_OR_ENTITY_REGEX = /[<>]|&lt;|&gt;|javascript:|data:text\/html/i;
const EMAIL_REGEX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const NAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{1,79}$/;
const INSURANCE_REGEX = /^[A-Za-z0-9\s-]{0,40}$/;

export type VisitMode = 'in-person' | 'telehealth';

export interface AppointmentInput {
  specialistId: string;
  dateIso: string;
  timeSlot: string;
  visitMode: VisitMode;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  insuranceMemberId?: string;
  visitReason: string;
}

export interface SanitizedAppointmentPayload {
  specialistId: string;
  dateIso: string;
  timeSlot: string;
  visitMode: VisitMode;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  insuranceMemberId: string;
  visitReason: string;
}

export function stripControlAndCrlf(value: string): {
  sanitized: string;
  strippedCount: number;
} {
  let strippedCount = 0;
  const cleaned = value.replace(CONTROL_AND_CRLF_REGEX, () => {
    strippedCount += 1;
    return ' ';
  });
  return {
    sanitized: cleaned.replace(/\s+/g, ' ').trim(),
    strippedCount,
  };
}

export function assertNoHtmlAngleBrackets(value: string, field: string): void {
  if (HTML_ANGLE_OR_ENTITY_REGEX.test(value)) {
    throw new BookingDomainError(
      'HTML_INJECTION_DETECTED',
      `Field "${field}" cannot contain HTML angle brackets or script directives.`,
      { field, httpStatus: 400 },
    );
  }
}

export function sanitizeStrictText(
  raw: unknown,
  options: {
    field: string;
    minLength?: number;
    maxLength: number;
    rejectControlChars?: boolean;
  },
): string {
  if (typeof raw !== 'string') {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      `Field "${options.field}" must be a text string.`,
      { field: options.field, httpStatus: 400 },
    );
  }

  assertNoHtmlAngleBrackets(raw, options.field);

  const { sanitized, strippedCount } = stripControlAndCrlf(raw);
  if (options.rejectControlChars && strippedCount > 0) {
    throw new BookingDomainError(
      'CONTROL_CHAR_INJECTION',
      `Field "${options.field}" contains disallowed line breaks or control characters.`,
      { field: options.field, httpStatus: 400 },
    );
  }

  assertNoHtmlAngleBrackets(sanitized, options.field);

  const minLen = options.minLength ?? 0;
  if (sanitized.length < minLen || sanitized.length > options.maxLength) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      `Field "${options.field}" must be between ${minLen} and ${options.maxLength} characters.`,
      {
        field: options.field,
        httpStatus: 400,
        details: { minLength: minLen, maxLength: options.maxLength, actual: sanitized.length },
      },
    );
  }

  return sanitized;
}

export function normalizeAndValidatePhone(raw: unknown): string {
  const clean = sanitizeStrictText(raw, {
    field: 'patientPhone',
    minLength: 7,
    maxLength: 24,
    rejectControlChars: true,
  });
  const digits = clean.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Enter a valid 10 to 15 digit phone number.',
      { field: 'patientPhone', httpStatus: 400 },
    );
  }
  return clean;
}

export function validateAppointmentDate(
  dateIso: unknown,
  maxAdvanceDays: number,
  referenceDateIso?: string,
): string {
  const clean = sanitizeStrictText(dateIso, {
    field: 'dateIso',
    minLength: 10,
    maxLength: 10,
    rejectControlChars: true,
  });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Appointment date must use YYYY-MM-DD format.',
      { field: 'dateIso', httpStatus: 400 },
    );
  }

  const targetMs = Date.parse(`${clean}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Appointment date is not a valid calendar date.',
      { field: 'dateIso', httpStatus: 400 },
    );
  }

  const refIso = referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const refMs = Date.parse(`${refIso}T00:00:00Z`);
  const diffDays = Math.round((targetMs - refMs) / 86_400_000);

  if (diffDays < 0 || diffDays > maxAdvanceDays) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      `Appointments can only be booked from today up to ${maxAdvanceDays} days ahead.`,
      {
        field: 'dateIso',
        httpStatus: 400,
        details: { diffDays, maxAdvanceDays },
      },
    );
  }

  return clean;
}

export function validateAppointmentPayload(
  input: AppointmentInput,
  config: PublicAppConfig,
  options?: {
    validSpecialistIds?: ReadonlySet<string>;
    bookedSlotKeys?: ReadonlySet<string>;
    referenceDateIso?: string;
  },
): SanitizedAppointmentPayload {
  const specialistId = sanitizeStrictText(input.specialistId, {
    field: 'specialistId',
    minLength: 2,
    maxLength: 48,
    rejectControlChars: true,
  });

  if (options?.validSpecialistIds && !options.validSpecialistIds.has(specialistId)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Selected clinician was not found in the active directory.',
      { field: 'specialistId', httpStatus: 404 },
    );
  }

  const dateIso = validateAppointmentDate(
    input.dateIso,
    config.maxAdvanceDays,
    options?.referenceDateIso,
  );

  const timeSlot = sanitizeStrictText(input.timeSlot, {
    field: 'timeSlot',
    minLength: 4,
    maxLength: 16,
    rejectControlChars: true,
  });
  if (!/^(0?[1-9]|1[0-2]):[0-5]\d\s(?:AM|PM)$/.test(timeSlot)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Select a valid appointment time slot.',
      { field: 'timeSlot', httpStatus: 400 },
    );
  }

  if (input.visitMode !== 'in-person' && input.visitMode !== 'telehealth') {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Visit mode must be in-person or telehealth.',
      { field: 'visitMode', httpStatus: 400 },
    );
  }

  const slotKey = `${specialistId}|${dateIso}|${timeSlot}`;
  if (options?.bookedSlotKeys?.has(slotKey)) {
    throw new BookingDomainError(
      'SLOT_UNAVAILABLE',
      'That time slot has already been reserved. Please choose another opening.',
      { field: 'timeSlot', httpStatus: 409 },
    );
  }

  const patientName = sanitizeStrictText(input.patientName, {
    field: 'patientName',
    minLength: 2,
    maxLength: 80,
    rejectControlChars: true,
  });
  if (!NAME_REGEX.test(patientName)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Full name may include letters, spaces, periods, apostrophes, and hyphens only.',
      { field: 'patientName', httpStatus: 400 },
    );
  }

  const patientPhone = normalizeAndValidatePhone(input.patientPhone);

  const patientEmail = sanitizeStrictText(input.patientEmail, {
    field: 'patientEmail',
    minLength: 5,
    maxLength: 120,
    rejectControlChars: true,
  }).toLowerCase();
  if (!EMAIL_REGEX.test(patientEmail)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Enter a valid email address for appointment confirmation.',
      { field: 'patientEmail', httpStatus: 400 },
    );
  }

  const insuranceMemberId = sanitizeStrictText(input.insuranceMemberId ?? '', {
    field: 'insuranceMemberId',
    minLength: 0,
    maxLength: 40,
    rejectControlChars: true,
  });
  if (!INSURANCE_REGEX.test(insuranceMemberId)) {
    throw new BookingDomainError(
      'VALIDATION_ERROR',
      'Insurance ID may only contain letters, numbers, spaces, and hyphens.',
      { field: 'insuranceMemberId', httpStatus: 400 },
    );
  }

  // Visit reason strips any accidental control/CRLF chars while rejecting HTML tags
  const visitReason = sanitizeStrictText(input.visitReason, {
    field: 'visitReason',
    minLength: 3,
    maxLength: 240,
    rejectControlChars: false,
  });

  return {
    specialistId,
    dateIso,
    timeSlot,
    visitMode: input.visitMode,
    patientName,
    patientPhone,
    patientEmail,
    insuranceMemberId,
    visitReason,
  };
}
