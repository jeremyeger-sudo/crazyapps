"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import {
  Upload,
  Sparkles,
  Send,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Key,
  Video as VideoIcon,
  Share2,
  Smartphone,
} from "lucide-react";
import { InstagramIcon } from "@/components/InstagramIcon";
import { SettingsModal } from "@/components/SettingsModal";

export default function InstagramPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [optimizedBlob, setOptimizedBlob] = useState<Blob | null>(null);
  const [hint, setHint] = useState("");
  const [caption, setCaption] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publishedPostId, setPublishedPostId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasCustomKey(Boolean(localStorage.getItem("zm_gemini_api_key")));
    }
  }, []);

  // Compress image on client-side and enforce Instagram aspect ratios (0.8 to 1.91)
  const compressImage = async (file: File): Promise<{ base64: string; blob: Blob }> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxDim = 1440;
        let { width, height } = img;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        // Clamp to Instagram allowed aspect ratio: 0.8 (4:5) to 1.91 (1.91:1)
        const ratio = width / height;
        let targetWidth = width;
        let targetHeight = height;
        let offsetX = 0;
        let offsetY = 0;

        if (ratio < 0.8) {
          // Too vertical: pad width to fit 4:5
          targetWidth = Math.round(height * 0.8);
          offsetX = Math.round((targetWidth - width) / 2);
        } else if (ratio > 1.91) {
          // Too wide: pad height to fit 1.91:1
          targetHeight = Math.round(width / 1.91);
          offsetY = Math.round((targetHeight - height) / 2);
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return resolve({ base64: img.src, blob: file });
        }

        // Dark neutral studio background for padded borders
        ctx.fillStyle = "#121214";
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, offsetX, offsetY, width, height);

        // Convert strictly to JPEG
        canvas.toBlob(
          (blob) => {
            const base64 = canvas.toDataURL("image/jpeg", 0.86);
            resolve({
              base64,
              blob: blob || new Blob([], { type: "image/jpeg" }),
            });
          },
          "image/jpeg",
          0.86
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Failed to load image for optimization"));
      };
      img.src = objectUrl;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFile(selected);
    setError(null);
    setPublishedPostId(null);
    setOptimizedBlob(null);

    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);

    if (selected.type.startsWith("image/")) {
      try {
        setStatusMessage("Optimizing image for fast analysis & Instagram specs...");
        const result = await compressImage(selected);
        setImageBase64(result.base64);
        setOptimizedBlob(result.blob);
        setStatusMessage(null);
      } catch (err) {
        console.error("Compression fallback to raw reader:", err);
        const reader = new FileReader();
        reader.onloadend = () => {
          setImageBase64(reader.result as string);
          setStatusMessage(null);
        };
        reader.readAsDataURL(selected);
      }
    } else {
      // For video or other media, read as base64
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageBase64(reader.result as string);
      };
      reader.readAsDataURL(selected);
    }
  };

  const parseSafeJson = async (res: Response) => {
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      if (res.status === 413 || text.includes("Request Entity Too Large") || text.includes("FUNCTION_PAYLOAD_TOO_LARGE")) {
        throw new Error(
          "File payload exceeded server limit (4.5MB). For large videos, please compress or trim under 4MB."
        );
      }
      throw new Error(text || `Server returned error (${res.status})`);
    }
    if (!res.ok) {
      throw new Error(data?.error || `Server returned error (${res.status})`);
    }
    return data;
  };

  const handleGenerateCaption = async () => {
    if (!imageBase64 || !file) return;

    setIsGenerating(true);
    setError(null);

    const clientKey = typeof window !== "undefined" ? localStorage.getItem("zm_gemini_api_key") || "" : "";

    try {
      const res = await fetch("/api/instagram/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64,
          mimeType: "image/jpeg",
          hint,
          apiKey: clientKey || undefined,
        }),
      });

      const data = await parseSafeJson(res);
      setCaption(data.caption);
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : "Error generating caption";
      setError(msg);
      if (msg.includes("GEMINI_API_KEY is not configured")) {
        setIsSettingsOpen(true);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!caption || !file) return;

    setIsPublishing(true);
    setError(null);
    setStatusMessage("Staging media and publishing to Instagram...");

    const clientIgId = typeof window !== "undefined" ? localStorage.getItem("zm_ig_user_id") || "" : "";
    const clientToken = typeof window !== "undefined" ? localStorage.getItem("zm_meta_access_token") || "" : "";

    try {
      let publicUrl: string | undefined = undefined;

      // For images, ALWAYS upload the optimized JPEG blob to Litterbox so Meta receives a guaranteed valid JPEG
      if (optimizedBlob) {
        setStatusMessage("Staging optimized JPEG for Instagram ingest...");
        const formData = new FormData();
        formData.append("reqtype", "fileupload");
        formData.append("time", "1h");
        formData.append("fileToUpload", optimizedBlob, "studio_post.jpg");
        const stageRes = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", {
          method: "POST",
          body: formData,
        });

        if (stageRes.ok) {
          publicUrl = (await stageRes.text()).trim();
        }
      } else if (file.type.startsWith("video/")) {
        setStatusMessage("Uploading video to staging host...");
        const formData = new FormData();
        formData.append("reqtype", "fileupload");
        formData.append("time", "1h");
        formData.append("fileToUpload", file, "studio_video.mp4");
        const stageRes = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", {
          method: "POST",
          body: formData,
        });

        if (stageRes.ok) {
          publicUrl = (await stageRes.text()).trim();
        }
      }

      setStatusMessage("Creating container and publishing on Instagram...");
      const res = await fetch("/api/instagram/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicUrl,
          imageBase64: publicUrl ? undefined : imageBase64,
          mimeType: file.type || "image/jpeg",
          caption,
          isVideo: file.type.startsWith("video/"),
          igUserId: clientIgId || undefined,
          accessToken: clientToken || undefined,
        }),
      });

      const data = await parseSafeJson(res);
      setPublishedPostId(data.postId);

      confetti({
        particleCount: 80,
        spread: 80,
        origin: { y: 0.6 },
        colors: ["#ec4899", "#8b5cf6", "#f43f5e", "#fb923c"],
      });
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : "Error publishing to Instagram";
      setError(msg);
      if (msg.includes("not configured on Vercel or provided in settings")) {
        setIsSettingsOpen(true);
      }
    } finally {
      setIsPublishing(false);
      setStatusMessage(null);
    }
  };

  const handleNativeShare = async () => {
    if (!file && !optimizedBlob) return;

    try {
      // 1. Copy caption to clipboard so user can simply paste into Instagram
      if (caption) {
        await navigator.clipboard.writeText(caption);
      }

      const fileToShare = optimizedBlob
        ? new File([optimizedBlob], "zmaudio_post.jpg", { type: "image/jpeg" })
        : file;

      // 2. Use Web Share API if supported (mobile Safari on iOS / Chrome on Android)
      if (
        fileToShare &&
        typeof navigator !== "undefined" &&
        navigator.canShare &&
        navigator.canShare({ files: [fileToShare] })
      ) {
        setStatusMessage("Opening native share sheet... Select Instagram!");
        await navigator.share({
          files: [fileToShare],
          title: "ZM Audio Labs Post",
          text: caption,
        });
        setStatusMessage("✅ Shared to Instagram! Caption copied to clipboard.");
        return;
      }

      // 3. Fallback: Download file & trigger Instagram app deep link
      const blobUrl = optimizedBlob
        ? URL.createObjectURL(optimizedBlob)
        : previewUrl || (file ? URL.createObjectURL(file) : null);

      if (blobUrl) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = file?.name || "zmaudio_post.jpg";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }

      setStatusMessage("✅ Caption copied & media saved! Opening Instagram app...");

      setTimeout(() => {
        const isVid = file?.type.startsWith("video/");
        window.location.href = isVid ? "instagram-reels://share" : "instagram://camera";
      }, 600);
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error("Native share error:", err);
        setError("Could not launch native share: " + (err.message || String(err)));
      }
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-pink-500 selection:text-white">
      {/* Background ambient glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-pink-600/10 blur-[130px] rounded-full" />
        <div className="absolute top-1/3 -left-40 w-[500px] h-[500px] bg-purple-600/10 blur-[130px] rounded-full" />
      </div>

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-zinc-800/80 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-500 text-white shadow-lg shadow-pink-500/30">
              <InstagramIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-xl sm:text-2xl tracking-tight text-white">
                  ZM Audio Labs
                </h1>
                <span className="rounded-full bg-pink-500/10 border border-pink-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-pink-300">
                  @zmaudiolabs
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                1-Step AI Photo & Video Publisher powered by Gemini 3.8 Flash
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800">
            <Link
              href="/"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-pink-300 bg-pink-500/10 border border-pink-500/20 shadow-sm transition-all flex items-center gap-1.5"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-pink-400" />
              Photo Post Studio
            </Link>
            <Link
              href="/video-editor"
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 transition-all flex items-center gap-1.5"
            >
              <VideoIcon className="w-3.5 h-3.5 text-zinc-400" />
              Reel Video Editor
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition ${
                hasCustomKey
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                  : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700"
              }`}
              title="Configure API Keys and Credentials"
            >
              <Key className="w-3.5 h-3.5 text-pink-400" />
              <span>{hasCustomKey ? "Keys Active" : "API Keys"}</span>
            </button>

            <a
              href="https://zmaudiolabs.com"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white transition-colors bg-zinc-900 border border-zinc-800 hover:border-pink-500/40 px-3.5 py-2 rounded-xl"
            >
              <span>zmaudiolabs.com ↗</span>
            </a>
          </div>
        </header>

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onSaved={() => setHasCustomKey(true)}
        />

        {statusMessage && (
          <div className="p-3.5 rounded-xl bg-pink-950/40 border border-pink-500/30 text-pink-200 text-xs flex items-center gap-2.5 animate-pulse">
            <RefreshCw className="w-4 h-4 animate-spin text-pink-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/30 text-red-300 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-400" />
            <div className="flex-1">{error}</div>
          </div>
        )}

        {publishedPostId && (
          <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-emerald-900/30 border border-emerald-500/40 text-emerald-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              <div>
                <p className="font-semibold text-sm">Post published live to @zmaudiolabs!</p>
                <p className="text-xs text-emerald-300/80">Post ID: {publishedPostId}</p>
              </div>
            </div>
            <a
              href="https://www.instagram.com/zmaudiolabs/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold px-4 py-2 bg-emerald-500 text-black rounded-lg hover:bg-emerald-400 transition"
            >
              View on Instagram →
            </a>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Media Uploader & Preview */}
          <div className="space-y-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="relative aspect-square rounded-2xl border-2 border-dashed border-zinc-800 hover:border-pink-500/50 bg-zinc-900/50 cursor-pointer overflow-hidden transition flex flex-col items-center justify-center p-6 text-center group"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {previewUrl ? (
                file?.type.startsWith("video/") ? (
                  <video
                    src={previewUrl}
                    controls
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Studio preview"
                    className="w-full h-full object-cover rounded-xl"
                  />
                )
              ) : (
                <div className="space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-zinc-800/80 flex items-center justify-center text-zinc-400 group-hover:text-pink-400 group-hover:scale-105 transition">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-zinc-200">
                      Tap or drop a studio photo / video
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                      Supports JPG, PNG, MP4, MOV (Camera or Gallery)
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Optional Hint */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Engineer Context / Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Tracking heavy guitars with Sovtek & Ampeg"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                className="w-full text-xs bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-pink-500/60"
              />
            </div>

            <button
              onClick={handleGenerateCaption}
              disabled={!file || isGenerating}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-pink-600 via-rose-600 to-amber-600 hover:from-pink-500 hover:to-amber-500 text-white font-semibold text-sm shadow-lg shadow-pink-600/25 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Gemini is inspecting gear & drafting...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Caption with Gemini Vision</span>
                </>
              )}
            </button>
          </div>

          {/* Right Column: Generated Caption & Publishing */}
          <div className="flex flex-col justify-between space-y-4 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
            <div className="space-y-3 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Post Caption & Hashtags
                </span>
                <span className="text-[11px] text-zinc-500 font-mono">
                  {caption.length} characters
                </span>
              </div>

              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Attach a studio photo on the left and tap 'Generate Caption with Gemini Vision'..."
                rows={12}
                className="w-full flex-1 bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-3.5 text-xs text-zinc-200 leading-relaxed placeholder-zinc-600 focus:outline-none focus:border-pink-500/50 resize-none font-mono"
              />
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={handleNativeShare}
                disabled={!file}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-400 hover:to-rose-500 text-white font-bold text-sm shadow-xl shadow-rose-600/20 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Smartphone className="w-4 h-4" />
                <span>Share via Instagram App (Safe Handoff)</span>
              </button>

              <button
                onClick={handlePublish}
                disabled={!caption || isPublishing}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-medium text-xs border border-zinc-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isPublishing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Publishing directly via Meta API...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Publish Directly via Meta Graph API</span>
                  </>
                )}
              </button>
              <p className="text-[10px] text-zinc-500 text-center">
                Safe Handoff opens the native Instagram app with media &amp; copies caption to clipboard.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
