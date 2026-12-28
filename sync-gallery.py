#!/usr/bin/env python3
"""Syncs all event photo albums from VK community cinemaclub_etv into public/gallery/ and public/albums.js.

- Expands every linked album in public/albums.js with all photos from VK (removing the ~10-photo cap).
- Preserves all existing gallery/<key>.webp files, covers, and hero references untouched.
- Deduplicates against already-saved photos in each album via 64-bit perceptual dHash.
- Imports newly added VK event albums (skipping movie-poster albums) and key 2026 event wall photo sets.
- Converts photos to WebP (max 1280px, quality 74) to keep the archive fast and compact.

Usage:
  VK_SERVICE_TOKEN=... python3 sync-gallery.py
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from io import BytesIO
import json
import os
from pathlib import Path
import re
import time
import urllib.parse
import urllib.request

from PIL import Image, ImageOps

OWNER_ID = -49739201
ALBUMS_JS = Path("public/albums.js")
GALLERY_DIR = Path("public/gallery")

# Film-poster albums on VK (not club event photo chronicle).
SKIP_ALBUMS = {
    170121197,  # Фильмы для последующих просмотров
    181195878,  # Просмотренные фильмы
    308328147,  # Nostalgie club
    301592817,  # Horror-клуб
    301592753,  # Мульт клуб
    253458282,  # "Twin Peaks" арт-хаус клуб
    281296949,  # Аниме Клуб
}

# Club event photo posts on VK wall that were not uploaded into a separate VK album.
EXTRA_WALL_ALBUMS = [
    {
        "post_id": 3111,
        "id": "n2026hw",
        "date": "2026-10-31",
        "title": "Хэллоуин в киноклубе",
    }
]

KNOWN_ALBUM_META = {
    312727284: {"id": "n2026ny", "date": "2026-12-27", "title": "Новый год в киноклубе"},
    242297969: {"id": "v2017cgk", "date": "2017-03-04", "title": "«Что? Где? Когда?» в гостях у клуба"},
}

ALMATY_TZ = timezone(timedelta(hours=5))


def vk_api(method: str, params: dict, token: str):
    data = urllib.parse.urlencode({**params, "v": "5.199", "access_token": token}).encode()
    for attempt in range(5):
        req = urllib.request.Request(
            f"https://api.vk.ru/method/{method}",
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        if "error" in payload:
            code = payload["error"].get("error_code")
            if code in (6, 10, 29) and attempt < 4:
                time.sleep(0.7 * (attempt + 1))
                continue
            raise RuntimeError(f"VK API {method} error {code}: {payload['error'].get('error_msg')}")
        return payload["response"]
    raise RuntimeError(f"VK API {method} failed after retries")


def fetch_album_photos(album_id: int, token: str) -> list[dict]:
    items = []
    offset = 0
    while True:
        time.sleep(0.34)
        resp = vk_api(
            "photos.get",
            {
                "owner_id": str(OWNER_ID),
                "album_id": str(album_id),
                "count": "1000",
                "offset": str(offset),
                "rev": "0",
            },
            token,
        )
        batch = resp.get("items") or []
        items.extend(batch)
        if len(batch) < 1000 or len(items) >= resp.get("count", 0):
            break
        offset += len(batch)
    return items


def fetch_wall_post_photos(post_id: int, token: str) -> list[dict]:
    time.sleep(0.34)
    resp = vk_api("wall.getById", {"posts": f"{OWNER_ID}_{post_id}"}, token)
    posts = resp if isinstance(resp, list) else resp.get("items") or []
    if not posts:
        return []
    out = []
    for att in posts[0].get("attachments") or []:
        if att.get("type") == "photo" and att.get("photo"):
            out.append(att["photo"])
    return out


def pick_photo_url(photo: dict) -> str:
    sizes = sorted(photo.get("sizes") or [], key=lambda s: s.get("width", 0))
    if not sizes:
        return ""
    for s in sizes:
        if 1080 <= s.get("width", 0) <= 1600:
            return s.get("url", "")
    for s in sizes:
        if s.get("width", 0) >= 900:
            return s.get("url", "")
    return sizes[-1].get("url", "")


def dhash64(img: Image.Image) -> int:
    small = img.convert("L").resize((9, 8), Image.Resampling.BILINEAR)
    px = list(small.get_flattened_data() if hasattr(small, "get_flattened_data") else small.getdata())
    bits = 0
    for row in range(8):
        base = row * 9
        for col in range(8):
            bits = (bits << 1) | (1 if px[base + col] > px[base + col + 1] else 0)
    return bits


def hamming(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def file_dhash(path: Path) -> int | None:
    if not path.exists():
        return None
    try:
        with Image.open(path) as im:
            return dhash64(ImageOps.exif_transpose(im))
    except Exception:
        return None


def download_and_prepare(url: str) -> tuple[Image.Image | None, int | None]:
    if not url:
        return None, None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Karaganda-eTV/1.0"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read()
            im = Image.open(BytesIO(raw))
            im = ImageOps.exif_transpose(im).convert("RGB")
            h = dhash64(im)
            return im, h
        except Exception:
            if attempt < 2:
                time.sleep(0.5 * (attempt + 1))
    return None, None


def save_webp(im: Image.Image, target: Path, max_side: int = 1280, quality: int = 74):
    w, h = im.size
    if max(w, h) > max_side:
        scale = max_side / max(w, h)
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    im.save(target, format="WEBP", quality=quality, method=2)


def parse_albums_js(text: str) -> tuple[list[dict], str]:
    marker = "const clubVideos"
    idx = text.index(marker)
    head = text[:idx].strip()
    tail = text[idx:]
    arr_str = re.sub(r"^const\s+photoAlbums\s*=\s*", "", head).rstrip(";").strip()
    return json.loads(arr_str), tail


def infer_album_date(title: str, ts: int) -> str:
    m = re.search(r"(\d{1,2})[./](\d{1,2})[./](\d{2,4})", title)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 100:
            y += 2000
        if 2013 <= y <= 2035 and 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    dt = datetime.fromtimestamp(ts or 0, tz=ALMATY_TZ)
    return dt.strftime("%Y-%m-%d")


def clean_album_title(title: str) -> str:
    t = re.sub(r"\s*[|/]\s*\d{1,2}[./]\d{1,2}[./]\d{2,4}\s*$", "", title).strip()
    t = re.sub(r"\s*\(\d{1,2}[./]\d{1,2}[./]\d{2,4}\)\s*$", "", t).strip()
    return t or title.strip()


def sync_album_photos(album: dict, vk_photos: list[dict], pool: ThreadPoolExecutor) -> tuple[int, int]:
    album_id = album["id"]
    existing_pics = list(album.get("pics") or [])
    existing_set = set(existing_pics)

    # First attach any already-downloaded files on disk (resumable across interrupted runs).
    reused = 0
    on_disk_ids = set()
    for p in vk_photos:
        pid = p.get("id")
        if not pid:
            continue
        key = f"{album_id}-p{pid}"
        if (GALLERY_DIR / f"{key}.webp").exists():
            on_disk_ids.add(pid)
            if key not in existing_set:
                existing_pics.append(key)
                existing_set.add(key)
                reused += 1

    # Deduplicate ONLY against pre-existing curated photos (those without -p<vkId> suffix),
    # so distinct VK photo IDs in the same album (e.g. burst/group shots) are all preserved.
    legacy_hashes: list[int] = []
    for key in existing_pics:
        if re.search(r"-p\d+$", key):
            continue
        h = file_dhash(GALLERY_DIR / f"{key}.webp")
        if h is not None:
            legacy_hashes.append(h)

    to_fetch = []
    if len(existing_pics) < len(vk_photos):
        for p in vk_photos:
            pid = p.get("id")
            if not pid or pid in on_disk_ids:
                continue
            key = f"{album_id}-p{pid}"
            if key in existing_set:
                continue
            to_fetch.append((pid, key, pick_photo_url(p)))

    added = reused
    dups = 0
    first_landscape = None

    if to_fetch:
        futures = [(pid, key, pool.submit(download_and_prepare, url)) for pid, key, url in to_fetch]
        for pid, key, fut in futures:
            im, h = fut.result()
            if im is None or h is None:
                continue
            if legacy_hashes and any(hamming(h, eh) <= 6 for eh in legacy_hashes):
                dups += 1
                im.close()
                continue
            target = GALLERY_DIR / f"{key}.webp"
            if first_landscape is None and im.width >= im.height:
                first_landscape = (key, im.copy())
            save_webp(im, target, max_side=1280, quality=74)
            im.close()
            existing_pics.append(key)
            existing_set.add(key)
            added += 1

    album["pics"] = existing_pics

    # Generate cover for brand-new albums that don't have one yet.
    if not album.get("cover") and existing_pics:
        cover_key = first_landscape[0] if first_landscape else existing_pics[0]
        if cover_key != existing_pics[0]:
            existing_pics.remove(cover_key)
            existing_pics.insert(0, cover_key)
        album["cover"] = cover_key
        cover_path = GALLERY_DIR / f"{cover_key}-cover.webp"
        if not cover_path.exists():
            if first_landscape and first_landscape[0] == cover_key:
                save_webp(first_landscape[1], cover_path, max_side=660, quality=78)
            else:
                with Image.open(GALLERY_DIR / f"{cover_key}.webp") as cim:
                    save_webp(cim, cover_path, max_side=660, quality=78)
    if first_landscape:
        first_landscape[1].close()

    return added, dups


def main():
    token = os.environ.get("VK_SERVICE_TOKEN", "").strip()
    if not token:
        raise SystemExit("Missing VK_SERVICE_TOKEN")

    GALLERY_DIR.mkdir(parents=True, exist_ok=True)
    raw_js = ALBUMS_JS.read_text(encoding="utf-8")
    albums, club_videos_tail = parse_albums_js(raw_js)

    vk_albums_resp = vk_api("photos.getAlbums", {"owner_id": str(OWNER_ID), "count": "100"}, token)
    vk_albums = vk_albums_resp.get("items") or []

    # Track already-linked VK album IDs.
    linked_vk_ids: set[int] = set()
    existing_ids: set[str] = {a["id"] for a in albums}
    for a in albums:
        for u in a.get("vk") or []:
            m = re.search(r"album-49739201_(\d+)", u)
            if m:
                linked_vk_ids.add(int(m.group(1)))

    # Add newly created or previously unlinked event albums from VK.
    new_albums_added = 0
    for va in vk_albums:
        vid = va["id"]
        if vid in SKIP_ALBUMS or vid in linked_vk_ids or (va.get("size") or 0) == 0:
            continue
        meta = KNOWN_ALBUM_META.get(vid)
        aid = meta["id"] if meta else f"vk{vid}"
        if aid in existing_ids:
            continue
        albums.append(
            {
                "id": aid,
                "date": meta["date"] if meta else infer_album_date(va.get("title", ""), va.get("created") or va.get("updated") or 0),
                "title": meta["title"] if meta else clean_album_title(va.get("title", "")),
                "cover": "",
                "pics": [],
                "vk": [f"https://vk.ru/album{OWNER_ID}_{vid}"],
            }
        )
        existing_ids.add(aid)
        linked_vk_ids.add(vid)
        new_albums_added += 1

    # Add extra 2026 event wall photo posts if not yet present.
    for extra in EXTRA_WALL_ALBUMS:
        if extra["id"] not in existing_ids:
            albums.append(
                {
                    "id": extra["id"],
                    "date": extra["date"],
                    "title": extra["title"],
                    "cover": "",
                    "pics": [],
                    "vk": [f"https://vk.ru/wall{OWNER_ID}_{extra['post_id']}"],
                }
            )
            existing_ids.add(extra["id"])
            new_albums_added += 1

    total_added = 0
    total_dups = 0
    with ThreadPoolExecutor(max_workers=20) as pool:
        for idx, album in enumerate(albums, 1):
            vk_photos = []
            for u in album.get("vk") or []:
                m_alb = re.search(r"album-49739201_(\d+)", u)
                m_wall = re.search(r"wall-49739201_(\d+)", u)
                if m_alb:
                    vid = int(m_alb.group(1))
                    if vid == 0:
                        continue
                    vk_photos.extend(fetch_album_photos(vid, token))
                elif m_wall:
                    vk_photos.extend(fetch_wall_post_photos(int(m_wall.group(1)), token))
            if not vk_photos:
                continue
            added, dups = sync_album_photos(album, vk_photos, pool)
            total_added += added
            total_dups += dups
            if added or idx % 10 == 0:
                print(
                    f"[{idx}/{len(albums)}] {album['id']} ({album['date']}) {album['title']}: "
                    f"+{added} new, {dups} dup -> {len(album['pics'])} total",
                    flush=True,
                )

    # Drop any newly discovered album whose VK CDN photos failed to download (e.g. 404).
    albums = [a for a in albums if a.get("pics")]
    # Sort newest first by date (stable tie-break by original order).
    albums.sort(key=lambda a: a.get("date", ""), reverse=True)

    # Write albums.js preserving clubVideos verbatim.
    out_js = "const photoAlbums = " + json.dumps(albums, ensure_ascii=False, indent=1) + ";\n" + club_videos_tail
    ALBUMS_JS.write_text(out_js, encoding="utf-8")

    total_photos = sum(len(a["pics"]) for a in albums)
    gallery_mb = sum(p.stat().st_size for p in GALLERY_DIR.glob("*.webp")) / (1024 * 1024)
    print(
        f"\nDONE: {len(albums)} albums (+{new_albums_added} new), {total_photos} total photos "
        f"(+{total_added} added, {total_dups} duplicates skipped), gallery={gallery_mb:.1f} MB",
        flush=True,
    )


if __name__ == "__main__":
    main()
