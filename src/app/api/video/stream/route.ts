import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let filePath = searchParams.get("path");
    const filename = searchParams.get("name");

    const cwd = process.cwd();

    if (!filePath && filename) {
      filePath = path.join(cwd, "public", "uploads", filename);
      if (!fs.existsSync(filePath)) {
        filePath = path.join(cwd, "uploads", filename);
      }
      if (!fs.existsSync(filePath)) {
        filePath = path.join(cwd, "public", "rendered", filename);
      }
    }

    if (!filePath || !fs.existsSync(filePath)) {
      return new NextResponse("Video not found", { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.get("range");

    const contentType = filePath.endsWith(".webm")
      ? "video/webm"
      : filePath.endsWith(".mov")
      ? "video/quicktime"
      : "video/mp4";

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = end - start + 1;

      const fileStream = fs.createReadStream(filePath, { start, end });
      // Convert node stream to web readable stream
      const readableStream = new ReadableStream({
        start(controller) {
          fileStream.on("data", (chunk) => controller.enqueue(chunk));
          fileStream.on("end", () => controller.close());
          fileStream.on("error", (err) => controller.error(err));
        },
      });

      return new NextResponse(readableStream as any, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunksize.toString(),
          "Content-Type": contentType,
        },
      });
    } else {
      const fileStream = fs.createReadStream(filePath);
      const readableStream = new ReadableStream({
        start(controller) {
          fileStream.on("data", (chunk) => controller.enqueue(chunk));
          fileStream.on("end", () => controller.close());
          fileStream.on("error", (err) => controller.error(err));
        },
      });

      return new NextResponse(readableStream as any, {
        status: 200,
        headers: {
          "Content-Length": fileSize.toString(),
          "Content-Type": contentType,
          "Accept-Ranges": "bytes",
        },
      });
    }
  } catch (err: any) {
    console.error("Stream error:", err);
    return new NextResponse(err.message || "Failed to stream video", { status: 500 });
  }
}
