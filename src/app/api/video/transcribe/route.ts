import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    let videoPath = body.videoPath;

    if (!videoPath && body.filename) {
      videoPath = path.join(process.cwd(), "public", "uploads", body.filename);
    }

    if (!videoPath || !fs.existsSync(videoPath)) {
      return NextResponse.json({ error: "Video file not found." }, { status: 404 });
    }

    const scriptPath = path.join(process.cwd(), "video_editor.py");
    const { stdout } = await execFileAsync("python3", [scriptPath, "transcribe", videoPath], {
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    // Find the JSON block in stdout
    let jsonStr = stdout.trim();
    if (jsonStr.includes("{")) {
      const startIdx = jsonStr.indexOf("{");
      const endIdx = jsonStr.lastIndexOf("}");
      jsonStr = jsonStr.slice(startIdx, endIdx + 1);
    }

    const data = JSON.parse(jsonStr);

    return NextResponse.json({
      success: true,
      transcript: data.full_transcript || "",
      segments: data.segments || [],
      highlights: data.highlights || [],
    });
  } catch (error: any) {
    console.error("Transcribe error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to transcribe audio with Gemini" },
      { status: 500 }
    );
  }
}
