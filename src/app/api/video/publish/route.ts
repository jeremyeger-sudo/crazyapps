import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const maxDuration = 120;

const GRAPH_URL = "https://graph.facebook.com/v20.0";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      downloadUrl,
      videoPath: providedVideoPath,
      caption = "Dialing in sound at ZM Audio Labs 🎛️ #zmaudiolabs #recordingstudio",
    } = body;

    const igUserId = body.igUserId || process.env.INSTAGRAM_ACCOUNT_ID;
    const accessToken = body.accessToken || process.env.META_ACCESS_TOKEN;

    if (!igUserId || !accessToken) {
      return NextResponse.json(
        { error: "INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN are not configured." },
        { status: 401 }
      );
    }

    let filePath = providedVideoPath;
    if (!filePath && downloadUrl) {
      filePath = path.join(process.cwd(), "public", downloadUrl.replace(/^\//, ""));
    }

    if (!filePath || !fs.existsSync(filePath)) {
      return NextResponse.json({ error: "Video file not found for publishing." }, { status: 404 });
    }

    // Stage video buffer to temporary public host for Meta ingestion
    const fileBuffer = fs.readFileSync(filePath);
    const blob = new Blob([fileBuffer], { type: "video/mp4" });

    const stageFormData = new FormData();
    stageFormData.append("reqtype", "fileupload");
    stageFormData.append("time", "1h");
    stageFormData.append("fileToUpload", blob, `reel_${Date.now()}.mp4`);

    const stageRes = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", {
      method: "POST",
      body: stageFormData,
    });

    if (!stageRes.ok) {
      throw new Error(`Failed to stage video for Meta ingestion (${stageRes.status})`);
    }

    const publicUrl = (await stageRes.text()).trim();

    // 1. Create Media Container for Instagram Reel
    const containerParams = new URLSearchParams({
      access_token: accessToken,
      caption: caption,
      media_type: "REELS",
      video_url: publicUrl,
    });

    const containerRes = await fetch(`${GRAPH_URL}/${igUserId}/media?${containerParams.toString()}`, {
      method: "POST",
    });

    const containerData = await containerRes.json();
    if (!containerRes.ok || containerData.error) {
      throw new Error(containerData?.error?.message || "Failed to create Instagram reel container");
    }

    const creationId = containerData.id;

    // 2. Poll until Meta finishes processing the video
    let isFinished = false;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const statusRes = await fetch(`${GRAPH_URL}/${creationId}?fields=status_code&access_token=${accessToken}`);
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData?.status_code === "FINISHED") {
          isFinished = true;
          break;
        }
        if (statusData?.status_code === "ERROR") {
          throw new Error("Meta reported an error processing this video reel.");
        }
      }
    }

    if (!isFinished) {
      throw new Error("Video processing timed out on Meta servers.");
    }

    // 3. Publish the Container
    const publishParams = new URLSearchParams({
      creation_id: creationId,
      access_token: accessToken,
    });

    const publishRes = await fetch(`${GRAPH_URL}/${igUserId}/media_publish?${publishParams.toString()}`, {
      method: "POST",
    });

    const publishData = await publishRes.json();
    if (!publishRes.ok || publishData.error) {
      throw new Error(publishData?.error?.message || "Failed to publish reel to Instagram");
    }

    return NextResponse.json({
      success: true,
      postId: publishData.id,
      postUrl: `https://www.instagram.com/reel/${publishData.id}/`,
    });
  } catch (error: any) {
    console.error("Reel publish error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to publish reel to Instagram" },
      { status: 500 }
    );
  }
}
