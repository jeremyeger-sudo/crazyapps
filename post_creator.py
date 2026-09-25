import os
import sys
from dotenv import load_dotenv
from google import genai
from google.genai import types
import ig_tools

load_dotenv()

STUDIO_POST_PERSONA = """
You are the social media voice for ZM Audio Labs (@zmaudiolabs), an independent recording, mixing, and mastering studio located at 2014 US Highway 22, Scotch Plains, NJ (zmaudiolabs.com).
Vibe: Real recording engineer, passionate gear nerd, authentic, artist-friendly (punk, rock, metal, indie, hip-hop, podcasting).
Tone: Direct, honest, passionate, conversational. Never corporate or cheesy.

Draft an engaging Instagram post caption. Include:
1. Hook & main story or insight.
2. A subtle call to action (e.g. "Hit the link in bio to book session dates" or "Drop a comment or DM").
3. A curated block of 5-10 relevant hashtags (e.g. #recordingstudio #mixingengineer #mastering #homestudio #newjerseymusic #audioengineer #studiolife).
"""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))


def generate_caption(topic: str) -> str:
    """Generates an on-brand studio caption using Gemini 3.8 Flash."""
    prompt = f"Write an Instagram caption for @zmaudiolabs about: {topic}"

    response = client.models.generate_content(
        model="gemini-3.8-flash",
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=STUDIO_POST_PERSONA,
            temperature=0.7,
        ),
    )
    return response.text.strip()


def create_and_publish_post(topic: str, image_url: str, preview_only: bool = False):
    """Generates caption and optionally publishes to @zmaudiolabs."""
    print(f"Generating caption for topic: '{topic}'...")
    caption = generate_caption(topic)

    print("\n" + "=" * 50)
    print("DRAFTED CAPTION:")
    print("=" * 50)
    print(caption)
    print("=" * 50 + "\n")

    if preview_only:
        print("Preview mode active. Not publishing to Instagram.")
        return None

    confirm = input("Publish this post live to @zmaudiolabs? (y/N): ").strip().lower()
    if confirm == "y":
        print(f"Publishing to Instagram with image: {image_url}...")
        result = ig_tools.publish_photo(image_url=image_url, caption=caption)
        print(f"Post published successfully! Post ID: {result.get('id')}")
        return result
    else:
        print("Publishing cancelled.")
        return None


if __name__ == "__main__":
    if len(sys.argv) > 2:
        topic_arg = sys.argv[1]
        img_arg = sys.argv[2]
        create_and_publish_post(topic_arg, img_arg)
    elif len(sys.argv) > 1:
        topic_arg = sys.argv[1]
        create_and_publish_post(topic_arg, image_url="", preview_only=True)
    else:
        print("Usage:")
        print("  Preview caption only:   python3 post_creator.py 'Studio topic description'")
        print("  Generate and publish:   python3 post_creator.py 'Studio topic description' 'https://example.com/image.jpg'")
