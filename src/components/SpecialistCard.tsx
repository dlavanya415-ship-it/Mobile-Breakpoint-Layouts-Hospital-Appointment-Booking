import { useState } from 'react';
import { Check, Video, Building2 } from 'lucide-react';
import type { Specialist } from '../data/specialists.ts';

interface SpecialistCardProps {
  specialist: Specialist;
  isSelected: boolean;
  availableCount: number;
  onSelect: (specialist: Specialist) => void;
}

export function SpecialistCard({
  specialist,
  isSelected,
  availableCount,
  onSelect,
}: SpecialistCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onSelect(specialist)}
      aria-pressed={isSelected}
      className={`adaptive-card w-full text-left rounded-2xl border p-4 sm:p-5 focus-visible:outline-none ${
        isSelected
          ? 'border-[#0F766E] bg-[#F0FDFA]/70 ring-1 ring-[#0F766E]'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center">
          {specialist.portraitUrl && !imgFailed ? (
            <img
              src={specialist.portraitUrl}
              alt={`${specialist.name}, ${specialist.department}`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="font-display text-lg font-semibold text-slate-700 tracking-tight">
              {specialist.monogram}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#0F766E]">
                {specialist.department}
              </p>
              <h3 className="mt-0.5 text-base font-semibold text-slate-900 leading-snug">
                {specialist.name}{' '}
                <span className="font-normal text-slate-500 text-sm">
                  {specialist.credentials}
                </span>
              </h3>
            </div>

            {isSelected && (
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-white"
                aria-label="Selected clinician"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-slate-600 line-clamp-1">
            {specialist.subspecialty}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>{specialist.campusWing}</span>
            <span aria-hidden="true">·</span>
            <span>{specialist.yearsExperience} yrs experience</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">
              {availableCount} openings
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              In-person
            </span>
            {specialist.supportsTelehealth && (
              <span className="inline-flex items-center gap-1">
                <Video className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                Video eligible
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
