# -*- coding: utf-8 -*-
"""动漫表情包标注站：FastAPI + SQLite。

设计原则（见 docs/05-下一步清单.md 阶段 B）：
- 能标、能存、能导，不做设计感
- 盲标：不显示任何 AI 建议
- 五档锚点 0/25/50/75/100 × 6 类；has_emotion=false ⇒ 6 类全 0
- 自动保存、断点续标、记录每张耗时
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import secrets
import sqlite3
import subprocess
import time
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
IMAGES = DATA / "images"
FRAMES = DATA / "frames"
DB_PATH = DATA / "labeler.db"
STATIC = Path(__file__).resolve().parent / "static"
SCHEMA_VERSION = "1.1"
PROMPT_VERSION = "palette-v1"
LABELS = ["joy", "sadness", "anger", "fear", "disgust", "surprise"]
LEVELS = [0, 25, 50, 75, 100]

FRAMES.mkdir(parents=True, exist_ok=True)
DATA.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- auth
CRED_FILE = Path.home() / ".hermes" / "secrets" / "sticker-labeler.txt"


def load_credentials() -> tuple[str, str]:
    if CRED_FILE.exists():
        for line in CRED_FILE.read_text().splitlines():
            if "=" in line:
                k, _, v = line.partition("=")
                if k.strip().lower() == "user":
                    user = v.strip()
                elif k.strip().lower() == "pass":
                    pwd = v.strip()
        return user, pwd
    user = "bighu"
    pwd = secrets.token_urlsafe(12)
    CRED_FILE.parent.mkdir(parents=True, exist_ok=True)
    CRED_FILE.write_text(f"user={user}\npass={pwd}\n")
    CRED_FILE.chmod(0o600)
    return user, pwd


AUTH_USER, AUTH_PASS = load_credentials()
security = HTTPBasic(auto_error=False)


def auth(creds: Optional[HTTPBasicCredentials] = Depends(security)):
    if creds is None or not (
        secrets.compare_digest(creds.username, AUTH_USER)
        and secrets.compare_digest(creds.password, AUTH_PASS)
    ):
        raise HTTPException(
            status_code=401,
            detail="auth required",
            headers={"WWW-Authenticate": 'Basic realm="sticker-labeler"'},
        )
    return creds.username


# ---------------------------------------------------------------- db
def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS images (
              id          INTEGER PRIMARY KEY,
              sha256      TEXT UNIQUE NOT NULL,
              dhash       TEXT,
              path        TEXT NOT NULL,
              orig_name   TEXT,
              batch       TEXT,
              width       INTEGER,
              height      INTEGER,
              is_video    INTEGER NOT NULL DEFAULT 0,
              emoji       TEXT,
              chat_title  TEXT,
              set_name    TEXT,
              meta_json   TEXT,
              created_at  TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS labels (
              id            INTEGER PRIMARY KEY,
              image_id      INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
              annotator     TEXT NOT NULL,
              has_emotion   INTEGER NOT NULL DEFAULT 0,
              joy      INTEGER NOT NULL DEFAULT 0,
              sadness  INTEGER NOT NULL DEFAULT 0,
              anger    INTEGER NOT NULL DEFAULT 0,
              fear     INTEGER NOT NULL DEFAULT 0,
              disgust  INTEGER NOT NULL DEFAULT 0,
              surprise INTEGER NOT NULL DEFAULT 0,
              stance        TEXT NOT NULL DEFAULT 'sincere',
              ambiguous     INTEGER NOT NULL DEFAULT 0,
              notes         TEXT,
              dwell_ms      INTEGER NOT NULL DEFAULT 0,
              skipped       INTEGER NOT NULL DEFAULT 0,
              labeled_at    TEXT NOT NULL,
              schema_version TEXT NOT NULL,
              prompt_version TEXT NOT NULL,
              UNIQUE (image_id, annotator)
            );
            CREATE INDEX IF NOT EXISTS idx_labels_annot ON labels(annotator);
            CREATE INDEX IF NOT EXISTS idx_labels_skip ON labels(annotator, skipped);
            """
        )


init_db()


# ---------------------------------------------------------------- image utils
def dhash(raw: bytes) -> str:
    """64-bit difference hash, hex string. 近似重复检测用（汉明距离 ≤6 视为疑似重复）。"""
    try:
        im = Image.open(io.BytesIO(raw)).convert("L").resize((9, 8), Image.LANCZOS)
    except Exception:
        return ""
    px = list(im.getdata())
    bits = 0
    for row in range(8):
        for col in range(8):
            left = px[row * 9 + col]
            right = px[row * 9 + col + 1]
            bits = (bits << 1) | (1 if left > right else 0)
    return f"{bits:016x}"


def hamming(a: str, b: str) -> int:
    if not a or not b:
        return 64
    return bin(int(a, 16) ^ int(b, 16)).count("1")


def first_frame(src: Path, image_id: int) -> Path:
    """webm/webp 动图 → 首帧 jpg 缓存。"""
    dst = FRAMES / f"{image_id}.jpg"
    if dst.exists() and dst.stat().st_mtime > src.stat().st_mtime:
        return dst
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-frames:v", "1",
         "-q:v", "3", str(dst)],
        check=False, timeout=60,
    )
    return dst


def guess_batch(path: Path) -> str:
    rel = path.relative_to(IMAGES)
    return rel.parts[0] if len(rel.parts) > 1 else "uploads"


# ---------------------------------------------------------------- app
app = FastAPI(title="sticker labeler", docs_url=None, redoc_url=None)


@app.get("/", response_class=HTMLResponse)
def index(_user: str = Depends(auth)):
    return HTMLResponse((STATIC / "index.html").read_text(encoding="utf-8"))


@app.get("/api/stats")
def stats(annotator: str, _user: str = Depends(auth)):
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) c FROM images").fetchone()["c"]
        done = conn.execute(
            "SELECT COUNT(*) c FROM labels WHERE annotator=? AND skipped=0", (annotator,)
        ).fetchone()["c"]
        skipped = conn.execute(
            "SELECT COUNT(*) c FROM labels WHERE annotator=? AND skipped=1", (annotator,)
        ).fetchone()["c"]
        has = conn.execute(
            "SELECT SUM(has_emotion) s FROM labels WHERE annotator=? AND skipped=0", (annotator,)
        ).fetchone()["s"] or 0
        avg_ms = conn.execute(
            "SELECT AVG(dwell_ms) a FROM labels WHERE annotator=? AND skipped=0", (annotator,)
        ).fetchone()["a"] or 0
    return {
        "total": total,
        "done": done,
        "skipped": skipped,
        "remaining": max(0, total - done - skipped),
        "has_emotion": has,
        "no_emotion": done - has,
        "avg_seconds": round(avg_ms / 1000, 1),
    }


def _row_to_item(row: sqlite3.Row, label: Optional[sqlite3.Row]) -> dict:
    item = {
        "id": row["id"],
        "batch": row["batch"],
        "orig_name": row["orig_name"],
        "width": row["width"],
        "height": row["height"],
        "is_video": bool(row["is_video"]),
        "dhash": row["dhash"],
    }
    if label is not None:
        item["label"] = {
            "has_emotion": bool(label["has_emotion"]),
            "scores": {k: label[k] for k in LABELS},
            "stance": label["stance"],
            "ambiguous": bool(label["ambiguous"]),
            "notes": label["notes"] or "",
            "dwell_ms": label["dwell_ms"],
            "skipped": bool(label["skipped"]),
        }
    return item


@app.get("/api/next")
def next_item(annotator: str, after: int = 0, mode: str = "todo",
              _user: str = Depends(auth)):
    """默认返回下一张未标（或已跳过）的图；after>0 时从该 id 之后继续。"""
    with db() as conn:
        if mode == "todo":
            sql = """
              SELECT i.* FROM images i
              LEFT JOIN labels l ON l.image_id = i.id AND l.annotator = ?
              WHERE l.id IS NULL AND i.id > ?
              ORDER BY i.id ASC LIMIT 1
            """
        else:  # 复习模式：所有已标过的
            sql = """
              SELECT i.* FROM images i
              JOIN labels l ON l.image_id = i.id AND l.annotator = ?
              WHERE l.skipped = 0 AND i.id > ?
              ORDER BY i.id ASC LIMIT 1
            """
        row = conn.execute(sql, (annotator, after)).fetchone()
        if row is None and after > 0:
            row = conn.execute(sql, (annotator, 0)).fetchone()  # 回绕
        if row is None:
            return {"item": None}
        label = conn.execute(
            "SELECT * FROM labels WHERE image_id=? AND annotator=?", (row["id"], annotator)
        ).fetchone()
        if label is not None and label["skipped"] and mode == "todo":
            return {"item": None, "note": "next unscored image not found; skipped tail"}
    return {"item": _row_to_item(row, label)}


@app.get("/api/prev")
def prev_item(annotator: str, before: int, _user: str = Depends(auth)):
    with db() as conn:
        row = conn.execute(
            """
            SELECT i.* FROM images i
            JOIN labels l ON l.image_id = i.id AND l.annotator = ?
            WHERE l.skipped = 0 AND i.id < ?
            ORDER BY i.id DESC LIMIT 1
            """,
            (annotator, before),
        ).fetchone()
        if row is None:
            return {"item": None}
        label = conn.execute(
            "SELECT * FROM labels WHERE image_id=? AND annotator=?", (row["id"], annotator)
        ).fetchone()
    return {"item": _row_to_item(row, label)}


@app.get("/api/image/{image_id}")
def image(image_id: int, _user: str = Depends(auth)):
    with db() as conn:
        row = conn.execute("SELECT * FROM images WHERE id=?", (image_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "no such image")
    src = Path(row["path"])
    if not src.exists():
        raise HTTPException(404, "file missing on disk")
    if row["is_video"] or src.suffix.lower() in {".webm", ".gif", ".mp4"}:
        frame = first_frame(src, image_id)
        if frame.exists():
            return FileResponse(frame, media_type="image/jpeg",
                                headers={"Cache-Control": "public, max-age=86400"})
    return FileResponse(src, headers={"Cache-Control": "public, max-age=86400"})


def validate(payload: dict) -> dict:
    has = bool(payload.get("has_emotion"))
    scores = {}
    for k in LABELS:
        v = int(payload.get("scores", {}).get(k, 0) or 0)
        if v not in LEVELS:
            raise HTTPException(400, f"bad score {k}={v}（只接受 0/25/50/75/100）")
        scores[k] = v
    if not has:
        scores = {k: 0 for k in LABELS}
    elif max(scores.values()) < 25:
        raise HTTPException(400, "has_emotion=true 但没有任何一类 ≥25")
    stance = payload.get("stance") or "sincere"
    if stance not in ("sincere", "ironic", "uncertain"):
        raise HTTPException(400, "bad stance")
    return {
        "has_emotion": has,
        "scores": scores,
        "stance": stance,
        "ambiguous": bool(payload.get("ambiguous")),
        "notes": (payload.get("notes") or "").strip()[:500] or None,
    }


@app.post("/api/label")
async def save_label(request: Request, _user: str = Depends(auth)):
    payload = await request.json()
    annotator = (payload.get("annotator") or "").strip() or AUTH_USER
    image_id = int(payload.get("image_id") or 0)
    dwell = max(0, min(int(payload.get("dwell_ms") or 0), 3_600_000))
    skipped = bool(payload.get("skipped"))
    clean = validate(payload) if not skipped else {
        "has_emotion": False, "scores": {k: 0 for k in LABELS},
        "stance": "uncertain", "ambiguous": True, "notes": None,
    }
    now = time.strftime("%Y-%m-%dT%H:%M:%S")
    with db() as conn:
        exists = conn.execute("SELECT 1 FROM images WHERE id=?", (image_id,)).fetchone()
        if not exists:
            raise HTTPException(404, "no such image")
        conn.execute(
            """
            INSERT INTO labels (image_id, annotator, has_emotion, joy, sadness, anger,
                                fear, disgust, surprise, stance, ambiguous, notes,
                                dwell_ms, skipped, labeled_at, schema_version, prompt_version)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(image_id, annotator) DO UPDATE SET
              has_emotion=excluded.has_emotion, joy=excluded.joy, sadness=excluded.sadness,
              anger=excluded.anger, fear=excluded.fear, disgust=excluded.disgust,
              surprise=excluded.surprise, stance=excluded.stance,
              ambiguous=excluded.ambiguous, notes=excluded.notes,
              dwell_ms=labels.dwell_ms + excluded.dwell_ms,
              skipped=excluded.skipped, labeled_at=excluded.labeled_at,
              schema_version=excluded.schema_version, prompt_version=excluded.prompt_version
            """,
            (image_id, annotator, int(clean["has_emotion"]),
             *[clean["scores"][k] for k in LABELS],
             clean["stance"], int(clean["ambiguous"]), clean["notes"],
             dwell, int(skipped), now, SCHEMA_VERSION, PROMPT_VERSION),
        )
    return {"ok": True, "saved_at": now}


@app.post("/api/unlabel")
async def unlabel(request: Request, _user: str = Depends(auth)):
    payload = await request.json()
    annotator = (payload.get("annotator") or "").strip() or AUTH_USER
    image_id = int(payload.get("image_id") or 0)
    with db() as conn:
        conn.execute("DELETE FROM labels WHERE image_id=? AND annotator=?", (image_id, annotator))
    return {"ok": True}


@app.get("/api/export")
def export(annotator: str, _user: str = Depends(auth)):
    with db() as conn:
        rows = conn.execute(
            """
            SELECT i.sha256, i.path, i.batch, i.emoji, i.chat_title, l.*
            FROM labels l JOIN images i ON i.id = l.image_id
            WHERE l.annotator = ? ORDER BY l.image_id
            """,
            (annotator,),
        ).fetchall()
    lines = []
    for r in rows:
        lines.append(json.dumps({
            "image_id": r["image_id"],
            "sha256": r["sha256"],
            "path": str(Path(r["path"]).relative_to(ROOT)) if str(r["path"]).startswith(str(ROOT)) else r["path"],
            "batch": r["batch"],
            "annotator": r["annotator"],
            "has_emotion": bool(r["has_emotion"]),
            "scores": {k: r[k] for k in LABELS},
            "top3": [
                {"label": k, "score": r[k]}
                for k in sorted(LABELS, key=lambda x: -r[x]) if r[k] >= 25
            ][:3],
            "stance": r["stance"],
            "ambiguous": bool(r["ambiguous"]),
            "notes": r["notes"],
            "skipped": bool(r["skipped"]),
            "dwell_ms": r["dwell_ms"],
            "labeled_at": r["labeled_at"],
            "schema_version": r["schema_version"],
            "prompt_version": r["prompt_version"],
        }, ensure_ascii=False))
    body = "\n".join(lines) + ("\n" if lines else "")
    fname = f"labels-{annotator}-{time.strftime('%Y%m%d-%H%M')}.jsonl"
    return Response(
        content=body,
        media_type="application/x-ndjson",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/api/upload")
async def upload(files: list[UploadFile] = File(...), batch: str = "uploads",
                 _user: str = Depends(auth)):
    """手动补图：批量上传，sha256 + dHash 去重，疑似重复只报告不静默丢弃。"""
    dest = IMAGES / batch
    dest.mkdir(parents=True, exist_ok=True)
    added, dups, near = [], [], []
    with db() as conn:
        existing = conn.execute("SELECT id, sha256, dhash FROM images").fetchall()
        hashes = {r["sha256"]: r["id"] for r in existing}
        for f in files:
            raw = await f.read()
            if not raw:
                continue
            sha = hashlib.sha256(raw).hexdigest()
            if sha in hashes:
                dups.append(f.filename)
                continue
            dh = dhash(raw)
            for r in existing:
                if hamming(dh, r["dhash"] or "") <= 6:
                    near.append({"name": f.filename, "near_id": r["id"]})
                    break
            suffix = Path(f.filename or "x").suffix.lower() or ".webp"
            out = dest / f"{sha[:16]}{suffix}"
            out.write_bytes(raw)
            try:
                im = Image.open(io.BytesIO(raw))
                w, h = im.size
            except Exception:
                w = h = None
            conn.execute(
                """INSERT OR IGNORE INTO images
                   (sha256, dhash, path, orig_name, batch, width, height, is_video, created_at)
                   VALUES (?,?,?,?,?,?,?,?,?)""",
                (sha, dh, str(out), f.filename, batch, w, h,
                 int(suffix in {".webm", ".gif", ".mp4"}),
                 time.strftime("%Y-%m-%dT%H:%M:%S")),
            )
            hashes[sha] = True
            added.append(f.filename)
    return {"added": len(added), "duplicates": dups, "near_duplicates": near}


@app.get("/api/health")
def health():
    with db() as conn:
        n = conn.execute("SELECT COUNT(*) c FROM images").fetchone()["c"]
    return {"ok": True, "images": n}