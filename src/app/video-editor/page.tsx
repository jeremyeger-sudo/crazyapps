"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import {
  Upload,
  Sparkles,
  Scissors,
  Play,
  Pause,
  Download,
  Send,
  Video as VideoIcon,
  Layers,
  Type,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sliders,
  Maximize2,
  Trash2,
  Plus,
  ArrowLeft,
  Settings,
  Film,
  Zap,
  Check,
  Smartphone,
  Share2,
} from "lucide-react";
import { InstagramIcon } from "@/components/InstagramIcon";
import { SettingsModal } from "@/components/SettingsModal";

interface SubtitleSegment {
  id?: number;
  start: number;
  end: number;
  text: string;
  highlight?: string;
}

interface ChoppedClip {
  title: string;
  start: number;
  end: number;
  duration: number;
  hook?: string;
  summary?: string;
}

interface LibraryItem {
  name: string;
  path: string;
  url: string;
  sizeMb: number;
}

export default function VideoEditorPage() {
  // Video state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Library state
  const [availableUploads, setAvailableUploads] = useState<LibraryItem[]>([]);
  const [renderedReels, setRenderedReels] = useState<LibraryItem[]>([]);

  // Chop & Trim state
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(0);

  // AI Auto-Chop Clips
  const [aiClips, setAiClips] = useState<ChoppedClip[]>([]);
  const [isAutoChopping, setIsAutoChopping] = useState<boolean>(false);
  const [selectedClipIndex, setSelectedClipIndex] = useState<number | null>(null);

  // Aspect ratio & layout
  const [aspectRatio, setAspectRatio] = useState<string>("9:16");
  const [fitMode, setFitMode] = useState<string>("blur");

  // Caption state
  const [subtitles, setSubtitles] = useState<SubtitleSegment[]>([]);
  const [subtitleStyle, setSubtitleStyle] = useState<string>("hormozi");
  const [subtitlePosition, setSubtitlePosition] = useState<string>("bottom");

  // Processing state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Rendered Output state
  const [renderedDownloadUrl, setRenderedDownloadUrl] = useState<string | null>(null);
  const [renderedSizeMb, setRenderedSizeMb] = useState<number | null>(null);
  const [publishedReelId, setPublishedReelId] = useState<string | null>(null);
  const [reelCaption, setReelCaption] = useState<string>(
    "Dialing in analog sound at ZM Audio Labs 🎛️ #zmaudiolabs #recordingstudio #musicproducer #audioengineer"
  );

  // Settings
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const renderedVideoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load available library on mount
  useEffect(() => {
    fetchLibrary();
  }, []);

  const fetchLibrary = async () => {
    try {
      const res = await fetch("/api/video/library");
      if (res.ok) {
        const data = await res.json();
        setAvailableUploads(data.uploads || []);
        setRenderedReels(data.rendered || []);

        // If Spec Kay is available and nothing selected, preselect it
        if (!uploadedPath && data.uploads && data.uploads.length > 0) {
          const specKay = data.uploads.find((u: LibraryItem) => u.name.includes("Spec Kay")) || data.uploads[0];
          selectExistingVideo(specKay);
        }
      }
    } catch (e) {
      console.warn("Failed to load library:", e);
    }
  };

  const selectExistingVideo = (item: LibraryItem) => {
    setUploadedPath(item.path);
    setUploadedFilename(item.name);
    // Use streaming API with Range header support
    const streamUrl = `/api/video/stream?path=${encodeURIComponent(item.path)}`;
    setVideoUrl(streamUrl);
    setStatusMessage(`Loaded "${item.name}". Ready for AI Auto-Chop & Editing!`);
    setError(null);

    // Trigger AI Auto-Chop
    handleAutoChop(item.path);
  };

  // Handle video upload
  const handleFileUpload = async (file: File) => {
    setError(null);
    setRenderedDownloadUrl(null);
    setPublishedReelId(null);
    setIsUploading(true);
    setStatusMessage("Uploading and inspecting video file...");

    try {
      const localUrl = URL.createObjectURL(file);
      setVideoFile(file);
      setVideoUrl(localUrl);

      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/video/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to upload video");
      }

      setUploadedPath(data.file.path);
      setUploadedFilename(data.file.filename);
      const dur = data.file.duration || 0;
      setVideoDuration(dur);
      setStartTime(0);
      setEndTime(dur > 0 ? dur : 15);

      setStatusMessage("Video uploaded! Running AI Auto-Chop...");
      fetchLibrary();
      handleAutoChop(data.file.path);
    } catch (err: any) {
      setError(err.message || "Failed to upload video");
    } finally {
      setIsUploading(false);
    }
  };

  // Dedicated AI Auto-Chop Feature
  const handleAutoChop = async (targetPathOverride?: string) => {
    const path = targetPathOverride || uploadedPath;
    if (!path) {
      setError("Please select or upload a video first.");
      return;
    }

    setIsAutoChopping(true);
    setError(null);
    setStatusMessage("🪄 Gemini AI is analyzing speech & finding viral hooks / plugin breakdown sections...");

    try {
      const res = await fetch("/api/video/autochop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoPath: path }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Auto-chop failed");
      }

      setAiClips(data.clips || []);

      if (data.clips && data.clips.length > 0) {
        const first = data.clips[0];
        setStartTime(first.start);
        setEndTime(first.end);
        setSelectedClipIndex(0);
        setStatusMessage(`✨ AI found ${data.clips.length} viral sections! Selected: "${first.title}"`);
      } else {
        setStatusMessage("Analysis complete. Select or adjust your cut range.");
      }

      // If subtitles returned
      if (data.segments && data.segments.length > 0) {
        setSubtitles(data.segments);
      } else {
        handleTranscribe(path);
      }
    } catch (err: any) {
      setError(err.message || "Failed to auto-chop video");
    } finally {
      setIsAutoChopping(false);
    }
  };

  // Handle AI Transcription
  const handleTranscribe = async (pathOverride?: string) => {
    const targetPath = pathOverride || uploadedPath;
    if (!targetPath) return;

    setIsTranscribing(true);
    try {
      const res = await fetch("/api/video/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoPath: targetPath }),
      });

      const data = await res.json();
      if (res.ok && data.segments) {
        setSubtitles(data.segments);
      }
    } catch (err) {
      console.warn("Transcribe background check failed", err);
    } finally {
      setIsTranscribing(false);
    }
  };

  // Video playback sync
  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      const d = videoRef.current.duration;
      setVideoDuration(d);
      if (endTime === 0) setEndTime(d);
    }
  };

  // Apply a chopped clip
  const applyClip = (clip: ChoppedClip, index: number) => {
    setSelectedClipIndex(index);
    setStartTime(clip.start);
    setEndTime(clip.end);
    if (videoRef.current) {
      videoRef.current.currentTime = clip.start;
      videoRef.current.play();
      setIsPlaying(true);
    }
    setStatusMessage(`Selected clip: "${clip.title}" (${clip.start}s - ${clip.end}s)`);
  };

  // Subtitle editing helpers
  const updateSubtitle = (idx: number, field: keyof SubtitleSegment, val: any) => {
    setSubtitles((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const addSubtitle = () => {
    setSubtitles((prev) => [
      ...prev,
      {
        start: currentTime,
        end: currentTime + 2.0,
        text: "NEW SUBTITLE",
        highlight: "NEW",
      },
    ]);
  };

  const removeSubtitle = (idx: number) => {
    setSubtitles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Render video via FFmpeg
  const handleRender = async () => {
    if (!uploadedPath) {
      setError("Please select or upload a video first.");
      return;
    }

    setIsRendering(true);
    setError(null);
    setRenderedDownloadUrl(null);
    setPublishedReelId(null);
    setStatusMessage("Chopping section, formatting 9:16 layout & burning captions with FFmpeg...");

    try {
      const res = await fetch("/api/video/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoPath: uploadedPath,
          start: startTime,
          end: endTime,
          aspectRatio,
          fitMode,
          subtitles: subtitles.length > 0 ? subtitles : null,
          style: subtitleStyle,
          position: subtitlePosition,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to render video");
      }

      setRenderedDownloadUrl(data.downloadUrl);
      setRenderedSizeMb(data.fileSizeMb);
      setStatusMessage("Video rendered successfully! Ready to download or post as a Reel.");
      fetchLibrary();

      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.6 },
      });
    } catch (err: any) {
      setError(err.message || "Rendering failed");
    } finally {
      setIsRendering(false);
    }
  };

  // Publish directly to Instagram as a Reel
  const handlePublishReel = async () => {
    if (!renderedDownloadUrl) {
      setError("Please render or select a reel first.");
      return;
    }

    setIsPublishing(true);
    setError(null);
    setStatusMessage("Staging video and publishing Reel to @zmaudiolabs...");

    try {
      const res = await fetch("/api/video/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          downloadUrl: renderedDownloadUrl,
          caption: reelCaption,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to publish Reel to Instagram");
      }

      setPublishedReelId(data.postId);
      setStatusMessage("🎉 Reel published successfully to @zmaudiolabs!");

      confetti({
        particleCount: 120,
        spread: 100,
        origin: { y: 0.5 },
      });
    } catch (err: any) {
      setError(err.message || "Publishing to Instagram failed");
    } finally {
      setIsPublishing(false);
    }
  };

  // Safe Handoff: Share directly into native Instagram App (Reels Composer)
  const handleNativeShareReel = async () => {
    if (!renderedDownloadUrl) {
      setError("Please render or select a reel first.");
      return;
    }

    try {
      // 1. Copy caption to clipboard so user can simply paste into Instagram
      if (reelCaption) {
        await navigator.clipboard.writeText(reelCaption);
      }

      // 2. Fetch the rendered video blob
      setStatusMessage("Preparing video for native share...");
      const res = await fetch(renderedDownloadUrl);
      const blob = await res.blob();
      const videoFile = new File([blob], "zmaudio_reel.mp4", { type: "video/mp4" });

      // 3. Web Share API (native share sheet on iOS/Android)
      if (
        typeof navigator !== "undefined" &&
        navigator.canShare &&
        navigator.canShare({ files: [videoFile] })
      ) {
        setStatusMessage("Opening native share sheet... Select Instagram!");
        await navigator.share({
          files: [videoFile],
          title: "ZM Audio Labs Reel",
          text: reelCaption,
        });
        setStatusMessage("✅ Shared to Instagram! Caption copied to clipboard.");
        return;
      }

      // Fallback: Download file & trigger instagram-reels://share URL scheme
      const a = document.createElement("a");
      a.href = renderedDownloadUrl;
      a.download = "zmaudio_reel.mp4";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setStatusMessage("✅ Caption copied & video saved! Launching Instagram Reels...");
      setTimeout(() => {
        window.location.href = "instagram-reels://share";
      }, 600);
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error("Native share error:", err);
        setError("Could not launch native share: " + (err.message || String(err)));
      }
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      {/* Top Navigation */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/60 backdrop-blur-md sticky top-0 z-40 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-500 via-amber-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-rose-500/20">
              <VideoIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-base tracking-tight text-white flex items-center gap-2">
                ZM Audio Labs <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-semibold border border-rose-500/30">Reel Studio</span>
              </h1>
              <p className="text-xs text-zinc-400">FFmpeg Video Editor & AI Auto-Chop Engine</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-zinc-950/70 p-1 rounded-xl border border-zinc-800">
            <Link
              href="/"
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-all flex items-center gap-1.5"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-zinc-400" />
              Photo Post Studio
            </Link>
            <Link
              href="/video-editor"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 shadow-sm transition-all flex items-center gap-1.5"
            >
              <VideoIcon className="w-3.5 h-3.5 text-rose-400" />
              Reel Video Editor
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-800 transition-all"
            title="API & Studio Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col gap-6">
        {/* TOP HERO: AI AUTO-CHOP CONTROL BANNER */}
        <div className="bg-gradient-to-r from-rose-950/40 via-purple-950/30 to-zinc-900 border border-rose-500/30 rounded-2xl p-5 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-500/30 shrink-0">
              <Sparkles className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                AI Auto-Chop & Scene Detector
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Gemini Powered
                </span>
              </h2>
              <p className="text-xs text-zinc-300 mt-0.5">
                Automatically scans video audio to find high-impact hooks, plugin breakdowns, and chops them into social reels.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            {/* Quick Video Switcher Dropdown */}
            {availableUploads.length > 0 && (
              <select
                value={uploadedFilename || ""}
                onChange={(e) => {
                  const item = availableUploads.find((u) => u.name === e.target.value);
                  if (item) selectExistingVideo(item);
                }}
                className="text-xs bg-zinc-900 border border-zinc-700 text-zinc-200 px-3 py-2.5 rounded-xl focus:outline-none focus:border-rose-500 max-w-[220px] truncate"
              >
                {availableUploads.map((u, i) => (
                  <option key={i} value={u.name}>
                    📁 {u.name} ({u.sizeMb}MB)
                  </option>
                ))}
              </select>
            )}

            {/* BIG ACTION BUTTON */}
            <button
              onClick={() => handleAutoChop()}
              disabled={isAutoChopping || !uploadedPath}
              className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 to-indigo-600 hover:from-rose-600 hover:to-indigo-700 text-white font-bold text-xs shadow-lg shadow-rose-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              {isAutoChopping ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  AI Scanning Video...
                </>
              ) : (
                <>
                  <Scissors className="w-4 h-4" />
                  Auto-Chop Video into Reels
                </>
              )}
            </button>
          </div>
        </div>

        {/* AI CHOPPED CLIPS CAROUSEL / GRID */}
        {aiClips.length > 0 && (
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 shadow-xl flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-zinc-100">
                  AI Detected Clips ({aiClips.length} Sections Ready to Chop)
                </h3>
              </div>
              <span className="text-xs text-zinc-400">Click any card to load cut range into the editor</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
              {aiClips.map((clip, idx) => (
                <div
                  key={idx}
                  onClick={() => applyClip(clip, idx)}
                  className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                    selectedClipIndex === idx
                      ? "bg-rose-500/15 border-rose-500 shadow-md shadow-rose-500/10 text-white"
                      : "bg-zinc-950/60 border-zinc-800 hover:border-zinc-700 text-zinc-300"
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-rose-400">
                        {clip.duration}s
                      </span>
                      {selectedClipIndex === idx && (
                        <span className="text-[10px] font-bold text-rose-400 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Selected
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-bold line-clamp-2 text-zinc-100">{clip.title}</h4>
                    {clip.summary && (
                      <p className="text-[11px] text-zinc-400 line-clamp-2">{clip.summary}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-[10px] text-zinc-400 font-mono">
                    <span>{Math.floor(clip.start / 60)}:{(clip.start % 60).toFixed(0).padStart(2, "0")}</span>
                    <span>→</span>
                    <span>{Math.floor(clip.end / 60)}:{(clip.end % 60).toFixed(0).padStart(2, "0")}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WORKSPACE GRID: 7 COLS (EDITOR) + 5 COLS (CAPTIONS & RENDER) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Player & Controls (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Video Player Card */}
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-rose-400" />
                  Video Preview & Timeline
                </h2>
                {videoDuration > 0 && (
                  <span className="text-xs px-2.5 py-1 rounded-md bg-zinc-800 text-zinc-300 font-mono">
                    {currentTime.toFixed(1)}s / {videoDuration.toFixed(1)}s
                  </span>
                )}
              </div>

              {/* Video Viewport */}
              <div className="relative aspect-video bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800/80 flex items-center justify-center">
                {videoUrl ? (
                  <>
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      className="w-full h-full object-contain"
                      onTimeUpdate={handleTimeUpdate}
                      onLoadedMetadata={handleLoadedMetadata}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onError={(e) => {
                        console.warn("Video playback issue, falling back to static URL:", e);
                        if (videoUrl && !videoUrl.includes("/uploads/") && uploadedFilename) {
                          setVideoUrl(`/uploads/${encodeURIComponent(uploadedFilename)}`);
                        }
                      }}
                      controls={false}
                      playsInline
                      preload="auto"
                    />

                    {/* Play / Pause Overlay Button */}
                    <button
                      onClick={togglePlay}
                      className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all hover:scale-110 opacity-80 hover:opacity-100"
                    >
                      {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1" />}
                    </button>
                  </>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-full flex flex-col items-center justify-center gap-3 cursor-pointer hover:bg-zinc-900/40 transition-colors p-6 text-center"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-zinc-200">Upload video for editing & captions</p>
                      <p className="text-xs text-zinc-500 mt-1">MP4, MOV, or WebM (any aspect ratio)</p>
                    </div>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
              </div>

              {/* Scrubber & Cut Slider */}
              {videoDuration > 0 && (
                <div className="flex flex-col gap-3 pt-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Clip Cut Range:</span>
                    <span className="font-mono text-rose-400 font-semibold">
                      {startTime.toFixed(1)}s - {endTime.toFixed(1)}s (Duration: {(endTime - startTime).toFixed(1)}s)
                    </span>
                  </div>

                  {/* Range Controls */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] text-zinc-400 flex justify-between">
                        <span>Cut Start:</span>
                        <span className="font-mono text-zinc-300">{startTime.toFixed(1)}s</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={videoDuration}
                        step={0.1}
                        value={startTime}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setStartTime(val);
                          if (val >= endTime) setEndTime(Math.min(videoDuration, val + 1));
                          if (videoRef.current) videoRef.current.currentTime = val;
                        }}
                        className="accent-rose-500 cursor-pointer"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] text-zinc-400 flex justify-between">
                        <span>Cut End:</span>
                        <span className="font-mono text-zinc-300">{endTime.toFixed(1)}s</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={videoDuration}
                        step={0.1}
                        value={endTime}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setEndTime(val);
                          if (val <= startTime) setStartTime(Math.max(0, val - 1));
                          if (videoRef.current) videoRef.current.currentTime = val;
                        }}
                        className="accent-rose-500 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Social Layout & Aspect Ratio */}
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                Social Format & Aspect Ratio
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: "9:16", label: "9:16 Vertical", desc: "Reels / TikTok / Shorts" },
                  { id: "1:1", label: "1:1 Square", desc: "Feed Posts" },
                  { id: "4:5", label: "4:5 Portrait", desc: "Feed Grid" },
                  { id: "16:9", label: "16:9 Landscape", desc: "YouTube / Web" },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    onClick={() => setAspectRatio(fmt.id)}
                    className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                      aspectRatio === fmt.id
                        ? "border-rose-500 bg-rose-500/10 text-white shadow-sm"
                        : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/40 text-zinc-400"
                    }`}
                  >
                    <span className="text-xs font-bold">{fmt.label}</span>
                    <span className="text-[10px] text-zinc-500">{fmt.desc}</span>
                  </button>
                ))}
              </div>

              {aspectRatio === "9:16" && (
                <div className="flex items-center gap-4 pt-1">
                  <span className="text-xs text-zinc-400">Layout Mode:</span>
                  <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="radio"
                      name="fitMode"
                      value="blur"
                      checked={fitMode === "blur"}
                      onChange={() => setFitMode("blur")}
                      className="accent-rose-500"
                    />
                    Smart Blur Background (Recommended)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="radio"
                      name="fitMode"
                      value="crop"
                      checked={fitMode === "crop"}
                      onChange={() => setFitMode("crop")}
                      className="accent-rose-500"
                    />
                    Center Crop Fill
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Captions, Style, and Export (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Subtitle Styling Card */}
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                  <Type className="w-4 h-4 text-amber-400" />
                  Caption Style & Position
                </h2>

                <button
                  onClick={() => handleTranscribe()}
                  disabled={isTranscribing || !uploadedPath}
                  className="text-xs px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isTranscribing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  Auto-Caption
                </button>
              </div>

              {/* Preset Styles */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: "hormozi", name: "Viral Pop (Hormozi)", badge: "YELLOW/WHITE POP" },
                  { id: "neon", name: "Cyber Neon", badge: "CYAN/PURPLE GLOW" },
                  { id: "box", name: "Modern Box", badge: "MINIMALIST PILL" },
                  { id: "minimal", name: "Classic Clean", badge: "ELEGANT WHITE" },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSubtitleStyle(s.id)}
                    className={`p-2.5 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                      subtitleStyle === s.id
                        ? "border-amber-500 bg-amber-500/10 text-white"
                        : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/40 text-zinc-400"
                    }`}
                  >
                    <span className="text-xs font-semibold">{s.name}</span>
                    <span className="text-[9px] font-mono text-zinc-500">{s.badge}</span>
                  </button>
                ))}
              </div>

              {/* Position Selector */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-zinc-400">Position on Screen:</span>
                <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-lg border border-zinc-800 text-xs">
                  {(["bottom", "center", "top"] as const).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => setSubtitlePosition(pos)}
                      className={`px-3 py-1 rounded capitalize transition-all ${
                        subtitlePosition === pos ? "bg-zinc-800 text-white font-semibold" : "text-zinc-400"
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subtitle Segments List */}
              <div className="border-t border-zinc-800/80 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Subtitles ({subtitles.length} lines)</span>
                  <button
                    onClick={addSubtitle}
                    className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Line
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto flex flex-col gap-2 pr-1">
                  {subtitles.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">
                      No subtitles yet. Click &quot;Auto-Caption&quot; to transcribe audio with Gemini.
                    </p>
                  ) : (
                    subtitles.map((seg, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-zinc-950/60 border border-zinc-800/80 flex flex-col gap-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="0.1"
                              value={seg.start}
                              onChange={(e) => updateSubtitle(idx, "start", parseFloat(e.target.value) || 0)}
                              className="w-14 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-center font-mono text-[11px]"
                            />
                            <span className="text-zinc-600">-</span>
                            <input
                              type="number"
                              step="0.1"
                              value={seg.end}
                              onChange={(e) => updateSubtitle(idx, "end", parseFloat(e.target.value) || 0)}
                              className="w-14 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-center font-mono text-[11px]"
                            />
                            <span className="text-zinc-500 text-[10px]">sec</span>
                          </div>
                          <button
                            onClick={() => removeSubtitle(idx)}
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={seg.text}
                          onChange={(e) => updateSubtitle(idx, "text", e.target.value)}
                          className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-200"
                          placeholder="Subtitle phrase"
                        />

                        {subtitleStyle === "hormozi" && (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-zinc-500">Highlight word:</span>
                            <input
                              type="text"
                              value={seg.highlight || ""}
                              onChange={(e) => updateSubtitle(idx, "highlight", e.target.value)}
                              className="flex-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-amber-300 text-[11px]"
                              placeholder="Word to highlight in yellow"
                            />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Render & Export Card */}
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-400" />
                Render & Publish Video
              </h2>

              {/* Render Button */}
              <button
                onClick={handleRender}
                disabled={isRendering || !uploadedPath}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 to-indigo-600 hover:from-rose-600 hover:to-indigo-700 text-white font-semibold text-sm shadow-lg shadow-rose-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isRendering ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Rendering with FFmpeg...
                  </>
                ) : (
                  <>
                    <Scissors className="w-4 h-4" />
                    Render Social Video (FFmpeg)
                  </>
                )}
              </button>

              {/* Status & Error Messages */}
              {statusMessage && (
                <div className="p-3 rounded-xl bg-zinc-800/60 border border-zinc-700/60 text-xs text-zinc-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Rendered Result Preview & Publish */}
              {renderedDownloadUrl && (
                <div className="border-t border-zinc-800/80 pt-4 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Render Complete ({renderedSizeMb} MB)
                    </span>
                    <a
                      href={renderedDownloadUrl}
                      download
                      className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 flex items-center gap-1.5 transition-all font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download MP4
                    </a>
                  </div>

                  {/* Rendered Video Player */}
                  <div className="relative rounded-xl overflow-hidden bg-black border border-zinc-800 max-h-72 flex items-center justify-center">
                    <video
                      ref={renderedVideoRef}
                      src={renderedDownloadUrl}
                      className="max-h-72 w-auto object-contain"
                      controls
                    />
                  </div>

                  {/* Instagram Publish Section */}
                  <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                        <InstagramIcon className="w-3.5 h-3.5 text-rose-400" />
                        Post as Instagram Reel to @zmaudiolabs
                      </span>
                    </div>

                    <textarea
                      rows={2}
                      value={reelCaption}
                      onChange={(e) => setReelCaption(e.target.value)}
                      className="w-full text-xs p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 resize-none focus:outline-none focus:border-rose-500"
                      placeholder="Reel caption with hashtags..."
                    />

                    <div className="space-y-2 pt-1">
                      <button
                        onClick={handleNativeShareReel}
                        className="w-full py-2.5 px-3 rounded-lg bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-semibold text-xs shadow-md shadow-rose-600/30 transition-all flex items-center justify-center gap-2"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Share via Instagram Reels App (Safe Handoff)
                      </button>

                      <button
                        onClick={handlePublishReel}
                        disabled={isPublishing}
                        className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-medium text-xs border border-zinc-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isPublishing ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            Staging & Publishing directly via Meta API...
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            Publish directly via Meta Graph API
                          </>
                        )}
                      </button>
                      <p className="text-[10px] text-zinc-500 text-center">
                        Safe Handoff opens the native Instagram app with your reel &amp; copies caption to clipboard.
                      </p>
                    </div>

                    {publishedReelId && (
                      <a
                        href={`https://www.instagram.com/reel/${publishedReelId}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-center text-xs text-rose-400 hover:underline pt-1"
                      >
                        View Live Reel on Instagram →
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FINISHED REELS GALLERY SECTION */}
        {renderedReels.length > 0 && (
          <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-6 shadow-xl flex flex-col gap-4 mt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Film className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">Finished Social Reels Gallery</h3>
              </div>
              <span className="text-xs text-zinc-400">
                {renderedReels.length} Reels Rendered with Captions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {renderedReels.map((reel, i) => (
                <div
                  key={i}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between p-3 gap-3"
                >
                  <div className="aspect-[9/16] bg-black rounded-lg overflow-hidden relative">
                    <video src={reel.url} className="w-full h-full object-cover" controls preload="metadata" />
                  </div>

                  <div className="flex flex-col gap-1">
                    <h4 className="text-xs font-semibold text-zinc-200 truncate" title={reel.name}>
                      {reel.name.replace(/^reel_/, "").replace(/\.mp4$/, "").replace(/_/g, " ")}
                    </h4>
                    <span className="text-[10px] text-zinc-500 font-mono">{reel.sizeMb} MB</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={reel.url}
                      download
                      className="flex-1 py-1.5 px-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium text-center flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3" /> Save
                    </a>
                    <button
                      onClick={() => {
                        setRenderedDownloadUrl(reel.url);
                        window.scrollTo({ top: 300, behavior: "smooth" });
                      }}
                      className="py-1.5 px-2.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[11px] font-medium"
                      title="Load into Instagram publisher"
                    >
                      Publish
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaved={() => {}}
      />
    </div>
  );
}
