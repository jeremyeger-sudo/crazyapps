"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import {
  Music,
  Sparkles,
  Download,
  Key,
  RefreshCw,
  Info,
  Layers,
  Activity,
  Music2,
  FileText,
  Check,
} from "lucide-react";
import { InstagramIcon } from "@/components/InstagramIcon";
import { SongAnalysis, SongSection, AudioAnalysisProgress } from "@/types/music";
import {
  extractWaveformData,
  prepareAudioForAnalysis,
  estimateBpmClientDsp,
  generateDemoSong,
} from "@/lib/audio-utils";
import { AudioUploader } from "@/components/AudioUploader";
import { MetricsCards } from "@/components/MetricsCards";
import { WaveformPlayer } from "@/components/WaveformPlayer";
import { SongStructureTimeline } from "@/components/SongStructureTimeline";
import { ChordProgressionView } from "@/components/ChordProgressionView";
import { ApiKeyModal } from "@/components/ApiKeyModal";

export default function Home() {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const [analysis, setAnalysis] = useState<SongAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState<AudioAnalysisProgress | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() =>
    typeof window !== "undefined" ? Boolean(localStorage.getItem("gemini_api_key")) : false
  );
  const [copiedSummary, setCopiedSummary] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Determine currently active section based on currentTime
  const activeSection: SongSection | null =
    analysis?.sections?.find(
      (sec) => currentTime >= sec.startTime && currentTime <= sec.endTime
    ) || null;

  const handleProcessAudio = async (file: File) => {
    setError(null);
    setIsLoading(true);
    setAudioFile(file);

    // Create playable preview URL
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const newUrl = URL.createObjectURL(file);
    setAudioUrl(newUrl);

    try {
      // Step 1: Decode Audio Buffer via Web Audio API
      setProgress({
        stage: "decoding",
        progress: 15,
        message: "Decoding audio in browser...",
      });

      const arrayBuffer = await file.arrayBuffer();
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }

      const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer.slice(0));

      // Step 2: Extract Waveform & Quick Client DSP BPM
      setProgress({
        stage: "dsp-analyzing",
        progress: 35,
        message: "Generating waveform & calculating tempo metrics...",
      });

      const waveform = extractWaveformData(audioBuffer, 220);
      setWaveformData(waveform);
      const roughBpm = estimateBpmClientDsp(audioBuffer);

      // Step 3: Compress/downsample audio for Vercel payload limit (< 2.5MB)
      setProgress({
        stage: "compressing",
        progress: 55,
        message: "Optimizing audio stream for Vercel serverless function...",
      });

      const { base64, mimeType, duration, clipDuration } = await prepareAudioForAnalysis(
        file,
        audioBuffer
      );

      // Step 4: AI Analysis via Next.js API route
      setProgress({
        stage: "ai-analyzing",
        progress: 75,
        message: "Gemini AI analyzing chords, key, and song structure...",
      });

      const savedKey = localStorage.getItem("gemini_api_key") || undefined;
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          duration,
          clipDuration,
          apiKey: savedKey,
        }),
      });

      const responseText = await res.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        if (
          res.status === 413 ||
          responseText.includes("Request Entity Too Large") ||
          responseText.includes("body exceeded limit")
        ) {
          throw new Error(
            "Audio file payload exceeded server limit. SonicMap has prepared an ultra-compact version—please try clicking again."
          );
        }
        throw new Error(responseText || `Server returned error (${res.status})`);
      }

      if (!res.ok) {
        if (data?.missingKey) {
          setIsApiKeyModalOpen(true);
        }
        throw new Error(data?.error || "Failed to analyze audio");
      }

      // If AI didn't return BPM, fall back to DSP rough BPM
      if (!data.bpm) {
        data.bpm = roughBpm;
      }

      setProgress({
        stage: "complete",
        progress: 100,
        message: "Analysis complete!",
      });

      setAnalysis(data);

      // Trigger celebratory confetti
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#8b5cf6", "#10b981", "#38bdf8", "#f59e0b"],
      });
    } catch (err: unknown) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Error processing audio");
    } finally {
      setIsLoading(false);
      setTimeout(() => setProgress(null), 1000);
    }
  };

  const handleDemoSelect = async () => {
    try {
      setIsLoading(true);
      setProgress({
        stage: "decoding",
        progress: 20,
        message: "Synthesizing multi-section musical demo track...",
      });
      const { file } = await generateDemoSong();
      await handleProcessAudio(file);
    } catch (err) {
      console.error(err);
      setError("Failed to synthesize demo song");
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setAudioFile(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setWaveformData([]);
    setAnalysis(null);
    setCurrentTime(0);
    setError(null);
  };

  const handleExportJson = () => {
    if (!analysis) return;
    const blob = new Blob([JSON.stringify(analysis, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(analysis.title || "song-analysis").toLowerCase().replace(/\s+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSummary = () => {
    if (!analysis) return;
    let md = `# ${analysis.title || "Song Analysis"}\n\n`;
    md += `**BPM**: ${analysis.bpm} (${analysis.timeSignature})\n`;
    md += `**Key**: ${analysis.key} ${analysis.scale} (Camelot: ${analysis.camelotKey || "N/A"})\n`;
    md += `**Overall Progression**: ${analysis.overallProgression?.join(" - ") || "N/A"}\n`;
    md += `**Harmonic Function**: ${analysis.romanNumerals || "N/A"}\n\n`;
    md += `## Song Structure\n\n`;

    analysis.sections.forEach((s) => {
      md += `### ${s.name} (${Math.floor(s.startTime)}s - ${Math.floor(s.endTime)}s)\n`;
      md += `- **Chords**: ${s.chords.join(" - ") || "None"}\n`;
      if (s.description) md += `- **Description**: ${s.description}\n`;
      if (s.instrumentation?.length) md += `- **Instruments**: ${s.instrumentation.join(", ")}\n`;
      md += `\n`;
    });

    navigator.clipboard.writeText(md);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-violet-500 selection:text-white">
      {/* Background radial gradient glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-violet-600/10 blur-[130px] rounded-full" />
        <div className="absolute top-1/3 -left-40 w-[500px] h-[500px] bg-indigo-600/10 blur-[130px] rounded-full" />
        <div className="absolute bottom-10 right-0 w-[500px] h-[400px] bg-emerald-600/10 blur-[140px] rounded-full" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Navigation / Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-500 text-white shadow-lg shadow-violet-500/30">
              <Music className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-xl sm:text-2xl tracking-tight text-white">
                  SonicMap
                </h1>
                <span className="rounded-full bg-violet-500/10 border border-violet-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
                  AI Song Analyzer
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Detect BPM, song arrangement structure, and chord progressions from any MP3
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {analysis && (
              <>
                <button
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  New Song
                </button>

                <button
                  onClick={handleExportSummary}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
                  title="Copy Markdown report to clipboard"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <FileText className="w-3.5 h-3.5" /> Copy Report
                    </>
                  )}
                </button>

                <button
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
                  title="Download JSON analysis"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON
                </button>
              </>
            )}

            <Link
              href="/instagram"
              className="inline-flex items-center gap-1.5 rounded-xl border border-pink-500/30 bg-pink-500/10 px-3.5 py-2 text-xs font-semibold text-pink-300 hover:bg-pink-500/20 hover:text-white transition shadow-sm"
              title="Open Instagram Studio AI Post Creator"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />
              <span>Instagram Studio</span>
            </Link>

            <button
              onClick={() => setIsApiKeyModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                hasApiKey
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              }`}
            >
              <Key className="w-3.5 h-3.5" />
              <span>{hasApiKey ? "API Key Set" : "API Key"}</span>
            </button>
          </div>
        </header>

        {/* Error Notification */}
        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-200 text-sm flex items-start gap-3">
            <Info className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Analysis Notice</p>
              <p className="text-xs text-rose-300/90 mt-0.5 leading-relaxed">{error}</p>
            </div>
            <button
              onClick={() => setIsApiKeyModalOpen(true)}
              className="rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 px-3 py-1 text-xs font-medium text-white shrink-0"
            >
              Set API Key
            </button>
          </div>
        )}

        {/* Upload State / Landing Screen */}
        {!analysis ? (
          <div className="space-y-12">
            <AudioUploader
              onFileSelect={handleProcessAudio}
              onDemoSelect={handleDemoSelect}
              isLoading={isLoading}
              progress={progress}
              currentFileName={audioFile?.name}
            />

            {/* Feature Highlights */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-6 space-y-3 backdrop-blur-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Activity className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-white">BPM & Metronome Sync</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Accurately calculates beats per minute, time signature, and tempo stability with
                  an audible metronome click test.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-6 space-y-3 backdrop-blur-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400 border border-violet-500/20">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-white">Song Structure Mapping</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Identifies every Intro, Verse, Chorus, Bridge, Solo, and Outro with exact
                  second-by-second timestamps and proportional arrangement view.
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-6 space-y-3 backdrop-blur-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Music2 className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-white">Chord Progression Tracking</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Extracts chord sequences per section, Roman numeral harmonic analysis, and
                  synchronizes chords in real time with audio playback.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Song Analysis Dashboard */
          <main className="space-y-8 animate-in fade-in duration-500">
            {/* Song Title & Header Summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {analysis.title || audioFile?.name || "Uploaded Song"}
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Analyzed with Gemini Flash • {analysis.genre || "Audio Track"} • {analysis.mood || "Dynamic Composition"}
                </p>
              </div>
            </div>

            {/* Metrics Overview Cards */}
            <MetricsCards analysis={analysis} />

            {/* Interactive Waveform Player */}
            <WaveformPlayer
              audioUrl={audioUrl}
              waveformData={waveformData}
              analysis={analysis}
              currentTime={currentTime}
              onTimeUpdate={setCurrentTime}
              activeSection={activeSection}
              onSeek={setCurrentTime}
            />

            {/* Song Structure & Arrangement Timeline */}
            <SongStructureTimeline
              sections={analysis.sections}
              totalDuration={analysis.durationSeconds}
              currentTime={currentTime}
              activeSectionId={activeSection?.id || null}
              onSelectSection={(section) => {
                setCurrentTime(section.startTime);
              }}
            />

            {/* Chord Progression View */}
            <ChordProgressionView
              analysis={analysis}
              currentTime={currentTime}
              activeSection={activeSection}
              onSeek={setCurrentTime}
            />

            {/* Musical Insights / Executive Summary */}
            {analysis.summary && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-2 backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  <h4 className="font-semibold text-sm text-zinc-200">Musical Analysis Notes</h4>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{analysis.summary}</p>
              </div>
            )}
          </main>
        )}

        {/* Footer */}
        <footer className="border-t border-zinc-900 pt-8 pb-4 text-center text-xs text-zinc-500">
          <p>
            SonicMap • Deployable to Vercel with `@google/genai` and Web Audio API
          </p>
        </footer>
      </div>

      {/* API Key Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onSaveKey={(key) => setHasApiKey(Boolean(key))}
      />
    </div>
  );
}
