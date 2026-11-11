import os
from typing import Any, Dict, List, Optional
from dotenv import load_dotenv
import requests

# Automatically load environment variables from .env
load_dotenv()

IG_USER_ID = os.environ.get("INSTAGRAM_ACCOUNT_ID")
ACCESS_TOKEN = os.environ.get("META_ACCESS_TOKEN")
GRAPH_URL = "https://graph.facebook.com/v20.0"


def get_recent_media_comments(limit: int = 5) -> List[Dict[str, Any]]:
    """Retrieves recent media and comments on Instagram posts.
    
    Args:
        limit: Number of recent media posts to retrieve.
        
    Returns:
        List of dictionaries containing post and comment details.
    """
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set in the environment or .env file.")

    url = f"{GRAPH_URL}/{IG_USER_ID}/media"
    params = {
        "fields": "id,caption,timestamp,comments{id,text,from,timestamp,like_count}",
        "limit": limit,
        "access_token": ACCESS_TOKEN,
    }
    response = requests.get(url, params=params)
    response.raise_for_status()

    media_data = response.json().get("data", [])
    collected_comments = []

    for post in media_data:
        post_id = post.get("id")
        post_caption = post.get("caption", "")
        comments_obj = post.get("comments", {}).get("data", [])
        
        for c in comments_obj:
            from_user = c.get("from") or {}
            collected_comments.append({
                "post_id": post_id,
                "post_caption": post_caption,
                "comment_id": c.get("id"),
                "username": from_user.get("username"),
                "text": c.get("text"),
                "timestamp": c.get("timestamp"),
                "like_count": c.get("like_count", 0),
            })
            
    return collected_comments


def reply_to_comment(comment_id: str, message: str) -> Dict[str, Any]:
    """Posts a public reply to a specific Instagram comment.
    
    Args:
        comment_id: ID of the comment to reply to.
        message: Content of the reply message.
        
    Returns:
        Response dictionary from Meta Graph API (usually contains {"id": "..."}).
    """
    if not ACCESS_TOKEN:
        raise ValueError("META_ACCESS_TOKEN must be set in the environment or .env file.")

    url = f"{GRAPH_URL}/{comment_id}/replies"
    payload = {
        "message": message,
        "access_token": ACCESS_TOKEN,
    }
    response = requests.post(url, data=payload)
    response.raise_for_status()
    return response.json()


def create_media_container(
    image_url: Optional[str] = None,
    video_url: Optional[str] = None,
    caption: str = "",
    is_carousel_item: bool = False,
) -> str:
    """Creates an Instagram media container for publishing.
    
    Args:
        image_url: Publicly accessible HTTPS URL of the image.
        video_url: Publicly accessible HTTPS URL of the video/reel.
        caption: Caption text for the post.
        is_carousel_item: True if this item belongs to a carousel.
        
    Returns:
        The container creation_id string.
    """
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")

    url = f"{GRAPH_URL}/{IG_USER_ID}/media"
    payload: Dict[str, Any] = {
        "access_token": ACCESS_TOKEN,
    }

    if is_carousel_item:
        payload["is_carousel_item"] = "true"
    elif caption:
        payload["caption"] = caption

    if video_url:
        payload["media_type"] = "REELS"
        payload["video_url"] = video_url
        payload["share_to_feed"] = "true"
    elif image_url:
        payload["image_url"] = image_url
    else:
        raise ValueError("Must provide either image_url or video_url.")

    response = requests.post(url, data=payload)
    response.raise_for_status()
    return response.json().get("id")


def publish_media_container(creation_id: str) -> Dict[str, Any]:
    """Publishes a previously created media container.
    
    Args:
        creation_id: The ID returned by create_media_container.
        
    Returns:
        Response containing the published post ID.
    """
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")

    url = f"{GRAPH_URL}/{IG_USER_ID}/media_publish"
    payload = {
        "creation_id": creation_id,
        "access_token": ACCESS_TOKEN,
    }
    response = requests.post(url, data=payload)
    response.raise_for_status()
    return response.json()


def publish_photo(image_url: str, caption: str) -> Dict[str, Any]:
    """Convenience helper to upload and publish a photo post in one step."""
    creation_id = create_media_container(image_url=image_url, caption=caption)
    wait_for_container(creation_id)
    return publish_media_container(creation_id)


def wait_for_container(creation_id: str, max_attempts: int = 15, delay: int = 2) -> Dict[str, Any]:
    """Polls a media container until processing status is FINISHED or throws on ERROR."""
    import time
    for _ in range(max_attempts):
        time.sleep(delay)
        res = requests.get(
            f"{GRAPH_URL}/{creation_id}",
            params={"fields": "status_code,status", "access_token": ACCESS_TOKEN},
        )
        if res.ok:
            data = res.json()
            status_code = data.get("status_code")
            if status_code == "FINISHED":
                return data
            elif status_code == "ERROR":
                raise RuntimeError(f"Meta container processing failed: {data}")
    return {"status_code": "TIMEOUT"}


def get_account_profile() -> Dict[str, Any]:
    """Retrieves ZM Audio Labs profile info, follower count, and media stats."""
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{IG_USER_ID}"
    params = {
        "fields": "id,username,name,biography,followers_count,follows_count,media_count,website",
        "access_token": ACCESS_TOKEN,
    }
    res = requests.get(url, params=params)
    res.raise_for_status()
    return res.json()


def get_content_publishing_limit() -> Dict[str, Any]:
    """Retrieves current 24-hour rate limit and quota usage (out of 100 posts/day)."""
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{IG_USER_ID}/content_publishing_limit"
    params = {
        "fields": "config,quota_usage",
        "access_token": ACCESS_TOKEN,
    }
    res = requests.get(url, params=params)
    res.raise_for_status()
    return res.json()


def get_recent_posts(limit: int = 10) -> List[Dict[str, Any]]:
    """Retrieves recent posts with performance metrics (likes, comment counts, permalinks)."""
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{IG_USER_ID}/media"
    params = {
        "fields": "id,caption,media_type,like_count,comments_count,permalink,timestamp",
        "limit": limit,
        "access_token": ACCESS_TOKEN,
    }
    res = requests.get(url, params=params)
    res.raise_for_status()
    return res.json().get("data", [])


def hide_comment(comment_id: str, hide: bool = True) -> Dict[str, Any]:
    """Hides or unhides a specific comment on a post."""
    if not ACCESS_TOKEN:
        raise ValueError("META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{comment_id}"
    payload = {
        "hide": "true" if hide else "false",
        "access_token": ACCESS_TOKEN,
    }
    res = requests.post(url, data=payload)
    res.raise_for_status()
    return res.json()


def delete_comment(comment_id: str) -> Dict[str, Any]:
    """Permanently deletes a spam or abusive comment."""
    if not ACCESS_TOKEN:
        raise ValueError("META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{comment_id}"
    params = {"access_token": ACCESS_TOKEN}
    res = requests.delete(url, params=params)
    res.raise_for_status()
    return res.json()


def publish_reel(
    video_url: str,
    caption: str = "",
    cover_url: Optional[str] = None,
    share_to_feed: bool = True,
) -> Dict[str, Any]:
    """Publishes an Instagram Reel with optional cover image and feed sharing flag."""
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")
    url = f"{GRAPH_URL}/{IG_USER_ID}/media"
    payload = {
        "media_type": "REELS",
        "video_url": video_url,
        "caption": caption,
        "share_to_feed": "true" if share_to_feed else "false",
        "access_token": ACCESS_TOKEN,
    }
    if cover_url:
        payload["cover_url"] = cover_url

    res = requests.post(url, data=payload)
    res.raise_for_status()
    creation_id = res.json().get("id")

    wait_for_container(creation_id)
    return publish_media_container(creation_id)


def publish_carousel(items: List[Dict[str, str]], caption: str = "") -> Dict[str, Any]:
    """Publishes a carousel post of up to 10 photos/videos.
    
    Args:
        items: List of dicts, each having {'type': 'image'|'video', 'url': str}
        caption: Caption for the entire carousel post.
    """
    if not IG_USER_ID or not ACCESS_TOKEN:
        raise ValueError("INSTAGRAM_ACCOUNT_ID and META_ACCESS_TOKEN must be set.")
    if len(items) < 2 or len(items) > 10:
        raise ValueError("Carousel requires between 2 and 10 items.")

    child_container_ids = []
    for item in items:
        is_vid = item.get("type") == "video" or item.get("url", "").endswith((".mp4", ".mov"))
        url = f"{GRAPH_URL}/{IG_USER_ID}/media"
        payload = {
            "is_carousel_item": "true",
            "access_token": ACCESS_TOKEN,
        }
        if is_vid:
            payload["media_type"] = "VIDEO"
            payload["video_url"] = item["url"]
        else:
            payload["image_url"] = item["url"]

        res = requests.post(url, data=payload)
        res.raise_for_status()
        child_id = res.json().get("id")
        child_container_ids.append(child_id)

    # Wait for all child containers to finish processing
    for cid in child_container_ids:
        wait_for_container(cid)

    # Create carousel container
    url = f"{GRAPH_URL}/{IG_USER_ID}/media"
    payload = {
        "media_type": "CAROUSEL",
        "children": ",".join(child_container_ids),
        "caption": caption,
        "access_token": ACCESS_TOKEN,
    }
    res = requests.post(url, data=payload)
    res.raise_for_status()
    carousel_id = res.json().get("id")

    wait_for_container(carousel_id)
    return publish_media_container(carousel_id)

