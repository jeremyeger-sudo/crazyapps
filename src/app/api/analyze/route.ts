import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { SongAnalysis, SongSection } from "@/types/music";

export const maxDuration = 60; // Allow Vercel functions up to 60s

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      audioBase64,
      mimeType = "audio/wav",
      duration = 30,
      clipDuration,
      apiKey: clientApiKey,
    } = body;

    if (!audioBase64) {
      return NextResponse.json(
        { error: "No audio data provided. Please upload an MP3 or audio file." },
        { status: 400 }
      );
    }

    const apiKey = clientApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "No Gemini API key detected. Please add your GEMINI_API_KEY to your Vercel / .env.local environment variables, or click 'API Key' in the top right to provide one.",
          missingKey: true,
        },
        { status: 401 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemPrompt = `You are an expert music theorist and audio engineer.
Analyze this audio track and output a concise, structured JSON musical breakdown.

CRITICAL INSTRUCTIONS:
1. Identify the Musical Key (e.g. "C", "G", "D", "A", "E", "F", "Am", "Em", "Bm", "Dm") and Scale ("Major", "Minor", etc.).
2. Determine exact BPM (e.g. 120, 132, 95) and time signature ("4/4", "3/4", "6/8").
3. Determine the recurring core chord progression (e.g. ["G", "D", "Em", "C"]) and Roman numerals (e.g. "I - V - vi - IV").
4. Divide the ENTIRE song from 0s to the end into 5 to 9 musical sections (Intro, Verse 1, Pre-Chorus, Chorus 1, Verse 2, Chorus 2, Bridge, Outro).
5. For EVERY section, you MUST provide:
   - name (e.g. "Intro", "Verse 1", "Chorus 1")
   - type ("intro", "verse", "pre-chorus", "chorus", "bridge", "solo", "outro")
   - startTime (seconds) and endTime (seconds)
   - chords: array of chord symbols (e.g. ["G", "D", "Em", "C"])
   - description: 1 short sentence (under 12 words)
   - energy: 1 to 10
6. Keep all string descriptions extremely brief. NEVER output code, repetition loops, or layout tokens.`;

    const songDuration = duration || 180;
    const isClip = clipDuration && clipDuration < songDuration - 5;
    const prompt = isClip
      ? `Analyze this audio (clip: first ${Math.round(clipDuration)}s, total song: ${Math.round(songDuration)}s). Output key, scale, BPM, time signature, core progression, and 5-8 continuous song sections across the full song with chords.`
      : `Analyze this audio (${Math.round(songDuration)}s). Output key, scale, BPM, time signature, core progression, and 5-8 continuous song sections with chords.`;

    const candidateModels = ["gemini-3.6-flash", "gemini-3.7-flash", "gemini-2.5-flash"];
    let responseText = "";
    let lastError: unknown = null;

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: audioBase64,
                mimeType: mimeType || "audio/wav",
              },
            },
            prompt,
          ],
          config: {
            temperature: 0.1,
            maxOutputTokens: 8192,
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseJsonSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: "Song title or descriptive track name (under 40 chars)",
                },
                bpm: {
                  type: Type.INTEGER,
                  description: "Accurate tempo in Beats Per Minute (e.g. 120, 132, 95)",
                },
                bpmConfidence: {
                  type: Type.STRING,
                  description: "Confidence: high or medium",
                },
                timeSignature: {
                  type: Type.STRING,
                  description: "Time signature, e.g. 4/4 or 3/4 or 6/8",
                },
                key: {
                  type: Type.STRING,
                  description: "Root key, e.g. C, G, D, A, E, F, Am, Em, Bm",
                },
                scale: {
                  type: Type.STRING,
                  description: "Major or Minor",
                },
                camelotKey: {
                  type: Type.STRING,
                  description: "Camelot notation, e.g. 8B, 11A",
                },
                overallProgression: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Main recurring progression, e.g. ['G', 'D', 'Em', 'C']",
                },
                romanNumerals: {
                  type: Type.STRING,
                  description: "Harmonic roman numerals, e.g. I - V - vi - IV",
                },
                genre: {
                  type: Type.STRING,
                  description: "Musical genre (under 30 chars)",
                },
                mood: {
                  type: Type.STRING,
                  description: "Emotional mood (under 30 chars)",
                },
                energyScore: {
                  type: Type.INTEGER,
                  description: "Overall energy (1-10)",
                },
                summary: {
                  type: Type.STRING,
                  description: "Brief musical summary under 30 words",
                },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: {
                        type: Type.STRING,
                        description: "Intro, Verse 1, Pre-Chorus, Chorus 1, Verse 2, Bridge, Outro",
                      },
                      type: {
                        type: Type.STRING,
                        description: "intro, verse, pre-chorus, chorus, bridge, solo, outro",
                      },
                      startTime: {
                        type: Type.NUMBER,
                        description: "Start time in seconds",
                      },
                      endTime: {
                        type: Type.NUMBER,
                        description: "End time in seconds",
                      },
                      chords: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: "Chords played in this section, e.g. ['G', 'D', 'Em', 'C']",
                      },
                      description: {
                        type: Type.STRING,
                        description: "Brief 1-sentence description (under 15 words)",
                      },
                      energy: {
                        type: Type.INTEGER,
                        description: "Energy 1-10",
                      },
                    },
                    propertyOrdering: ["name", "type", "startTime", "endTime", "chords", "description"],
                  },
                },
                chordsTimeline: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      chord: { type: Type.STRING },
                      startTime: { type: Type.NUMBER },
                      endTime: { type: Type.NUMBER },
                      sectionName: { type: Type.STRING },
                    },
                    propertyOrdering: ["chord", "startTime", "endTime", "sectionName"],
                  },
                },
              },
              propertyOrdering: [
                "title",
                "bpm",
                "key",
                "scale",
                "timeSignature",
                "overallProgression",
                "sections",
              ],
            },
          },
        });

        if (response.text) {
          responseText = response.text;
          break;
        }
      } catch (err: unknown) {
        lastError = err;
        console.warn(`Model ${model} failed, trying next candidate:`, err);
      }
    }

    if (!responseText) {
      throw lastError || new Error("All Gemini audio models failed to process audio");
    }

    let analysis: SongAnalysis;
    try {
      analysis = JSON.parse(responseText);
    } catch {
      // Clean possible markdown formatting
      const cleaned = responseText.replace(/```json\n?|\n?```/g, "").trim();
      analysis = JSON.parse(cleaned);
    }

    // Sanitize string lengths to prevent any hallucination bleed
    if (analysis.title && analysis.title.length > 80) analysis.title = analysis.title.slice(0, 80);
    if (analysis.genre && analysis.genre.length > 50) analysis.genre = analysis.genre.slice(0, 50);
    if (analysis.mood && analysis.mood.length > 60) analysis.mood = analysis.mood.slice(0, 60);
    if (analysis.summary && analysis.summary.length > 300) analysis.summary = analysis.summary.slice(0, 300);

    analysis.tuning = "A440 Hz Standard";
    analysis.key = analysis.key?.trim() || "C";
    analysis.scale = analysis.scale?.trim() || "Major";
    analysis.timeSignature = analysis.timeSignature?.trim() || "4/4";
    analysis.bpm = typeof analysis.bpm === "number" && analysis.bpm >= 40 && analysis.bpm <= 260 ? analysis.bpm : 120;
    analysis.durationSeconds = songDuration;

    if (!analysis.overallProgression || !Array.isArray(analysis.overallProgression) || analysis.overallProgression.length === 0) {
      analysis.overallProgression = [analysis.key, "G", "Am", "F"];
    }

    // Ensure valid sections array
    if (!analysis.sections || !Array.isArray(analysis.sections) || analysis.sections.length === 0) {
      // Synthesize logical song sections across the full song duration
      const coreChords = analysis.overallProgression;
      const templates = [
        { name: "Intro", type: "intro", fraction: 0.1, energy: 3, desc: "Opening musical introduction" },
        { name: "Verse 1", type: "verse", fraction: 0.22, energy: 5, desc: "First verse introducing main groove" },
        { name: "Chorus 1", type: "chorus", fraction: 0.18, energy: 8, desc: "Main melodic hook and full energy" },
        { name: "Verse 2", type: "verse", fraction: 0.2, energy: 6, desc: "Second verse continuing the narrative" },
        { name: "Bridge", type: "bridge", fraction: 0.12, energy: 7, desc: "Melodic transition and dynamic shift" },
        { name: "Chorus 2", type: "chorus", fraction: 0.18, energy: 9, desc: "Climax chorus with driving percussion" },
      ];

      let t = 0;
      analysis.sections = templates.map((tmpl, idx) => {
        const secLen = +(tmpl.fraction * songDuration).toFixed(1);
        const start = t;
        const end = idx === templates.length - 1 ? songDuration : Math.min(songDuration, +(start + secLen).toFixed(1));
        t = end;

        return {
          id: `sec-${idx + 1}`,
          name: tmpl.name,
          type: tmpl.type as SongSection["type"],
          startTime: start,
          endTime: end,
          duration: +(end - start).toFixed(1),
          chords: coreChords,
          description: tmpl.desc,
          instrumentation: ["Drums", "Bass", "Guitar", "Vocals"],
          energy: tmpl.energy,
        };
      });
    } else {
      analysis.sections = analysis.sections.map((section: Partial<SongSection>, index: number) => ({
        id: `sec-${index + 1}`,
        name: section.name || `Section ${index + 1}`,
        type: (section.type as SongSection["type"]) || "other",
        startTime: typeof section.startTime === "number" ? Math.max(0, section.startTime) : index * 10,
        endTime:
          typeof section.endTime === "number"
            ? Math.min(songDuration, Math.max(section.startTime || 0, section.endTime))
            : Math.min(songDuration, (index + 1) * 10),
        duration: Math.max(
          0,
          (section.endTime || (index + 1) * 10) - (section.startTime || index * 10)
        ),
        chords: Array.isArray(section.chords) && section.chords.length > 0 ? section.chords : analysis.overallProgression,
        description: (section.description || "").slice(0, 100),
        instrumentation: Array.isArray(section.instrumentation) ? section.instrumentation : [],
        energy: section.energy || 5,
      }));
    }

    // Build or sanitize chordsTimeline
    if (!analysis.chordsTimeline || !Array.isArray(analysis.chordsTimeline) || analysis.chordsTimeline.length === 0) {
      analysis.chordsTimeline = [];
      analysis.sections.forEach((sec) => {
        if (sec.chords.length > 0) {
          const chordDur = (sec.endTime - sec.startTime) / sec.chords.length;
          sec.chords.forEach((chord, i) => {
            analysis.chordsTimeline.push({
              chord: chord.slice(0, 8),
              startTime: +(sec.startTime + i * chordDur).toFixed(2),
              endTime: +(sec.startTime + (i + 1) * chordDur).toFixed(2),
              sectionName: sec.name,
            });
          });
        }
      });
    }

    return NextResponse.json(analysis);
  } catch (error: unknown) {
    console.error("Audio analysis error:", error);
    const message = error instanceof Error ? error.message : "Failed to analyze audio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
