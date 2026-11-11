import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No video file provided." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const originalName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${Date.now()}_${originalName}`;

    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const targetPath = path.join(uploadsDir, uniqueName);
    fs.writeFileSync(targetPath, buffer);

    // Inspect video using video_editor.py info
    let info = {
      filename: uniqueName,
      duration: 0,
      width: 0,
      height: 0,
      aspect_ratio: "original",
      has_audio: true,
    };

    try {
      const scriptPath = path.join(process.cwd(), "video_editor.py");
      const { stdout } = await execFileAsync("python3", [scriptPath, "info", targetPath]);
      info = JSON.parse(stdout);
    } catch (e: any) {
      console.warn("Could not inspect video info with ffprobe:", e.message);
    }

    return NextResponse.json({
      success: true,
      file: {
        filename: uniqueName,
        originalName: file.name,
        path: targetPath,
        url: `/uploads/${uniqueName}`,
        size: buffer.length,
        duration: info.duration,
        width: info.width,
        height: info.height,
        aspectRatio: info.aspect_ratio,
        hasAudio: info.has_audio,
      },
    });
  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: error.message || "Failed to upload video" }, { status: 500 });
  }
}
