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

    const systemPrompt = `You are a world-class audio engineer and music theorist. 
Listen to this audio track and perform an accurate, comprehensive musical analysis.
Identify the exact BPM (tempo), Musical Key & Scale, Time Signature, and a section-by-section breakdown of the song structure (Intro, Verse, Pre-Chorus, Chorus, Bridge, Solo, Outro, etc.) with precise start and end timestamps in seconds.
For each section, specify the chord progression (e.g. ["C", "G", "Am", "F"]), musical instrumentation, energy level, and description.
Also extract a chronological chordsTimeline marking when each chord occurs.`;

    const isClip = clipDuration && clipDuration < duration - 5;
    const prompt = isClip
      ? `Analyze this audio track (audio clip: first ${Math.round(clipDuration)}s, total song length: ${Math.round(duration)}s). Return the musical key, scale, exact BPM, time signature, song structure across the song with timestamps and chords for every section, and chronological chord events.`
      : `Analyze this audio track (approx ${Math.round(duration)} seconds long). Return the musical key, scale, exact BPM, time signature, song structure with timestamps and chords for every section, and chronological chord events.`;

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
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseJsonSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: "Inferred song title or stylistic name",
                },
                bpm: {
                  type: Type.INTEGER,
                  description: "Accurate tempo in Beats Per Minute (e.g. 120, 128, 95)",
                },
                bpmConfidence: {
                  type: Type.STRING,
                  description: "Confidence level: high, medium, or low",
                },
                timeSignature: {
                  type: Type.STRING,
                  description: "Meter/time signature, e.g. 4/4, 3/4, 6/8",
                },
                key: {
                  type: Type.STRING,
                  description: "Root musical key, e.g. C, F#, Bb, A, etc.",
                },
                scale: {
                  type: Type.STRING,
                  description: "Scale mode: Major, Minor, Dorian, Mixolydian, etc.",
                },
                camelotKey: {
                  type: Type.STRING,
                  description: "Camelot wheel key notation, e.g. 8B, 11A",
                },
                overallProgression: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Main recurring chord progression, e.g. ['C', 'G', 'Am', 'F']",
                },
                romanNumerals: {
                  type: Type.STRING,
                  description: "Harmonic roman numeral analysis, e.g. I - V - vi - IV",
                },
                tuning: {
                  type: Type.STRING,
                  description: "Reference pitch / tuning, e.g. A440 Hz Standard",
                },
                genre: {
                  type: Type.STRING,
                  description: "Musical genre / style",
                },
                mood: {
                  type: Type.STRING,
                  description: "Emotional mood and feel of the song",
                },
                energyScore: {
                  type: Type.INTEGER,
                  description: "Overall energy rating from 1 to 10",
                },
                summary: {
                  type: Type.STRING,
                  description: "Brief professional summary of the musical composition and structure",
                },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: {
                        type: Type.STRING,
                        description: "Section name, e.g. Intro, Verse 1, Pre-Chorus, Chorus 1, Bridge, Outro",
                      },
                      type: {
                        type: Type.STRING,
                        description: "intro, verse, pre-chorus, chorus, bridge, solo, outro, drop, instrumental, other",
                      },
                      startTime: {
                        type: Type.NUMBER,
                        description: "Start time in seconds from beginning of audio",
                      },
                      endTime: {
                        type: Type.NUMBER,
                        description: "End time in seconds from beginning of audio",
                      },
                      chords: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: "List of chords played during this section, e.g. ['C', 'G', 'Am', 'F']",
                      },
                      description: {
                        type: Type.STRING,
                        description: "Musical characteristics, dynamics, vocal presence, or instrumentation",
                      },
                      instrumentation: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: "Key instruments heard in this section",
                      },
                      energy: {
                        type: Type.INTEGER,
                        description: "Energy level of this section (1-10)",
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
      // Fallback in case of markdown formatting
      const cleaned = responseText.replace(/```json\n?|\n?```/g, "").trim();
      analysis = JSON.parse(cleaned);
    }

    // Sanitize and ensure valid duration and section IDs
    analysis.durationSeconds = duration;
    if (!analysis.sections || !Array.isArray(analysis.sections)) {
      analysis.sections = [];
    }

    analysis.sections = analysis.sections.map((section: Partial<SongSection>, index: number) => ({
      id: `sec-${index + 1}`,
      name: section.name || `Section ${index + 1}`,
      type: (section.type as SongSection["type"]) || "other",
      startTime: typeof section.startTime === "number" ? Math.max(0, section.startTime) : index * 10,
      endTime:
        typeof section.endTime === "number"
          ? Math.min(duration, Math.max(section.startTime || 0, section.endTime))
          : Math.min(duration, (index + 1) * 10),
      duration: Math.max(
        0,
        (section.endTime || (index + 1) * 10) - (section.startTime || index * 10)
      ),
      chords: Array.isArray(section.chords) ? section.chords : [],
      description: section.description || "",
      instrumentation: Array.isArray(section.instrumentation) ? section.instrumentation : [],
      energy: section.energy || 5,
    }));

    if (!analysis.chordsTimeline || !Array.isArray(analysis.chordsTimeline)) {
      // Generate synthetic chord timeline from sections if empty
      analysis.chordsTimeline = [];
      analysis.sections.forEach((sec) => {
        if (sec.chords.length > 0) {
          const chordDur = (sec.endTime - sec.startTime) / sec.chords.length;
          sec.chords.forEach((chord, i) => {
            analysis.chordsTimeline.push({
              chord,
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
