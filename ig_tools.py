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
    """Convenience helper to upload and publish a photo post in one step.
    
    Args:
        image_url: Public HTTPS URL of the image to post.
        caption: Post caption.
        
    Returns:
        Dictionary with published post 'id'.
    """
    creation_id = create_media_container(image_url=image_url, caption=caption)
    return publish_media_container(creation_id)
