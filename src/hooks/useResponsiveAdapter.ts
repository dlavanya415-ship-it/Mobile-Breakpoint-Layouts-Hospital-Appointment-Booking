import { useEffect, useMemo, useState } from 'react';
import {
  resolveBreakpointLayout,
  type BreakpointLayoutProfile,
  type PointerMode,
} from '../core/breakpoints.ts';
import { measureSyncExecution } from '../core/telemetry.ts';

function readPointerCapabilities(): { pointerMode: PointerMode; hasHover: boolean } {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return { pointerMode: 'coarse', hasHover: false };
  }
  const isFineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return {
    pointerMode: isFineHover ? 'fine' : 'coarse',
    hasHover: isFineHover,
  };
}

function readSafeViewportWidth(): number {
  if (typeof window === 'undefined') {
    return 390;
  }
  const raw = window.innerWidth;
  return Math.min(4096, Math.max(240, raw));
}

export function useResponsiveAdapter(minTouchTargetPx: number): BreakpointLayoutProfile {
  const [viewportWidth, setViewportWidth] = useState<number>(readSafeViewportWidth);
  const [capabilities, setCapabilities] = useState(readPointerCapabilities);

  useEffect(() => {
    const updateMetrics = () => {
      setViewportWidth(readSafeViewportWidth());
      setCapabilities(readPointerCapabilities());
    };

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    window.addEventListener('resize', updateMetrics, { passive: true });
    mq?.addEventListener('change', updateMetrics);

    return () => {
      window.removeEventListener('resize', updateMetrics);
      mq?.removeEventListener('change', updateMetrics);
    };
  }, []);

  return useMemo(() => {
    const { result } = measureSyncExecution('layout.resolveBreakpoint', () =>
      resolveBreakpointLayout(viewportWidth, {
        pointerMode: capabilities.pointerMode,
        hasHover: capabilities.hasHover,
        minTouchTargetPx,
      }),
    );
    return result;
  }, [viewportWidth, capabilities.pointerMode, capabilities.hasHover, minTouchTargetPx]);
}
