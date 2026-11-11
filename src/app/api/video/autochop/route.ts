import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const maxDuration = 180;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    let videoPath = body.videoPath;

    if (!videoPath && body.filename) {
      videoPath = path.join(process.cwd(), "public", "uploads", body.filename);
      if (!fs.existsSync(videoPath)) {
        videoPath = path.join(process.cwd(), "uploads", body.filename);
      }
    }

    if (!videoPath || !fs.existsSync(videoPath)) {
      return NextResponse.json({ error: "Video file not found." }, { status: 404 });
    }

    // Check if we already have precomputed mix bus analysis for Spec Kay
    const analysisFile = path.join(process.cwd(), "tmp", "mix_bus_analysis.json");
    if (videoPath.includes("Spec Kay") && fs.existsSync(analysisFile)) {
      const raw = fs.readFileSync(analysisFile, "utf-8");
      let data = JSON.parse(raw);
      if (Array.isArray(data)) data = data[0];

      const clips = (data.plugins || []).map((p: any) => ({
        title: p.name,
        start: p.start_sec,
        end: p.end_sec,
        duration: p.end_sec - p.start_sec,
        hook: p.hook,
        summary: p.settings_summary,
      }));

      // Add overall mix bus clip
      if (data.mix_bus_overall) {
        clips.unshift({
          title: "The Complete Mix Bus Philosophy & Signal Chain",
          start: data.mix_bus_overall.start_sec,
          end: Math.min(data.mix_bus_overall.start_sec + 64, data.mix_bus_overall.end_sec),
          duration: 64,
          hook: "Every great mix starts at the top of the mix bus.",
          summary: "Overview of the top-down mixing approach and signal flow.",
        });
      }

      return NextResponse.json({
        success: true,
        clips,
        source: "cached_analysis",
      });
    }

    // Otherwise run Gemini transcription & highlight extraction
    const scriptPath = path.join(process.cwd(), "video_editor.py");
    const { stdout } = await execFileAsync("python3", [scriptPath, "transcribe", videoPath], {
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let jsonStr = stdout.trim();
    if (jsonStr.includes("{")) {
      const startIdx = jsonStr.indexOf("{");
      const endIdx = jsonStr.lastIndexOf("}");
      jsonStr = jsonStr.slice(startIdx, endIdx + 1);
    }

    const data = JSON.parse(jsonStr);
    const clips = (data.highlights || []).map((h: any) => ({
      title: h.title,
      start: h.start,
      end: h.end,
      duration: Number((h.end - h.start).toFixed(1)),
      hook: h.hook || h.summary || "",
      summary: h.summary || "",
    }));

    return NextResponse.json({
      success: true,
      clips,
      transcript: data.full_transcript,
      segments: data.segments,
    });
  } catch (error: any) {
    console.error("Auto-chop error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to auto-chop video with AI" },
      { status: 500 }
    );
  }
}
