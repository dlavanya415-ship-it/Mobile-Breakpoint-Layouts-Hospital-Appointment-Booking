export type BookingErrorCode =
  | 'INVALID_VIEWPORT_BOUNDS'
  | 'INVALID_GESTURE_BOUNDS'
  | 'INVALID_GESTURE_THRESHOLDS'
  | 'HTML_INJECTION_DETECTED'
  | 'CONTROL_CHAR_INJECTION'
  | 'VALIDATION_ERROR'
  | 'SLOT_UNAVAILABLE'
  | 'CONFIG_SECURITY_VIOLATION'
  | 'CONFIG_OUT_OF_RANGE';

export class BookingDomainError extends Error {
  public readonly code: BookingErrorCode;
  public readonly field?: string;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: BookingErrorCode,
    message: string,
    options?: {
      field?: string;
      httpStatus?: number;
      details?: Record<string, unknown>;
    },
  ) {
    super(message);
    this.name = 'BookingDomainError';
    this.code = code;
    this.field = options?.field;
    this.httpStatus = options?.httpStatus ?? 400;
    this.details = options?.details;
  }
}
