import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cwd = process.cwd();

    const uploadsDir = path.join(cwd, "public", "uploads");
    const localUploadsDir = path.join(cwd, "uploads");

    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Auto-symlink any files from uploads/ into public/uploads/
    if (fs.existsSync(localUploadsDir)) {
      const localFiles = fs.readdirSync(localUploadsDir);
      for (const f of localFiles) {
        if (f.endsWith(".mp4") || f.endsWith(".mov") || f.endsWith(".webm")) {
          const src = path.join(localUploadsDir, f);
          const dest = path.join(uploadsDir, f);
          if (!fs.existsSync(dest)) {
            try {
              fs.symlinkSync(src, dest);
            } catch {
              try {
                fs.copyFileSync(src, dest);
              } catch {}
            }
          }
        }
      }
    }

    const uploadedFiles: any[] = [];
    const seenNames = new Set<string>();

    const scanDir = (dirPath: string) => {
      if (fs.existsSync(dirPath)) {
        const files = fs.readdirSync(dirPath);
        for (const file of files) {
          if (
            (file.endsWith(".mp4") || file.endsWith(".mov") || file.endsWith(".webm")) &&
            !seenNames.has(file)
          ) {
            seenNames.add(file);
            const fullPath = path.join(dirPath, file);
            const stats = fs.statSync(fullPath);
            uploadedFiles.push({
              name: file,
              path: fullPath,
              url: `/api/video/stream?path=${encodeURIComponent(fullPath)}`,
              staticUrl: `/uploads/${encodeURIComponent(file)}`,
              sizeMb: Number((stats.size / (1024 * 1024)).toFixed(2)),
              mtime: stats.mtime,
            });
          }
        }
      }
    };

    scanDir(uploadsDir);
    scanDir(localUploadsDir);

    // 2. Scan rendered reels
    const renderedDir = path.join(cwd, "public", "rendered");
    const renderedFiles: any[] = [];
    if (fs.existsSync(renderedDir)) {
      const files = fs.readdirSync(renderedDir);
      for (const file of files) {
        if (file.endsWith(".mp4")) {
          const fullPath = path.join(renderedDir, file);
          const stats = fs.statSync(fullPath);
          renderedFiles.push({
            name: file,
            path: fullPath,
            url: `/rendered/${encodeURIComponent(file)}`,
            streamUrl: `/api/video/stream?path=${encodeURIComponent(fullPath)}`,
            sizeMb: Number((stats.size / (1024 * 1024)).toFixed(2)),
            mtime: stats.mtime,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      uploads: uploadedFiles,
      rendered: renderedFiles.sort((a, b) => b.mtime - a.mtime),
    });
  } catch (error: any) {
    console.error("Library scan error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
