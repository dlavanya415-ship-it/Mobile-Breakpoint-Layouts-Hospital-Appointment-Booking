import { BookingDomainError } from './errors.ts';

export interface PublicAppConfig {
  hospitalName: string;
  clinicCampus: string;
  defaultTimezone: string;
  maxAdvanceDays: number;
  swipeThresholdPx: number;
  minTouchTargetPx: number;
}

const SECRET_KEY_NAME_REGEX = /^VITE_.*(SECRET|TOKEN|KEY|PASSWORD|PASSCODE|CREDENTIAL|AUTH|PRIVATE)/i;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function sanitizeConfigText(raw: unknown, fallback: string, field: string): string {
  const val = typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
  if (CONTROL_CHAR_REGEX.test(val) || val.includes('<') || val.includes('>')) {
    throw new BookingDomainError(
      'CONFIG_SECURITY_VIOLATION',
      `Configuration value for "${field}" contains unsafe characters.`,
      { field, httpStatus: 500 },
    );
  }
  return val;
}

function parseBoundedInt(
  raw: unknown,
  fallback: number,
  min: number,
  max: number,
  field: string,
): number {
  if (raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  const parsed = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new BookingDomainError(
      'CONFIG_OUT_OF_RANGE',
      `Configuration "${field}" must be an integer between ${min} and ${max}.`,
      { field, httpStatus: 500, details: { min, max, received: raw } },
    );
  }
  return parsed;
}

export function loadPublicConfig(
  envSource?: Record<string, unknown>,
): PublicAppConfig {
  const source: Record<string, unknown> =
    envSource ??
    ((typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, unknown> }).env) ||
      {});

  for (const key of Object.keys(source)) {
    if (SECRET_KEY_NAME_REGEX.test(key)) {
      throw new BookingDomainError(
        'CONFIG_SECURITY_VIOLATION',
        `Disallowed secret-like client environment variable "${key}".`,
        { field: key, httpStatus: 500 },
      );
    }
  }

  return {
    hospitalName: sanitizeConfigText(
      source.VITE_HOSPITAL_NAME,
      'Harborview Clinical',
      'VITE_HOSPITAL_NAME',
    ),
    clinicCampus: sanitizeConfigText(
      source.VITE_CLINIC_CAMPUS,
      'North Outpatient Pavilion',
      'VITE_CLINIC_CAMPUS',
    ),
    defaultTimezone: sanitizeConfigText(
      source.VITE_DEFAULT_TIMEZONE,
      'America/Los_Angeles',
      'VITE_DEFAULT_TIMEZONE',
    ),
    maxAdvanceDays: parseBoundedInt(
      source.VITE_MAX_ADVANCE_DAYS,
      14,
      1,
      90,
      'VITE_MAX_ADVANCE_DAYS',
    ),
    swipeThresholdPx: parseBoundedInt(
      source.VITE_SWIPE_THRESHOLD_PX,
      48,
      24,
      180,
      'VITE_SWIPE_THRESHOLD_PX',
    ),
    minTouchTargetPx: parseBoundedInt(
      source.VITE_MIN_TOUCH_TARGET_PX,
      48,
      48,
      72,
      'VITE_MIN_TOUCH_TARGET_PX',
    ),
  };
}
