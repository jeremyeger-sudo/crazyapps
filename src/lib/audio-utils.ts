/**
 * Audio processing utilities using the Web Audio API
 */

export function extractWaveformData(audioBuffer: AudioBuffer, numPoints = 250): number[] {
  const channelData = audioBuffer.getChannelData(0);
  const totalSamples = channelData.length;
  const blockSize = Math.floor(totalSamples / numPoints);
  const waveform: number[] = [];

  for (let i = 0; i < numPoints; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize; j++) {
      const val = Math.abs(channelData[start + j] || 0);
      if (val > max) {
        max = val;
      }
    }
    waveform.push(max);
  }

  // Normalize between 0.05 and 1
  const peak = Math.max(...waveform, 0.001);
  return waveform.map((v) => Math.max(0.06, v / peak));
}

/**
 * Converts an ArrayBuffer to a base64 string safely in chunks.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSz = 0x8000;
  for (let i = 0; i < len; i += chunkSz) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSz)));
  }
  return btoa(binary);
}

/**
 * Prepares audio payload guaranteed to stay under 2.5MB (< 3.3MB base64)
 * so it never exceeds Vercel or Next.js payload limits.
 */
export async function prepareAudioForAnalysis(
  file: File,
  audioBuffer: AudioBuffer
): Promise<{ base64: string; mimeType: string; duration: number; clipDuration: number }> {
  const totalDuration = audioBuffer.duration;

  // 1. If file is already compressed audio (MP3/M4A/AAC/OGG) and under 2.2 MB, send directly!
  const isCompressedFormat =
    file.type.match(/audio\/(mpeg|mp3|ogg|aac|m4a|webm)/i) ||
    file.name.match(/\.(mp3|m4a|aac|ogg|webm)$/i);

  if (isCompressedFormat && file.size <= 2.2 * 1024 * 1024) {
    const arrayBuffer = await file.arrayBuffer();
    const base64 = arrayBufferToBase64(arrayBuffer);
    return {
      base64,
      mimeType: file.type || "audio/mp3",
      duration: totalDuration,
      clipDuration: totalDuration,
    };
  }

  // 2. Otherwise downsample to compact mono PCM WAV capped at 1.8 MB (base64 ~2.4 MB)
  const maxClipSeconds = Math.min(totalDuration, 120); // up to 2 minutes
  const maxSamples = 880000; // max ~1.76 MB raw WAV
  let targetSampleRate = 8000;
  if (maxClipSeconds * targetSampleRate > maxSamples) {
    targetSampleRate = Math.floor(maxSamples / maxClipSeconds);
  }

  const { base64, mimeType, duration: renderedDuration } = await downsampleAndEncodeWav(
    audioBuffer,
    targetSampleRate,
    maxClipSeconds
  );

  return {
    base64,
    mimeType,
    duration: totalDuration,
    clipDuration: renderedDuration,
  };
}

/**
 * Encodes an AudioBuffer into a mono 16-bit PCM WAV file.
 * Kept strictly under 1.8MB to avoid Vercel 4.5MB request limit.
 */
export async function downsampleAndEncodeWav(
  audioBuffer: AudioBuffer,
  targetSampleRate = 8000,
  maxDurationSec = 120
): Promise<{ base64: string; mimeType: string; duration: number; sizeBytes: number }> {
  const duration = Math.min(audioBuffer.duration, maxDurationSec);
  const targetLength = Math.floor(duration * targetSampleRate);

  // Render to mono at target sample rate using OfflineAudioContext
  const offlineCtx = new (window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext)(
    1,
    targetLength,
    targetSampleRate
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  const monoData = renderedBuffer.getChannelData(0);

  // Convert float32 [-1, 1] to 16-bit PCM WAV
  const wavBuffer = createWavBuffer(monoData, targetSampleRate);
  const base64 = arrayBufferToBase64(wavBuffer);

  return {
    base64,
    mimeType: "audio/wav",
    duration,
    sizeBytes: wavBuffer.byteLength,
  };
}

function createWavBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  // RIFF identifier
  writeString(view, 0, "RIFF");
  // file length
  view.setUint32(4, 36 + samples.length * 2, true);
  // RIFF type
  writeString(view, 8, "WAVE");
  // format chunk identifier
  writeString(view, 12, "fmt ");
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw PCM)
  view.setUint16(20, 1, true);
  // channel count (1 = mono)
  view.setUint16(22, 1, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sampleRate * 1 channel * 2 bytes/sample)
  view.setUint32(28, sampleRate * 2, true);
  // block align (channel * 2 bytes)
  view.setUint16(32, 2, true);
  // bits per sample
  view.setUint16(34, 16, true);
  // data chunk identifier
  writeString(view, 36, "data");
  // data chunk length
  view.setUint32(40, samples.length * 2, true);

  // Write PCM samples
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return buffer;
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Fast client-side DSP tempo estimation using low-pass energy envelope and autocorrelation.
 * Useful for immediate user feedback while AI runs.
 */
export function estimateBpmClientDsp(audioBuffer: AudioBuffer): number {
  try {
    const rawData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const step = Math.floor(sampleRate / 100); // 100Hz energy resolution
    const numSteps = Math.min(Math.floor(rawData.length / step), 100 * 60); // inspect up to 60s
    const energy: number[] = new Array(numSteps);

    for (let i = 0; i < numSteps; i++) {
      let sum = 0;
      const start = i * step;
      for (let j = 0; j < step; j += 4) {
        const val = rawData[start + j] || 0;
        sum += val * val;
      }
      energy[i] = sum;
    }

    // Autocorrelation for BPM between 60 and 180 (lag in 100Hz ticks = 33 to 100)
    let bestLag = 50;
    let maxCorr = -1;

    for (let lag = 33; lag <= 100; lag++) {
      let corr = 0;
      const count = numSteps - lag;
      for (let i = 0; i < count; i += 2) {
        corr += energy[i] * energy[i + lag];
      }
      if (corr > maxCorr) {
        maxCorr = corr;
        bestLag = lag;
      }
    }

    const bpm = Math.round((60 * 100) / bestLag);
    return bpm >= 60 && bpm <= 200 ? bpm : 120;
  } catch {
    return 120;
  }
}

/**
 * Generates an expressive 30-second multi-instrument musical demo track
 * with Intro, Verse, Chorus, and Outro sections for instant testing.
 */
export async function generateDemoSong(): Promise<{ file: File; arrayBuffer: ArrayBuffer }> {
  const sampleRate = 44100;
  const duration = 30; // 30 seconds
  const offlineCtx = new (window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext)(
    2,
    sampleRate * duration,
    sampleRate
  );

  const bpm = 120;
  const beatTime = 60 / bpm; // 0.5s per beat
  const barTime = beatTime * 4; // 2.0s per bar

  // Helper note frequency
  const noteFreq = (note: string): number => {
    const notes: Record<string, number> = {
      C3: 130.81, E3: 164.81, G3: 196.0, A3: 220.0, B3: 246.94,
      C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
      C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99,
    };
    return notes[note] || 440;
  };

  // Section 1: Intro (0s - 8s, 4 bars): gentle synth plucks (C - G - Am - F)
  const introChords = [
    ["C4", "E4", "G4"], // C Major
    ["G3", "B3", "D4"], // G Major
    ["A3", "C4", "E4"], // A Minor
    ["F3", "A3", "C4"], // F Major
  ];

  introChords.forEach((chordNotes, barIdx) => {
    const barStart = barIdx * barTime;
    chordNotes.forEach((note, noteIdx) => {
      // Plucked arpeggio
      for (let beat = 0; beat < 4; beat++) {
        const time = barStart + beat * beatTime + noteIdx * 0.12;
        const osc = offlineCtx.createOscillator();
        const gain = offlineCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(noteFreq(note), time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.exponentialRampToValueAtTime(0.12, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);

        osc.connect(gain);
        gain.connect(offlineCtx.destination);
        osc.start(time);
        osc.stop(time + 0.45);
      }
    });
  });

  // Section 2: Verse (8s - 18s, 5 bars): Bass + Chords + Kick/Snare pulse
  const verseChords = [
    { notes: ["C4", "E4", "G4"], bass: "C3" },
    { notes: ["G3", "B3", "D4"], bass: "G3" },
    { notes: ["A3", "C4", "E4"], bass: "A3" },
    { notes: ["F3", "A3", "C4"], bass: "F3" },
    { notes: ["G3", "B3", "D4"], bass: "G3" },
  ];

  verseChords.forEach((bar, barIdx) => {
    const barStart = 8 + barIdx * barTime;
    // Bass note
    const bassOsc = offlineCtx.createOscillator();
    const bassGain = offlineCtx.createGain();
    bassOsc.type = "sawtooth";
    bassOsc.frequency.setValueAtTime(noteFreq(bar.bass) / 2, barStart);
    bassGain.gain.setValueAtTime(0.18, barStart);
    bassGain.gain.exponentialRampToValueAtTime(0.01, barStart + barTime * 0.9);
    bassOsc.connect(bassGain);
    bassGain.connect(offlineCtx.destination);
    bassOsc.start(barStart);
    bassOsc.stop(barStart + barTime);

    // Warm chords
    bar.notes.forEach((note) => {
      const osc = offlineCtx.createOscillator();
      const gain = offlineCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(noteFreq(note), barStart);
      gain.gain.setValueAtTime(0.08, barStart);
      gain.gain.exponentialRampToValueAtTime(0.02, barStart + barTime * 0.9);
      osc.connect(gain);
      gain.connect(offlineCtx.destination);
      osc.start(barStart);
      osc.stop(barStart + barTime);
    });

    // Beats: 4 kicks
    for (let beat = 0; beat < 4; beat++) {
      const t = barStart + beat * beatTime;
      // Kick drum
      const kickOsc = offlineCtx.createOscillator();
      const kickGain = offlineCtx.createGain();
      kickOsc.frequency.setValueAtTime(120, t);
      kickOsc.frequency.exponentialRampToValueAtTime(35, t + 0.15);
      kickGain.gain.setValueAtTime(0.3, t);
      kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      kickOsc.connect(kickGain);
      kickGain.connect(offlineCtx.destination);
      kickOsc.start(t);
      kickOsc.stop(t + 0.25);
    }
  });

  // Section 3: Chorus (18s - 26s, 4 bars): High energy, lead synth, driving beat
  const chorusChords = [
    { notes: ["F4", "A4", "C5"], bass: "F3", lead: "C5" },
    { notes: ["G4", "B4", "D5"], bass: "G3", lead: "D5" },
    { notes: ["A4", "C5", "E5"], bass: "A3", lead: "E5" },
    { notes: ["C4", "E4", "G4"], bass: "C3", lead: "G5" },
  ];

  chorusChords.forEach((bar, barIdx) => {
    const barStart = 18 + barIdx * barTime;

    // Driving bass 8th notes
    for (let eighth = 0; eighth < 8; eighth++) {
      const t = barStart + eighth * (beatTime / 2);
      const bOsc = offlineCtx.createOscillator();
      const bGain = offlineCtx.createGain();
      bOsc.type = "sawtooth";
      bOsc.frequency.setValueAtTime(noteFreq(bar.bass) / 2, t);
      bGain.gain.setValueAtTime(0.2, t);
      bGain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
      bOsc.connect(bGain);
      bGain.connect(offlineCtx.destination);
      bOsc.start(t);
      bOsc.stop(t + 0.23);
    }

    // Lead synth melody
    const leadOsc = offlineCtx.createOscillator();
    const leadGain = offlineCtx.createGain();
    leadOsc.type = "square";
    leadOsc.frequency.setValueAtTime(noteFreq(bar.lead), barStart);
    leadGain.gain.setValueAtTime(0.09, barStart);
    leadGain.gain.exponentialRampToValueAtTime(0.02, barStart + barTime * 0.8);
    leadOsc.connect(leadGain);
    leadGain.connect(offlineCtx.destination);
    leadOsc.start(barStart);
    leadOsc.stop(barStart + barTime);
  });

  // Section 4: Outro (26s - 30s): Soft resolve to C Major
  const outroStart = 26;
  ["C3", "C4", "E4", "G4", "C5"].forEach((note) => {
    const osc = offlineCtx.createOscillator();
    const gain = offlineCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(noteFreq(note), outroStart);
    gain.gain.setValueAtTime(0.12, outroStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, 30);
    osc.connect(gain);
    gain.connect(offlineCtx.destination);
    osc.start(outroStart);
    osc.stop(30);
  });

  const rendered = await offlineCtx.startRendering();
  const wavBytes = createWavBuffer(rendered.getChannelData(0), sampleRate);
  const blob = new Blob([wavBytes], { type: "audio/wav" });
  const file = new File([blob], "summer_vibes_demo.wav", { type: "audio/wav" });

  return { file, arrayBuffer: wavBytes };
}
