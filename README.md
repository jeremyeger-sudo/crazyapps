# SonicMap 🎵

An AI-powered web application built for **Vercel** that analyzes any uploaded MP3/audio track to extract:
- 🥁 **BPM (tempo)** & time signature with live metronome audio click test
- 🗺️ **Song structure** (Intro, Verse, Chorus, Bridge, Solo, Outro) with second-by-second timestamps
- 🎸 **Chord progressions** per section and overall harmonic flow (with piano notes preview)
- 🌊 **Interactive Waveform Player** with synchronized playback and clickable section scrubbing

Built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Web Audio API**, and **Gemini 2.5 Flash** (`@google/genai`).

---

## ✨ Features

- **Drag & Drop Audio Upload**: Supports MP3, WAV, AAC, M4A, OGG, and FLAC files.
- **Built-in Demo Generator**: Synthesizes a real multi-instrument audio track with intro, verse, chorus, and outro directly in the browser using the Web Audio API—test the entire app with one click without uploading an MP3!
- **Optimized for Vercel Serverless Limits**: Vercel has a 4.5MB request payload limit. SonicMap decodes audio client-side with the Web Audio API and resamples to lightweight mono WAV before sending to `/api/analyze`, staying well below serverless limits.
- **Structured AI Musical Understanding**: Powered by `gemini-2.5-flash` with JSON schema output to guarantee typed, consistent harmonic and structural data.
- **Interactive DAW-Style UI**:
  - Color-coded section regions rendered directly on the waveform canvas.
  - Jump to any section by clicking its timeline block.
  - Active chord indicator synchronized in real-time as the song plays.
  - Tap tempo & metronome click to check the detected BPM with your ears.
  - Export analysis as JSON or Markdown chord chart.

---

## 🚀 Deploying to Vercel

### Option 1: Import via Vercel Dashboard (Recommended)
1. Push this repository to GitHub / GitLab / Bitbucket.
2. In [Vercel Dashboard](https://vercel.com/new), click **"Add New Project"** and select your repository.
3. In the **Environment Variables** section, add:
   - `GEMINI_API_KEY`: Your Gemini API key (from [Google AI Studio](https://aistudio.google.com/app/apikey)).
4. Click **Deploy**.

### Option 2: Deploy with Vercel CLI
```bash
npm install -g vercel
vercel
# When prompted, set GEMINI_API_KEY in project settings:
vercel env add GEMINI_API_KEY
```

> **Note**: If `GEMINI_API_KEY` is not set on the server, users can still enter their personal key in the web app via the **API Key** button in the header (stored securely in browser `localStorage`).

---

## 💻 Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variable**:
   Create `.env.local` based on `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

3. **Start the development server**:
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 15 (Turbopack, App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **AI**: `@google/genai` (Gemini 2.5 Flash multimodal)
- **Audio DSP**: Web Audio API (`AudioContext`, `OfflineAudioContext`)
- **Icons**: Lucide React
