"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Repeat,
  FastForward,
} from "lucide-react";
import { SongAnalysis, SongSection } from "@/types/music";

interface WaveformPlayerProps {
  audioUrl: string | null;
  waveformData: number[];
  analysis: SongAnalysis | null;
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  activeSection: SongSection | null;
  onSeek: (time: number) => void;
}

const SECTION_COLORS: Record<string, { bg: string; border: string; badge: string; text: string }> = {
  intro: { bg: "rgba(56, 189, 248, 0.15)", border: "rgba(56, 189, 248, 0.4)", badge: "bg-sky-500/20 text-sky-400 border-sky-500/30", text: "#38bdf8" },
  verse: { bg: "rgba(168, 85, 247, 0.15)", border: "rgba(168, 85, 247, 0.4)", badge: "bg-purple-500/20 text-purple-400 border-purple-500/30", text: "#a855f7" },
  "pre-chorus": { bg: "rgba(236, 72, 153, 0.15)", border: "rgba(236, 72, 153, 0.4)", badge: "bg-pink-500/20 text-pink-400 border-pink-500/30", text: "#ec4899" },
  chorus: { bg: "rgba(16, 185, 129, 0.18)", border: "rgba(16, 185, 129, 0.5)", badge: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", text: "#10b981" },
  bridge: { bg: "rgba(245, 158, 11, 0.18)", border: "rgba(245, 158, 11, 0.5)", badge: "bg-amber-500/20 text-amber-400 border-amber-500/30", text: "#f59e0b" },
  solo: { bg: "rgba(244, 63, 94, 0.18)", border: "rgba(244, 63, 94, 0.5)", badge: "bg-rose-500/20 text-rose-400 border-rose-500/30", text: "#f43f5e" },
  outro: { bg: "rgba(148, 163, 184, 0.15)", border: "rgba(148, 163, 184, 0.4)", badge: "bg-slate-500/20 text-slate-400 border-slate-500/30", text: "#94a3b8" },
  drop: { bg: "rgba(99, 102, 241, 0.18)", border: "rgba(99, 102, 241, 0.5)", badge: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30", text: "#6366f1" },
  instrumental: { bg: "rgba(20, 184, 166, 0.15)", border: "rgba(20, 184, 166, 0.4)", badge: "bg-teal-500/20 text-teal-400 border-teal-500/30", text: "#14b8a6" },
  other: { bg: "rgba(113, 113, 122, 0.15)", border: "rgba(113, 113, 122, 0.4)", badge: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30", text: "#71717a" },
};

export function WaveformPlayer({
  audioUrl,
  waveformData,
  analysis,
  currentTime,
  onTimeUpdate,
  activeSection,
  onSeek,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [loopSection, setLoopSection] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const togglePlay = () => {
    if (!audioRef.current || !audioUrl) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(console.error);
      setIsPlaying(true);
    }
  };

  // Keep playback rate in sync
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Keep volume in sync
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Audio time update handler with section loop support
  const handleAudioTimeUpdate = () => {
    if (!audioRef.current) return;
    const time = audioRef.current.currentTime;
    onTimeUpdate(time);

    // If loop section is active and we passed activeSection.endTime
    if (loopSection && activeSection) {
      if (time >= activeSection.endTime || time < activeSection.startTime) {
        audioRef.current.currentTime = activeSection.startTime;
        onTimeUpdate(activeSection.startTime);
      }
    }
  };

  // External seek handler (e.g. from clicking section card)
  const seekTo = useCallback((targetTime: number) => {
    if (audioRef.current) {
      const clamped = Math.max(0, Math.min(targetTime, audioRef.current.duration || 1000));
      audioRef.current.currentTime = clamped;
      onTimeUpdate(clamped);
      onSeek(clamped);
    }
  }, [onTimeUpdate, onSeek]);

  // Canvas waveform rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);

    const totalDur = duration || analysis?.durationSeconds || 30;

    // Draw Section Regions
    if (analysis?.sections && totalDur > 0) {
      analysis.sections.forEach((sec) => {
        const xStart = (sec.startTime / totalDur) * width;
        const xEnd = (sec.endTime / totalDur) * width;
        const w = Math.max(2, xEnd - xStart);
        const style = SECTION_COLORS[sec.type] || SECTION_COLORS.other;

        ctx.fillStyle = style.bg;
        ctx.fillRect(xStart, 0, w, height);

        // Section separator line
        ctx.strokeStyle = style.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xStart, 0);
        ctx.lineTo(xStart, height);
        ctx.stroke();

        // Section label on top
        if (w > 36) {
          ctx.fillStyle = style.text;
          ctx.font = "bold 9px monospace";
          ctx.fillText(sec.name.toUpperCase(), xStart + 4, 12);
        }
      });
    }

    // Draw Waveform Bars
    const bars = waveformData.length > 0 ? waveformData : new Array(150).fill(0.2);
    const barWidth = width / bars.length;
    const progressX = totalDur > 0 ? (currentTime / totalDur) * width : 0;

    bars.forEach((val, i) => {
      const x = i * barWidth;
      const barH = Math.max(3, val * (height * 0.75));
      const y = (height - barH) / 2;

      // Color based on whether played or upcoming
      if (x <= progressX) {
        ctx.fillStyle = "#a855f7"; // played (violet/purple)
      } else {
        ctx.fillStyle = "rgba(113, 113, 122, 0.4)"; // upcoming (zinc)
      }

      // Rounded bar
      ctx.beginPath();
      ctx.roundRect(x + 1, y, Math.max(1, barWidth - 2), barH, 2);
      ctx.fill();
    });

    // Draw Playhead Line
    if (totalDur > 0) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(progressX, 0);
      ctx.lineTo(progressX, height);
      ctx.stroke();

      // Playhead circle indicator
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(progressX, height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [waveformData, currentTime, duration, analysis, activeSection]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const totalDur = duration || analysis?.durationSeconds || 30;
    seekTo(ratio * totalDur);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, x / rect.width));
    const totalDur = duration || analysis?.durationSeconds || 30;
    setHoverTime(ratio * totalDur);
    setHoverX(x);
  };

  const handleMouseLeave = () => {
    setHoverTime(null);
    setHoverX(null);
  };

  return (
    <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-2xl backdrop-blur-xl">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleAudioTimeUpdate}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Waveform & Timeline scrubber */}
      <div
        ref={containerRef}
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative h-28 w-full cursor-pointer overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-950/60 select-none"
      >
        <canvas ref={canvasRef} className="h-full w-full" />

        {/* Hover Time Tooltip */}
        {hoverTime !== null && hoverX !== null && (
          <div
            className="pointer-events-none absolute top-1 z-20 -translate-x-1/2 rounded bg-zinc-800/90 px-1.5 py-0.5 text-[10px] font-mono text-zinc-200 border border-zinc-700 shadow"
            style={{ left: `${hoverX}px` }}
          >
            {formatTime(hoverTime)}
          </div>
        )}
      </div>

      {/* Transport & Playback Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        {/* Play / Skip Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => seekTo(Math.max(0, currentTime - 5))}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition"
            title="Rewind 5s"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={togglePlay}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-600/40 transition active:scale-95"
            title={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          <button
            onClick={() => seekTo(currentTime + 5)}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition"
            title="Fast forward 5s"
          >
            <FastForward className="w-4 h-4" />
          </button>

          <div className="ml-2 font-mono text-xs text-zinc-300">
            <span className="font-semibold text-white">{formatTime(currentTime)}</span>
            <span className="text-zinc-500"> / {formatTime(duration || analysis?.durationSeconds || 0)}</span>
          </div>
        </div>

        {/* Active Section Info Tag */}
        {activeSection && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400">Section:</span>
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase tracking-wider border ${
                SECTION_COLORS[activeSection.type]?.badge || SECTION_COLORS.other.badge
              }`}
            >
              {activeSection.name}
            </span>
          </div>
        )}

        {/* Secondary controls: Loop section, Speed, Volume */}
        <div className="flex items-center gap-3">
          {activeSection && (
            <button
              onClick={() => setLoopSection(!loopSection)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                loopSection
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200"
              }`}
              title="Loop current section"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop</span>
            </button>
          )}

          {/* Playback speed */}
          <div className="flex items-center rounded-lg bg-zinc-800/80 p-0.5 text-xs font-mono">
            {[0.75, 1, 1.25].map((rate) => (
              <button
                key={rate}
                onClick={() => setPlaybackRate(rate)}
                className={`rounded px-1.5 py-1 transition ${
                  playbackRate === rate ? "bg-zinc-700 text-white font-semibold" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          {/* Volume */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className="text-zinc-400 hover:text-zinc-200 transition"
              title={isMuted ? "Unmute" : "Mute"}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                setVolume(parseFloat(e.target.value));
                if (isMuted) setIsMuted(false);
              }}
              className="h-1.5 w-16 accent-violet-500 bg-zinc-700 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
