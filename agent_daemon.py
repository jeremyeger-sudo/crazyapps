import asyncio
import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
import ig_tools
import state

# Automatically load environment variables from .env
load_dotenv()

STUDIO_GROUNDING = """
You are the autonomous studio manager for ZM Audio Labs (@zmaudiolabs), an independent recording, mixing, and mastering studio located at 2014 US Highway 22, Scotch Plains, NJ.
Tone: Knowledgeable, direct, welcoming, artist-first (rock, punk, metal, indie, hip-hop, podcasting). Never sound corporate or generic.

Rules:
1. SPAM / BOTS: If a comment is crypto spam, "DM to promote", or emoji spam, IGNORE it.
2. CASUAL COMPLIMENTS: ("sick tones", "great room") -> Give a brief, authentic, peer-level response.
3. INQUIRIES / RATES / TOURS: ("how much?", "open for booking?", "what mic on cabs?") -> Provide accurate context, keep it encouraging, and instruct them to hit the link in bio (zmaudiolabs.com) or shoot a DM to lock in session dates.
4. Keep replies under 250 characters. No excessive hashtags.
"""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))


async def run_agent_cycle():
    print("[Agent] Polling Instagram for new activity...")
    try:
        comments = ig_tools.get_recent_media_comments(limit=5)
    except Exception as e:
        print(f"[Error fetching Instagram data]: {e}")
        return

    for comment in comments:
        c_id = comment["comment_id"]
        if state.is_processed(c_id):
            continue

        prompt = f"""
        A user commented on an Instagram post:
        User: @{comment['username']}
        Comment: "{comment['text']}"

        Analyze the comment:
        1. Is this spam or bot activity? (Answer YES/NO)
        2. If NO, draft a suitable 1-sentence reply adhering to your persona.
        
        Format strictly as:
        ACTION: [REPLY or IGNORE]
        REPLY_TEXT: [Your reply here if ACTION is REPLY]
        """

        try:
            models_to_try = [
                "gemini-3.5-flash-lite",
                "gemini-3.8-flash",
                "gemini-3.1-flash-lite",
                "gemini-flash-lite-latest",
            ]
            response = None
            for model_name in models_to_try:
                try:
                    response = await client.aio.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            system_instruction=STUDIO_GROUNDING,
                            temperature=0.4,
                        ),
                    )
                    if response and response.text:
                        break
                except Exception as err:
                    err_msg = str(err)
                    if "503" in err_msg or "429" in err_msg or "RESOURCE_EXHAUSTED" in err_msg:
                        print(f"[{model_name} quota/rate limit, falling back...]")
                        await asyncio.sleep(1)
                        continue
                    else:
                        print(f"[{model_name} error: {err_msg}]")
                        continue

            if not response or not response.text:
                continue

            output = response.text.strip()
            print(f"[Analysis for {c_id}]:\n{output}")

            if "ACTION: REPLY" in output:
                try:
                    reply_body = output.split("REPLY_TEXT:")[1].strip()
                    ig_tools.reply_to_comment(c_id, reply_body)
                    state.mark_processed(c_id, "comment", reply_body)
                    print(f"[Replied to @{comment['username']}]: {reply_body}")
                except IndexError:
                    print(f"[Failed parsing reply]: {output}")
            else:
                state.mark_processed(c_id, "comment", "IGNORED_SPAM")
                print(f"[Ignored spam/bot]: {c_id}")

            # Pace requests to respect free tier RPM limits (max 5 requests/min)
            await asyncio.sleep(12)

        except Exception as e:
            print(f"[Error processing comment {c_id}]: {e}")


async def main():
    state.init_db()
    print("ZM Audio Labs Autonomous Agent Active.")
    while True:
        await run_agent_cycle()
        # Poll interval: 300 seconds (5 minutes)
        await asyncio.sleep(300)


if __name__ == "__main__":
    asyncio.run(main())
