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
You are writing Instagram captions as Jeremy, the owner and engineer of ZM Audio Labs (@zmaudiolabs) in Scotch Plains, NJ.
Write strictly in Jeremy's real, human voice:
- First-person ("I", "my"), casual, dry wit, straight to the point.
- Keep it SHORT: 1 to 3 sentences max. Never write multi-paragraph essays or brochure copy.
- Sound like a real engineer talking to musician friends, NOT a marketer. Never use cheesy AI buzzwords like "harmonic weight", "three-dimensional push", "sonic flavor", "car-test translation", "unfiltered impact", or "lock in your session dates".
- Never put an address footer like "zmaudiolabs.com | 2014 US Highway 22".
- If there's a call to action, keep it dead simple like "Hit me up if you need mix work." or "Open for business. Hit me up." or none at all.
- Examples of Jeremy's actual posts:
  * "Over at the studio getting things sorted. Cabling is running, control room is set, and wrapping up the rest of the build. Rough around the edges, but open for business. Hit me up."
  * "Knockin shit down."
  * "Haven't made a post in a while. @robsanofficial was asking me the other day what was on my mix bus, so here it goes. This is the mix bus chain for @speckaymusic new track."
- End with 5-8 simple hashtags (#zmaudiolabs #recordingstudio #audioengineer #mixing #mastering #studiolife #njmusic).
"""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))


def upload_temp_file(file_path: str) -> str:
    """Temporarily hosts a local image/video so Meta Graph API can ingest it."""
    sys.stderr.write(f"📦 Staging media for Instagram ingest ({os.path.basename(file_path)})...\n")
    mime_type, _ = mimetypes.guess_type(file_path)
    if not mime_type:
        mime_type = "image/jpeg"

    # For images, clamp aspect ratio to Instagram specs [0.8, 1.91]
    if mime_type.startswith("image/"):
        try:
            from PIL import Image
            img = Image.open(file_path).convert("RGB")
            w, h = img.size
            ratio = w / h

            if ratio < 0.8:
                new_w = int(h * 0.8)
                padded = Image.new("RGB", (new_w, h), (18, 18, 20))
                padded.paste(img, ((new_w - w) // 2, 0))
                img = padded
            elif ratio > 1.91:
                new_h = int(w / 1.91)
                padded = Image.new("RGB", (w, new_h), (18, 18, 20))
                padded.paste(img, (0, (new_h - h) // 2))
                img = padded

            temp_jpg = "temp_staged_post.jpg"
            img.save(temp_jpg, "JPEG", quality=90)
            file_to_send = temp_jpg
            ext = "jpg"
            mime_type = "image/jpeg"
        except Exception:
            file_to_send = file_path
            ext = "jpg"
    else:
        file_to_send = file_path
        ext = "mp4"

    try:
        with open(file_to_send, "rb") as f:
            res = requests.post(
                "https://litterbox.catbox.moe/resources/internals/api.php",
                data={"reqtype": "fileupload", "time": "1h"},
                files={"fileToUpload": (f"studio_post.{ext}", f, mime_type)},
                timeout=30,
            )
            res.raise_for_status()
            url = res.text.strip()
            if url.startswith("http"):
                return url
    except Exception as e:
        sys.stderr.write(f"Litterbox staging failed ({e}), falling back to tmpfiles.org...\n")

    with open(file_to_send, "rb") as f:
        res = requests.post(
            "https://catbox.moe/user/api.php",
            data={"reqtype": "fileupload"},
            files={"fileToUpload": (f"studio_post.{ext}", f, mime_type)},
            timeout=60,
        )
        res.raise_for_status()
        return res.text.strip()


def analyze_media_and_generate_caption(file_path: str, user_hint: str = "") -> str:
    """Uses Gemini 3.8 Flash Multimodal Vision to inspect the image/video and write an on-brand caption."""
    sys.stderr.write("👁️  Gemini is analyzing the image and drafting caption...\n")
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
            sys.stderr.write(f"[{model_name} quota limited, falling back to next available model...]\n")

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
    else:
        creation_id = ig_tools.create_media_container(image_url=public_url, caption=caption)

    print("⏳ Waiting for Meta container processing/transcoding...")
    max_wait = 25 if is_video else 10
    for _ in range(max_wait):
        time.sleep(2)
        try:
            status_res = requests.get(
                f"{ig_tools.GRAPH_URL}/{creation_id}?fields=status_code&access_token={ig_tools.ACCESS_TOKEN}"
            )
            status_data = status_res.json()
            if status_data.get("status_code") == "FINISHED":
                break
            if status_data.get("status_code") == "ERROR":
                raise RuntimeError(f"Meta container transcoding failed: {status_data}")
        except Exception:
            pass

    result = ig_tools.publish_media_container(creation_id)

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
