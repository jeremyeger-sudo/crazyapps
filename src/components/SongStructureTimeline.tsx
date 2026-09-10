"use client";

import { Layers } from "lucide-react";
import { SongSection } from "@/types/music";

interface SongStructureTimelineProps {
  sections: SongSection[];
  totalDuration: number;
  currentTime: number;
  activeSectionId: string | null;
  onSelectSection: (section: SongSection) => void;
}

const SECTION_COLOR_MAP: Record<string, { bg: string; border: string; activeBorder: string; badge: string; text: string }> = {
  intro: {
    bg: "bg-sky-500/10",
    border: "border-sky-500/20",
    activeBorder: "border-sky-400 ring-2 ring-sky-500/30",
    badge: "bg-sky-500/20 text-sky-400 border-sky-500/30",
    text: "text-sky-400",
  },
  verse: {
    bg: "bg-purple-500/10",
    border: "border-purple-500/20",
    activeBorder: "border-purple-400 ring-2 ring-purple-500/30",
    badge: "bg-purple-500/20 text-purple-400 border-purple-500/30",
    text: "text-purple-400",
  },
  "pre-chorus": {
    bg: "bg-pink-500/10",
    border: "border-pink-500/20",
    activeBorder: "border-pink-400 ring-2 ring-pink-500/30",
    badge: "bg-pink-500/20 text-pink-400 border-pink-500/30",
    text: "text-pink-400",
  },
  chorus: {
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    activeBorder: "border-emerald-400 ring-2 ring-emerald-500/30",
    badge: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    text: "text-emerald-400",
  },
  bridge: {
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
    activeBorder: "border-amber-400 ring-2 ring-amber-500/30",
    badge: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    text: "text-amber-400",
  },
  solo: {
    bg: "bg-rose-500/10",
    border: "border-rose-500/20",
    activeBorder: "border-rose-400 ring-2 ring-rose-500/30",
    badge: "bg-rose-500/20 text-rose-400 border-rose-500/30",
    text: "text-rose-400",
  },
  outro: {
    bg: "bg-slate-500/10",
    border: "border-slate-500/20",
    activeBorder: "border-slate-400 ring-2 ring-slate-500/30",
    badge: "bg-slate-500/20 text-slate-400 border-slate-500/30",
    text: "text-slate-400",
  },
  drop: {
    bg: "bg-indigo-500/10",
    border: "border-indigo-500/20",
    activeBorder: "border-indigo-400 ring-2 ring-indigo-500/30",
    badge: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30",
    text: "text-indigo-400",
  },
  instrumental: {
    bg: "bg-teal-500/10",
    border: "border-teal-500/20",
    activeBorder: "border-teal-400 ring-2 ring-teal-500/30",
    badge: "bg-teal-500/20 text-teal-400 border-teal-500/30",
    text: "text-teal-400",
  },
  other: {
    bg: "bg-zinc-500/10",
    border: "border-zinc-500/20",
    activeBorder: "border-zinc-400 ring-2 ring-zinc-500/30",
    badge: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
    text: "text-zinc-400",
  },
};

export function SongStructureTimeline({
  sections,
  totalDuration,
  currentTime,
  activeSectionId,
  onSelectSection,
}: SongStructureTimelineProps) {
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  if (!sections || sections.length === 0) {
    return null;
  }

  const duration = totalDuration || sections[sections.length - 1].endTime || 30;

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-violet-400" />
          <h3 className="font-bold text-lg text-white">Song Structure & Arrangement</h3>
        </div>
        <span className="text-xs text-zinc-400">Click any section to jump playback</span>
      </div>

      {/* Proportional Block Timeline Bar */}
      <div className="flex h-12 w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/80 p-1 gap-1">
        {sections.map((section) => {
          const durationRatio = Math.max(0.04, (section.duration || (section.endTime - section.startTime)) / duration);
          const percent = (durationRatio * 100).toFixed(1);
          const style = SECTION_COLOR_MAP[section.type] || SECTION_COLOR_MAP.other;
          const isActive = section.id === activeSectionId;

          return (
            <button
              key={section.id}
              onClick={() => onSelectSection(section)}
              style={{ width: `${percent}%` }}
              className={`group relative flex flex-col items-center justify-center rounded-lg px-1 transition-all duration-200 overflow-hidden select-none ${
                style.bg
              } ${
                isActive
                  ? `${style.activeBorder} shadow-lg scale-[0.98]`
                  : `border ${style.border} hover:opacity-100 opacity-85 hover:border-zinc-500`
              }`}
              title={`${section.name} (${formatTime(section.startTime)} - ${formatTime(section.endTime)})`}
            >
              <span className={`text-[11px] font-bold tracking-tight truncate ${style.text}`}>
                {section.name}
              </span>
              <span className="text-[9px] text-zinc-400 font-mono hidden sm:inline">
                {formatTime(section.startTime)}
              </span>

              {/* Progress bar inside active block */}
              {isActive && (
                <div
                  className="absolute bottom-0 left-0 h-1 bg-white/70 transition-all duration-150"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        0,
                        ((currentTime - section.startTime) /
                          (section.endTime - section.startTime || 1)) *
                          100
                      )
                    )}%`,
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Detailed Section Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pt-2">
        {sections.map((section) => {
          const style = SECTION_COLOR_MAP[section.type] || SECTION_COLOR_MAP.other;
          const isActive = section.id === activeSectionId;

          return (
            <div
              key={section.id}
              onClick={() => onSelectSection(section)}
              className={`cursor-pointer rounded-xl border p-4 transition-all duration-200 ${
                isActive
                  ? `${style.activeBorder} bg-zinc-800/90 shadow-xl shadow-violet-500/5`
                  : `border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-800/50 hover:border-zinc-700`
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider border ${style.badge}`}
                  >
                    {section.name}
                  </span>
                  {isActive && (
                    <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  )}
                </div>

                <div className="flex items-center gap-1 text-xs font-mono text-zinc-400">
                  <span>{formatTime(section.startTime)}</span>
                  <span>–</span>
                  <span>{formatTime(section.endTime)}</span>
                </div>
              </div>

              {/* Chords for this section */}
              <div className="mt-3">
                <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Chords</span>
                  {section.energy && (
                    <span className="text-zinc-500 font-normal">
                      Energy: {section.energy}/10
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {section.chords && section.chords.length > 0 ? (
                    section.chords.map((chord, cIdx) => (
                      <span
                        key={cIdx}
                        className="rounded-md bg-zinc-800 border border-zinc-700/80 px-2 py-1 text-xs font-bold text-white font-mono shadow-sm"
                      >
                        {chord}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-500 italic">No harmonic chords</span>
                  )}
                </div>
              </div>

              {/* Description & Instrumentation */}
              {section.description && (
                <p className="mt-2.5 text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                  {section.description}
                </p>
              )}

              {section.instrumentation && section.instrumentation.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {section.instrumentation.map((inst, iIdx) => (
                    <span
                      key={iIdx}
                      className="rounded bg-zinc-800/60 px-1.5 py-0.5 text-[10px] text-zinc-400"
                    >
                      {inst}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
