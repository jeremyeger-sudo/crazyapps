import os
import requests
from dotenv import load_dotenv

load_dotenv()

ACCESS_TOKEN = os.getenv("META_ACCESS_TOKEN")
GRAPH_URL = "https://graph.facebook.com/v20.0"


def find_instagram_account_id():
    if not ACCESS_TOKEN or ACCESS_TOKEN == "your-long-lived-page-access-token":
        print("❌ Please set your META_ACCESS_TOKEN in .env first.")
        return

    print("🔍 Fetching Facebook Pages and linked Instagram Business Accounts...")
    url = f"{GRAPH_URL}/me/accounts"
    params = {
        "fields": "id,name,instagram_business_account{id,username,name}",
        "access_token": ACCESS_TOKEN,
    }

    try:
        res = requests.get(url, params=params)
        res.raise_for_status()
        data = res.json().get("data", [])

        if not data:
            # Token might be a Page Access Token directly rather than User Token
            # Try inspecting /me directly:
            res_page = requests.get(f"{GRAPH_URL}/me", params={
                "fields": "id,name,instagram_business_account{id,username,name}",
                "access_token": ACCESS_TOKEN,
            })
            if res_page.status_code == 200:
                page_data = res_page.json()
                ig = page_data.get("instagram_business_account")
                if ig:
                    data = [page_data]

        found = False
        for page in data:
            page_name = page.get("name")
            ig = page.get("instagram_business_account")
            if ig:
                found = True
                print("\n✅ Found linked Instagram Business Account:")
                print(f"   Facebook Page: {page_name}")
                print(f"   Instagram Username: @{ig.get('username')}")
                print(f"   Numeric INSTAGRAM_ACCOUNT_ID: {ig.get('id')}")
                print(f"\n👉 Set this in your .env:")
                print(f'INSTAGRAM_ACCOUNT_ID="{ig.get("id")}"')
            else:
                print(f"ℹ️  Page '{page_name}' does not have a linked Instagram Business account.")

        if not found:
            print("\n⚠️ No linked Instagram Business Account was found with this access token.")
            print("Make sure:")
            print("1. Your Instagram account (@zmaudiolabs) is converted to a Business or Creator account.")
            print("2. Your Instagram account is linked to your Facebook Page.")
            print("3. Your access token has `instagram_basic`, `instagram_manage_comments`, and `pages_show_list` permissions.")

    except Exception as e:
        print(f"❌ Error: {e}")


if __name__ == "__main__":
    find_instagram_account_id()
