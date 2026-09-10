export type SectionType =
  | "intro"
  | "verse"
  | "pre-chorus"
  | "chorus"
  | "bridge"
  | "solo"
  | "outro"
  | "drop"
  | "instrumental"
  | "other";

export interface SongSection {
  id: string;
  name: string;
  type: SectionType;
  startTime: number; // in seconds
  endTime: number; // in seconds
  duration: number; // in seconds
  chords: string[];
  description: string;
  instrumentation?: string[];
  energy?: number; // 1-10 scale
}

export interface ChordEvent {
  chord: string;
  startTime: number;
  endTime: number;
  sectionName: string;
}

export interface SongAnalysis {
  title: string;
  bpm: number;
  bpmConfidence?: "high" | "medium" | "low";
  timeSignature: string;
  key: string;
  scale: string;
  durationSeconds: number;
  camelotKey?: string;
  overallProgression: string[];
  romanNumerals?: string;
  tuning?: string;
  genre: string;
  mood: string;
  energyScore?: number;
  summary: string;
  sections: SongSection[];
  chordsTimeline: ChordEvent[];
}

export interface AudioAnalysisProgress {
  stage: "decoding" | "compressing" | "dsp-analyzing" | "ai-analyzing" | "complete" | "error";
  progress: number; // 0 to 100
  message: string;
}
