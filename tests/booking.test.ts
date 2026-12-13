import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveBreakpointLayout,
  validateViewportWidth,
} from '../src/core/breakpoints.ts';
import {
  classifyTouchGesture,
  validateSwipeThresholds,
} from '../src/core/gestureClassifier.ts';
import {
  assertNoHtmlAngleBrackets,
  stripControlAndCrlf,
  validateAppointmentPayload,
} from '../src/core/sanitizer.ts';
import { loadPublicConfig } from '../src/core/config.ts';
import { BookingDomainError } from '../src/core/errors.ts';
import {
  clearTimingHistory,
  getTimingHistory,
  measureSyncExecution,
} from '../src/core/telemetry.ts';

const BASE_CONFIG = loadPublicConfig({});
const VALID_SPECIALISTS = new Set(['dr-elizabeth-reed', 'dr-kenji-tanaka']);
const REF_DATE = '2026-12-12';

describe('Mobile-first breakpoint tiers and pointer adaptations', () => {
  it('resolves mobile base (<640px), tablet (640px), and desktop (1024px) layouts', () => {
    const mobile = resolveBreakpointLayout(375, { pointerMode: 'coarse', hasHover: false });
    assert.equal(mobile.tier, 'mobile');
    assert.equal(mobile.specialistColumns, 1);
    assert.equal(mobile.slotColumns, 2);
    assert.equal(mobile.useBottomActionBar, true);
    assert.equal(mobile.useStickyDesktopSummary, false);
    assert.equal(mobile.interactionStyle, 'touch-first');
    assert.equal(mobile.touchActionCss, 'pan-y manipulation');
    assert.ok(mobile.minTouchTargetPx >= 48);

    const tablet = resolveBreakpointLayout(640, { pointerMode: 'coarse', hasHover: false });
    assert.equal(tablet.tier, 'tablet');
    assert.equal(tablet.specialistColumns, 2);
    assert.equal(tablet.slotColumns, 3);
    assert.equal(tablet.useBottomActionBar, true);

    const desktop = resolveBreakpointLayout(1024, { pointerMode: 'fine', hasHover: true });
    assert.equal(desktop.tier, 'desktop');
    assert.equal(desktop.specialistColumns, 2);
    assert.equal(desktop.slotColumns, 4);
    assert.equal(desktop.useStickyDesktopSummary, true);
    assert.equal(desktop.useBottomActionBar, false);
    assert.equal(desktop.interactionStyle, 'pointer-hover');
  });

  it('rejects out-of-range or non-finite viewport widths and undersized touch targets', () => {
    for (const invalid of [0, -120, 239, 4097, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => validateViewportWidth(invalid),
        (err: unknown) =>
          err instanceof BookingDomainError && err.code === 'INVALID_VIEWPORT_BOUNDS',
      );
    }

    assert.throws(
      () => resolveBreakpointLayout(390, { minTouchTargetPx: 32 }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'INVALID_VIEWPORT_BOUNDS',
    );
  });
});

describe('Touch swipe classification and vertical scroll preservation', () => {
  it('classifies clear horizontal swipes next/prev while preserving vertical scroll', () => {
    const swipeNext = classifyTouchGesture({
      startX: 300,
      startY: 220,
      currentX: 210,
      currentY: 230,
      durationMs: 180,
      viewportWidth: 390,
    });
    assert.equal(swipeNext.classification, 'horizontal-swipe-next');
    assert.equal(swipeNext.preservesVerticalScroll, false);

    const swipePrev = classifyTouchGesture({
      startX: 120,
      startY: 220,
      currentX: 220,
      currentY: 228,
      durationMs: 165,
      viewportWidth: 390,
    });
    assert.equal(swipePrev.classification, 'horizontal-swipe-prev');

    const verticalScroll = classifyTouchGesture({
      startX: 180,
      startY: 400,
      currentX: 194,
      currentY: 280,
      durationMs: 140,
      viewportWidth: 390,
    });
    assert.equal(verticalScroll.classification, 'vertical-scroll');
    assert.equal(verticalScroll.preservesVerticalScroll, true);

    // Diagonal ambiguous drag yields conservatively to vertical scrolling
    const diagonal = classifyTouchGesture({
      startX: 100,
      startY: 100,
      currentX: 155,
      currentY: 150,
      durationMs: 200,
      viewportWidth: 390,
    });
    assert.equal(diagonal.classification, 'vertical-scroll');
    assert.equal(diagonal.preservesVerticalScroll, true);

    const tap = classifyTouchGesture({
      startX: 100,
      startY: 100,
      currentX: 104,
      currentY: 102,
      durationMs: 85,
      viewportWidth: 390,
    });
    assert.equal(tap.classification, 'tap');
  });

  it('rejects invalid swipe thresholds and out-of-bounds gesture coordinates', () => {
    assert.throws(
      () =>
        validateSwipeThresholds({
          minDistancePx: 8,
          maxVerticalRatio: 0.75,
          tapMaxDistancePx: 10,
        }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'INVALID_GESTURE_THRESHOLDS',
    );

    assert.throws(
      () =>
        validateSwipeThresholds({
          minDistancePx: 48,
          maxVerticalRatio: 2.5,
          tapMaxDistancePx: 10,
        }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'INVALID_GESTURE_THRESHOLDS',
    );

    assert.throws(
      () =>
        classifyTouchGesture({
          startX: Number.NaN,
          startY: 100,
          currentX: 180,
          currentY: 100,
          durationMs: 150,
          viewportWidth: 390,
        }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'INVALID_GESTURE_BOUNDS',
    );

    assert.throws(
      () =>
        classifyTouchGesture({
          startX: 100,
          startY: 100,
          currentX: 180,
          currentY: 100,
          durationMs: -5,
          viewportWidth: 390,
        }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'INVALID_GESTURE_BOUNDS',
    );
  });
});

describe('Input sanitization, CRLF stripping, and injection protection', () => {
  it('accepts valid booking input and strips control/CRLF chars from clinical notes', () => {
    const stripped = stripControlAndCrlf('Chest tightness\r\nFollow-up\x00 check');
    assert.equal(stripped.sanitized, 'Chest tightness Follow-up check');
    assert.equal(stripped.strippedCount, 3);

    const result = validateAppointmentPayload(
      {
        specialistId: 'dr-elizabeth-reed',
        dateIso: '2026-12-15',
        timeSlot: '09:15 AM',
        visitMode: 'in-person',
        patientName: '  Jordan Patel  ',
        patientPhone: '(415) 555-0192',
        patientEmail: 'Jordan.Patel@Example.COM',
        insuranceMemberId: 'HVC-409281',
        visitReason: 'Annual cardiac checkup\r\nwith ECG review',
      },
      BASE_CONFIG,
      {
        validSpecialistIds: VALID_SPECIALISTS,
        bookedSlotKeys: new Set(),
        referenceDateIso: REF_DATE,
      },
    );

    assert.equal(result.patientName, 'Jordan Patel');
    assert.equal(result.patientEmail, 'jordan.patel@example.com');
    assert.equal(result.visitReason, 'Annual cardiac checkup with ECG review');
  });

  it('rejects HTML angle brackets, CRLF header injection, and conflicting or past slots', () => {
    assert.throws(
      () => assertNoHtmlAngleBrackets('<script>alert(1)</script>', 'visitReason'),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'HTML_INJECTION_DETECTED',
    );

    assert.throws(
      () =>
        validateAppointmentPayload(
          {
            specialistId: 'dr-elizabeth-reed',
            dateIso: '2026-12-15',
            timeSlot: '09:15 AM',
            visitMode: 'telehealth',
            patientName: 'Jordan <img src=x>',
            patientPhone: '4155550192',
            patientEmail: 'jordan@example.com',
            visitReason: 'Follow-up consultation',
          },
          BASE_CONFIG,
          { validSpecialistIds: VALID_SPECIALISTS, referenceDateIso: REF_DATE },
        ),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'HTML_INJECTION_DETECTED',
    );

    assert.throws(
      () =>
        validateAppointmentPayload(
          {
            specialistId: 'dr-elizabeth-reed',
            dateIso: '2026-12-15',
            timeSlot: '09:15 AM',
            visitMode: 'in-person',
            patientName: 'Jordan Patel',
            patientPhone: '4155550192',
            patientEmail: 'jordan@example.com\r\nBcc: attacker@evil.test',
            visitReason: 'Routine checkup',
          },
          BASE_CONFIG,
          { validSpecialistIds: VALID_SPECIALISTS, referenceDateIso: REF_DATE },
        ),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'CONTROL_CHAR_INJECTION',
    );

    assert.throws(
      () =>
        validateAppointmentPayload(
          {
            specialistId: 'dr-elizabeth-reed',
            dateIso: '2026-12-15',
            timeSlot: '09:15 AM',
            visitMode: 'in-person',
            patientName: 'Jordan Patel',
            patientPhone: '4155550192',
            patientEmail: 'jordan@example.com',
            visitReason: 'Routine checkup',
          },
          BASE_CONFIG,
          {
            validSpecialistIds: VALID_SPECIALISTS,
            bookedSlotKeys: new Set(['dr-elizabeth-reed|2026-12-15|09:15 AM']),
            referenceDateIso: REF_DATE,
          },
        ),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'SLOT_UNAVAILABLE',
    );

    assert.throws(
      () =>
        validateAppointmentPayload(
          {
            specialistId: 'dr-elizabeth-reed',
            dateIso: '2026-12-01',
            timeSlot: '09:15 AM',
            visitMode: 'in-person',
            patientName: 'Jordan Patel',
            patientPhone: '4155550192',
            patientEmail: 'jordan@example.com',
            visitReason: 'Routine checkup',
          },
          BASE_CONFIG,
          { validSpecialistIds: VALID_SPECIALISTS, referenceDateIso: REF_DATE },
        ),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'VALIDATION_ERROR',
    );
  });
});

describe('Externalized config security and timing telemetry', () => {
  it('blocks secret-like VITE_* keys and out-of-range settings', () => {
    assert.throws(
      () => loadPublicConfig({ VITE_AUTH_SECRET: 'supersecret' }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'CONFIG_SECURITY_VIOLATION',
    );

    assert.throws(
      () => loadPublicConfig({ VITE_SWIPE_THRESHOLD_PX: '8' }),
      (err: unknown) =>
        err instanceof BookingDomainError && err.code === 'CONFIG_OUT_OF_RANGE',
    );

    const custom = loadPublicConfig({
      VITE_HOSPITAL_NAME: 'Harborview East',
      VITE_MAX_ADVANCE_DAYS: '21',
      VITE_SWIPE_THRESHOLD_PX: '56',
    });
    assert.equal(custom.hospitalName, 'Harborview East');
    assert.equal(custom.maxAdvanceDays, 21);
    assert.equal(custom.swipeThresholdPx, 56);
  });

  it('records execution timing durations accurately', () => {
    clearTimingHistory();
    const measured = measureSyncExecution('test.breakpoint', () =>
      resolveBreakpointLayout(390),
    );
    assert.equal(measured.result.tier, 'mobile');
    assert.ok(Number.isFinite(measured.durationMs) && measured.durationMs >= 0);

    const history = getTimingHistory();
    assert.equal(history.length, 1);
    assert.equal(history[0]?.operation, 'test.breakpoint');
  });
});
