#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 node3 的 tgbot 收集目录同步新表情包进标注站。

用法：
  ./sync_tg.py                # 同步新图并入库
  ./sync_tg.py --dry-run      # 只报告有多少新图
  ./sync_tg.py --stats        # 只打印库内统计

幂等：按远端目录名 + 图片 sha256 去重，重复跑不会产生重复条目。
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
IMAGES = DATA / "images"
DB_PATH = DATA / "labeler.db"

REMOTE_HOST = os.environ.get("TG_REMOTE_HOST", "root@103.233.74.50")
REMOTE_DIR = os.environ.get("TG_REMOTE_DIR", "/root/tgbot/data/stickers")
SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", REMOTE_HOST]

sys.path.insert(0, str(Path(__file__).resolve().parent / "labeler"))
from app import db, dhash, hamming, init_db  # noqa: E402  复用 schema 与哈希实现


def remote_dirs() -> list[str]:
    out = subprocess.run(
        SSH + [f"ls -1 {REMOTE_DIR}"], capture_output=True, text=True, timeout=60
    )
    if out.returncode != 0:
        sys.exit(f"无法列出远端目录：{out.stderr.strip()}")
    return [line.strip() for line in out.stdout.splitlines() if line.strip()]


def fetch(dirs: list[str]) -> bytes:
    """打包远端这些目录，返回 tar 字节流。"""
    quoted = " ".join(f"'{d}'" for d in dirs)
    cmd = f"tar -C {REMOTE_DIR} -czf - {quoted}"
    out = subprocess.run(SSH + [cmd], capture_output=True, timeout=600)
    if out.returncode != 0:
        sys.exit(f"拉取失败：{out.stderr.decode('utf-8', 'replace')[:500]}")
    return out.stdout


def ingest(tar_bytes: bytes, dirs: list[str]) -> dict:
    batch = time.strftime("tg-%Y%m%d")
    dest = IMAGES / batch
    dest.mkdir(parents=True, exist_ok=True)

    added, dup, near = 0, 0, []
    with db() as conn:
        known = {r["sha256"]: r["id"] for r in conn.execute("SELECT id, sha256 FROM images")}
        known_dh = [(r["id"], r["dhash"]) for r in conn.execute("SELECT id, dhash FROM images")]

        tf = tarfile.open(fileobj=io.BytesIO(tar_bytes), mode="r:gz")
        members = tf.getmembers()
        by_dir: dict[str, list[tarfile.TarInfo]] = {}
        for m in members:
            parts = Path(m.name).parts
            if len(parts) >= 2 and m.isfile():
                by_dir.setdefault(parts[0], []).append(m)

        for d, files in by_dir.items():
            fields: dict[str, str] = {}
            first_media: tuple[str, bytes] | None = None
            for m in files:
                name = Path(m.name).name
                data = tf.extractfile(m).read()
                if name == "metadata.json":
                    try:
                        fields = json.loads(data)
                    except Exception:
                        fields = {}
                elif first_media is None:
                    first_media = (name, data)
            if first_media is None:
                continue
            name, data = first_media
            sha = hashlib.sha256(data).hexdigest()
            if sha in known:
                dup += 1
                continue
            dh = dhash(data)
            for kid, kdh in known_dh:
                if kdh and dh and hamming(kdh, dh) <= 6:
                    near.append({"dir": d, "near_id": kid})
                    break

            suffix = Path(name).suffix.lower() or ".webp"
            out_path = dest / f"{d}{suffix}"
            out_path.write_bytes(data)
            try:
                with Image.open(io.BytesIO(data)) as im:
                    w, h = im.size
            except Exception:
                w = fields.get("width")
                h = fields.get("height")
            conn.execute(
                """INSERT OR IGNORE INTO images
                   (sha256, dhash, path, orig_name, batch, width, height, is_video,
                    emoji, chat_title, set_name, meta_json, created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (sha, dh, str(out_path), name, batch, w, h,
                 int(bool(fields.get("is_video")) or suffix in {".webm", ".gif", ".mp4"}),
                 fields.get("emoji"), fields.get("chat_title"), fields.get("set_name"),
                 json.dumps(fields, ensure_ascii=False),
                 time.strftime("%Y-%m-%dT%H:%M:%S")),
            )
            row_id = conn.execute("SELECT id FROM images WHERE sha256=?", (sha,)).fetchone()["id"]
            known[sha] = row_id
            known_dh.append((row_id, dh))
            added += 1
    return {"added": added, "duplicates": dup, "near_duplicates": near, "batch": batch}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--stats", action="store_true")
    ap.add_argument("--since", help="只同步这个目录名之后的（按名字排序取后缀）")
    args = ap.parse_args()

    init_db()

    if args.stats:
        with db() as conn:
            total = conn.execute("SELECT COUNT(*) c FROM images").fetchone()["c"]
            labeled = conn.execute("SELECT COUNT(DISTINCT image_id) c FROM labels WHERE skipped=0").fetchone()["c"]
            print(f"库内 {total} 张，已标注 {labeled} 张，待标 {total - labeled} 张")
            for r in conn.execute("SELECT batch, COUNT(*) c FROM images GROUP BY batch ORDER BY batch"):
                print(f"  {r['batch']}: {r['c']}")
        return

    dirs = remote_dirs()
    with db() as conn:
        synced = {json.loads(r["meta_json"] or "{}").get("file_unique_id")
                  for r in conn.execute("SELECT meta_json FROM images WHERE meta_json IS NOT NULL")}
        synced.discard(None)
        synced_dirs = {Path(r["path"]).stem for r in conn.execute("SELECT path FROM images")}
    todo = [d for d in dirs if d not in synced_dirs]

    if args.since:
        todo = [d for d in todo if d >= args.since]

    print(f"远端 {len(dirs)} 个目录，本地已有 {len(synced_dirs & set(dirs))}，待同步 {len(todo)}")
    if args.dry_run or not todo:
        return

    # 分批拉，每批 200 个目录，避免单次 tar 过大
    total_added = 0
    for i in range(0, len(todo), 200):
        chunk = todo[i:i + 200]
        print(f"拉取 {i + 1}–{i + len(chunk)} …", end=" ", flush=True)
        res = ingest(fetch(chunk), chunk)
        total_added += res["added"]
        print(f"新增 {res['added']}，重复 {res['duplicates']}，疑似重复 {len(res['near_duplicates'])}")
        for nd in res["near_duplicates"]:
            print(f"  ! {nd['dir']} 疑似与 #{nd['near_id']} 重复")
    print(f"完成，共新增 {total_added} 张")


if __name__ == "__main__":
    main()