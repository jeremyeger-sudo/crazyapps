"use client";

import React, { useState } from "react";
import { Key, X, Check, ExternalLink, ShieldCheck } from "lucide-react";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveKey: (key: string) => void;
}

export function ApiKeyModal({ isOpen, onClose, onSaveKey }: ApiKeyModalProps) {
  const [apiKey, setApiKey] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("gemini_api_key") || "" : ""
  );
  const [isSaved, setIsSaved] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (trimmed) {
      localStorage.setItem("gemini_api_key", trimmed);
    } else {
      localStorage.removeItem("gemini_api_key");
    }
    onSaveKey(trimmed);
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 800);
  };

  const handleClear = () => {
    localStorage.removeItem("gemini_api_key");
    setApiKey("");
    onSaveKey("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-6 shadow-2xl text-zinc-100">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-zinc-400 hover:text-zinc-100 transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400 border border-violet-500/30">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-lg text-white">Gemini API Key</h3>
            <p className="text-xs text-zinc-400">Configure AI audio analysis</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              API Key (stored locally in browser)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 font-mono"
            />
            <p className="mt-1.5 text-xs text-zinc-400">
              On Vercel, you can also set the{" "}
              <code className="rounded bg-zinc-800 px-1 py-0.5 text-violet-300">GEMINI_API_KEY</code>{" "}
              environment variable so all visitors can use the app without entering a key.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-800/40 p-3 text-xs text-zinc-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Keys entered here remain strictly in your browser&apos;s localStorage and are sent only
              to the Gemini API.
            </span>
          </div>

          <div className="flex items-center justify-between pt-2">
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 transition"
            >
              Get a free Gemini API key <ExternalLink className="w-3 h-3" />
            </a>

            <div className="flex items-center gap-2">
              {apiKey && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:text-rose-400 transition"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 px-4 py-1.5 text-xs font-medium text-white shadow-lg shadow-violet-600/30 transition"
              >
                {isSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Saved!
                  </>
                ) : (
                  "Save Key"
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
