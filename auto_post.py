import mimetypes
import os
import sys
import time
from dotenv import load_dotenv
from google import genai
from google.genai import types
import requests
import ig_tools

load_dotenv()

STUDIO_VISION_PERSONA = """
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
"""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))


def upload_temp_file(file_path: str) -> str:
    """Temporarily hosts a local image/video so Meta Graph API can ingest it.
    
    Meta downloads the media within seconds and stores it on Instagram's CDN.
    """
    print(f"📦 Staging media for Instagram ingest ({os.path.basename(file_path)})...")
    mime_type, _ = mimetypes.guess_type(file_path)
    if not mime_type:
        mime_type = "image/jpeg"

    with open(file_path, "rb") as f:
        res = requests.post(
            "https://tmpfiles.org/api/v1/upload",
            files={"file": (os.path.basename(file_path), f, mime_type)},
            timeout=30,
        )
        res.raise_for_status()
        data = res.json()

    # Convert https://tmpfiles.org/12345/name.jpg -> https://tmpfiles.org/dl/12345/name.jpg (direct download URL)
    raw_url = data["data"]["url"]
    direct_url = raw_url.replace("tmpfiles.org/", "tmpfiles.org/dl/")
    return direct_url


def analyze_media_and_generate_caption(file_path: str, user_hint: str = "") -> str:
    """Uses Gemini 3.8 Flash Multimodal Vision to inspect the image/video and write an on-brand caption."""
    print("👁️  Gemini is analyzing the image and drafting caption...")
    mime_type, _ = mimetypes.guess_type(file_path)
    if not mime_type:
        mime_type = "image/jpeg"

    with open(file_path, "rb") as f:
        file_bytes = f.read()

    media_part = types.Part.from_bytes(data=file_bytes, mime_type=mime_type)

    user_prompt = "Examine this studio photo/video and draft an on-brand Instagram post."
    if user_hint:
        user_prompt += f" Additional context from the engineer: {user_hint}"

    models_to_try = [
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
        "gemini-flash-lite-latest",
    ]
    last_err = None
    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=[media_part, user_prompt],
                config=types.GenerateContentConfig(
                    system_instruction=STUDIO_VISION_PERSONA,
                    temperature=0.7,
                ),
            )
            return response.text.strip()
        except Exception as err:
            last_err = err
            print(f"[{model_name} quota limited, falling back to next available model...]")

    raise last_err


def auto_post(file_path: str, user_hint: str = "", skip_confirm: bool = False):
    """Zero-hassle pipeline: inspects photo, generates caption, and uploads to Instagram."""
    if not os.path.exists(file_path):
        print(f"❌ Error: File not found at '{file_path}'")
        return

    # 1. Gemini Multimodal Analysis & Caption Generation
    caption = analyze_media_and_generate_caption(file_path, user_hint)

    print("\n" + "=" * 60)
    print("✨ GEMINI DRAFTED CAPTION:")
    print("=" * 60)
    print(caption)
    print("=" * 60 + "\n")

    if not skip_confirm:
        confirm = input("🚀 Publish directly to @zmaudiolabs? (Y/n): ").strip().lower()
        if confirm and confirm != "y":
            print("Publishing cancelled.")
            return

    # 2. Host temporarily for Meta ingestion
    public_url = upload_temp_file(file_path)

    # 3. Create Media Container & Publish to Instagram
    print("🚀 Publishing live to Instagram via Meta Graph API...")
    is_video = file_path.lower().endswith((".mp4", ".mov", ".m4v"))
    
    if is_video:
        creation_id = ig_tools.create_media_container(video_url=public_url, caption=caption)
        # Give Meta a few seconds to process video before publishing
        print("⏳ Waiting for Meta video processing...")
        time.sleep(10)
        result = ig_tools.publish_media_container(creation_id)
    else:
        result = ig_tools.publish_photo(image_url=public_url, caption=caption)

    print(f"\n🎉 POST PUBLISHED LIVE TO INSTAGRAM! Post ID: {result.get('id')}\n")
    return result


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python3 auto_post.py /path/to/photo.jpg")
        print("  python3 auto_post.py /path/to/photo.jpg 'optional context or notes'")
        sys.exit(1)

    file_arg = sys.argv[1]
    hint_arg = sys.argv[2] if len(sys.argv) > 2 else ""
    auto_post(file_arg, hint_arg)
