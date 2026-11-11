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
    }

    if (!videoPath || !fs.existsSync(videoPath)) {
      return NextResponse.json({ error: "Input video file not found." }, { status: 404 });
    }

    const renderedDir = path.join(process.cwd(), "public", "rendered");
    if (!fs.existsSync(renderedDir)) {
      fs.mkdirSync(renderedDir, { recursive: true });
    }

    const tmpDir = path.join(process.cwd(), "tmp");
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }

    const outputFilename = `reel_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.mp4`;
    const outputPath = path.join(renderedDir, outputFilename);

    const jobPayload = {
      input_path: videoPath,
      output_path: outputPath,
      start_time: typeof body.start === "number" ? body.start : null,
      end_time: typeof body.end === "number" ? body.end : null,
      aspect_ratio: body.aspectRatio || "9:16",
      fit_mode: body.fitMode || "blur",
      subtitles: Array.isArray(body.subtitles) && body.subtitles.length > 0 ? body.subtitles : null,
      subtitle_style: body.style || "hormozi",
      subtitle_position: body.position || "bottom",
    };

    const jobFilePath = path.join(tmpDir, `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.json`);
    fs.writeFileSync(jobFilePath, JSON.stringify(jobPayload, null, 2), "utf-8");

    const scriptPath = path.join(process.cwd(), "video_editor.py");
    const { stdout } = await execFileAsync("python3", [scriptPath, "render-job", jobFilePath], {
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    // Clean up temporary job file
    try {
      if (fs.existsSync(jobFilePath)) {
        fs.unlinkSync(jobFilePath);
      }
    } catch {}

    let jsonRes: any = {};
    try {
      let jsonStr = stdout.trim();
      if (jsonStr.includes("{")) {
        const startIdx = jsonStr.indexOf("{");
        const endIdx = jsonStr.lastIndexOf("}");
        jsonStr = jsonStr.slice(startIdx, endIdx + 1);
      }
      jsonRes = JSON.parse(jsonStr);
    } catch {
      jsonRes = { success: true };
    }

    const stats = fs.statSync(outputPath);

    return NextResponse.json({
      success: true,
      filename: outputFilename,
      downloadUrl: `/rendered/${outputFilename}`,
      localPath: outputPath,
      fileSizeBytes: stats.size,
      fileSizeMb: Number((stats.size / (1024 * 1024)).toFixed(2)),
    });
  } catch (error: any) {
    console.error("Render error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to render video with FFmpeg" },
      { status: 500 }
    );
  }
}
