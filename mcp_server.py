#!/usr/bin/env python3
"""
ZM Audio Labs - Instagram Studio Manager MCP Server
Speaks Model Context Protocol (MCP) over Stdio.

Allows any MCP-compatible AI (Gemini Spark, Antigravity, Claude, etc.) to:
- Inspect studio photos/videos and auto-generate on-brand captions
- Publish photos and reels directly to @zmaudiolabs
- Fetch recent comments on studio posts
- Reply to comments directly
- Check daemon status & activity log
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


def log_err(msg: str):
    """MCP standard: stdout is strictly reserved for JSON-RPC messages; logs must go to stderr."""
    sys.stderr.write(f"[zmaudio-mcp] {msg}\n")
    sys.stderr.flush()


TOOLS = [
    {
        "name": "publish_instagram_post",
        "description": "Publishes a photo or video directly to the ZM Audio Labs Instagram feed (@zmaudiolabs). If caption is omitted, Gemini Multimodal Vision automatically analyzes the gear and drafts an authentic caption.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "Absolute path to the local image (JPEG/PNG) or video (MP4/MOV) to publish.",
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
        "name": "get_daemon_status",
        "description": "Checks whether the background comment-polling daemon is currently active and returns recent log lines.",
        "inputSchema": {
            "type": "object",
            "properties": {},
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
                # Check process existence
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

    else:
        raise ValueError(f"Unknown tool name: {name}")


def main():
    log_err("Starting ZM Audio Labs MCP Server...")
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue

        try:
            req = json.loads(line)
        except Exception as e:
            log_err(f"JSON parse error: {e}")
            continue

        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params", {})

        # Handle Notifications (no response needed)
        if req_id is None:
            if method == "notifications/initialized":
                log_err("Client confirmed initialization.")
            continue

        # Handle RPC Methods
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
                        "name": "zmaudio-instagram",
                        "version": "1.0.0"
                    }
                }
            }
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

        # Send newline-delimited JSON-RPC to stdout
        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
