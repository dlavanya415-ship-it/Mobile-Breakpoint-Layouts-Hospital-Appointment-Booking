import { loadPublicConfig } from '../src/core/config.ts';
import { resolveBreakpointLayout } from '../src/core/breakpoints.ts';
import { classifyTouchGesture } from '../src/core/gestureClassifier.ts';
import { validateAppointmentPayload } from '../src/core/sanitizer.ts';

const ITERATIONS = 10_000;
const config = loadPublicConfig({});
const validIds = new Set(['dr-elizabeth-reed']);
const booked = new Set(['dr-elizabeth-reed|2026-12-14|08:30 AM']);
const todayIso = new Date().toISOString().slice(0, 10);

function measureBatch(label, fn) {
  const start = performance.now();
  for (let i = 0; i < ITERATIONS; i += 1) {
    fn();
  }
  const totalMs = performance.now() - start;
  const avgUs = (totalMs * 1000) / ITERATIONS;
  return {
    label,
    iterations: ITERATIONS,
    totalMs: Number(totalMs.toFixed(3)),
    avgUs: Number(avgUs.toFixed(3)),
  };
}

const results = [
  measureBatch('resolveBreakpointLayout (mobile/tablet/desktop)', () => {
    resolveBreakpointLayout(390, { pointerMode: 'coarse', hasHover: false });
    resolveBreakpointLayout(768, { pointerMode: 'coarse', hasHover: false });
    resolveBreakpointLayout(1280, { pointerMode: 'fine', hasHover: true });
  }),
  measureBatch('classifyTouchGesture (swipe + vertical scroll)', () => {
    classifyTouchGesture({
      startX: 280,
      startY: 200,
      currentX: 180,
      currentY: 210,
      durationMs: 140,
      viewportWidth: 390,
    });
    classifyTouchGesture({
      startX: 160,
      startY: 320,
      currentX: 172,
      currentY: 205,
      durationMs: 160,
      viewportWidth: 390,
    });
  }),
  measureBatch('validateAppointmentPayload (sanitization + bounds)', () => {
    validateAppointmentPayload(
      {
        specialistId: 'dr-elizabeth-reed',
        dateIso: todayIso,
        timeSlot: '09:15 AM',
        visitMode: 'in-person',
        patientName: 'Jordan Patel',
        patientPhone: '(415) 555-0192',
        patientEmail: 'jordan.patel@example.com',
        insuranceMemberId: 'HVC-409281',
        visitReason: 'Annual cardiac wellness checkup and ECG follow-up.',
      },
      config,
      {
        validSpecialistIds: validIds,
        bookedSlotKeys: booked,
        referenceDateIso: todayIso,
      },
    );
  }),
];

console.log(JSON.stringify({ benchmarkedAt: new Date().toISOString(), results }, null, 2));
