"use client";

import React, { useState, useEffect } from "react";
import { Key, X, Check, ExternalLink } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function SettingsModal({ isOpen, onClose, onSaved }: SettingsModalProps) {
  const [geminiKey, setGeminiKey] = useState("");
  const [igUserId, setIgUserId] = useState("17841405649771805");
  const [metaToken, setMetaToken] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setGeminiKey(localStorage.getItem("zm_gemini_api_key") || "");
      setIgUserId(localStorage.getItem("zm_ig_user_id") || "17841405649771805");
      setMetaToken(localStorage.getItem("zm_meta_access_token") || "");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    if (typeof window !== "undefined") {
      if (geminiKey.trim()) {
        localStorage.setItem("zm_gemini_api_key", geminiKey.trim());
      } else {
        localStorage.removeItem("zm_gemini_api_key");
      }

      if (igUserId.trim()) {
        localStorage.setItem("zm_ig_user_id", igUserId.trim());
      }

      if (metaToken.trim()) {
        localStorage.setItem("zm_meta_access_token", metaToken.trim());
      } else {
        localStorage.removeItem("zm_meta_access_token");
      }
    }

    setSaved(true);
    onSaved();
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md p-6 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-pink-500/10 text-pink-400 border border-pink-500/20">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">API Credentials & Settings</h2>
              <p className="text-xs text-zinc-400">Stored securely in your browser</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-300">Gemini API Key</label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-pink-400 hover:underline flex items-center gap-0.5"
              >
                <span>Get key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              type="password"
              placeholder="AQ.Ab8RN..."
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              className="w-full text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-pink-500/50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Instagram Account ID</label>
            <input
              type="text"
              placeholder="17841405649771805"
              value={igUserId}
              onChange={(e) => setIgUserId(e.target.value)}
              className="w-full text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-pink-500/50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Meta Access Token</label>
            <input
              type="password"
              placeholder="EAAPD3YKgdSIB..."
              value={metaToken}
              onChange={(e) => setMetaToken(e.target.value)}
              className="w-full text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-pink-500/50"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800/80 text-[11px] text-zinc-400 leading-relaxed">
          💡 <strong className="text-zinc-300">Pro tip:</strong> You can also set these permanently in the{" "}
          <strong className="text-zinc-300">Vercel Dashboard</strong> under Project Settings → Environment Variables.
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-zinc-800 text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-400 hover:to-rose-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-pink-600/20"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4 text-white" />
                <span>Saved!</span>
              </>
            ) : (
              <span>Save Credentials</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
