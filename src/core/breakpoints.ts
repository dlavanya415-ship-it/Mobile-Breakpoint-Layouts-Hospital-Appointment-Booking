import { BookingDomainError } from './errors.ts';

export type BreakpointTier = 'mobile' | 'tablet' | 'desktop';
export type PointerMode = 'coarse' | 'fine';

export interface BreakpointLayoutProfile {
  tier: BreakpointTier;
  viewportWidth: number;
  pointerMode: PointerMode;
  hasHover: boolean;
  specialistColumns: 1 | 2;
  slotColumns: 2 | 3 | 4;
  minTouchTargetPx: number;
  useStickyDesktopSummary: boolean;
  useBottomActionBar: boolean;
  interactionStyle: 'touch-first' | 'pointer-hover';
  touchActionCss: 'pan-y manipulation' | 'manipulation';
}

export const VIEWPORT_MIN_WIDTH = 240;
export const VIEWPORT_MAX_WIDTH = 4096;
export const TABLET_BREAKPOINT_PX = 640;
export const DESKTOP_BREAKPOINT_PX = 1024;
export const MANDATORY_MIN_TOUCH_TARGET_PX = 48;

export function validateViewportWidth(viewportWidth: number): number {
  if (
    typeof viewportWidth !== 'number' ||
    !Number.isFinite(viewportWidth) ||
    viewportWidth < VIEWPORT_MIN_WIDTH ||
    viewportWidth > VIEWPORT_MAX_WIDTH
  ) {
    throw new BookingDomainError(
      'INVALID_VIEWPORT_BOUNDS',
      `Viewport width must be between ${VIEWPORT_MIN_WIDTH}px and ${VIEWPORT_MAX_WIDTH}px.`,
      {
        field: 'viewportWidth',
        httpStatus: 400,
        details: { min: VIEWPORT_MIN_WIDTH, max: VIEWPORT_MAX_WIDTH, received: viewportWidth },
      },
    );
  }
  return viewportWidth;
}

export function resolveBreakpointLayout(
  viewportWidth: number,
  options?: {
    pointerMode?: PointerMode;
    hasHover?: boolean;
    minTouchTargetPx?: number;
  },
): BreakpointLayoutProfile {
  const validWidth = validateViewportWidth(viewportWidth);
  const pointerMode: PointerMode = options?.pointerMode ?? (validWidth >= DESKTOP_BREAKPOINT_PX ? 'fine' : 'coarse');
  const hasHover = options?.hasHover ?? pointerMode === 'fine';
  const requestedTouchTarget = options?.minTouchTargetPx ?? MANDATORY_MIN_TOUCH_TARGET_PX;

  if (!Number.isFinite(requestedTouchTarget) || requestedTouchTarget < MANDATORY_MIN_TOUCH_TARGET_PX) {
    throw new BookingDomainError(
      'INVALID_VIEWPORT_BOUNDS',
      `Minimum touch target size cannot be below ${MANDATORY_MIN_TOUCH_TARGET_PX}px.`,
      { field: 'minTouchTargetPx', httpStatus: 400 },
    );
  }

  let tier: BreakpointTier = 'mobile';
  if (validWidth >= DESKTOP_BREAKPOINT_PX) {
    tier = 'desktop';
  } else if (validWidth >= TABLET_BREAKPOINT_PX) {
    tier = 'tablet';
  }

  const specialistColumns: 1 | 2 = tier === 'mobile' ? 1 : 2;
  const slotColumns: 2 | 3 | 4 = tier === 'mobile' ? 2 : tier === 'tablet' ? 3 : 4;
  const interactionStyle = pointerMode === 'fine' && hasHover ? 'pointer-hover' : 'touch-first';

  return {
    tier,
    viewportWidth: validWidth,
    pointerMode,
    hasHover,
    specialistColumns,
    slotColumns,
    minTouchTargetPx: requestedTouchTarget,
    useStickyDesktopSummary: tier === 'desktop',
    useBottomActionBar: tier !== 'desktop',
    interactionStyle,
    touchActionCss: pointerMode === 'coarse' ? 'pan-y manipulation' : 'manipulation',
  };
}
