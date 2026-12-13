import { useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DayOption } from '../data/specialists.ts';
import {
  classifyTouchGesture,
  DEFAULT_SWIPE_THRESHOLDS,
  type GestureClassification,
} from '../core/gestureClassifier.ts';
import { measureSyncExecution } from '../core/telemetry.ts';
import type { BreakpointLayoutProfile } from '../core/breakpoints.ts';

interface DateSwipeCarouselProps {
  dates: readonly DayOption[];
  selectedDateIso: string;
  onSelectDate: (dateIso: string) => void;
  swipeThresholdPx: number;
  layout: BreakpointLayoutProfile;
}

export function DateSwipeCarousel({
  dates,
  selectedDateIso,
  onSelectDate,
  swipeThresholdPx,
  layout,
}: DateSwipeCarouselProps) {
  const pageSize = layout.tier === 'mobile' ? 4 : layout.tier === 'tablet' ? 5 : 7;
  const maxStartIndex = Math.max(0, dates.length - pageSize);
  const [windowStart, setWindowStart] = useState(0);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [lastGestureHint, setLastGestureHint] = useState<string>('');

  const pointerStartRef = useRef<{
    x: number;
    y: number;
    startedAt: number;
    active: boolean;
  } | null>(null);

  const clampedStart = Math.min(windowStart, maxStartIndex);
  const visibleDates = dates.slice(clampedStart, clampedStart + pageSize);

  const stepPage = (direction: -1 | 1) => {
    setWindowStart((prev) => {
      const next = prev + direction * Math.max(2, Math.floor(pageSize / 2));
      return Math.max(0, Math.min(maxStartIndex, next));
    });
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startedAt: Date.now(),
      active: true,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || !start.active) return;

    const { result } = measureSyncExecution('gesture.classifyMove', () =>
      classifyTouchGesture(
        {
          startX: start.x,
          startY: start.y,
          currentX: e.clientX,
          currentY: e.clientY,
          durationMs: Math.max(0, Date.now() - start.startedAt),
          viewportWidth: layout.viewportWidth,
        },
        {
          ...DEFAULT_SWIPE_THRESHOLDS,
          minDistancePx: swipeThresholdPx,
        },
      ),
    );

    if (result.preservesVerticalScroll && result.classification === 'vertical-scroll') {
      // Release tracking immediately so native vertical scroll remains unobstructed
      pointerStartRef.current = null;
      setSwipeOffsetX(0);
      return;
    }

    if (Math.abs(result.deltaX) > 10 && Math.abs(result.deltaX) > Math.abs(result.deltaY)) {
      const damped = Math.max(-36, Math.min(36, result.deltaX * 0.35));
      setSwipeOffsetX(damped);
    }
  };

  const handlePointerFinish = (e: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setSwipeOffsetX(0);
    if (!start || !start.active) return;

    const { result } = measureSyncExecution('gesture.classifyEnd', () =>
      classifyTouchGesture(
        {
          startX: start.x,
          startY: start.y,
          currentX: e.clientX,
          currentY: e.clientY,
          durationMs: Math.max(0, Date.now() - start.startedAt),
          viewportWidth: layout.viewportWidth,
        },
        {
          ...DEFAULT_SWIPE_THRESHOLDS,
          minDistancePx: swipeThresholdPx,
        },
      ),
    );

    const kind: GestureClassification = result.classification;
    if (kind === 'horizontal-swipe-next') {
      stepPage(1);
      setLastGestureHint('Next dates');
    } else if (kind === 'horizontal-swipe-prev') {
      stepPage(-1);
      setLastGestureHint('Previous dates');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Select Appointment Date
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            <span className="touch-only-hint">
              Swipe sideways across dates · vertical scroll preserved
            </span>
            <span className="hover-only-hint">
              Browse upcoming clinical availability ({dates.length}-day window)
            </span>
            {lastGestureHint ? ` · ${lastGestureHint}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => stepPage(-1)}
            disabled={clampedStart === 0}
            aria-label="Previous dates"
            className="adaptive-button inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => stepPage(1)}
            disabled={clampedStart >= maxStartIndex}
            aria-label="Next dates"
            className="adaptive-button inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        role="listbox"
        aria-label="Available appointment dates"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerFinish}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          setSwipeOffsetX(0);
        }}
        style={{
          transform: swipeOffsetX !== 0 ? `translate3d(${swipeOffsetX}px, 0, 0)` : undefined,
        }}
        className="swipe-carousel-track grid gap-2 transition-transform duration-150 ease-out"
      >
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${visibleDates.length}, minmax(0, 1fr))`,
          }}
        >
          {visibleDates.map((day) => {
            const isSelected = day.dateIso === selectedDateIso;
            return (
              <button
                key={day.dateIso}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectDate(day.dateIso)}
                className={`adaptive-button flex min-h-[68px] flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center tabular-nums ${
                  isSelected
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-teal-100' : 'text-slate-500'
                  }`}
                >
                  {day.weekdayShort}
                </span>
                <span className="mt-0.5 font-display text-lg font-semibold leading-none">
                  {day.dayNumber}
                </span>
                <span
                  className={`mt-1 text-[11px] ${
                    isSelected ? 'text-teal-100' : 'text-slate-500'
                  }`}
                >
                  {day.monthShort}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
