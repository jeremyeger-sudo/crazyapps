"use client";

import React, { useState } from "react";
import { Music2, Copy, Check, Volume2 } from "lucide-react";
import { SongAnalysis, SongSection, ChordEvent } from "@/types/music";

interface ChordProgressionViewProps {
  analysis: SongAnalysis;
  currentTime: number;
  activeSection: SongSection | null;
  onSeek: (time: number) => void;
}

// Simple lookup table for notes of common chords for rich musician guidance
const CHORD_NOTES: Record<string, string[]> = {
  C: ["C", "E", "G"],
  Cm: ["C", "Eb", "G"],
  C7: ["C", "E", "G", "Bb"],
  Cmaj7: ["C", "E", "G", "B"],
  D: ["D", "F#", "A"],
  Dm: ["D", "F", "A"],
  D7: ["D", "F#", "A", "C"],
  Dmaj7: ["D", "F#", "A", "C#"],
  E: ["E", "G#", "B"],
  Em: ["E", "G", "B"],
  E7: ["E", "G#", "B", "D"],
  F: ["F", "A", "C"],
  Fm: ["F", "Ab", "C"],
  "F#": ["F#", "A#", "C#"],
  "F#m": ["F#", "A", "C#"],
  G: ["G", "B", "D"],
  Gm: ["G", "Bb", "D"],
  G7: ["G", "B", "D", "F"],
  A: ["A", "C#", "E"],
  Am: ["A", "C", "E"],
  A7: ["A", "C#", "E", "G"],
  Am7: ["A", "C", "E", "G"],
  B: ["B", "D#", "F#"],
  Bm: ["B", "D", "F#"],
  Bb: ["Bb", "D", "F"],
  Bbm: ["Bb", "Db", "F"],
  Eb: ["Eb", "G", "Bb"],
  Ebm: ["Eb", "Gb", "Bb"],
  Ab: ["Ab", "C", "Eb"],
  Db: ["Db", "F", "Ab"],
};

export function ChordProgressionView({
  analysis,
  currentTime,
  activeSection,
  onSeek,
}: ChordProgressionViewProps) {
  const [copied, setCopied] = useState(false);

  // Find currently active chord from timeline
  const currentChordEvent: ChordEvent | null =
    analysis.chordsTimeline?.find(
      (ev) => currentTime >= ev.startTime && currentTime <= ev.endTime
    ) || null;

  // Fallback to active section chords if timeline isn't exact
  const currentActiveChord =
    currentChordEvent?.chord ||
    (activeSection && activeSection.chords.length > 0
      ? activeSection.chords[
          Math.min(
            activeSection.chords.length - 1,
            Math.floor(
              ((currentTime - activeSection.startTime) /
                (activeSection.endTime - activeSection.startTime || 1)) *
                activeSection.chords.length
            )
          )
        ]
      : null);

  const handleCopyChords = () => {
    let text = `${analysis.title || "Song"} - Chords & Structure\n`;
    text += `BPM: ${analysis.bpm} | Key: ${analysis.key} ${analysis.scale}\n`;
    text += `Main Progression: ${analysis.overallProgression?.join(" - ") || "N/A"}\n\n`;

    analysis.sections.forEach((sec) => {
      text += `[${sec.name}]\n`;
      text += `${sec.chords.join(" - ") || "No chords"}\n\n`;
    });

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Play a soft chord audio preview using Web Audio synth
  const playChordSound = (chordName: string) => {
    try {
      const notes = CHORD_NOTES[chordName] || ["C", "E", "G"];
      const noteFreqs: Record<string, number> = {
        C: 261.63, "C#": 277.18, Db: 277.18, D: 293.66, "D#": 311.13, Eb: 311.13,
        E: 329.63, F: 349.23, "F#": 369.99, Gb: 369.99, G: 392.0, "G#": 415.3,
        Ab: 415.3, A: 440.0, "A#": 466.16, Bb: 466.16, B: 493.88,
      };

      const ctx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const t = ctx.currentTime;

      notes.forEach((note) => {
        const cleanNote = note.replace(/[0-9]/g, "");
        const freq = noteFreqs[cleanNote] || 440;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.1, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.85);
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Music2 className="w-5 h-5 text-indigo-400" />
          <h3 className="font-bold text-lg text-white">Chord Progressions</h3>
        </div>

        <button
          onClick={handleCopyChords}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 hover:border-violet-500/40 transition"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied Chords!
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> Copy Chord Chart
            </>
          )}
        </button>
      </div>

      {/* Main Recurring Progression Banner */}
      <div className="rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-900/90 via-zinc-900/60 to-zinc-900/90 p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              Core Chord Progression ({analysis.key} {analysis.scale})
            </span>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              {analysis.overallProgression && analysis.overallProgression.length > 0 ? (
                analysis.overallProgression.map((chord, idx) => {
                  const isCurrent = currentActiveChord === chord;
                  const notes = CHORD_NOTES[chord];
                  return (
                    <button
                      key={idx}
                      onClick={() => playChordSound(chord)}
                      className={`group relative flex flex-col items-center justify-center rounded-xl px-4 py-2 transition-all duration-200 shadow-md ${
                        isCurrent
                          ? "bg-violet-600 text-white border-2 border-violet-400 scale-105 shadow-violet-500/30"
                          : "bg-zinc-800/90 text-zinc-100 border border-zinc-700 hover:border-violet-500/60 hover:bg-zinc-700"
                      }`}
                      title={`Click to preview ${chord} chord`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-xl font-bold font-mono tracking-tight">{chord}</span>
                        <Volume2 className="w-3 h-3 opacity-0 group-hover:opacity-100 transition text-violet-300" />
                      </div>
                      {notes && (
                        <span className="text-[10px] text-zinc-400 group-hover:text-zinc-200 font-mono">
                          {notes.join(" • ")}
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <span className="text-sm text-zinc-400 italic">No recurring progression detected</span>
              )}
            </div>
          </div>

          {/* Roman Numeral Analysis & Active Playing Chord */}
          <div className="flex flex-col items-start sm:items-end gap-1.5 border-t sm:border-t-0 sm:border-l border-zinc-800 pt-3 sm:pt-0 sm:pl-6">
            <span className="text-xs text-zinc-400">Harmonic Function</span>
            <span className="text-sm font-semibold text-indigo-300 font-mono">
              {analysis.romanNumerals || "Modal progression"}
            </span>

            {currentActiveChord && (
              <div className="mt-1 flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-0.5 text-xs text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Now Playing: <strong>{currentActiveChord}</strong></span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Granular Chord Timeline */}
      {analysis.chordsTimeline && analysis.chordsTimeline.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Synchronized Chord Timeline</span>
            <span>Click any bar to scrub</span>
          </div>

          <div className="flex w-full gap-1 overflow-x-auto pb-2 scrollbar-none">
            {analysis.chordsTimeline.map((item, idx) => {
              const isPlayingNow =
                currentTime >= item.startTime && currentTime <= item.endTime;

              return (
                <button
                  key={idx}
                  onClick={() => {
                    onSeek(item.startTime);
                    playChordSound(item.chord);
                  }}
                  className={`shrink-0 rounded-lg px-3 py-2 text-center transition-all duration-150 border ${
                    isPlayingNow
                      ? "bg-violet-600 text-white border-violet-400 scale-105 shadow-md shadow-violet-500/30 font-bold"
                      : "bg-zinc-900/80 text-zinc-300 border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  <div className="text-sm font-mono font-semibold">{item.chord}</div>
                  <div className="text-[10px] text-zinc-400 font-mono">
                    {Math.floor(item.startTime)}s
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
