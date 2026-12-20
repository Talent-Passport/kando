"""Minimal server-side client for private Supabase Storage objects."""

from urllib.parse import quote

import requests
from django.conf import settings


class ScreenshotStorageError(Exception):
    """Storage is unavailable or rejected an operation."""


def _config():
    url = settings.BUG_REPORT_STORAGE_URL.rstrip("/")
    key = settings.BUG_REPORT_STORAGE_SECRET
    if not url or not key:
        raise ScreenshotStorageError("Screenshot storage is not configured")
    headers = {"apikey": key}
    bucket = quote(settings.BUG_REPORT_STORAGE_BUCKET, safe="")
    return f"{url}/storage/v1", bucket, headers


def _request(method, url, **kwargs):
    try:
        response = requests.request(method, url, timeout=10, allow_redirects=False, **kwargs)
        response.raise_for_status()
        if not 200 <= response.status_code < 300:
            raise ScreenshotStorageError("Unexpected screenshot storage response")
        return response
    except requests.RequestException as exc:
        raise ScreenshotStorageError("Screenshot storage request failed") from exc


def upload_screenshot(key, image, content_type):
    """Upload screenshot."""
    base, bucket, headers = _config()
    headers.update({"Content-Type": content_type, "x-upsert": "false"})
    _request("POST", f"{base}/object/{bucket}/{quote(key, safe='/')}", headers=headers, data=image)


def delete_screenshot(key):
    """Delete screenshot."""
    base, bucket, headers = _config()
    _request("DELETE", f"{base}/object/{bucket}", headers=headers, json={"prefixes": [key]})


def signed_screenshot_url(key):
    """Signed screenshot url."""
    base, bucket, headers = _config()
    response = _request(
        "POST",
        f"{base}/object/sign/{bucket}/{quote(key, safe='/')}",
        headers=headers,
        json={"expiresIn": 300},
    )
    try:
        path = response.json()["signedURL"]
        if not isinstance(path, str) or not path.startswith("/object/sign/"):
            raise ValueError("Unexpected signed path")
    except (ValueError, KeyError, TypeError) as exc:
        raise ScreenshotStorageError("Invalid signed URL response") from exc
    return f"{base}{path}"
