import { BookingDomainError } from './errors.ts';
import { validateViewportWidth } from './breakpoints.ts';

export type GestureClassification =
  | 'idle'
  | 'tap'
  | 'vertical-scroll'
  | 'horizontal-swipe-next'
  | 'horizontal-swipe-prev';

export interface TouchGestureSample {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  durationMs: number;
  viewportWidth: number;
}

export interface SwipeThresholds {
  minDistancePx: number;
  maxVerticalRatio: number;
  tapMaxDistancePx: number;
}

export const DEFAULT_SWIPE_THRESHOLDS: SwipeThresholds = {
  minDistancePx: 48,
  maxVerticalRatio: 0.75,
  tapMaxDistancePx: 10,
};

export function validateSwipeThresholds(thresholds: SwipeThresholds): SwipeThresholds {
  const { minDistancePx, maxVerticalRatio, tapMaxDistancePx } = thresholds;
  if (
    !Number.isFinite(minDistancePx) ||
    minDistancePx < 16 ||
    minDistancePx > 240 ||
    !Number.isFinite(maxVerticalRatio) ||
    maxVerticalRatio <= 0 ||
    maxVerticalRatio > 1.2 ||
    !Number.isFinite(tapMaxDistancePx) ||
    tapMaxDistancePx < 1 ||
    tapMaxDistancePx >= minDistancePx
  ) {
    throw new BookingDomainError(
      'INVALID_GESTURE_THRESHOLDS',
      'Swipe threshold parameters are outside safe ergonomic bounds.',
      { field: 'thresholds', httpStatus: 400, details: { ...thresholds } },
    );
  }
  return thresholds;
}

export function validateGestureSample(sample: TouchGestureSample): TouchGestureSample {
  const { startX, startY, currentX, currentY, durationMs, viewportWidth } = sample;
  validateViewportWidth(viewportWidth);

  const coords = [startX, startY, currentX, currentY];
  for (const coord of coords) {
    if (typeof coord !== 'number' || !Number.isFinite(coord) || Math.abs(coord) > 10000) {
      throw new BookingDomainError(
        'INVALID_GESTURE_BOUNDS',
        'Pointer coordinates must be finite numbers within [-10000, 10000].',
        { field: 'coordinates', httpStatus: 400 },
      );
    }
  }

  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 60000) {
    throw new BookingDomainError(
      'INVALID_GESTURE_BOUNDS',
      'Gesture duration must be between 0ms and 60000ms.',
      { field: 'durationMs', httpStatus: 400 },
    );
  }

  return sample;
}

/**
 * Classifies touch/pointer movement while conservatively preserving vertical page scroll.
 * Any movement where vertical displacement approaches or exceeds horizontal displacement
 * is resolved as 'vertical-scroll' so horizontal date/card carousels never hijack scrolling.
 */
export function classifyTouchGesture(
  sample: TouchGestureSample,
  thresholds: SwipeThresholds = DEFAULT_SWIPE_THRESHOLDS,
): {
  classification: GestureClassification;
  deltaX: number;
  deltaY: number;
  preservesVerticalScroll: boolean;
} {
  const validSample = validateGestureSample(sample);
  const validThresholds = validateSwipeThresholds(thresholds);

  const deltaX = validSample.currentX - validSample.startX;
  const deltaY = validSample.currentY - validSample.startY;
  const absDx = Math.abs(deltaX);
  const absDy = Math.abs(deltaY);

  if (absDx <= validThresholds.tapMaxDistancePx && absDy <= validThresholds.tapMaxDistancePx) {
    return {
      classification: 'tap',
      deltaX,
      deltaY,
      preservesVerticalScroll: true,
    };
  }

  // Conservative scroll preservation: vertical or diagonal-vertical motion always yields to scroll
  if (absDy >= validThresholds.tapMaxDistancePx && absDy >= absDx * validThresholds.maxVerticalRatio) {
    return {
      classification: 'vertical-scroll',
      deltaX,
      deltaY,
      preservesVerticalScroll: true,
    };
  }

  if (absDx >= validThresholds.minDistancePx && absDy < absDx * validThresholds.maxVerticalRatio) {
    return {
      classification: deltaX < 0 ? 'horizontal-swipe-next' : 'horizontal-swipe-prev',
      deltaX,
      deltaY,
      preservesVerticalScroll: false,
    };
  }

  return {
    classification: absDy > absDx ? 'vertical-scroll' : 'idle',
    deltaX,
    deltaY,
    preservesVerticalScroll: true,
  };
}
