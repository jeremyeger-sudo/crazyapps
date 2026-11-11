#!/usr/bin/env python3
"""
ZM Audio Labs - Instagram & Meta Ads Studio Manager MCP Server
Speaks Model Context Protocol (MCP) over Stdio.

Allows any MCP-compatible AI (Antigravity, Gemini, Claude, Cursor) to:
- Inspect studio photos/videos and auto-generate on-brand captions
- Publish photos and reels directly to @zmaudiolabs
- Fetch recent comments on studio posts and reply directly
- Check daemon status & activity log
- Meta Ads: Inspect ad account health, list campaigns/metrics, create localized lead drafts, toggle campaign status
"""

import json
import os
import sys
import time
from typing import Any, Dict

# Ensure repository root is on sys.path
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(SCRIPT_DIR, ".env"))

import ig_tools
import auto_post
import meta_ads


def log_err(msg: str):
    """MCP standard: stdout is strictly reserved for JSON-RPC messages; logs must go to stderr."""
    sys.stderr.write(f"[zmaudio-mcp] {msg}\n")
    sys.stderr.flush()


TOOLS = [
    {
        "name": "publish_instagram_post",
        "description": "Publishes a photo or video (Reel) to the @zmaudiolabs Instagram account with a verified caption and hashtags.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "Absolute path to the image (.jpg/.png) or video (.mp4/.mov) file on disk.",
                },
                "caption": {
                    "type": "string",
                    "description": "Optional caption with hashtags. If not provided, Gemini generates one automatically.",
                },
                "context_hint": {
                    "type": "string",
                    "description": "Optional context/notes from the engineer (e.g., 'tracking drums with Coles 4038', 'custom DIY rack').",
                },
            },
            "required": ["file_path"],
        },
    },
    {
        "name": "generate_caption",
        "description": "Analyzes a studio photo or video using Gemini Multimodal Vision and writes an authentic, gear-focused caption with hashtags for ZM Audio Labs without publishing.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "Absolute path to the local image or video file.",
                },
                "context_hint": {
                    "type": "string",
                    "description": "Optional background notes about the gear, artist, or session.",
                },
            },
            "required": ["file_path"],
        },
    },
    {
        "name": "get_recent_comments",
        "description": "Fetches recent comments from ZM Audio Labs Instagram posts to inspect inquiries, compliments, or booking questions.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {
                    "type": "integer",
                    "description": "Number of recent posts to check (default 5).",
                    "default": 5,
                }
            },
        },
    },
    {
        "name": "reply_to_comment",
        "description": "Publishes a public reply to a comment on a ZM Audio Labs Instagram post.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "comment_id": {
                    "type": "string",
                    "description": "Instagram comment ID to reply to.",
                },
                "reply_text": {
                    "type": "string",
                    "description": "The message body to reply with (under 250 characters, on-brand).",
                },
            },
            "required": ["comment_id", "reply_text"],
        },
    },
    {
        "name": "publish_instagram_reel",
        "description": "Publishes an Instagram Reel to @zmaudiolabs with full control over custom cover/thumbnail, caption, and whether it appears on both the profile grid and the Reels tab.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "Absolute path to the video file (.mp4 or .mov).",
                },
                "caption": {
                    "type": "string",
                    "description": "Caption text with hashtags.",
                },
                "cover_file_path": {
                    "type": "string",
                    "description": "Optional local image path for custom video cover/thumbnail.",
                },
                "share_to_feed": {
                    "type": "boolean",
                    "description": "Whether to share the Reel to both the main Feed profile grid and the Reels tab (default: true).",
                    "default": True,
                },
            },
            "required": ["file_path"],
        },
    },
    {
        "name": "publish_instagram_carousel",
        "description": "Publishes a swipeable carousel post of 2 to 10 photos/videos to @zmaudiolabs with a unified caption.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_paths": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Array of 2-10 absolute local file paths to include in the carousel.",
                },
                "caption": {
                    "type": "string",
                    "description": "Caption for the carousel post.",
                },
            },
            "required": ["file_paths"],
        },
    },
    {
        "name": "get_account_profile",
        "description": "Retrieves the current ZM Audio Labs Instagram profile details, follower count, total post count, and bio.",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "get_recent_posts",
        "description": "Retrieves the latest posts published on @zmaudiolabs with permalinks, like counts, and comment counts.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {
                    "type": "integer",
                    "description": "Number of recent posts to retrieve (default 10).",
                    "default": 10,
                }
            },
        },
    },
    {
        "name": "check_publishing_limit",
        "description": "Checks the current 24-hour Instagram publishing quota and rate limit usage (out of 100 posts/day allowance).",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "hide_comment",
        "description": "Hides or unhides a specific comment on a ZM Audio Labs post.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "comment_id": {
                    "type": "string",
                    "description": "ID of the comment to hide or unhide.",
                },
                "hide": {
                    "type": "boolean",
                    "description": "True to hide the comment from public view, False to unhide (default: true).",
                    "default": True,
                },
            },
            "required": ["comment_id"],
        },
    },
    {
        "name": "delete_comment",
        "description": "Permanently deletes a spam, scam, or abusive comment from a ZM Audio Labs post.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "comment_id": {
                    "type": "string",
                    "description": "ID of the comment to delete.",
                },
            },
            "required": ["comment_id"],
        },
    },
    {
        "name": "generate_reel_script",
        "description": "Generates a high-retention 30-60 second Instagram Reel script (hook, visual cues, voiceover, call-to-action) for studio sessions, gear reviews, or mixing tips.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "topic": {
                    "type": "string",
                    "description": "Topic or gear piece (e.g., 'analog summing mixer', 'mic placement on snare', 'booking podcast studio').",
                },
                "tone": {
                    "type": "string",
                    "description": "Optional tone override (default: authentic, peer-level, punchy).",
                },
            },
            "required": ["topic"],
        },
    },
    {
        "name": "get_daemon_status",
        "description": "Checks whether the background comment-polling daemon is currently active and returns recent log lines.",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "meta_ads_get_account_summary",
        "description": "Fetches the current status, currency, total spend, and funding source (credit card) for the ZM Audio Labs Meta Ad Account.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "ad_account_id": {
                    "type": "string",
                    "description": "Optional ad account ID (defaults to ZM Audio Labs act_1109762831393950).",
                }
            },
        },
    },
    {
        "name": "meta_ads_list_campaigns",
        "description": "Lists all campaigns in the ZM Audio Labs Meta ad account with their current status, objective, and performance insights (impressions, clicks, spend, CPC, CPM).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "ad_account_id": {
                    "type": "string",
                    "description": "Optional ad account ID (defaults to ZM Audio Labs act_1109762831393950).",
                }
            },
        },
    },
    {
        "name": "meta_ads_create_local_campaign_draft",
        "description": "Creates a localized, high-intent lead generation ad campaign draft for ZM Audio Labs targeted around Scotch Plains, NJ. Created in PAUSED status by default for review before spending.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {
                    "type": "string",
                    "description": "Name of the campaign (e.g., 'Local Studio Bookings - Drum Tracking Promo').",
                },
                "status": {
                    "type": "string",
                    "description": "Initial status ('PAUSED' or 'ACTIVE'). Default is 'PAUSED' for safety.",
                    "default": "PAUSED",
                },
                "radius_miles": {
                    "type": "integer",
                    "description": "Radius in miles around Scotch Plains, NJ (default 15).",
                    "default": 15,
                },
            },
            "required": ["name"],
        },
    },
    {
        "name": "meta_ads_set_campaign_status",
        "description": "Activates, pauses, or archives a specific Meta ad campaign by ID.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "campaign_id": {
                    "type": "string",
                    "description": "The Meta campaign ID to update.",
                },
                "status": {
                    "type": "string",
                    "description": "Target status: 'ACTIVE', 'PAUSED', or 'ARCHIVED'.",
                },
            },
            "required": ["campaign_id", "status"],
        },
    },
]


def handle_tool_call(name: str, args: Dict[str, Any]) -> str:
    log_err(f"Executing tool '{name}' with args: {args}")

    if name == "generate_caption":
        file_path = args.get("file_path")
        if not file_path or not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: '{file_path}'")
        hint = args.get("context_hint", "")
        caption = auto_post.analyze_media_and_generate_caption(file_path, hint)
        return caption

    elif name == "publish_instagram_post":
        file_path = args.get("file_path")
        if not file_path or not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: '{file_path}'")
        caption = args.get("caption")
        hint = args.get("context_hint", "")

        if not caption:
            caption = auto_post.analyze_media_and_generate_caption(file_path, hint)

        # Stage media
        public_url = auto_post.upload_temp_file(file_path)
        is_video = file_path.lower().endswith((".mp4", ".mov", ".m4v"))

        # Create container
        if is_video:
            creation_id = ig_tools.create_media_container(video_url=public_url, caption=caption)
        else:
            creation_id = ig_tools.create_media_container(image_url=public_url, caption=caption)

        # Poll container readiness
        import requests
        for _ in range(12):
            time.sleep(2)
            try:
                status_res = requests.get(
                    f"{ig_tools.GRAPH_URL}/{creation_id}?fields=status_code&access_token={ig_tools.ACCESS_TOKEN}"
                )
                if status_res.json().get("status_code") == "FINISHED":
                    break
            except Exception:
                pass

        result = ig_tools.publish_media_container(creation_id)
        post_id = result.get("id")
        return f"Successfully published to @zmaudiolabs!\nPost ID: {post_id}\nCaption:\n{caption}"

    elif name == "publish_instagram_reel":
        file_path = args.get("file_path")
        if not file_path or not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: '{file_path}'")
        caption = args.get("caption", "")
        share_to_feed = args.get("share_to_feed", True)
        cover_path = args.get("cover_file_path")

        public_video_url = auto_post.upload_temp_file(file_path)
        public_cover_url = auto_post.upload_temp_file(cover_path) if cover_path and os.path.exists(cover_path) else None

        result = ig_tools.publish_reel(
            video_url=public_video_url,
            caption=caption,
            cover_url=public_cover_url,
            share_to_feed=share_to_feed,
        )
        return f"Successfully published Reel to @zmaudiolabs!\nPost ID: {result.get('id')}\nCaption:\n{caption}"

    elif name == "publish_instagram_carousel":
        file_paths = args.get("file_paths", [])
        if len(file_paths) < 2:
            raise ValueError("Carousel requires at least 2 file paths.")
        caption = args.get("caption", "")

        items = []
        for fp in file_paths:
            if not os.path.exists(fp):
                raise FileNotFoundError(f"Carousel item not found: '{fp}'")
            staged_url = auto_post.upload_temp_file(fp)
            is_vid = fp.lower().endswith((".mp4", ".mov", ".m4v"))
            items.append({"type": "video" if is_vid else "image", "url": staged_url})

        result = ig_tools.publish_carousel(items, caption=caption)
        return f"Successfully published Carousel to @zmaudiolabs!\nPost ID: {result.get('id')}\nItems: {len(items)}\nCaption:\n{caption}"

    elif name == "get_account_profile":
        profile = ig_tools.get_account_profile()
        return json.dumps(profile, indent=2)

    elif name == "get_recent_posts":
        limit = args.get("limit", 10)
        posts = ig_tools.get_recent_posts(limit=limit)
        return json.dumps(posts, indent=2)

    elif name == "check_publishing_limit":
        limit_data = ig_tools.get_content_publishing_limit()
        return json.dumps(limit_data, indent=2)

    elif name == "hide_comment":
        comment_id = args.get("comment_id")
        hide = args.get("hide", True)
        if not comment_id:
            raise ValueError("Missing comment_id")
        res = ig_tools.hide_comment(comment_id, hide=hide)
        return f"Comment {comment_id} {'hidden' if hide else 'unhidden'} successfully: {res}"

    elif name == "delete_comment":
        comment_id = args.get("comment_id")
        if not comment_id:
            raise ValueError("Missing comment_id")
        res = ig_tools.delete_comment(comment_id)
        return f"Comment {comment_id} deleted successfully: {res}"

    elif name == "generate_reel_script":
        topic = args.get("topic", "")
        tone = args.get("tone", "authentic, gear nerd, punchy")
        from google import genai
        from google.genai import types
        gemini_client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
        prompt = f"""
        Draft a high-retention 30-45 second Instagram Reel script for ZM Audio Labs (@zmaudiolabs, 2014 US Highway 22, Scotch Plains, NJ).
        Topic: {topic}
        Tone: {tone}
        
        Format clearly with:
        1. [0-3s HOOK]: Visual action + spoken punchy opening line
        2. [4-25s MEAT]: What gear/technique is being showcased & why it sounds great
        3. [26-35s CALL TO ACTION]: Booking link in bio (zmaudiolabs.com) or DM us
        4. [CAPTION & 6 HASHTAGS]
        """
        response = gemini_client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
        )
        return response.text.strip()

    elif name == "get_recent_comments":
        limit = args.get("limit", 5)
        comments = ig_tools.get_recent_media_comments(limit=limit)
        if not comments:
            return "No recent comments found on the latest posts."
        return json.dumps(comments, indent=2)

    elif name == "reply_to_comment":
        comment_id = args.get("comment_id")
        reply_text = args.get("reply_text")
        if not comment_id or not reply_text:
            raise ValueError("Missing comment_id or reply_text")
        res = ig_tools.reply_to_comment(comment_id, reply_text)
        return f"Replied to comment {comment_id} successfully: {res}"

    elif name == "get_daemon_status":
        pid_file = os.path.join(SCRIPT_DIR, "agent.pid")
        log_file = os.path.join(SCRIPT_DIR, "agent.log")
        is_running = False
        pid = None

        if os.path.exists(pid_file):
            try:
                with open(pid_file) as f:
                    pid = int(f.read().strip())
                os.kill(pid, 0)
                is_running = True
            except (OSError, ValueError):
                is_running = False

        status_str = f"Daemon Status: {'RUNNING (PID ' + str(pid) + ')' if is_running else 'STOPPED'}\n"
        if os.path.exists(log_file):
            with open(log_file) as f:
                lines = f.readlines()
                status_str += f"\nLast {min(15, len(lines))} log lines:\n" + "".join(lines[-15:])
        return status_str

    elif name == "meta_ads_get_account_summary":
        ad_account_id = args.get("ad_account_id")
        res = meta_ads.get_ad_account_summary(ad_account_id)
        return json.dumps(res, indent=2)

    elif name == "meta_ads_list_campaigns":
        ad_account_id = args.get("ad_account_id")
        res = meta_ads.list_campaigns(ad_account_id)
        return json.dumps(res, indent=2)

    elif name == "meta_ads_create_local_campaign_draft":
        name_val = args.get("name")
        if not name_val:
            raise ValueError("Missing campaign name")
        status_val = args.get("status", "PAUSED")
        radius_val = args.get("radius_miles", 15)
        ad_account_id = args.get("ad_account_id")
        res = meta_ads.create_local_lead_campaign(
            name=name_val,
            status=status_val,
            radius_miles=radius_val,
            ad_account_id=ad_account_id
        )
        return json.dumps(res, indent=2)

    elif name == "meta_ads_set_campaign_status":
        campaign_id = args.get("campaign_id")
        status_val = args.get("status")
        if not campaign_id or not status_val:
            raise ValueError("Missing campaign_id or status")
        res = meta_ads.update_campaign_status(campaign_id, status_val)
        return json.dumps(res, indent=2)

    else:
        raise ValueError(f"Unknown tool name: {name}")


def main():
    log_err("Starting ZM Audio Labs Studio & Meta Ads MCP Server over Stdio...")
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as e:
            log_err(f"Invalid JSON received: {e}")
            continue

        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params", {})

        if method == "initialize":
            res = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {
                        "tools": {}
                    },
                    "serverInfo": {
                        "name": "zmaudio-meta-mcp",
                        "version": "1.2.0"
                    }
                }
            }
        elif method == "notifications/initialized":
            continue
        elif method == "ping":
            res = {"jsonrpc": "2.0", "id": req_id, "result": {}}
        elif method == "tools/list":
            res = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "tools": TOOLS
                }
            }
        elif method == "tools/call":
            tool_name = params.get("name")
            tool_args = params.get("arguments", {})
            try:
                text_result = handle_tool_call(tool_name, tool_args)
                res = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [
                            {
                                "type": "text",
                                "text": str(text_result)
                            }
                        ],
                        "isError": False
                    }
                }
            except Exception as e:
                log_err(f"Error executing {tool_name}: {e}")
                res = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [
                            {
                                "type": "text",
                                "text": f"Error: {str(e)}"
                            }
                        ],
                        "isError": True
                    }
                }
        else:
            res = {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {
                    "code": -32601,
                    "message": f"Method '{method}' not found"
                }
            }

        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
