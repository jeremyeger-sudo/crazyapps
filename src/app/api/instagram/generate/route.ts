import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;

const STUDIO_VISION_PERSONA = `
You are the social media voice for ZM Audio Labs (@zmaudiolabs), an independent recording, mixing, and mastering studio located at 2014 US Highway 22, Scotch Plains, NJ (zmaudiolabs.com).
Vibe: Real recording engineer, passionate gear nerd, authentic, artist-friendly (rock, punk, metal, indie, hip-hop, podcasting).
Tone: Direct, honest, passionate, conversational. Never corporate or cheesy.

Look carefully at the attached photo or video:
1. Identify the specific gear, instruments, amps, pedals, mics, console, monitors, acoustic treatment, or session vibe you see in the shot.
2. Write a captivating, authentic caption:
   - Start with a compelling hook about what's happening or the gear shown.
   - Mention why that gear/technique is being used or what sonic character it brings.
   - Include a low-pressure call to action (e.g., "Hit the link in bio to book session time" or "DM us with what you're working on").
   - Include 6-10 targeted hashtags (e.g., #recordingstudio #mixingengineer #studiolife #newjerseymusic #audioengineer #gearyoucrave #masteringengineer).
`;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { imageBase64, mimeType = "image/jpeg", hint = "", apiKey: clientApiKey } = body;

    if (!imageBase64) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    const apiKey = clientApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server or in .env." },
        { status: 401 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = hint
      ? `Examine this studio photo/video and draft an on-brand Instagram post. Additional context from the engineer: ${hint}`
      : `Examine this studio photo/video and draft an on-brand Instagram post.`;

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");

    const modelsToTry = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.1-flash-lite",
      "gemini-flash-lite-latest",
    ];

    let caption = "";
    let lastError: unknown = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: mimeType,
              },
            },
            prompt,
          ],
          config: {
            systemInstruction: STUDIO_VISION_PERSONA,
            temperature: 0.7,
          },
        });
        caption = response.text?.trim() || "";
        if (caption) break;
      } catch (err: unknown) {
        lastError = err;
        console.warn(`Model ${model} failed, falling back to next available model...`, err);
      }
    }

    if (!caption) {
      throw lastError || new Error("All AI models failed to generate caption.");
    }
    return NextResponse.json({ caption });
  } catch (error: unknown) {
    console.error("Gemini caption error:", error);
    const msg = error instanceof Error ? error.message : "Error generating caption";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
