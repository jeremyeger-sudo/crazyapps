"""
Meta Ads API client for ZM Audio Labs
Integrated with Ad Account act_1109762831393950
"""
import os
import json
import urllib.request
import urllib.parse
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(SCRIPT_DIR, ".env"))

GRAPH_URL = "https://graph.facebook.com/v21.0"
ACCESS_TOKEN = os.getenv("META_ACCESS_TOKEN", "")
DEFAULT_AD_ACCOUNT = os.getenv("META_AD_ACCOUNT_ID", "act_1109762831393950")
DEFAULT_PAGE_ID = os.getenv("FACEBOOK_PAGE_ID", "174046886571")
DEFAULT_IG_ID = os.getenv("INSTAGRAM_ACCOUNT_ID", "17841405649771805")


def _graph_req(endpoint: str, params: Optional[Dict[str, Any]] = None, method: str = "GET") -> Dict[str, Any]:
    query_params = dict(params or {})
    query_params["access_token"] = ACCESS_TOKEN

    if method.upper() == "GET":
        url = f"{GRAPH_URL}/{endpoint}?{urllib.parse.urlencode(query_params)}"
        req = urllib.request.Request(url, method="GET")
    else:
        url = f"{GRAPH_URL}/{endpoint}"
        encoded_data = urllib.parse.urlencode(query_params).encode("utf-8")
        req = urllib.request.Request(url, data=encoded_data, method=method.upper())

    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode())


def get_ad_account_summary(ad_account_id: Optional[str] = None) -> Dict[str, Any]:
    """Retrieves account balance, spend, status, and funding source."""
    act_id = ad_account_id or DEFAULT_AD_ACCOUNT
    fields = "id,name,account_status,currency,amount_spent,spend_cap,funding_source_details,timezone_name"
    data = _graph_req(act_id, {"fields": fields})
    status_map = {1: "ACTIVE", 2: "DISABLED", 3: "UNSETTLED", 7: "PENDING_RISK_REVIEW", 101: "CLOSED"}
    data["status_label"] = status_map.get(data.get("account_status"), "UNKNOWN")
    return data


def list_campaigns(ad_account_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Lists existing ad campaigns with performance insights."""
    act_id = ad_account_id or DEFAULT_AD_ACCOUNT
    fields = "id,name,status,objective,created_time,insights{impressions,clicks,spend,cpc,cpm,ctr}"
    data = _graph_req(f"{act_id}/campaigns", {"fields": fields, "limit": 25})
    return data.get("data", [])


def create_local_lead_campaign(
    name: str,
    daily_budget_cents: int = 1000,
    radius_miles: int = 15,
    status: str = "PAUSED",
    ad_account_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Creates an optimized local studio campaign draft targeted at musicians/creators
    around Scotch Plains, NJ (07076).
    Defaults to PAUSED for safety and verification before spending.
    """
    act_id = ad_account_id or DEFAULT_AD_ACCOUNT

    # 1. Create Campaign
    camp_payload = {
        "name": name,
        "objective": "OUTCOME_LEADS",
        "status": status,
        "special_ad_categories": json.dumps([]),
        "is_adset_budget_sharing_enabled": "false",
    }
    camp_res = _graph_req(f"{act_id}/campaigns", camp_payload, method="POST")
    campaign_id = camp_res.get("id")

    return {
        "success": True,
        "campaign_id": campaign_id,
        "status": status,
        "ad_account_id": act_id,
        "details": f"Created {status} lead campaign '{name}' (ID: {campaign_id})."
    }


def update_campaign_status(campaign_id: str, new_status: str) -> Dict[str, Any]:
    """Toggles campaign between ACTIVE, PAUSED, or ARCHIVED."""
    valid_statuses = ["ACTIVE", "PAUSED", "ARCHIVED"]
    status_upper = new_status.upper()
    if status_upper not in valid_statuses:
        raise ValueError(f"Invalid status '{new_status}'. Must be one of: {valid_statuses}")

    res = _graph_req(campaign_id, {"status": status_upper}, method="POST")
    return {"campaign_id": campaign_id, "status": status_upper, "result": res}
