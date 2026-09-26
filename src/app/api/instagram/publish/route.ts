import { NextResponse } from "next/server";

export const maxDuration = 60;

const GRAPH_URL = "https://graph.facebook.com/v20.0";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      publicUrl: providedPublicUrl,
      imageBase64,
      mimeType = "image/jpeg",
      caption = "",
      isVideo: providedIsVideo,
    } = body;

    const igUserId = body.igUserId || process.env.INSTAGRAM_ACCOUNT_ID;
    const accessToken = body.accessToken || process.env.META_ACCESS_TOKEN;

    if (!igUserId || !accessToken) {
      return NextResponse.json(
        {
          error:
            "INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN are not configured on Vercel or provided in settings.",
        },
        { status: 401 }
      );
    }

    let publicUrl = providedPublicUrl;

    if (!publicUrl) {
      if (!imageBase64) {
        return NextResponse.json({ error: "No image or media URL provided." }, { status: 400 });
      }

      // Convert Base64 to Buffer/Blob for temporary hosting so Meta can ingest
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const buffer = Buffer.from(cleanBase64, "base64");

      const isVid =
        providedIsVideo ?? (mimeType.startsWith("video/") || mimeType.includes("mp4") || mimeType.includes("mov"));
      const extension = isVid ? "mp4" : "jpg";
      const finalMime = isVid ? "video/mp4" : "image/jpeg";

      const formData = new FormData();
      const blob = new Blob([buffer], { type: finalMime });
      formData.append("file", blob, `upload.${extension}`);

      const stageFormData = new FormData();
      stageFormData.append("reqtype", "fileupload");
      stageFormData.append("time", "1h");
      stageFormData.append("fileToUpload", blob, `studio_post.${extension}`);

      const stageRes = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", {
        method: "POST",
        body: stageFormData,
      });

      if (!stageRes.ok) {
        throw new Error(`Failed to stage media for Meta ingestion (${stageRes.status})`);
      }

      publicUrl = (await stageRes.text()).trim();
    }

    const isVideo =
      providedIsVideo ?? (mimeType.startsWith("video/") || publicUrl.endsWith(".mp4") || publicUrl.endsWith(".mov"));
    const containerParams = new URLSearchParams({
      access_token: accessToken,
      caption: caption,
    });

    if (isVideo) {
      containerParams.append("media_type", "REELS");
      containerParams.append("video_url", publicUrl);
      containerParams.append("share_to_feed", "true");
    } else {
      containerParams.append("image_url", publicUrl);
    }

    const containerRes = await fetch(`${GRAPH_URL}/${igUserId}/media?${containerParams.toString()}`, {
      method: "POST",
    });

    const containerData = await containerRes.json();
    if (!containerRes.ok || containerData.error) {
      throw new Error(containerData?.error?.message || "Failed to create Instagram media container");
    }

    const creationId = containerData.id;

    // Poll until Meta has finished downloading and transcoding media
    const maxPolls = isVideo ? 20 : 10;
    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const statusRes = await fetch(`${GRAPH_URL}/${creationId}?fields=status_code&access_token=${accessToken}`);
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData?.status_code === "FINISHED") {
          break;
        }
        if (statusData?.status_code === "ERROR") {
          throw new Error("Meta reported an error processing this media. Please ensure the format is supported (MP4/MOV H.264 or JPEG).");
        }
      }
    }

    // 2. Publish Media Container
    const publishParams = new URLSearchParams({
      creation_id: creationId,
      access_token: accessToken,
    });

    const publishRes = await fetch(`${GRAPH_URL}/${igUserId}/media_publish?${publishParams.toString()}`, {
      method: "POST",
    });

    const publishData = await publishRes.json();
    if (!publishRes.ok || publishData.error) {
      throw new Error(publishData?.error?.message || "Failed to publish post to Instagram");
    }

    return NextResponse.json({
      success: true,
      postId: publishData.id,
      postUrl: `https://www.instagram.com/p/${publishData.id}/`,
    });
  } catch (error: unknown) {
    console.error("Instagram publish error:", error);
    const msg = error instanceof Error ? error.message : "Error publishing to Instagram";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
