import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const GRAPH_URL = "https://graph.facebook.com/v20.0";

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

const TOOLS = [
  {
    name: "publish_instagram_post",
    description:
      "Publishes a photo or video reel directly to the ZM Audio Labs Instagram feed (@zmaudiolabs). If caption is omitted, Gemini Multimodal Vision automatically analyzes the media and drafts an authentic caption.",
    inputSchema: {
      type: "object",
      properties: {
        media_url: {
          type: "string",
          description: "Public HTTPS URL of the image (JPEG/PNG) or video (MP4/MOV) to post.",
        },
        caption: {
          type: "string",
          description: "Optional custom caption. If not provided, Gemini generates one automatically.",
        },
        context_hint: {
          type: "string",
          description: "Optional notes from the engineer (e.g. 'tracking drums with Coles 4038', 'new tube compressor racked').",
        },
      },
      required: ["media_url"],
    },
  },
  {
    name: "generate_caption",
    description:
      "Analyzes a studio photo or video from a URL using Gemini Multimodal Vision and returns an authentic, gear-focused Instagram caption with hashtags without publishing.",
    inputSchema: {
      type: "object",
      properties: {
        media_url: {
          type: "string",
          description: "Public HTTPS URL of the image or video.",
        },
        context_hint: {
          type: "string",
          description: "Optional context notes about the session or equipment.",
        },
      },
      required: ["media_url"],
    },
  },
  {
    name: "get_recent_comments",
    description:
      "Fetches recent comments from ZM Audio Labs Instagram posts to check for engagement, questions, or bookings.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          description: "Number of recent posts to check (default 5).",
          default: 5,
        },
      },
    },
  },
  {
    name: "reply_to_comment",
    description: "Posts a public reply to a comment on a ZM Audio Labs Instagram post.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "string",
          description: "Instagram comment ID to reply to.",
        },
        reply_text: {
          type: "string",
          description: "The reply message body (under 250 characters, on-brand).",
        },
      },
      required: ["comment_id", "reply_text"],
    },
  },
  {
    name: "publish_instagram_reel",
    description:
      "Publishes an Instagram Reel to @zmaudiolabs with full control over custom cover/thumbnail, caption, and whether it appears on both the profile grid and Reels tab.",
    inputSchema: {
      type: "object",
      properties: {
        video_url: {
          type: "string",
          description: "Public HTTPS URL of the video (MP4/MOV).",
        },
        caption: {
          type: "string",
          description: "Caption text with hashtags.",
        },
        cover_url: {
          type: "string",
          description: "Optional public image URL for custom video cover/thumbnail.",
        },
        share_to_feed: {
          type: "boolean",
          description: "Whether to share the Reel to both the main profile grid and the Reels tab (default: true).",
          default: true,
        },
      },
      required: ["video_url"],
    },
  },
  {
    name: "publish_instagram_carousel",
    description:
      "Publishes a swipeable carousel post of 2 to 10 photos/videos to @zmaudiolabs with a unified caption.",
    inputSchema: {
      type: "object",
      properties: {
        media_urls: {
          type: "array",
          items: { type: "string" },
          description: "Array of 2-10 public HTTPS media URLs (images or videos).",
        },
        caption: {
          type: "string",
          description: "Caption for the carousel post.",
        },
      },
      required: ["media_urls"],
    },
  },
  {
    name: "get_account_profile",
    description:
      "Retrieves current ZM Audio Labs Instagram profile details, follower count, total post count, and bio.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_recent_posts",
    description:
      "Retrieves the latest posts published on @zmaudiolabs with permalinks, like counts, and comment counts.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          description: "Number of recent posts to retrieve (default 10).",
          default: 10,
        },
      },
    },
  },
  {
    name: "check_publishing_limit",
    description:
      "Checks the current 24-hour Instagram publishing quota and rate limit usage (out of 100 posts/day allowance).",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "hide_comment",
    description: "Hides or unhides a specific comment on a ZM Audio Labs post.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "string",
          description: "ID of the comment to hide or unhide.",
        },
        hide: {
          type: "boolean",
          description: "True to hide, False to unhide (default: true).",
          default: true,
        },
      },
      required: ["comment_id"],
    },
  },
  {
    name: "delete_comment",
    description: "Permanently deletes a spam, scam, or abusive comment from a ZM Audio Labs post.",
    inputSchema: {
      type: "object",
      properties: {
        comment_id: {
          type: "string",
          description: "ID of the comment to delete.",
        },
      },
      required: ["comment_id"],
    },
  },
  {
    name: "generate_reel_script",
    description:
      "Generates a high-retention 30-45s Instagram Reel script (hook, visual cues, voiceover, call-to-action) for studio sessions, gear reviews, or mixing tips.",
    inputSchema: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Topic or gear piece (e.g., 'analog summing mixer', 'mic placement on snare').",
        },
        tone: {
          type: "string",
          description: "Optional tone override (default: authentic, gear nerd, punchy).",
        },
      },
      required: ["topic"],
    },
  },
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// GET: Supports SSE stream or tool discovery
export async function GET(req: Request) {
  const url = new URL(req.url);
  const accept = req.headers.get("accept") || "";

  if (accept.includes("text/event-stream")) {
    const sessionId = Math.random().toString(36).substring(2);
    const postEndpoint = `${url.pathname}?sessionId=${sessionId}`;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(`event: endpoint\ndata: ${postEndpoint}\n\n`));
      },
    });

    return new Response(stream, {
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  // Regular JSON tool manifest
  return NextResponse.json(
    {
      name: "zmaudio-instagram",
      description: "ZM Audio Labs Instagram Studio Manager MCP Server",
      protocolVersion: "2024-11-05",
      tools: TOOLS,
    },
    { headers: CORS_HEADERS }
  );
}

async function handleToolCall(name: string, args: Record<string, any>) {
  const igUserId = process.env.INSTAGRAM_ACCOUNT_ID;
  const accessToken = process.env.META_ACCESS_TOKEN;
  const geminiApiKey = process.env.GEMINI_API_KEY;

  if (name === "generate_caption") {
    const { media_url, context_hint = "" } = args;
    if (!media_url) throw new Error("media_url is required");
    if (!geminiApiKey) throw new Error("GEMINI_API_KEY is not configured.");

    const res = await fetch(media_url);
    if (!res.ok) throw new Error(`Failed to fetch media from ${media_url}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    const mimeType = res.headers.get("content-type") || "image/jpeg";

    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const prompt = context_hint
      ? `Examine this studio photo/video and draft an on-brand Instagram post. Additional context: ${context_hint}`
      : `Examine this studio photo/video and draft an on-brand Instagram post.`;

    const modelsToTry = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.1-flash-lite",
      "gemini-flash-lite-latest",
    ];

    let caption = "";
    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: buffer.toString("base64"),
                mimeType,
              },
            },
            prompt,
          ],
          config: {
            systemInstruction: STUDIO_VISION_PERSONA,
            temperature: 0.7,
          },
        });
        caption = response.text || "";
        if (caption) break;
      } catch (err: any) {
        if (err?.status === 429 || String(err).includes("RESOURCE_EXHAUSTED")) {
          continue;
        }
        throw err;
      }
    }
    return caption.trim();
  }

  if (name === "publish_instagram_post") {
    const { media_url, context_hint = "" } = args;
    let caption = args.caption;

    if (!media_url) throw new Error("media_url is required");
    if (!igUserId || !accessToken) {
      throw new Error("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be configured.");
    }

    if (!caption && geminiApiKey) {
      try {
        caption = await handleToolCall("generate_caption", { media_url, context_hint });
      } catch {
        caption = "New sounds in the works at ZM Audio Labs. #zmaudiolabs #recordingstudio";
      }
    }

    const isVideo =
      media_url.endsWith(".mp4") || media_url.endsWith(".mov") || media_url.includes("video");

    const containerParams = new URLSearchParams({
      access_token: accessToken,
      caption: caption || "",
    });

    if (isVideo) {
      containerParams.append("media_type", "REELS");
      containerParams.append("video_url", media_url);
    } else {
      containerParams.append("image_url", media_url);
    }

    const containerRes = await fetch(`${GRAPH_URL}/${igUserId}/media`, {
      method: "POST",
      body: containerParams,
    });
    const containerData = await containerRes.json();
    if (!containerRes.ok || !containerData.id) {
      throw new Error(`Failed to create Instagram container: ${JSON.stringify(containerData)}`);
    }

    const creationId = containerData.id;

    // Poll readiness
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const checkRes = await fetch(
          `${GRAPH_URL}/${creationId}?fields=status_code&access_token=${accessToken}`
        );
        const checkData = await checkRes.json();
        if (checkData.status_code === "FINISHED") break;
      } catch {}
    }

    const publishParams = new URLSearchParams({
      creation_id: creationId,
      access_token: accessToken,
    });
    const publishRes = await fetch(`${GRAPH_URL}/${igUserId}/media_publish`, {
      method: "POST",
      body: publishParams,
    });
    const publishData = await publishRes.json();
    if (!publishRes.ok || !publishData.id) {
      throw new Error(`Failed to publish media: ${JSON.stringify(publishData)}`);
    }

    return `Successfully published live to @zmaudiolabs!\nPost ID: ${publishData.id}\nCaption:\n${caption}`;
  }

  if (name === "get_recent_comments") {
    const limit = args.limit || 5;
    if (!igUserId || !accessToken) {
      throw new Error("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be configured.");
    }

    const url = `${GRAPH_URL}/${igUserId}/media?fields=id,caption,timestamp,comments{id,text,from,timestamp,like_count}&limit=${limit}&access_token=${accessToken}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(`Meta API error: ${JSON.stringify(data)}`);

    const comments: any[] = [];
    for (const post of data.data || []) {
      for (const c of post.comments?.data || []) {
        comments.push({
          post_id: post.id,
          post_caption: post.caption,
          comment_id: c.id,
          username: c.from?.username,
          text: c.text,
          timestamp: c.timestamp,
        });
      }
    }
    return comments.length > 0 ? JSON.stringify(comments, null, 2) : "No recent comments found.";
  }

  if (name === "reply_to_comment") {
    const { comment_id, reply_text } = args;
    if (!comment_id || !reply_text) throw new Error("comment_id and reply_text are required.");
    if (!accessToken) throw new Error("META_ACCESS_TOKEN is required.");

    const res = await fetch(`${GRAPH_URL}/${comment_id}/replies`, {
      method: "POST",
      body: new URLSearchParams({
        message: reply_text,
        access_token: accessToken,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Failed to reply: ${JSON.stringify(data)}`);
    return `Replied successfully: ${JSON.stringify(data)}`;
  }

  if (name === "publish_instagram_reel") {
    const { video_url, caption = "", cover_url, share_to_feed = true } = args;
    if (!video_url) throw new Error("video_url is required");
    if (!igUserId || !accessToken) throw new Error("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be configured.");

    const params = new URLSearchParams({
      media_type: "REELS",
      video_url,
      caption,
      share_to_feed: share_to_feed ? "true" : "false",
      access_token: accessToken,
    });
    if (cover_url) params.append("cover_url", cover_url);

    const containerRes = await fetch(`${GRAPH_URL}/${igUserId}/media`, { method: "POST", body: params });
    const containerData = await containerRes.json();
    if (!containerRes.ok || !containerData.id) throw new Error(`Reel container error: ${JSON.stringify(containerData)}`);

    const creationId = containerData.id;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const checkRes = await fetch(`${GRAPH_URL}/${creationId}?fields=status_code&access_token=${accessToken}`);
      const checkData = await checkRes.json();
      if (checkData.status_code === "FINISHED") break;
      if (checkData.status_code === "ERROR") throw new Error(`Reel transcoding error: ${JSON.stringify(checkData)}`);
    }

    const pubRes = await fetch(`${GRAPH_URL}/${igUserId}/media_publish`, {
      method: "POST",
      body: new URLSearchParams({ creation_id: creationId, access_token: accessToken }),
    });
    const pubData = await pubRes.json();
    if (!pubRes.ok || !pubData.id) throw new Error(`Publish error: ${JSON.stringify(pubData)}`);
    return `Successfully published Reel to @zmaudiolabs! Post ID: ${pubData.id}`;
  }

  if (name === "publish_instagram_carousel") {
    const { media_urls = [], caption = "" } = args;
    if (media_urls.length < 2 || media_urls.length > 10) throw new Error("Carousel requires 2 to 10 media URLs.");
    if (!igUserId || !accessToken) throw new Error("Credentials not configured.");

    const childIds: string[] = [];
    for (const url of media_urls) {
      const isVid = url.endsWith(".mp4") || url.endsWith(".mov") || url.includes("video");
      const p = new URLSearchParams({ is_carousel_item: "true", access_token: accessToken });
      if (isVid) {
        p.append("media_type", "VIDEO");
        p.append("video_url", url);
      } else {
        p.append("image_url", url);
      }
      const cRes = await fetch(`${GRAPH_URL}/${igUserId}/media`, { method: "POST", body: p });
      const cData = await cRes.json();
      if (!cRes.ok || !cData.id) throw new Error(`Child container error: ${JSON.stringify(cData)}`);
      childIds.push(cData.id);
    }

    // Wait for children
    for (const cid of childIds) {
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const check = await (await fetch(`${GRAPH_URL}/${cid}?fields=status_code&access_token=${accessToken}`)).json();
        if (check.status_code === "FINISHED") break;
      }
    }

    const carRes = await fetch(`${GRAPH_URL}/${igUserId}/media`, {
      method: "POST",
      body: new URLSearchParams({
        media_type: "CAROUSEL",
        children: childIds.join(","),
        caption,
        access_token: accessToken,
      }),
    });
    const carData = await carRes.json();
    if (!carRes.ok || !carData.id) throw new Error(`Carousel container error: ${JSON.stringify(carData)}`);

    const pubRes = await fetch(`${GRAPH_URL}/${igUserId}/media_publish`, {
      method: "POST",
      body: new URLSearchParams({ creation_id: carData.id, access_token: accessToken }),
    });
    const pubData = await pubRes.json();
    return `Successfully published Carousel to @zmaudiolabs! Post ID: ${pubData.id} (${media_urls.length} slides)`;
  }

  if (name === "get_account_profile") {
    if (!igUserId || !accessToken) throw new Error("Credentials not configured.");
    const res = await fetch(
      `${GRAPH_URL}/${igUserId}?fields=id,username,name,biography,followers_count,follows_count,media_count,website&access_token=${accessToken}`
    );
    const data = await res.json();
    return JSON.stringify(data, null, 2);
  }

  if (name === "get_recent_posts") {
    const limit = args.limit || 10;
    if (!igUserId || !accessToken) throw new Error("Credentials not configured.");
    const res = await fetch(
      `${GRAPH_URL}/${igUserId}/media?fields=id,caption,media_type,like_count,comments_count,permalink,timestamp&limit=${limit}&access_token=${accessToken}`
    );
    const data = await res.json();
    return JSON.stringify(data.data || [], null, 2);
  }

  if (name === "check_publishing_limit") {
    if (!igUserId || !accessToken) throw new Error("Credentials not configured.");
    const res = await fetch(
      `${GRAPH_URL}/${igUserId}/content_publishing_limit?fields=config,quota_usage&access_token=${accessToken}`
    );
    const data = await res.json();
    return JSON.stringify(data, null, 2);
  }

  if (name === "hide_comment") {
    const { comment_id, hide = true } = args;
    if (!comment_id) throw new Error("comment_id is required.");
    if (!accessToken) throw new Error("META_ACCESS_TOKEN is required.");
    const res = await fetch(`${GRAPH_URL}/${comment_id}`, {
      method: "POST",
      body: new URLSearchParams({ hide: hide ? "true" : "false", access_token: accessToken }),
    });
    const data = await res.json();
    return `Comment ${comment_id} ${hide ? "hidden" : "unhidden"}: ${JSON.stringify(data)}`;
  }

  if (name === "delete_comment") {
    const { comment_id } = args;
    if (!comment_id) throw new Error("comment_id is required.");
    if (!accessToken) throw new Error("META_ACCESS_TOKEN is required.");
    const res = await fetch(`${GRAPH_URL}/${comment_id}?access_token=${accessToken}`, { method: "DELETE" });
    const data = await res.json();
    return `Comment ${comment_id} deleted: ${JSON.stringify(data)}`;
  }

  if (name === "generate_reel_script") {
    const { topic, tone = "authentic, gear nerd, punchy" } = args;
    if (!geminiApiKey) throw new Error("GEMINI_API_KEY is not configured.");
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const prompt = `Draft a high-retention 30-45s Instagram Reel script for ZM Audio Labs (@zmaudiolabs, 2014 US Highway 22, Scotch Plains, NJ).\nTopic: ${topic}\nTone: ${tone}\n\nInclude: 1. Hook (0-3s), 2. Visual actions & voiceover (4-25s), 3. Booking CTA (zmaudiolabs.com / DM), 4. Caption + hashtags.`;
    const res = await ai.models.generateContent({ model: "gemini-3.5-flash-lite", contents: prompt });
    return res.text || "";
  }

  throw new Error(`Unknown tool: ${name}`);
}

// POST: Handles standard JSON-RPC 2.0 MCP requests
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { id, method, params } = body;

    if (method === "initialize") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: { tools: {} },
            serverInfo: {
              name: "zmaudio-instagram",
              version: "1.0.0",
            },
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (method === "ping") {
      return NextResponse.json({ jsonrpc: "2.0", id, result: {} }, { headers: CORS_HEADERS });
    }

    if (method === "tools/list") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: { tools: TOOLS },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const text = await handleToolCall(toolName, toolArgs);
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: String(text) }],
              isError: false,
            },
          },
          { headers: CORS_HEADERS }
        );
      } catch (err: any) {
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: `Error: ${err.message || String(err)}` }],
              isError: true,
            },
          },
          { headers: CORS_HEADERS }
        );
      }
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method '${method}' not found` },
      },
      { headers: CORS_HEADERS }
    );
  } catch (e: any) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32700, message: `Parse error: ${e.message}` },
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
