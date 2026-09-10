"use client";

import React, { useState, useRef } from "react";
import { UploadCloud, Music, Sparkles, Loader2, FileAudio } from "lucide-react";
import { AudioAnalysisProgress } from "@/types/music";

interface AudioUploaderProps {
  onFileSelect: (file: File) => void;
  onDemoSelect: () => void;
  isLoading: boolean;
  progress: AudioAnalysisProgress | null;
  currentFileName?: string;
}

export function AudioUploader({
  onFileSelect,
  onDemoSelect,
  isLoading,
  progress,
  currentFileName,
}: AudioUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("audio/") || file.name.match(/\.(mp3|wav|m4a|aac|ogg|flac)$/i)) {
        onFileSelect(file);
      } else {
        alert("Please select an audio file (MP3, WAV, M4A, etc.).");
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isLoading && fileInputRef.current?.click()}
        className={`relative group cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all duration-300 ${
          isDragging
            ? "border-violet-500 bg-violet-500/10 scale-[1.01]"
            : "border-zinc-700/80 bg-zinc-900/40 hover:border-violet-500/60 hover:bg-zinc-800/40"
        } ${isLoading ? "pointer-events-none opacity-80" : ""}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
          onChange={handleFileChange}
          className="hidden"
          disabled={isLoading}
        />

        <div className="flex flex-col items-center justify-center space-y-4">
          <div
            className={`relative flex h-20 w-20 items-center justify-center rounded-2xl transition-all duration-300 ${
              isLoading
                ? "bg-violet-600/20 text-violet-400 animate-pulse"
                : isDragging
                ? "bg-violet-600 text-white shadow-lg shadow-violet-500/40 scale-110"
                : "bg-zinc-800 text-zinc-300 group-hover:bg-violet-600/20 group-hover:text-violet-400 group-hover:scale-105"
            }`}
          >
            {isLoading ? (
              <Loader2 className="w-10 h-10 animate-spin text-violet-400" />
            ) : isDragging ? (
              <UploadCloud className="w-10 h-10" />
            ) : (
              <Music className="w-10 h-10" />
            )}
          </div>

          <div className="max-w-md space-y-1.5">
            <h3 className="text-xl font-bold tracking-tight text-white">
              {isLoading
                ? "Analyzing Song Structure & Chords..."
                : currentFileName
                ? `Loaded: ${currentFileName}`
                : "Drop your MP3 or audio track here"}
            </h3>
            <p className="text-sm text-zinc-400">
              {isLoading
                ? progress?.message || "Processing audio with Gemini 2.5 Flash..."
                : "Supports MP3, WAV, AAC, M4A, OGG up to 50MB"}
            </p>
          </div>

          {isLoading && progress && (
            <div className="w-full max-w-sm space-y-2 pt-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-violet-600 via-indigo-500 to-emerald-400 transition-all duration-500 rounded-full"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-zinc-500 font-mono">
                <span>{progress.stage.toUpperCase()}</span>
                <span>{Math.round(progress.progress)}%</span>
              </div>
            </div>
          )}

          {!isLoading && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition active:scale-95"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <FileAudio className="w-4 h-4" />
                Select Audio File
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDemoSelect();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-200 shadow-sm transition active:scale-95 hover:border-violet-500/40"
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                Try Built-in Demo Song
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
