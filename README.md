# ZM Audio Labs Autonomous Instagram Studio Manager 🎛️

An autonomous AI agent that monitors, filters, and replies to Instagram comments on the **[@zmaudiolabs](https://instagram.com/zmaudiolabs)** account. Powered by **Google Gemini 3.8 Flash** and the **Meta Graph API (v20.0)**.

---

## ⚡ Overview

The agent operates as a continuous background daemon that:
1. **Polls Instagram**: Regularly fetches recent media and post comments using Meta's Graph API.
2. **Filters Spam & Bots**: Automatically discards spam, crypto promotions, and bot accounts without engaging.
3. **Drafts On-Brand Replies**: Uses Gemini 3.8 Flash grounded in ZM Audio Labs' authentic studio persona (music production, rock/metal/punk/indie/hip-hop, peer-level, welcoming).
4. **Publishes Public Replies**: Posts responses directly to Instagram comment threads.
5. **Prevents Duplication**: Maintains a local SQLite database (`agent_state.db`) so every interaction is handled strictly once.

---

## 📁 Project Structure

| File | Purpose |
|---|---|
| **[`agent.py`](agent.py)** | Main agent logic, persona grounding, and polling loop. |
| **[`agent_daemon.py`](agent_daemon.py)** | Daemon runner for background deployment. |
| **[`post_creator.py`](post_creator.py)** | AI post generator and publisher using Gemini and Meta Content Publishing API. |
| **[`ig_tools.py`](ig_tools.py)** | Meta Graph API client for fetching media comments, posting replies, and publishing content. |
| **[`state.py`](state.py)** | SQLite state manager tracking processed interaction IDs in `agent_state.db`. |
| **[`.env`](.env)** | Local configuration storing credentials (git-ignored). |
| **`agent_state.db`** | SQLite database tracking interaction history (git-ignored). |
| **`agent.log`** | Live execution and debug log file (git-ignored). |
| **`agent.pid`** | Process ID of the currently running background daemon (git-ignored). |

---

## 🧠 Studio Persona & Grounding

The agent is instructed to act as the studio manager for:
- **Studio**: ZM Audio Labs — independent recording, mixing, and mastering studio.
- **Location**: 2014 US Highway 22, Scotch Plains, NJ.
- **Website**: [zmaudiolabs.com](https://zmaudiolabs.com)
- **Tone**: Knowledgeable, direct, authentic, peer-level, welcoming, artist-first. Never corporate or generic.
- **Rules**:
  - **Spam / Bots**: Ignored silently.
  - **Casual Compliments**: Brief, authentic, peer-level acknowledgment.
  - **Inquiries / Rates / Tours**: Encouraging responses directing users to DM or visit the link in bio (`zmaudiolabs.com`) to lock in session dates.
  - **Length**: Under 250 characters; no hashtags.

---

## ⚙️ Prerequisites & Environment

### 1. Python Dependencies
Installed packages:
```bash
pip install google-genai requests pydantic python-dotenv
```

### 2. Environment Variables (`.env`)
Create a `.env` file in the root directory:
```env
GEMINI_API_KEY="your-gemini-api-key"
INSTAGRAM_ACCOUNT_ID="17841405649771805"
META_ACCESS_TOKEN="your-meta-access-token"
```

### 3. Required Meta Graph API Permissions
Your Meta System User or Access Token must include:
- `instagram_basic` (read account media & comments)
- `instagram_manage_comments` (post replies to comments)
- `pages_show_list` & `pages_read_engagement` (page access)

---

## 🚀 Running & Managing the Agent

### Start in the Background (Daemon Mode)
```bash
nohup python3 -u agent_daemon.py > agent.log 2>&1 & echo $! > agent.pid
```

### Monitor Live Logs
```bash
tail -f agent.log
```

### Check Process Status
```bash
ps -p $(cat agent.pid)
```

### Stop the Daemon
```bash
kill $(cat agent.pid)
```

### Run One-Off in Foreground (for testing)
```bash
python3 -c "import asyncio, agent; agent.state.init_db(); asyncio.run(agent.run_agent_cycle())"
```

---

## 📸 Content Generation & Publishing

Because your token has `instagram_content_publish` and `instagram_manage_contents`, the agent can also write and publish Instagram posts directly to **@zmaudiolabs**!

### 1. Preview a Post Caption (Without Publishing)
```bash
python3 post_creator.py "Tracking heavy guitars today through the Sovtek and Ampeg rigs"
```

### 2. Generate Caption and Publish Live Post
Provide the topic and a public HTTPS image URL:
```bash
python3 post_creator.py "Late night mixing session on an indie rock EP" "https://your-domain.com/photo.jpg"
```
It will display the drafted caption, ask for confirmation (`y/N`), and immediately post it to Instagram upon confirmation.

---

## 🛡️ Built-in Safeguards & Reliability

1. **Gemini Free-Tier Rate Limiting**:
   - The agent paces comment analysis with a 12-second delay between API calls to stay strictly below Google's 5 Requests Per Minute (RPM) free-tier limit.
   - If a `429 RESOURCE_EXHAUSTED` response is received, the agent automatically pauses for 60 seconds before resuming.
2. **Transient Error Backoff**:
   - If Gemini returns a temporary `503 High Demand` spike, the agent automatically retries up to 3 times with exponential backoff before logging an error.
3. **Safe State Transitions**:
   - Comments are only marked as processed in SQLite **after** the reply has successfully posted to Meta. If an API call fails, the comment remains unhandled and will retry on the next cycle.

---

## 🔍 Inspecting Processed Comments

To view all comments that have been handled:
```bash
python3 -c "import sqlite3; conn = sqlite3.connect('agent_state.db'); [print(r) for r in conn.execute('SELECT * FROM processed_interactions').fetchall()]"
```

---

## 🎬 FFmpeg Social Media Video Editor & Caption Generator

Chop up video clips, adapt to 9:16 vertical social layout with blurred background, generate timestamped speech-to-text with Gemini 3.8 Flash, and burn high-impact captions directly onto the video.

### 1. In-Chat & CLI Usage (`video_editor.py`)

When you upload a video in chat or place it in the workspace:

#### Autonomous 1-Step Social Reel Creation:
```bash
python3 video_editor.py auto input.mp4 --style hormozi --aspect 9:16
```
This automatically:
- Extracts audio & transcribes with Gemini
- Identifies the highest-energy hook/clip
- Cuts the clip section
- Formats to 9:16 vertical Reels format with blurred background padding
- Burns animated viral captions
- Exports ready-to-post MP4 in `output/`

#### Custom Trimming & Subtitle Styles:
```bash
python3 video_editor.py render input.mp4 --start 5.0 --end 30.0 --style hormozi --aspect 9:16 -o output/clip.mp4
```

Available styles:
- `hormozi`: Bold yellow/white contrast, heavy black outline, drop shadow, punchy uppercase
- `neon`: Cyber cyan text with vibrant purple glow
- `box`: Clean white subtitles on a rounded dark translucent pill box
- `minimal`: Elegant clean subtitles

### 2. Interactive Web Video Studio

Launch the Next.js web application:
```bash
npm run dev
```
Visit `http://localhost:3000/video-editor` to:
- Drag & drop video files
- Scrub the timeline and set in/out points
- Auto-generate captions and pick AI-detected highlight clips
- Preview and customize subtitle fonts, styles, and screen position
- Render on the fly with FFmpeg
- 1-click publish directly to Instagram as a Reel (@zmaudiolabs)

