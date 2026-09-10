"use client";

import React, { useState, useEffect, useRef } from "react";
import { Activity, KeyRound, Clock, Flame, Volume2, VolumeX } from "lucide-react";
import { SongAnalysis } from "@/types/music";

interface MetricsCardsProps {
  analysis: SongAnalysis;
}

export function MetricsCards({ analysis }: MetricsCardsProps) {
  const [isPlayingClick, setIsPlayingClick] = useState(false);
  const clickIntervalRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const toggleMetronome = () => {
    if (isPlayingClick) {
      if (clickIntervalRef.current) clearInterval(clickIntervalRef.current);
      clickIntervalRef.current = null;
      setIsPlayingClick(false);
      return;
    }

    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    }

    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const intervalMs = (60 / (analysis.bpm || 120)) * 1000;
    setIsPlayingClick(true);

    const playClick = () => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.06);
    };

    playClick();
    clickIntervalRef.current = window.setInterval(playClick, intervalMs);
  };

  useEffect(() => {
    return () => {
      if (clickIntervalRef.current) {
        clearInterval(clickIntervalRef.current);
      }
    };
  }, []);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
      {/* BPM Card */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/80 to-zinc-900/40 p-5 shadow-lg backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">Tempo</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-4xl font-extrabold tracking-tight text-white font-mono">
            {analysis.bpm || "—"}
          </span>
          <span className="text-sm font-medium text-emerald-400">BPM</span>
        </div>

        <div className="mt-3 flex items-center justify-between pt-2 border-t border-zinc-800/60 text-xs">
          <span className="text-zinc-400">
            {analysis.timeSignature || "4/4"} meter • {analysis.bpmConfidence || "detected"}
          </span>
          <button
            onClick={toggleMetronome}
            className="inline-flex items-center gap-1 rounded-md bg-zinc-800 hover:bg-zinc-700 px-2 py-1 text-[11px] font-medium text-zinc-300 transition"
            title="Preview metronome click"
          >
            {isPlayingClick ? (
              <>
                <VolumeX className="w-3 h-3 text-rose-400" /> Stop
              </>
            ) : (
              <>
                <Volume2 className="w-3 h-3 text-emerald-400" /> Click
              </>
            )}
          </button>
        </div>
      </div>

      {/* Musical Key Card */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/80 to-zinc-900/40 p-5 shadow-lg backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">Musical Key</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400 border border-violet-500/20">
            <KeyRound className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-3xl font-extrabold tracking-tight text-white">
            {analysis.key} {analysis.scale}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between pt-2 border-t border-zinc-800/60 text-xs text-zinc-400">
          <span>Camelot: <strong className="text-violet-300">{analysis.camelotKey || "N/A"}</strong></span>
          <span>{analysis.tuning && analysis.tuning.length < 25 ? analysis.tuning : "A440 Hz Standard"}</span>
        </div>
      </div>

      {/* Structure & Duration Card */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/80 to-zinc-900/40 p-5 shadow-lg backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">Structure</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-3xl font-extrabold tracking-tight text-white font-mono">
            {analysis.sections?.length || 0}
          </span>
          <span className="text-sm font-medium text-amber-400">Sections</span>
        </div>

        <div className="mt-3 flex items-center justify-between pt-2 border-t border-zinc-800/60 text-xs text-zinc-400">
          <span>Duration: <strong className="text-white font-mono">{formatTime(analysis.durationSeconds)}</strong></span>
          <span>{analysis.genre || "Music"}</span>
        </div>
      </div>

      {/* Progression & Mood Card */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/80 to-zinc-900/40 p-5 shadow-lg backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">Harmonic Flow</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Flame className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {analysis.overallProgression?.slice(0, 4).map((ch, idx) => (
            <span
              key={idx}
              className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-300 font-mono border border-indigo-500/30"
            >
              {ch}
            </span>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between pt-2 border-t border-zinc-800/60 text-xs text-zinc-400 truncate">
          <span className="truncate">{analysis.romanNumerals || analysis.mood || "Balanced harmonic loop"}</span>
        </div>
      </div>
    </div>
  );
}
