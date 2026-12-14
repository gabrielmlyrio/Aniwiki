import json
import io
import logging
import mimetypes
import os
import re
import sqlite3
import subprocess
import sys
import threading
import time
import unicodedata
import uuid
from difflib import SequenceMatcher
from datetime import UTC, datetime
from logging.handlers import RotatingFileHandler
from pathlib import Path
from urllib.parse import parse_qs, quote_plus, unquote, urlparse

import requests
from flask import Flask, g, jsonify, render_template, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.utils import secure_filename
from PIL import Image, ImageOps

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "animes.db"
UPLOAD_DIR = BASE_DIR / "uploads"
BOT_PRESENCE_PID_PATH = BASE_DIR / "bot_presence.pid"
BOT_PRESENCE_LOG_PATH = BASE_DIR / "bot_presence.log"
APP_LOG_PATH = BASE_DIR / "webhook_animes.log"
BOT_TOGGLE_NOTIFY_CHANNEL_ID = "1401397792580173914"
PUBLICATION_EXPIRY_SECONDS = 3600
SCHEDULE_POLL_INTERVAL_SECONDS = 4
ADMIN_SESSION_KEY = "aniwiki_admin"
DEFAULT_ADMIN_USERNAME = os.environ.get("ANIWIKI_ADMIN_USER", "admin")
DEFAULT_ADMIN_PASSWORD = os.environ.get("ANIWIKI_ADMIN_PASS", "admin123")

GENRES = [
    "Action",
    "Adventure",
    "Avant Garde",
    "Award Winning",
    "Boys Love",
    "Cars",
    "Comedy",
    "Dementia",
    "Demons",
    "Drama",
    "Ecchi",
    "Fantasy",
    "Game",
    "Girls Love",
    "Gourmet",
    "Harem",
    "Historical",
    "Horror",
    "Isekai",
    "Josei",
    "Kids",
    "Magic",
    "Martial Arts",
    "Mecha",
    "Military",
    "Music",
    "Mystery",
    "Parody",
    "Police",
    "Psychological",
    "Romance",
    "Samurai",
    "School",
    "Sci-Fi",
    "Seinen",
    "Shoujo",
    "Shoujo Ai",
    "Shounen",
    "Shounen Ai",
    "Slice of Life",
    "Space",
    "Sports",
    "Super Power",
    "Supernatural",
    "Suspense",
    "Thriller",
    "Vampire",
]

AUDIO_OPTIONS = ["Original", "Dublado", "Original + Dublado"]
LANGUAGE_OPTIONS = ["Japones", "Portugues (BR)", "Ingles", "Espanhol", "Outro"]
SUBTITLE_OPTIONS = ["Portugues (BR)", "Ingles", "Espanhol", "Sem legenda"]
CLASSIFICATION_OPTIONS = ["+12", "+14", "+16", "+18", "+21"]
RATING_OPTIONS = [1, 2, 3, 4, 5, 6]
OPINION_RATING_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
STUDIO_OPTIONS = [
    "Toei Animation",
    "Madhouse",
    "Bones",
    "MAPPA",
    "ufotable",
    "Kyoto Animation",
    "A-1 Pictures",
    "Wit Studio",
    "Studio Ghibli",
    "Pierrot",
    "Sunrise",
    "Production I.G",
    "CloverWorks",
    "Shaft",
    "JCStaff",
    "TMS Entertainment",
    "Trigger",
    "David Production",
    "Lerche",
    "White Fox",
]

AUTOFILL_CACHE = {}
AUTOFILL_CACHE_VERSION = 4

ONE_PIECE_SEASON_FALLBACK = [
    {"season": "Temporada 1", "episodes": "61", "date": "20/10/1999"},
    {"season": "Temporada 2", "episodes": "16", "date": "21/03/2001"},
    {"season": "Temporada 3", "episodes": "15", "date": "26/08/2001"},
    {"season": "Temporada 4", "episodes": "38", "date": "16/12/2001"},
    {"season": "Temporada 5", "episodes": "13", "date": "03/11/2002"},
    {"season": "Temporada 6", "episodes": "52", "date": "09/02/2003"},
    {"season": "Temporada 7", "episodes": "33", "date": "20/06/2004"},
    {"season": "Temporada 8", "episodes": "35", "date": "17/04/2005"},
    {"season": "Temporada 9", "episodes": "78", "date": "21/05/2006"},
    {"season": "Temporada 12", "episodes": "14", "date": "05/07/2009"},
    {"season": "Temporada 13", "episodes": "35", "date": "18/10/2009"},
    {"season": "Temporada 14", "episodes": "60", "date": "27/06/2010"},
    {"season": "Temporada 15", "episodes": "83", "date": "02/10/2011"},
    {"season": "Temporada 16", "episodes": "50", "date": "06/01/2013"},
    {"season": "Temporada 17", "episodes": "118", "date": "19/01/2014"},
    {"season": "Temporada 18", "episodes": "36", "date": "26/06/2016"},
    {"season": "Temporada 19", "episodes": "109", "date": "09/04/2017"},
    {"season": "Temporada 20", "episodes": "208", "date": "07/07/2019"},
]

app = Flask(__name__)
app.secret_key = os.environ.get("ANIWIKI_SECRET_KEY", "aniwiki-dev-secret-key")


def configure_app_logging():
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    file_handler = RotatingFileHandler(
        APP_LOG_PATH,
        maxBytes=2_000_000,
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)
    file_handler.setLevel(logging.INFO)

    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    has_same_handler = any(
        isinstance(handler, RotatingFileHandler)
        and getattr(handler, "baseFilename", "") == str(APP_LOG_PATH)
        for handler in root_logger.handlers
    )
    if not has_same_handler:
        root_logger.addHandler(file_handler)

    app.logger.setLevel(logging.INFO)
    app.logger.info("Logging inicializado em %s", APP_LOG_PATH)


def mask_sensitive_text(text):
    if not text:
        return text
    text = re.sub(r'("bot_token"\s*:\s*")[^"]+(")', r'\1***\2', text, flags=re.IGNORECASE)
    text = re.sub(r'("webhook_url"\s*:\s*")[^"]+(")', r'\1***\2', text, flags=re.IGNORECASE)
    text = re.sub(r'(Authorization\s*:\s*)[^\s\"]+', r'\1***', text, flags=re.IGNORECASE)
    return text


def request_body_preview(max_len=2000):
    try:
        raw_body = request.get_data(cache=True, as_text=True) or ""
    except Exception:  # pylint: disable=broad-except
        raw_body = ""

    if not raw_body:
        return ""

    safe_body = mask_sensitive_text(raw_body)
    if len(safe_body) <= max_len:
        return safe_body
    return f"{safe_body[:max_len]}... [truncado {len(safe_body) - max_len} chars]"


configure_app_logging()


@app.before_request
def log_request_start():
    g.request_start_time = time.perf_counter()
    query_string = request.query_string.decode("utf-8", errors="ignore")
    body_preview = request_body_preview() if request.method in {"POST", "PUT", "PATCH", "DELETE"} else ""
    app.logger.info(
        "REQ %s %s%s ip=%s body=%s",
        request.method,
        request.path,
        f"?{query_string}" if query_string else "",
        request.remote_addr,
        body_preview or "<vazio>",
    )


@app.after_request
def log_request_end(response):
    elapsed_ms = 0
    start_time = getattr(g, "request_start_time", None)
    if start_time is not None:
        elapsed_ms = int((time.perf_counter() - start_time) * 1000)
    app.logger.info("RES %s %s status=%s duration_ms=%s", request.method, request.path, response.status_code, elapsed_ms)
    return response


@app.errorhandler(Exception)
def handle_unexpected_exception(exc):
    if isinstance(exc, HTTPException):
        return exc

    app.logger.exception("UNHANDLED %s %s", request.method, request.path)
    if request.path.startswith("/api/"):
        return jsonify({"error": "Erro interno do servidor. Veja webhook_animes.log"}), 500
    return "Erro interno do servidor. Veja webhook_animes.log", 500

IMAGE_TARGET_WIDTH = 345
IMAGE_TARGET_HEIGHT = 500

KNOWN_CRUNCHYROLL_SERIES = {
    "one piece": "https://www.crunchyroll.com/series/GRMG8ZQZR/one-piece",
}


def now_iso():
    return datetime.now(UTC).isoformat(timespec="seconds")


def parse_iso_datetime(value):
    raw = as_clean_text(value)
    if not raw:
        return None

    cleaned = raw.replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(cleaned)
    except ValueError:
        return None

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def build_publication_state(published_at):
    published_dt = parse_iso_datetime(published_at)
    if not published_dt:
        return {
            "published_age_seconds": 0,
            "published_expired": False,
        }

    age_seconds = max(0, int((datetime.now(UTC) - published_dt).total_seconds()))
    return {
        "published_age_seconds": age_seconds,
        "published_expired": age_seconds >= PUBLICATION_EXPIRY_SECONDS,
    }


def parse_client_datetime_to_utc_iso(value):
    raw = as_clean_text(value)
    if not raw:
        raise ValueError("Informe a data/hora do agendamento")

    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError as exc:
        raise ValueError("Data/hora inválida para agendamento") from exc

    if parsed.tzinfo is None:
        local_tz = datetime.now().astimezone().tzinfo
        parsed = parsed.replace(tzinfo=local_tz)

    return parsed.astimezone(UTC).isoformat(timespec="seconds")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    conn = get_db_connection()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS animes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            number INTEGER NOT NULL,
            title TEXT NOT NULL,
            image_url TEXT,
            payload_json TEXT NOT NULL,
            published_message_ids_json TEXT NOT NULL DEFAULT '[]',
            published_channel_id TEXT,
            published_mode TEXT,
            published_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scheduled_publications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            anime_id INTEGER NOT NULL,
            run_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            delivery_config_json TEXT NOT NULL,
            result_json TEXT,
            last_error TEXT,
            attempts INTEGER NOT NULL DEFAULT 0,
            executed_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY(anime_id) REFERENCES animes(id)
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS anime_viewer_ratings (
            anime_id INTEGER NOT NULL,
            nickname TEXT NOT NULL,
            hearts INTEGER NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (anime_id, nickname),
            FOREIGN KEY(anime_id) REFERENCES animes(id)
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS anime_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            anime_id INTEGER NOT NULL,
            nickname TEXT NOT NULL,
            hearts INTEGER NOT NULL,
            comment_text TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(anime_id) REFERENCES animes(id)
        )
        """
    )
    conn.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_anime_comments_anime_id
        ON anime_comments(anime_id, id DESC)
        """
    )
    conn.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_anime_viewer_ratings_anime_id
        ON anime_viewer_ratings(anime_id)
        """
    )

    existing_columns = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(animes)").fetchall()
    }
    if "published_message_ids_json" not in existing_columns:
        conn.execute("ALTER TABLE animes ADD COLUMN published_message_ids_json TEXT NOT NULL DEFAULT '[]'")
    if "published_channel_id" not in existing_columns:
        conn.execute("ALTER TABLE animes ADD COLUMN published_channel_id TEXT")
    if "published_mode" not in existing_columns:
        conn.execute("ALTER TABLE animes ADD COLUMN published_mode TEXT")
    if "published_at" not in existing_columns:
        conn.execute("ALTER TABLE animes ADD COLUMN published_at TEXT")

    conn.commit()
    conn.close()


def get_setting(key, default=""):
    conn = get_db_connection()
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    conn.close()
    return row["value"] if row else default


def set_setting(key, value):
    conn = get_db_connection()
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )
    conn.commit()
    conn.close()


def get_admin_credentials():
    username = as_clean_text(get_setting("admin_username", DEFAULT_ADMIN_USERNAME)) or DEFAULT_ADMIN_USERNAME
    password = as_clean_text(get_setting("admin_password", DEFAULT_ADMIN_PASSWORD)) or DEFAULT_ADMIN_PASSWORD
    return username, password


def is_admin_authenticated():
    return bool(session.get(ADMIN_SESSION_KEY))


def require_admin_api():
    if is_admin_authenticated():
        return None
    return jsonify({"error": "Acesso restrito ao Admin"}), 403


def normalize_hearts(value, min_value=1, max_value=10):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValueError("A nota deve ser um número de 1 a 10")
    if parsed < min_value or parsed > max_value:
        raise ValueError("A nota deve estar entre 1 e 10 corações")
    return parsed


def normalize_nickname(value):
    nick = as_clean_text(value)
    if not nick:
        raise ValueError("Informe um nick para comentar e avaliar")
    if len(nick) > 40:
        raise ValueError("Nick muito grande (máximo 40 caracteres)")
    return nick


def normalize_comment_text(value):
    text = as_clean_text(value)
    if not text:
        raise ValueError("Informe um comentário")
    if len(text) > 600:
        raise ValueError("Comentário muito grande (máximo 600 caracteres)")
    return text


def build_viewer_rating_summary(conn, anime_id):
    row = conn.execute(
        """
        SELECT COUNT(*) AS total_ratings, COALESCE(ROUND(AVG(hearts), 2), 0) AS average_hearts
        FROM anime_viewer_ratings
        WHERE anime_id = ?
        """,
        (anime_id,),
    ).fetchone()
    return {
        "total_ratings": int(row["total_ratings"] or 0),
        "average_hearts": float(row["average_hearts"] or 0),
    }


def build_comment_threads(comments_rows):
    ordered_threads = build_comment_threads(comments_rows)

    return ordered_threads


DELIVERY_DELAY_DEFAULTS = {
    "delay_image_to_text1": 5,
    "delay_text1_to_text2": 1,
    "delay_text2_to_separator": 2,
}


def normalize_delivery_delay(value, default):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = default
    return max(0, min(15, parsed))


def get_delivery_stage_delays(overrides=None):
    body = overrides or {}
    delays = {}
    for key, default in DELIVERY_DELAY_DEFAULTS.items():
        raw_value = body.get(key)
        if raw_value in (None, ""):
            raw_value = get_setting(key, str(default))
        delays[key] = normalize_delivery_delay(raw_value, default)
    return delays


def get_delivery_config(overrides=None):
    body = overrides or {}
    mode = as_clean_text(body.get("delivery_mode") or get_setting("delivery_mode", "webhook")).lower()
    if mode not in {"webhook", "bot"}:
        mode = "webhook"

    raw_enabled = body.get("bot_enabled")
    if raw_enabled is None:
        raw_enabled = get_setting("bot_enabled", "0")

    if isinstance(raw_enabled, bool):
        bot_enabled = raw_enabled
    else:
        bot_enabled = str(raw_enabled).strip().lower() in {"1", "true", "yes", "on"}

    return {
        "delivery_mode": mode,
        "webhook_url": as_clean_text(body.get("webhook_url") or get_setting("webhook_url", "")),
        "bot_token": as_clean_text(body.get("bot_token") or get_setting("bot_token", "")),
        "bot_guild_id": as_clean_text(body.get("bot_guild_id") or get_setting("bot_guild_id", "")),
        "bot_channel_id": as_clean_text(body.get("bot_channel_id") or get_setting("bot_channel_id", "")),
        "bot_enabled": bot_enabled,
        **get_delivery_stage_delays(body),
    }


def to_discord_bot_headers(bot_token):
    return {
        "Authorization": f"Bot {bot_token}",
        "User-Agent": "AnimeForge/1.0 (local development app; contact: localhost)",
    }


class DiscordBotApiError(RuntimeError):
    def __init__(self, status_code, details):
        self.status_code = int(status_code or 0)
        self.details = details if isinstance(details, dict) else {"message": str(details)}
        raw_code = self.details.get("code") if isinstance(self.details, dict) else 0
        try:
            self.discord_code = int(raw_code or 0)
        except (TypeError, ValueError):
            self.discord_code = 0

        raw_retry_after = self.details.get("retry_after") if isinstance(self.details, dict) else 0
        try:
            self.retry_after = float(raw_retry_after or 0)
        except (TypeError, ValueError):
            self.retry_after = 0.0

        super().__init__(f"Discord bot API retornou erro {self.status_code}: {self.details}")


def discord_bot_request(method, path, bot_token, json_body=None, multipart_data=None, multipart_files=None, timeout=20):
    base_url = "https://discord.com/api/v10"
    url = f"{base_url}{path}"
    headers = to_discord_bot_headers(bot_token)
    max_attempts = 3

    for attempt in range(1, max_attempts + 1):
        if json_body is not None:
            request_headers = {**headers, "Content-Type": "application/json"}
            response = requests.request(method, url, headers=request_headers, json=json_body, timeout=timeout)
        elif multipart_data is not None or multipart_files is not None:
            response = requests.request(
                method,
                url,
                headers=headers,
                data=multipart_data,
                files=multipart_files,
                timeout=timeout,
            )
        else:
            response = requests.request(method, url, headers=headers, timeout=timeout)

        if response.status_code < 400:
            if response.text.strip():
                try:
                    return response.json()
                except ValueError:
                    return {}
            return {}

        try:
            details = response.json()
        except ValueError:
            details = {"message": response.text}

        error = DiscordBotApiError(response.status_code, details)
        if error.status_code == 429 and error.discord_code != 30046 and attempt < max_attempts:
            time.sleep(max(0.2, error.retry_after or 1.0))
            continue
        raise error

    return {}


def read_bot_presence_pid():
    if not BOT_PRESENCE_PID_PATH.exists():
        return 0
    try:
        return int(BOT_PRESENCE_PID_PATH.read_text(encoding="utf-8").strip() or "0")
    except (ValueError, OSError):
        return 0


def write_bot_presence_pid(pid):
    BOT_PRESENCE_PID_PATH.write_text(str(int(pid)), encoding="utf-8")


def clear_bot_presence_pid():
    BOT_PRESENCE_PID_PATH.unlink(missing_ok=True)


def is_windows_process_running(pid):
    if not pid:
        return False
    try:
        output = subprocess.run(
            ["tasklist", "/FI", f"PID eq {int(pid)}"],
            check=False,
            capture_output=True,
            text=True,
        )
    except OSError:
        return False
    return str(pid) in (output.stdout or "")


def tail_log_lines(path, limit=8):
    try:
        content = Path(path).read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return []
    lines = [line for line in content.splitlines() if line.strip()]
    return lines[-limit:]


def get_bot_presence_status():
    pid = read_bot_presence_pid()
    running = is_windows_process_running(pid)
    if not running and pid:
        clear_bot_presence_pid()
        pid = 0
    return {
        "running": running,
        "pid": pid,
        "recent_log": tail_log_lines(BOT_PRESENCE_LOG_PATH, 8),
    }


def start_bot_presence_process(bot_token):
    status = get_bot_presence_status()
    if status["running"]:
        return status

    if not bot_token:
        raise ValueError("Informe o token do bot")

    command = [sys.executable, str(BASE_DIR / "bot_presence_runner.py")]
    env = os.environ.copy()
    env["ANIME_FORGE_BOT_TOKEN"] = bot_token

    with BOT_PRESENCE_LOG_PATH.open("a", encoding="utf-8") as log_file:
        creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        process = subprocess.Popen(  # pylint: disable=consider-using-with
            command,
            cwd=str(BASE_DIR),
            env=env,
            stdout=log_file,
            stderr=log_file,
            creationflags=creationflags,
        )

    write_bot_presence_pid(process.pid)
    time.sleep(1.2)

    status = get_bot_presence_status()
    if not status["running"]:
        recent = " | ".join(status["recent_log"][-3:])
        raise RuntimeError(f"Falha ao iniciar presença do bot. Logs: {recent}")
    return status


def stop_bot_presence_process():
    status = get_bot_presence_status()
    pid = int(status["pid"] or 0)
    if not pid:
        return status

    subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], check=False, capture_output=True, text=True)
    time.sleep(0.7)
    clear_bot_presence_pid()
    return get_bot_presence_status()


def send_bot_toggle_confirmation(bot_token, enabled, presence_status):
    status_text = "online" if bool((presence_status or {}).get("running")) else "offline"
    action_text = "LIGADO" if enabled else "DESLIGADO"
    icon = "✅" if enabled else "⛔"
    content = (
        f"{icon} Bot {action_text} via painel AniWiki. "
        f"Presença atual: {status_text}. "
        f"Horário: {now_iso()}"
    )

    discord_bot_request(
        "POST",
        f"/channels/{BOT_TOGGLE_NOTIFY_CHANNEL_ID}/messages",
        bot_token,
        json_body={"content": content},
        timeout=20,
    )


def validate_bot_config(bot_token, channel_id):
    if not bot_token:
        raise ValueError("Informe o token do bot")
    if not channel_id:
        raise ValueError("Informe o ID do canal")

    discord_bot_request("GET", "/users/@me", bot_token)
    discord_bot_request("GET", f"/channels/{channel_id}", bot_token)


def post_text_to_discord_bot(bot_token, channel_id, content):
    payload = {"content": content}
    response = discord_bot_request(
        "POST",
        f"/channels/{channel_id}/messages",
        bot_token,
        json_body=payload,
        timeout=20,
    )
    return as_clean_text(response.get("id"))


def edit_text_message_on_discord_bot(bot_token, channel_id, message_id, content):
    if not message_id:
        return ""
    response = discord_bot_request(
        "PATCH",
        f"/channels/{channel_id}/messages/{message_id}",
        bot_token,
        json_body={"content": content},
        timeout=20,
    )
    return as_clean_text(response.get("id") or message_id)


def post_image_to_discord_bot(bot_token, channel_id, image_local_path):
    image_path = Path(as_clean_text(image_local_path))
    if not image_path.exists() or not image_path.is_file():
        return ""

    with image_path.open("rb") as image_file:
        response = discord_bot_request(
            "POST",
            f"/channels/{channel_id}/messages",
            bot_token,
            multipart_data={
                "payload_json": json.dumps({"content": ""}, ensure_ascii=False),
            },
            multipart_files={
                "files[0]": (image_path.name, image_file, "application/octet-stream"),
            },
            timeout=25,
        )
    return as_clean_text(response.get("id"))


def edit_image_message_on_discord_bot(bot_token, channel_id, message_id, image_local_path):
    if not message_id:
        return ""

    image_path = Path(as_clean_text(image_local_path))
    if not image_path.exists() or not image_path.is_file():
        return ""

    with image_path.open("rb") as image_file:
        response = discord_bot_request(
            "PATCH",
            f"/channels/{channel_id}/messages/{message_id}",
            bot_token,
            multipart_data={
                "payload_json": json.dumps(
                    {
                        "content": "",
                        "attachments": [{"id": 0, "filename": image_path.name}],
                    },
                    ensure_ascii=False,
                ),
            },
            multipart_files={
                "files[0]": (image_path.name, image_file, "application/octet-stream"),
            },
            timeout=25,
        )

    return as_clean_text(response.get("id") or message_id)


def delete_discord_bot_message(bot_token, channel_id, message_id):
    if not message_id:
        return
    try:
        discord_bot_request("DELETE", f"/channels/{channel_id}/messages/{message_id}", bot_token, timeout=20)
    except RuntimeError as exc:
        text = str(exc)
        if "10008" in text:
            return
        raise


def clear_discord_bot_channel(bot_token, channel_id):
    validate_bot_config(bot_token, channel_id)

    deleted_count = 0
    failed = []
    before_id = ""

    while True:
        path = f"/channels/{channel_id}/messages?limit=100"
        if before_id:
            path = f"{path}&before={before_id}"

        batch = discord_bot_request("GET", path, bot_token, timeout=25)
        if not isinstance(batch, list) or not batch:
            break

        for item in batch:
            message_id = as_clean_text((item or {}).get("id"))
            if not message_id:
                continue
            try:
                delete_discord_bot_message(bot_token, channel_id, message_id)
                deleted_count += 1
            except Exception as exc:  # pylint: disable=broad-except
                failed.append({"id": message_id, "error": str(exc)})

        before_id = as_clean_text((batch[-1] or {}).get("id"))
        if len(batch) < 100 or not before_id:
            break

    return {"deleted": deleted_count, "failed": failed}


DISCORD_CHANNEL_TEXT = 0
DISCORD_CHANNEL_VOICE = 2
DISCORD_CHANNEL_CATEGORY = 4
DISCORD_CHANNEL_ANNOUNCEMENT = 5
DISCORD_CHANNEL_STAGE = 13
DISCORD_CHANNEL_FORUM = 15
DISCORD_CHANNEL_MEDIA = 16
CLONABLE_CHANNEL_TYPES = {
    DISCORD_CHANNEL_TEXT,
    DISCORD_CHANNEL_VOICE,
    DISCORD_CHANNEL_CATEGORY,
    DISCORD_CHANNEL_ANNOUNCEMENT,
    DISCORD_CHANNEL_STAGE,
    DISCORD_CHANNEL_FORUM,
    DISCORD_CHANNEL_MEDIA,
}


def normalize_discord_snowflake(value, label):
    text = as_clean_text(value)
    if not text.isdigit():
        raise ValueError(f"Informe um {label} numérico válido")
    return text


def list_visible_guild_names(bot_token):
    try:
        guilds = discord_bot_request("GET", "/users/@me/guilds?limit=200", bot_token, timeout=20)
    except Exception:  # pylint: disable=broad-except
        return []
    if not isinstance(guilds, list):
        return []
    names = []
    for item in guilds:
        if not isinstance(item, dict):
            continue
        name = as_clean_text(item.get("name")) or as_clean_text(item.get("id"))
        if name:
            names.append(name)
    return names


def fetch_discord_guild(bot_token, guild_id):
    try:
        guild = discord_bot_request("GET", f"/guilds/{guild_id}", bot_token)
    except DiscordBotApiError as exc:
        if exc.discord_code == 10004:
            visible = list_visible_guild_names(bot_token)
            visible_text = ", ".join(visible) if visible else "nenhum servidor"
            raise ValueError(
                f"O bot AniWiki não está no servidor {guild_id}. "
                f"Agora ele só entra em: {visible_text}. "
                "No servidor novo, o membro tem que se chamar AniWiki. "
                "Se ele já estiver lá, copie o ID pelo botão direito no ícone do servidor, não no canal."
            ) from exc
        raise ValueError(f"Não consegui acessar o servidor {guild_id}. {exc.details}") from exc
    if not isinstance(guild, dict) or not guild.get("id"):
        raise ValueError(f"Servidor {guild_id} não encontrado")
    return guild


def build_bot_invite_url(bot_token):
    application = discord_bot_request("GET", "/oauth2/applications/@me", bot_token)
    client_id = as_clean_text((application or {}).get("id"))
    if not client_id:
        raise ValueError("Não consegui identificar o bot para gerar o convite")
    # Ver canais (1024) + gerenciar canais (16).
    return f"https://discord.com/oauth2/authorize?client_id={client_id}&scope=bot&permissions=1040"


def fetch_guild_channels(bot_token, guild_id):
    channels = discord_bot_request("GET", f"/guilds/{guild_id}/channels", bot_token, timeout=25)
    if not isinstance(channels, list):
        raise ValueError("A lista de canais do servidor veio vazia ou inválida")
    return channels


def channel_sort_key(channel):
    try:
        position = int(channel.get("position") or 0)
    except (TypeError, ValueError):
        position = 0
    return (position, as_clean_text(channel.get("id")))


def channel_clone_key(name, channel_type, parent_name):
    return (
        as_clean_text(parent_name).casefold(),
        int(channel_type),
        as_clean_text(name).casefold(),
    )


def build_channel_create_payload(channel, parent_id="", include_position=True):
    try:
        channel_type = int(channel.get("type"))
    except (TypeError, ValueError):
        channel_type = DISCORD_CHANNEL_TEXT

    payload = {
        "name": as_clean_text(channel.get("name"))[:100],
        "type": channel_type,
    }
    if parent_id and channel_type != DISCORD_CHANNEL_CATEGORY:
        payload["parent_id"] = parent_id

    topic = as_clean_text(channel.get("topic"))
    if topic and channel_type in {DISCORD_CHANNEL_TEXT, DISCORD_CHANNEL_ANNOUNCEMENT, DISCORD_CHANNEL_FORUM}:
        payload["topic"] = topic[:1024]

    if channel.get("nsfw") and channel_type in {
        DISCORD_CHANNEL_TEXT,
        DISCORD_CHANNEL_ANNOUNCEMENT,
        DISCORD_CHANNEL_FORUM,
        DISCORD_CHANNEL_MEDIA,
    }:
        payload["nsfw"] = True

    if channel_type in {DISCORD_CHANNEL_TEXT, DISCORD_CHANNEL_ANNOUNCEMENT, DISCORD_CHANNEL_FORUM, DISCORD_CHANNEL_MEDIA}:
        try:
            payload["rate_limit_per_user"] = max(0, int(channel.get("rate_limit_per_user") or 0))
        except (TypeError, ValueError):
            payload["rate_limit_per_user"] = 0

    if channel_type in {DISCORD_CHANNEL_VOICE, DISCORD_CHANNEL_STAGE}:
        try:
            bitrate = int(channel.get("bitrate") or 0)
        except (TypeError, ValueError):
            bitrate = 0
        if bitrate > 0:
            payload["bitrate"] = bitrate
        try:
            payload["user_limit"] = max(0, int(channel.get("user_limit") or 0))
        except (TypeError, ValueError):
            payload["user_limit"] = 0

    if include_position:
        try:
            payload["position"] = int(channel.get("position") or 0)
        except (TypeError, ValueError):
            pass

    return payload


def create_cloned_channel(bot_token, guild_id, channel, parent_id=""):
    payload = build_channel_create_payload(channel, parent_id, include_position=True)
    try:
        created = discord_bot_request(
            "POST",
            f"/guilds/{guild_id}/channels",
            bot_token,
            json_body=payload,
            timeout=25,
        )
    except DiscordBotApiError:
        payload = build_channel_create_payload(channel, parent_id, include_position=False)
        created = discord_bot_request(
            "POST",
            f"/guilds/{guild_id}/channels",
            bot_token,
            json_body=payload,
            timeout=25,
        )
    if not isinstance(created, dict) or not created.get("id"):
        raise ValueError("O Discord não devolveu o canal criado")
    return created


def clone_guild_channels(bot_token, source_guild_id, target_guild_id):
    source_guild_id = normalize_discord_snowflake(source_guild_id, "ID do servidor de origem")
    target_guild_id = normalize_discord_snowflake(target_guild_id, "ID do servidor de destino")
    if source_guild_id == target_guild_id:
        raise ValueError("O servidor de origem e o de destino precisam ser diferentes")

    source_guild = fetch_discord_guild(bot_token, source_guild_id)
    target_guild = fetch_discord_guild(bot_token, target_guild_id)
    source_channels = fetch_guild_channels(bot_token, source_guild_id)
    target_channels = fetch_guild_channels(bot_token, target_guild_id)

    source_by_id = {as_clean_text(item.get("id")): item for item in source_channels if isinstance(item, dict)}
    target_by_id = {as_clean_text(item.get("id")): item for item in target_channels if isinstance(item, dict)}

    def parent_name_for(channel, directory):
        parent_id = as_clean_text((channel or {}).get("parent_id"))
        if not parent_id:
            return ""
        parent = directory.get(parent_id) or {}
        return as_clean_text(parent.get("name"))

    existing_keys = set()
    for item in target_channels:
        if not isinstance(item, dict):
            continue
        try:
            channel_type = int(item.get("type"))
        except (TypeError, ValueError):
            continue
        if channel_type not in CLONABLE_CHANNEL_TYPES:
            continue
        existing_keys.add(channel_clone_key(item.get("name"), channel_type, parent_name_for(item, target_by_id)))

    categories = []
    children = []
    for item in source_channels:
        if not isinstance(item, dict):
            continue
        name = as_clean_text(item.get("name"))
        if not name:
            continue
        try:
            channel_type = int(item.get("type"))
        except (TypeError, ValueError):
            continue
        if channel_type not in CLONABLE_CHANNEL_TYPES:
            continue
        if channel_type == DISCORD_CHANNEL_CATEGORY:
            categories.append(item)
        else:
            children.append(item)

    categories.sort(key=channel_sort_key)
    children.sort(key=channel_sort_key)

    created = []
    skipped = []
    failed = []
    category_id_map = {}

    def remember_result(bucket, name, channel_type, parent_name):
        bucket.append({"name": name, "type": channel_type, "parent": parent_name})

    for category in categories:
        name = as_clean_text(category.get("name"))
        key = channel_clone_key(name, DISCORD_CHANNEL_CATEGORY, "")
        if key in existing_keys:
            matched = next(
                (
                    item for item in target_channels
                    if isinstance(item, dict)
                    and int(item.get("type") or -1) == DISCORD_CHANNEL_CATEGORY
                    and as_clean_text(item.get("name")).casefold() == name.casefold()
                ),
                None,
            )
            if matched:
                category_id_map[as_clean_text(category.get("id"))] = as_clean_text(matched.get("id"))
            remember_result(skipped, name, DISCORD_CHANNEL_CATEGORY, "")
            continue
        try:
            created_category = create_cloned_channel(bot_token, target_guild_id, category)
        except Exception as exc:  # pylint: disable=broad-except
            failed.append({"name": name, "type": DISCORD_CHANNEL_CATEGORY, "error": str(exc)})
            continue
        new_id = as_clean_text(created_category.get("id"))
        category_id_map[as_clean_text(category.get("id"))] = new_id
        target_channels.append(created_category)
        target_by_id[new_id] = created_category
        existing_keys.add(key)
        remember_result(created, name, DISCORD_CHANNEL_CATEGORY, "")
        time.sleep(0.45)

    for channel in children:
        name = as_clean_text(channel.get("name"))
        try:
            channel_type = int(channel.get("type"))
        except (TypeError, ValueError):
            channel_type = DISCORD_CHANNEL_TEXT
        old_parent_id = as_clean_text(channel.get("parent_id"))
        parent_name = as_clean_text((source_by_id.get(old_parent_id) or {}).get("name"))
        new_parent_id = category_id_map.get(old_parent_id, "")
        if old_parent_id and not new_parent_id:
            failed.append({
                "name": name,
                "type": channel_type,
                "error": f"A categoria '{parent_name or old_parent_id}' não foi criada no servidor novo",
            })
            continue
        key = channel_clone_key(name, channel_type, parent_name)
        if key in existing_keys:
            remember_result(skipped, name, channel_type, parent_name)
            continue
        try:
            created_channel = create_cloned_channel(bot_token, target_guild_id, channel, new_parent_id)
        except Exception as exc:  # pylint: disable=broad-except
            failed.append({"name": name, "type": channel_type, "parent": parent_name, "error": str(exc)})
            continue
        new_id = as_clean_text(created_channel.get("id"))
        target_channels.append(created_channel)
        target_by_id[new_id] = created_channel
        existing_keys.add(key)
        remember_result(created, name, channel_type, parent_name)
        time.sleep(0.45)

    return {
        "source_guild_id": source_guild_id,
        "source_guild_name": as_clean_text(source_guild.get("name")),
        "target_guild_id": target_guild_id,
        "target_guild_name": as_clean_text(target_guild.get("name")),
        "created_count": len(created),
        "skipped_count": len(skipped),
        "failed_count": len(failed),
        "created": created,
        "skipped": skipped,
        "failed": failed[:30],
    }


def clear_system_database_data():
    conn = get_db_connection()
    try:
        conn.execute("DELETE FROM scheduled_publications")
        conn.execute("DELETE FROM animes")
        conn.execute("DELETE FROM sqlite_sequence WHERE name IN ('animes', 'scheduled_publications')")
        conn.commit()

        animes_count = conn.execute("SELECT COUNT(*) AS count FROM animes").fetchone()["count"]
        schedules_count = conn.execute("SELECT COUNT(*) AS count FROM scheduled_publications").fetchone()["count"]
    finally:
        conn.close()

    return {
        "animes_count": int(animes_count or 0),
        "scheduled_count": int(schedules_count or 0),
    }


def build_delivery_text_groups(payload):
    main_content = build_markdown_main(payload)
    extra_content = build_markdown_extra(payload)

    main_text_chunks = split_content_for_discord(main_content, 1900)
    synopsis_chunks = split_synopsis_for_discord(extra_content.get("synopsis"), 1900)
    links_text = build_links_message(extra_content.get("links") or [])
    links_chunks = split_content_for_discord(links_text, 1900) if links_text else []

    return {
        "main_text_chunks": main_text_chunks,
        "secondary_text_chunks": [*synopsis_chunks, *links_chunks],
        "links_chunks": links_chunks,
    }


def compose_bot_text_chunks(payload):
    text_groups = build_delivery_text_groups(payload)
    text_chunks = []
    text_chunks.extend(text_groups["main_text_chunks"])
    text_chunks.extend(text_groups["secondary_text_chunks"])
    text_chunks.append("▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂")
    return text_chunks


def sleep_for_delivery_stage(stage_delays, key):
    delay_seconds = normalize_delivery_delay(stage_delays.get(key), DELIVERY_DELAY_DEFAULTS[key])
    if delay_seconds > 0:
        time.sleep(delay_seconds)


def send_payload_to_discord_bot(bot_token, channel_id, payload, stage_delays=None):
    message_items = []
    text_groups = build_delivery_text_groups(payload)
    main_text_chunks = text_groups["main_text_chunks"]
    secondary_text_chunks = text_groups["secondary_text_chunks"]
    links_chunks = text_groups["links_chunks"]
    stage_delays = stage_delays or DELIVERY_DELAY_DEFAULTS

    image_local_path = as_clean_text(payload.get("image_local_path"))
    interstitial_image_path = (
        as_clean_text(payload.get("links_separator_image_local_path"))
        or as_clean_text(get_setting("links_separator_image_local_path", ""))
    )
    if not interstitial_image_path:
        default_logo_path = UPLOAD_DIR / "logo_links.png"
        if default_logo_path.exists() and default_logo_path.is_file():
            interstitial_image_path = str(default_logo_path)
    interstitial_image_path = resolve_local_image_path(interstitial_image_path)

    if image_local_path:
        first_image_id = post_image_to_discord_bot(bot_token, channel_id, image_local_path)
        if first_image_id:
            message_items.append({"id": first_image_id, "kind": "image"})
        if main_text_chunks or secondary_text_chunks:
            sleep_for_delivery_stage(stage_delays, "delay_image_to_text1")

    for chunk in main_text_chunks:
        message_id = post_text_to_discord_bot(bot_token, channel_id, chunk)
        if message_id:
            message_items.append({"id": message_id, "kind": "text"})

    if secondary_text_chunks:
        if main_text_chunks:
            sleep_for_delivery_stage(stage_delays, "delay_text1_to_text2")
        for chunk in secondary_text_chunks:
            message_id = post_text_to_discord_bot(bot_token, channel_id, chunk)
            if message_id:
                message_items.append({"id": message_id, "kind": "text"})

    if links_chunks and interstitial_image_path:
        separator_image_id = post_image_to_discord_bot(bot_token, channel_id, interstitial_image_path)
        if separator_image_id:
            message_items.append({"id": separator_image_id, "kind": "image"})

    if message_items:
        sleep_for_delivery_stage(stage_delays, "delay_text2_to_separator")

    separator_id = post_text_to_discord_bot(
        bot_token,
        channel_id,
        "▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂",
    )
    if separator_id:
        message_items.append({"id": separator_id, "kind": "text"})

    return message_items


def read_published_ids(row):
    raw = as_clean_text(row["published_message_ids_json"]) if "published_message_ids_json" in row.keys() else "[]"
    try:
        parsed = json.loads(raw) if raw else []
    except ValueError:
        parsed = []
    ids = []
    for item in parsed:
        if isinstance(item, dict):
            value = as_clean_text(item.get("id"))
            if value:
                ids.append(value)
        else:
            value = as_clean_text(item)
            if value:
                ids.append(value)
    return ids


def read_published_items(row):
    raw = as_clean_text(row["published_message_ids_json"]) if "published_message_ids_json" in row.keys() else "[]"
    try:
        parsed = json.loads(raw) if raw else []
    except ValueError:
        parsed = []

    items = []
    for item in parsed:
        if isinstance(item, dict):
            message_id = as_clean_text(item.get("id"))
            kind = as_clean_text(item.get("kind") or "text")
            if message_id:
                items.append({"id": message_id, "kind": kind})
        else:
            message_id = as_clean_text(item)
            if message_id:
                items.append({"id": message_id, "kind": "text"})
    return items


def save_publication_info(anime_id, mode, channel_id, message_items):
    cleaned_items = []
    for item in message_items or []:
        if isinstance(item, dict):
            message_id = as_clean_text(item.get("id"))
            kind = as_clean_text(item.get("kind") or "text")
            if message_id:
                cleaned_items.append({"id": message_id, "kind": kind})
        else:
            message_id = as_clean_text(item)
            if message_id:
                cleaned_items.append({"id": message_id, "kind": "text"})

    conn = get_db_connection()
    conn.execute(
        """
        UPDATE animes
        SET published_message_ids_json = ?, published_channel_id = ?, published_mode = ?, published_at = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            json.dumps(cleaned_items, ensure_ascii=False),
            as_clean_text(channel_id),
            as_clean_text(mode),
            now_iso(),
            now_iso(),
            anime_id,
        ),
    )
    conn.commit()
    conn.close()


def build_discord_message_link(guild_id, channel_id, message_id):
    guild = as_clean_text(guild_id)
    channel = as_clean_text(channel_id)
    message = as_clean_text(message_id)
    if not guild or not channel or not message:
        return ""
    return f"https://discord.com/channels/{guild}/{channel}/{message}"


def find_duplicate_publication(conn, title, channel_id, exclude_anime_id=0):
    target_key = simplify_text(title)
    if not target_key or not channel_id:
        return None

    rows = conn.execute(
        """
        SELECT id, title, payload_json, published_message_ids_json, published_channel_id, published_mode
        FROM animes
        WHERE published_mode = 'bot' AND published_channel_id = ? AND id != ?
        """,
        (channel_id, int(exclude_anime_id or 0)),
    ).fetchall()

    for item in rows:
        stored_title = as_clean_text(item["title"])
        try:
            payload = json.loads(item["payload_json"] or "{}")
        except ValueError:
            payload = {}
        payload_title = as_clean_text(payload.get("title"))
        comparable = payload_title or stored_title
        if simplify_text(comparable) != target_key:
            continue

        first_message_id = ""
        for message_item in read_published_items(item):
            if as_clean_text(message_item.get("id")):
                first_message_id = as_clean_text(message_item.get("id"))
                break

        return {
            "id": int(item["id"]),
            "title": comparable,
            "channel_id": as_clean_text(item["published_channel_id"]),
            "message_id": first_message_id,
        }

    return None


def clear_publication_info(anime_id):
    conn = get_db_connection()
    conn.execute(
        """
        UPDATE animes
        SET published_message_ids_json = '[]', published_channel_id = NULL, published_mode = NULL, published_at = NULL, updated_at = ?
        WHERE id = ?
        """,
        (now_iso(), anime_id),
    )
    conn.commit()
    conn.close()


def send_anime_row(row, config):
    payload = row_to_response(row)
    mode = config.get("delivery_mode")

    if mode == "bot":
        if not bool(config.get("bot_enabled")):
            raise ValueError("Bot desligado. Ligue o bot para enviar mensagens.")
        bot_token = config.get("bot_token")
        channel_id = config.get("bot_channel_id")
        guild_id = as_clean_text(config.get("bot_guild_id"))
        validate_bot_config(bot_token, channel_id)

        conn = get_db_connection()
        duplicate = find_duplicate_publication(
            conn,
            as_clean_text(payload.get("title")),
            channel_id,
            exclude_anime_id=int(row["id"]),
        )
        conn.close()
        if duplicate:
            original_link = build_discord_message_link(guild_id, duplicate.get("channel_id"), duplicate.get("message_id"))
            if original_link:
                raise ValueError(f"Publicação já realizada, por favor {duplicate.get('title')}. Original: {original_link}")
            raise ValueError(f"Publicação já realizada, por favor {duplicate.get('title')}")

        existing_mode = as_clean_text(row["published_mode"]) if "published_mode" in row.keys() else ""
        existing_channel = as_clean_text(row["published_channel_id"]) if "published_channel_id" in row.keys() else ""
        existing_items = read_published_items(row)

        if existing_mode == "bot" and existing_items:
            target_channel = existing_channel or channel_id
            desired_groups = build_delivery_text_groups(payload)
            desired_text_chunks = compose_bot_text_chunks(payload)
            desired_links_chunks = desired_groups.get("links_chunks") or []

            existing_text_items = [item for item in existing_items if item.get("kind") == "text" and item.get("id")]
            existing_image_items = [item for item in existing_items if item.get("kind") == "image" and item.get("id")]
            updated_text_items = []
            updated_image_items = []
            obsolete_text_ids = []
            obsolete_image_ids = []

            min_count = min(len(existing_text_items), len(desired_text_chunks))
            for idx in range(min_count):
                existing_message_id = existing_text_items[idx]["id"]
                try:
                    edited_id = edit_text_message_on_discord_bot(
                        bot_token,
                        target_channel,
                        existing_message_id,
                        desired_text_chunks[idx],
                    )
                except DiscordBotApiError as exc:
                    if exc.status_code == 429 and exc.discord_code == 30046:
                        edited_id = post_text_to_discord_bot(bot_token, target_channel, desired_text_chunks[idx])
                        obsolete_text_ids.append(existing_message_id)
                    else:
                        raise
                updated_text_items.append({"id": edited_id, "kind": "text"})

            for idx in range(min_count, len(desired_text_chunks)):
                created_id = post_text_to_discord_bot(bot_token, target_channel, desired_text_chunks[idx])
                if created_id:
                    updated_text_items.append({"id": created_id, "kind": "text"})

            for idx in range(min_count, len(existing_text_items)):
                obsolete_text_ids.append(existing_text_items[idx]["id"])

            for message_id in obsolete_text_ids:
                delete_discord_bot_message(bot_token, target_channel, message_id)

            image_local_path = as_clean_text(payload.get("image_local_path"))
            interstitial_image_path = (
                as_clean_text(payload.get("links_separator_image_local_path"))
                or as_clean_text(get_setting("links_separator_image_local_path", ""))
            )
            if not interstitial_image_path:
                default_logo_path = UPLOAD_DIR / "logo_links.png"
                if default_logo_path.exists() and default_logo_path.is_file():
                    interstitial_image_path = str(default_logo_path)
            interstitial_image_path = resolve_local_image_path(interstitial_image_path)

            desired_image_paths = []
            if image_local_path:
                desired_image_paths.append(image_local_path)
            if desired_links_chunks and interstitial_image_path:
                desired_image_paths.append(interstitial_image_path)

            min_images = min(len(existing_image_items), len(desired_image_paths))
            for idx in range(min_images):
                existing_image_id = existing_image_items[idx]["id"]
                try:
                    edited_image_id = edit_image_message_on_discord_bot(
                        bot_token,
                        target_channel,
                        existing_image_id,
                        desired_image_paths[idx],
                    )
                except DiscordBotApiError as exc:
                    if exc.status_code == 429 and exc.discord_code == 30046:
                        edited_image_id = post_image_to_discord_bot(bot_token, target_channel, desired_image_paths[idx])
                        obsolete_image_ids.append(existing_image_id)
                    else:
                        raise

                if edited_image_id:
                    updated_image_items.append({"id": edited_image_id, "kind": "image"})

            for idx in range(min_images, len(desired_image_paths)):
                created_image_id = post_image_to_discord_bot(bot_token, target_channel, desired_image_paths[idx])
                if created_image_id:
                    updated_image_items.append({"id": created_image_id, "kind": "image"})

            for idx in range(min_images, len(existing_image_items)):
                obsolete_image_ids.append(existing_image_items[idx]["id"])

            for message_id in obsolete_image_ids:
                delete_discord_bot_message(bot_token, target_channel, message_id)

            final_items = [*updated_image_items, *updated_text_items]
            save_publication_info(int(row["id"]), "bot", target_channel, final_items)
            return {
                "mode": "bot",
                "message_ids": [item["id"] for item in final_items],
                "channel_id": target_channel,
                "updated": True,
            }

        message_items = send_payload_to_discord_bot(bot_token, channel_id, payload, config)
        save_publication_info(int(row["id"]), "bot", channel_id, message_items)
        return {
            "mode": "bot",
            "message_ids": [item["id"] for item in message_items],
            "channel_id": channel_id,
            "updated": False,
        }

    webhook_url = config.get("webhook_url")
    if not webhook_url:
        raise ValueError("Informe a URL do webhook")
    send_payload_to_discord(webhook_url, payload, config)
    save_publication_info(int(row["id"]), "webhook", "", [])
    return {"mode": "webhook", "message_ids": [], "channel_id": ""}


def fetch_discord_identity_names(bot_token, guild_id, channel_id):
    guild_name = ""
    channel_name = ""

    try:
        if guild_id:
            guild = discord_bot_request("GET", f"/guilds/{guild_id}", bot_token)
            guild_name = as_clean_text(guild.get("name"))
    except Exception:  # pylint: disable=broad-except
        guild_name = ""

    try:
        if channel_id:
            channel = discord_bot_request("GET", f"/channels/{channel_id}", bot_token)
            channel_name = as_clean_text(channel.get("name"))
    except Exception:  # pylint: disable=broad-except
        channel_name = ""

    return guild_name, channel_name


def build_discord_guild_icon_url(guild_id, icon_hash):
    guild = as_clean_text(guild_id)
    icon = as_clean_text(icon_hash)
    if not guild or not icon:
        return ""
    extension = "gif" if icon.startswith("a_") else "png"
    return f"https://cdn.discordapp.com/icons/{guild}/{icon}.{extension}?size=128"


def delete_anime_publication(row, config):
    published_mode = as_clean_text(row["published_mode"])
    published_channel_id = as_clean_text(row["published_channel_id"])
    published_ids = read_published_ids(row)

    if not published_mode:
        return {"deleted": 0}

    if published_mode != "bot":
        raise ValueError("Exclusao de publicacao automatica disponivel apenas para modo bot")

    bot_token = as_clean_text(config.get("bot_token"))
    channel_id = published_channel_id or as_clean_text(config.get("bot_channel_id"))
    validate_bot_config(bot_token, channel_id)

    deleted_count = 0
    for message_id in published_ids:
        delete_discord_bot_message(bot_token, channel_id, message_id)
        deleted_count += 1

    clear_publication_info(int(row["id"]))
    return {"deleted": deleted_count}


def rating_badge(value):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = 0

    if parsed == 6:
        return "⭐⭐⭐⭐⭐🏆"
    if parsed < 1:
        return ""
    if parsed > 5:
        parsed = 5
    return "⭐" * parsed


def mal_rating_badge(value):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = 0

    parsed = max(1, min(11, parsed))
    if parsed == 11:
        return "❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️💛"
    return "❤️" * parsed


def audio_markdown_badges(audio_value, language_value):
    audio_normalized = normalize_search_text(audio_value)
    language_label = as_clean_text(language_value) or "Japonês"

    if audio_normalized == "dublado":
        return "[✅](Pt-Br)"
    if audio_normalized == "original dublado":
        return f"[✅]({language_label}) [✅](Pt-Br)"
    return f"[✅]({language_label})"


def subtitle_markdown_badges(subtitle_value):
    subtitle_label = as_clean_text(subtitle_value)
    if not subtitle_label:
        return ""
    if normalize_search_text(subtitle_label) == "sem legenda":
        return ""
    return f"[✅]({subtitle_label})"


def normalize_link(url):
    value = (url or "").strip()
    if not value:
        return ""
    if value.startswith("http://") or value.startswith("https://"):
        return value
    return f"https://{value}"


def parse_iso_to_ddmmyyyy(iso_value):
    if not iso_value:
        return ""

    cleaned = iso_value.replace("Z", "+00:00")
    try:
        date_obj = datetime.fromisoformat(cleaned)
        return date_obj.strftime("%d/%m/%Y")
    except ValueError:
        return ""


def normalize_rating(value):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = 0
    return max(1, min(6, parsed))


def normalize_opinion_rating(value):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = 0
    return max(1, min(11, parsed))


def as_clean_text(value):
    return (value or "").strip()


def _clone_json_compatible(value):
    return json.loads(json.dumps(value))


def get_cached_autofill_payload(cache_key):
    entry = AUTOFILL_CACHE.get(cache_key)
    if not isinstance(entry, dict):
        return None

    # New format: {"version": <int>, "payload": {...}}
    if "payload" in entry:
        if entry.get("version") != AUTOFILL_CACHE_VERSION:
            return None
        payload = entry.get("payload")
        return _clone_json_compatible(payload) if isinstance(payload, dict) else None

    # Old cache format stored payload directly; invalidate to force refresh.
    return None


def set_cached_autofill_payload(cache_key, payload):
    AUTOFILL_CACHE[cache_key] = {
        "version": AUTOFILL_CACHE_VERSION,
        "payload": _clone_json_compatible(payload),
    }


def sort_release_rows_by_date(rows):
    def type_rank(label):
        normalized = normalize_search_text(label)
        if normalized.startswith("temporada"):
            return 0
        if normalized.startswith("filme"):
            return 1
        if normalized.startswith("ova"):
            return 2
        return 3

    def sort_key(item):
        season_label = as_clean_text((item or {}).get("season"))
        raw_date = as_clean_text((item or {}).get("date"))
        try:
            parsed_date = datetime.strptime(raw_date, "%d/%m/%Y")
        except ValueError:
            parsed_date = datetime.max
        return (type_rank(season_label), parsed_date)

    return sorted(rows or [], key=sort_key)


def clean_string_list(values):
    if not isinstance(values, list):
        return []
    return [as_clean_text(item) for item in values if isinstance(item, str) and as_clean_text(item)]


def clean_release_dates(values):
    if not isinstance(values, list):
        return []

    cleaned = []
    for item in values:
        if not isinstance(item, dict):
            continue
        season = as_clean_text(item.get("season"))
        episodes_raw = as_clean_text(item.get("episodes"))
        episodes = "N" if episodes_raw.upper() == "N" else normalize_bounded_int_text(episodes_raw, 1, 10000)
        release_date = as_clean_text(item.get("date"))
        if season and episodes and release_date:
            cleaned.append({"season": season, "episodes": episodes, "date": release_date})
    return sort_release_rows_by_date(cleaned)


def compute_release_totals(release_dates):
    total_seasons = 0
    total_episodes = 0
    for item in (release_dates or []):
        season_label = normalize_search_text((item or {}).get("season") or "")
        if season_label.startswith("temporada"):
            total_seasons += 1
        episodes_text = as_clean_text(item.get("episodes"))
        if episodes_text.upper() == "N":
            continue
        try:
            total_episodes += int(episodes_text or 0)
        except ValueError:
            continue
    return str(total_seasons) if total_seasons > 0 else "", str(total_episodes) if total_episodes > 0 else ""


def normalize_google_approval(value):
    digits = "".join(ch for ch in as_clean_text(value) if ch.isdigit())
    if not digits:
        return ""
    parsed = max(1, min(100, int(digits)))
    return f"{parsed}%"


def normalize_bounded_int_text(value, minimum, maximum):
    digits = "".join(ch for ch in as_clean_text(value) if ch.isdigit())
    if not digits:
        return ""
    parsed = max(minimum, min(maximum, int(digits)))
    return str(parsed)


def sanitize_synopsis_text(value):
    text = as_clean_text(value)
    if not text:
        return ""

    # Normalize line endings so paragraph handling is deterministic.
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # Remove hidden/control characters that may break Discord rendering.
    text = re.sub(r"[\x00-\x08\x0B-\x1F\x7F]", "", text)
    text = re.sub(r"[\u200B-\u200F\u2060\uFEFF]", "", text)
    text = re.sub(r"[\u00A0\u2000-\u200A\u202F\u205F\u3000]", " ", text)

    # Remove requested forbidden characters/tokens.
    text = re.sub(r"[\(\)\[\]\{\}=]", "", text)
    text = re.sub(r"-{2,}", " ", text)

    # Prevent accidental closure of fenced code blocks in Discord.
    text = text.replace("```", "'''").replace("`", "'")

    # Keep at most two paragraphs.
    paragraphs = [
        re.sub(r"\s+", " ", paragraph).strip()
        for paragraph in re.split(r"\n\s*\n+", text)
        if paragraph and paragraph.strip()
    ]

    if not paragraphs:
        return ""

    return "\n\n".join(paragraphs[:2])


def validate_release_date_format(value):
    if not re.fullmatch(r"\d{2}/\d{2}/\d{4}", value):
        return False
    try:
        datetime.strptime(value, "%d/%m/%Y")
        return True
    except ValueError:
        return False


def user_label_for_field(field_name):
    labels = {
        "number": "Número",
        "title": "Título",
        "genre": "Gênero",
        "google_approval": "Aprovação Google",
        "studio": "Studio",
        "writer": "Escrito por",
        "audio": "Áudio",
        "language": "Língua",
        "subtitle": "Legenda",
        "classification": "Classificação",
        "seasons": "Número de temporadas",
        "episodes": "Número de episódios",
        "synopsis": "Sinopse",
        "image_local_path": "Imagem Banner",
        "release_dates": "Datas de lançamento",
        "links": "Links",
        "updates": "Atualizações",
        "history_rating": "História",
        "animation_rating": "Animação",
        "soundtrack_rating": "Trilha Sonora",
        "opinion_rating": "AniWiki Rank",
    }
    return labels.get(field_name, field_name)


def build_markdown_main(payload):
    links = [normalize_link(link) for link in clean_string_list(payload.get("links") or [])]
    updates = clean_string_list(payload.get("updates") or [])
    release_dates = clean_release_dates(payload.get("release_dates") or [])

    number = payload.get("number") or 0
    title = as_clean_text(payload.get("title"))
    try:
        number_text = f"{int(number):02d}"
    except (TypeError, ValueError):
        number_text = as_clean_text(number) or "00"

    history_rating = rating_badge(payload.get("history_rating", 1))
    animation_rating = rating_badge(payload.get("animation_rating", 1))
    soundtrack_rating = rating_badge(payload.get("soundtrack_rating", 1))
    opinion_rating = mal_rating_badge(payload.get("opinion_rating", 1))
    audio_badges = audio_markdown_badges(payload.get("audio", ""), payload.get("language", ""))
    subtitle_badges = subtitle_markdown_badges(payload.get("subtitle", ""))

    has_temporada = False
    season_lines = []
    for item in release_dates:
        season_label = as_clean_text(item.get("season"))
        season_match = re.match(r"^Temporada\s+(\d+)$", season_label, flags=re.IGNORECASE)
        movie_match = re.match(r"^Filme\s+(\d+)$", season_label, flags=re.IGNORECASE)
        ova_match = re.match(r"^OVA\s+(\d+)$", season_label, flags=re.IGNORECASE)

        if season_match:
            has_temporada = True
            formatted_label = f"Temporada [ {season_match.group(1)} ]"
        elif movie_match:
            formatted_label = f"Filme [ {movie_match.group(1)} ]"
        elif ova_match:
            formatted_label = f"OVA [ {ova_match.group(1)} ]"
        else:
            formatted_label = season_label or "Temporada [ 1 ]"

        episodes_count = as_clean_text(item.get("episodes")) or "0"
        release_date = as_clean_text(item.get("date"))
        date_text = f"({release_date})" if release_date else ""

        if episodes_count.upper() == "N":
            if date_text:
                season_lines.append(f"   {formatted_label} ->  {date_text}")
            else:
                season_lines.append(f"   {formatted_label} ->")
        else:
            if date_text:
                season_lines.append(f"   {formatted_label} -> {episodes_count} Episodios {date_text}")
            else:
                season_lines.append(f"   {formatted_label} -> {episodes_count} Episodios")

    season_lines_text = "\n".join(season_lines) if season_lines else "   Temporada [ 1 ] -> 0 Episodios"
    updates_text = " | ".join(updates)

    lines = []
    lines.append(
        "\n".join(
            [
                "```md",
                f"[ {number_text} ]( {title} )",
                "```",
            ]
        )
    )
    rating_rows = [
        ("História", history_rating),
        ("Animação", animation_rating),
        ("Trilha Sonora", soundtrack_rating),
        ("AniWiki Rank", opinion_rating),
    ]
    lines.append(
        "\n".join(
            ["```md", *[f"# {(label + ':'):<14} {value}" for label, value in rating_rows], "```"]
        )
    )
    lines.append(
        "\n".join(
            [
                "```cs",
                f"# Gênero: {payload.get('genre', '')}",
                "# Temporadas e Episódios:",
                season_lines_text,
                f"# Avaliação dos Usuários da Google: ({payload.get('google_approval', '')})",
                f"# Studio: {payload.get('studio', '')}",
                f"# Escrito por: {payload.get('writer', '')}",
                f"# Audio: {audio_badges}",
                f"# Legendado: {subtitle_badges}",
                f"# Classificação: {payload.get('classification', '')}",
                "```",
            ]
        )
    )
    totals_lines = ["```diff"]
    seasons_total = as_clean_text(payload.get("seasons"))
    episodes_total = as_clean_text(payload.get("episodes"))
    if seasons_total:
        totals_lines.append(f"- Número de Temporadas: {seasons_total}")
    if has_temporada and episodes_total:
        totals_lines.append(f"- Número de Episódios: {episodes_total}")
    totals_lines.append("```")
    if len(totals_lines) > 2:
        lines.append("\n".join(totals_lines))
    lines.append(
        "\n".join(
            [
                "```ini",
                f"[ATUALIZAÇÃO: {updates_text}]",
                "```",
            ]
        )
    )
    return "\n\n".join(lines)


def build_markdown_extra(payload):
    links = [normalize_link(link) for link in clean_string_list(payload.get("links") or [])]
    synopsis = as_clean_text(payload.get("synopsis"))
    return {
        "synopsis": synopsis,
        "links": links,
    }


def split_synopsis_for_discord(synopsis, max_len=1900):
    synopsis_text = sanitize_synopsis_text(synopsis)
    synopsis_text = re.sub(r"^\s*sinopse\s*:\s*", "", synopsis_text, flags=re.IGNORECASE)
    if not synopsis_text:
        return []

    prefix = "Sinopse: "
    wrapper = "```cs\n\n```"
    allowed_len = max_len - len(wrapper) - len(prefix)
    allowed_len = max(300, allowed_len)

    raw_chunks = []
    remaining = synopsis_text
    while remaining:
        if len(remaining) <= allowed_len:
            raw_chunks.append(remaining)
            break

        cut = remaining.rfind(" ", 0, allowed_len)
        if cut <= 0:
            cut = allowed_len

        piece = remaining[:cut].strip()
        if piece:
            raw_chunks.append(piece)
        remaining = remaining[cut:].strip()

    return [f"```cs\n{prefix}{chunk}\n```" for chunk in raw_chunks if chunk]


def build_links_message(links):
    normalized_links = [normalize_link(link) for link in clean_string_list(links or [])]
    if not normalized_links:
        return ""

    link_lines = ["ASSISTIR EM:"]
    for idx, link in enumerate(normalized_links):
        link_lines.append(f"Link {idx} => <{link}>")
    return "\n".join(link_lines)


def build_markdown(payload):
    main_part = build_markdown_main(payload)
    extra_parts = build_markdown_extra(payload)
    synopsis_parts = split_synopsis_for_discord(extra_parts.get("synopsis"), 1900)
    links_part = build_links_message(extra_parts.get("links") or [])

    chunks = [main_part]
    if synopsis_parts:
        chunks.extend(synopsis_parts)
    if links_part:
        chunks.append(links_part)

    rendered = "\n\n".join([part for part in chunks if part]).strip()
    if rendered:
        return rendered
    return main_part


def validate_required_fields(data):
    required_strings = [
        "title",
        "genre",
        "google_approval",
        "studio",
        "writer",
        "audio",
        "language",
        "subtitle",
        "classification",
        "synopsis",
        "image_local_path",
    ]

    for field in required_strings:
        if not as_clean_text(data.get(field)):
            raise ValueError(f"Campo obrigatório: {user_label_for_field(field)}")

    if data["number"] <= 0:
        raise ValueError("Campo obrigatório: Número")

    if not data["release_dates"]:
        raise ValueError("Campo obrigatório: Datas de lançamento")
    if not data["links"]:
        raise ValueError("Campo obrigatório: Links")
    if not data["updates"]:
        raise ValueError("Campo obrigatório: Atualizações")

    for rating_field in ["history_rating", "animation_rating", "soundtrack_rating"]:
        if data[rating_field] not in RATING_OPTIONS:
            raise ValueError(f"Campo obrigatório: {user_label_for_field(rating_field)}")
    if data["opinion_rating"] not in OPINION_RATING_OPTIONS:
        raise ValueError(f"Campo obrigatório: {user_label_for_field('opinion_rating')}")

    if data["genre"] not in GENRES:
        raise ValueError("Campo obrigatório: Gênero")
    if data["audio"] not in AUDIO_OPTIONS:
        raise ValueError("Campo obrigatório: Áudio")
    if data["language"] not in LANGUAGE_OPTIONS:
        raise ValueError("Campo obrigatório: Língua")
    if data["subtitle"] not in SUBTITLE_OPTIONS:
        raise ValueError("Campo obrigatório: Legenda")
    if data["classification"] not in CLASSIFICATION_OPTIONS:
        raise ValueError("Campo obrigatório: Classificação")

    if not re.fullmatch(r"(100|[1-9]\d?)%", data["google_approval"]):
        raise ValueError("Aprovação Google deve estar entre 1% e 100%")

    seasons_value = as_clean_text(data.get("seasons"))
    episodes_value = as_clean_text(data.get("episodes"))
    if seasons_value:
        seasons_int = int(seasons_value)
        if seasons_int < 1 or seasons_int > 999:
            raise ValueError("Número de temporadas deve estar entre 1 e 999")
    if episodes_value:
        episodes_int = int(episodes_value)
        if episodes_int < 1 or episodes_int > 10000:
            raise ValueError("Número de episódios deve estar entre 1 e 10000")

    for item in data["release_dates"]:
        episodes_text = as_clean_text(item.get("episodes"))
        if episodes_text.upper() != "N":
            if int(episodes_text or 0) < 1:
                raise ValueError("Informe a quantidade de episódios em cada temporada, filme ou OVA")
        if not validate_release_date_format(item["date"]):
            raise ValueError("Data de lançamento deve estar no formato dd/mm/aaaa")


def normalize_payload(payload):
    release_dates = clean_release_dates(payload.get("release_dates") or [])
    calculated_seasons, calculated_episodes = compute_release_totals(release_dates)
    raw_opinion_rating = payload.get("opinion_rating")
    opinion_text = "" if raw_opinion_rating is None else as_clean_text(str(raw_opinion_rating))
    has_opinion_rating = opinion_text != ""
    data = {
        "id": payload.get("id"),
        "number": int(payload.get("number") or 0),
        "title": as_clean_text(payload.get("title")),
        "history_rating": normalize_rating(payload.get("history_rating") or 1),
        "animation_rating": normalize_rating(payload.get("animation_rating") or 1),
        "soundtrack_rating": normalize_rating(payload.get("soundtrack_rating") or 1),
        "opinion_rating": normalize_opinion_rating(raw_opinion_rating) if has_opinion_rating else None,
        "genre": as_clean_text(payload.get("genre")),
        "release_dates": release_dates,
        "google_approval": normalize_google_approval(payload.get("google_approval")),
        "studio": as_clean_text(payload.get("studio")),
        "writer": as_clean_text(payload.get("writer")),
        "audio": as_clean_text(payload.get("audio")),
        "language": as_clean_text(payload.get("language")),
        "subtitle": as_clean_text(payload.get("subtitle")),
        "classification": as_clean_text(payload.get("classification")),
        "seasons": calculated_seasons,
        "episodes": calculated_episodes,
        "updates": clean_string_list(payload.get("updates") or []),
        "synopsis": sanitize_synopsis_text(payload.get("synopsis")),
        "links": [normalize_link(link) for link in clean_string_list(payload.get("links") or [])],
        "image_local_path": as_clean_text(payload.get("image_local_path")),
        "image_public_url": as_clean_text(payload.get("image_public_url")),
    }

    # Backward compatibility for old payloads loaded in browser and re-saved.
    if not data["classification"]:
        legacy_age = as_clean_text(payload.get("age_rating"))
        data["classification"] = legacy_age if legacy_age in CLASSIFICATION_OPTIONS else "+16"
    if not data["audio"]:
        data["audio"] = AUDIO_OPTIONS[0]
    if not data["language"]:
        data["language"] = LANGUAGE_OPTIONS[0]
    if not data["subtitle"]:
        data["subtitle"] = SUBTITLE_OPTIONS[0]
    if not data["release_dates"]:
        legacy_release = as_clean_text(payload.get("release_date"))
        if legacy_release:
            legacy_episode_total = normalize_bounded_int_text(payload.get("episodes"), 1, 10000) or "1"
            data["release_dates"] = [{"season": "Temporada 1", "episodes": legacy_episode_total, "date": legacy_release}]
            data["seasons"], data["episodes"] = compute_release_totals(data["release_dates"])
    if not data["updates"]:
        legacy_update = as_clean_text(payload.get("update_note"))
        if legacy_update:
            data["updates"] = [legacy_update]
    if not data["image_local_path"]:
        data["image_local_path"] = as_clean_text(payload.get("image_url"))

    validate_required_fields(data)
    return data


def row_to_response(row):
    payload = json.loads(row["payload_json"])
    payload["id"] = row["id"]
    payload["created_at"] = row["created_at"]
    payload["updated_at"] = row["updated_at"]
    payload["published_message_ids"] = read_published_ids(row)
    payload["published_channel_id"] = as_clean_text(row["published_channel_id"]) if "published_channel_id" in row.keys() else ""
    payload["published_mode"] = as_clean_text(row["published_mode"]) if "published_mode" in row.keys() else ""
    payload["published_at"] = as_clean_text(row["published_at"]) if "published_at" in row.keys() else ""
    payload.update(build_publication_state(payload["published_at"]))
    return payload


def fetch_jikan_json(url):
    headers = {
        "User-Agent": "AnimeForge/1.0 (local development app; contact: localhost)",
    }

    last_error = None
    for attempt in range(3):
        try:
            response = requests.get(url, headers=headers, timeout=10)
            if response.status_code == 429:
                retry_after = response.headers.get("Retry-After")
                try:
                    retry_wait = float(retry_after) if retry_after is not None else 1.2
                except ValueError:
                    retry_wait = 1.2
                time.sleep(min(max(retry_wait, 0.5), 3.0) + (attempt * 0.35))
                continue

            response.raise_for_status()
            return response.json().get("data")
        except requests.RequestException as exc:
            last_error = exc
            if attempt == 2:
                raise
            time.sleep(0.35 + (attempt * 0.25))

    if last_error:
        raise last_error
    raise requests.RequestException(f"Falha ao consultar Jikan: {url}")


def translate_text_to_ptbr(text):
    cleaned = as_clean_text(text)
    if not cleaned:
        return ""

    try:
        response = requests.get(
            "https://translate.googleapis.com/translate_a/single",
            params={
                "client": "gtx",
                "sl": "auto",
                "tl": "pt",
                "dt": "t",
                "q": cleaned,
            },
            timeout=20,
        )
        response.raise_for_status()
        payload = response.json()
        translated_chunks = payload[0] if isinstance(payload, list) and payload else []
        translated = "".join(
            chunk[0] for chunk in translated_chunks if isinstance(chunk, list) and chunk and isinstance(chunk[0], str)
        ).strip()
        return translated or cleaned
    except (requests.RequestException, ValueError, TypeError, IndexError):
        return cleaned


def normalize_search_text(value):
    cleaned = re.sub(r"[^a-z0-9]+", " ", as_clean_text(str(value)).lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def simplify_text(value):
    text = unicodedata.normalize("NFKD", as_clean_text(value))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return normalize_search_text(text)


def parse_markdown_badge_count(value, symbol):
    text = as_clean_text(value)
    if not text:
        return 0
    return text.count(symbol)


def parse_star_rating(value):
    stars = parse_markdown_badge_count(value, "⭐")
    if stars <= 0:
        return 5
    if "🏆" in as_clean_text(value) and stars >= 5:
        return 6
    return max(1, min(5, stars))


def parse_opinion_rating(value):
    text = as_clean_text(value)
    red_hearts = len(re.findall(r"❤(?:️)?", text))
    yellow_hearts = text.count("💛")
    shortcode_hearts = len(re.findall(r":(?:heart|red_heart|yellow_heart):", text, flags=re.IGNORECASE))
    hearts = red_hearts + yellow_hearts + shortcode_hearts

    # Fallback: alguns formatos trazem apenas o número da nota sem emojis.
    if hearts <= 0:
        numeric_match = re.search(r"\b(1[01]|[1-9])\b", text)
        if numeric_match:
            try:
                numeric_value = int(numeric_match.group(1))
            except ValueError:
                numeric_value = 5
            return max(1, min(11, numeric_value))

    if hearts <= 0:
        return 5

    # Colar Texto Pronto: dobra a nota em corações e limita em 9 vermelhos + 1 amarelo (11).
    if hearts >= 5:
        return 11
    return max(1, min(11, hearts * 2))


def parse_pt_date_to_ddmmyyyy(value):
    raw = as_clean_text(value)
    if not raw:
        return ""

    if validate_release_date_format(raw):
        return raw

    month_map = {
        "janeiro": 1,
        "fevereiro": 2,
        "marco": 3,
        "abril": 4,
        "maio": 5,
        "junho": 6,
        "julho": 7,
        "agosto": 8,
        "setembro": 9,
        "outubro": 10,
        "novembro": 11,
        "dezembro": 12,
    }

    simplified = simplify_text(raw)
    match = re.search(r"(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})", simplified)
    if not match:
        return ""

    day, month_name, year = match.groups()
    month = month_map.get(month_name)
    if not month:
        return ""

    try:
        date_obj = datetime(int(year), int(month), int(day))
    except ValueError:
        return ""

    return date_obj.strftime("%d/%m/%Y")


def normalize_genre_from_text(value):
    raw = as_clean_text(value)
    if not raw:
        return ""

    simplified = simplify_text(raw)
    alias = {
        "shonen": "Shounen",
        "shounen": "Shounen",
        "shojo": "Shoujo",
        "shojo": "Shoujo",
        "seinen": "Seinen",
        "josei": "Josei",
        "sci fi": "Sci-Fi",
        "scifi": "Sci-Fi",
        "slice of life": "Slice of Life",
        "martial arts": "Martial Arts",
        "super power": "Super Power",
        "boys love": "Boys Love",
        "girls love": "Girls Love",
    }

    if simplified in alias:
        return alias[simplified]

    for genre in GENRES:
        if simplify_text(genre) == simplified:
            return genre

    return ""


def normalize_language_from_text(value):
    simplified = simplify_text(value)
    if not simplified:
        return "Japones"
    if "jap" in simplified:
        return "Japones"
    if "portugues" in simplified or "pt br" in simplified or simplified == "pt br":
        return "Portugues (BR)"
    if "ingles" in simplified or "english" in simplified:
        return "Ingles"
    if "espanhol" in simplified or "spanish" in simplified:
        return "Espanhol"
    return "Outro"


def normalize_subtitle_from_text(value):
    simplified = simplify_text(value)
    if not simplified:
        return "Portugues (BR)"
    if "sem legenda" in simplified:
        return "Sem legenda"
    return normalize_language_from_text(value)


def extract_first_group(pattern, text):
    match = re.search(pattern, text, flags=re.IGNORECASE)
    if not match:
        return ""
    return as_clean_text(match.group(1))


def parse_audio_and_language(raw_audio_line):
    labels = re.findall(r"\[✅\]\(([^\)]+)\)", raw_audio_line or "", flags=re.IGNORECASE)
    if not labels:
        return "Original", "Japones"

    normalized = [normalize_language_from_text(item) for item in labels]
    has_ptbr = any(item == "Portugues (BR)" for item in normalized)
    non_ptbr = [item for item in normalized if item != "Portugues (BR)"]

    if has_ptbr and non_ptbr:
        return "Original + Dublado", non_ptbr[0]
    if has_ptbr:
        return "Dublado", "Japones"
    return "Original", non_ptbr[0] if non_ptbr else "Japones"


def clean_ready_text(raw_text):
    source = as_clean_text(raw_text)
    if not source:
        return ""

    cleaned_lines = []
    for line in source.splitlines():
        candidate = as_clean_text(line)
        simplified = simplify_text(candidate)

        # Ignore visual separators exported from old Discord posts.
        if re.fullmatch(r"\d+\.\s*\(={5,}\)\s*", candidate):
            continue
        if re.fullmatch(r"\(={5,}\)\s*", candidate):
            continue
        if re.fullmatch(r"={5,}\s*", candidate):
            continue
        # Keep score lines such as "Lyrio Opinião" / "AniWiki Rank".
        if (
            simplified.startswith("lyrio")
            and "opiniao" not in simplified
            and "rank" not in simplified
            and ":" not in candidate
        ):
            continue

        cleaned_lines.append(line)

    return "\n".join(cleaned_lines)


def extract_links_from_ready_block(block_text):
    links = []

    patterns = [
        r"Link\s+\d+\s*=>\s*\(?\[\s*(https?://[^\]\s\)]+)\s*\]\([^\)]*\)\)?",
        r"Link\s+\d+\s*=>\s*\(?\s*(https?://[^\s\)]+)\s*\)?",
    ]

    for pattern in patterns:
        for match in re.finditer(pattern, block_text, flags=re.IGNORECASE):
            normalized = normalize_link(match.group(1))
            if normalized and normalized not in links:
                links.append(normalized)

    return links[:6]


def parse_ready_text_block(number, title, block_text):
    history_text = extract_first_group(r"#\s*Hist[oó]ria\s*:\s*(.+)", block_text)
    animation_text = extract_first_group(r"#\s*Anima[çc][aã]o\s*:\s*(.+)", block_text)
    soundtrack_text = extract_first_group(r"#\s*Trilha\s+Sonora\s*:\s*(.+)", block_text)
    opinion_patterns = [
        r"#\s*(?:Lyrio\s+Opini[aã]o|AniWiki\s+Rank)\s*[:=\-–]\s*(.+)",
        r"(?:Lyrio\s+Opini[aã]o|AniWiki\s+Rank)\s*[:=\-–]\s*(.+)",
    ]
    opinion_text = ""
    for pattern in opinion_patterns:
        opinion_text = extract_first_group(pattern, block_text)
        if opinion_text:
            break
    genre_text = extract_first_group(r"#\s*G[êe]nero\s*:\s*(.+)", block_text)
    release_text = extract_first_group(r"#\s*Data\s+de\s+Lan[çc]amento\s*:\s*(.+)", block_text)
    google_text = extract_first_group(r"#\s*Avalia[çc][aã]o\s+dos\s+Usu[aá]rios\s+da\s+Google\s*:\s*\(?\s*([^\)]+?)\s*\)?\s*$", block_text)
    studio_text = extract_first_group(r"#\s*Studio\s*:\s*(.+)", block_text)
    writer_text = extract_first_group(r"#\s*Escrito\s+por\s*:\s*(.+)", block_text)
    audio_text = extract_first_group(r"#\s*Audio\s*:\s*(.+)", block_text)
    subtitle_text = extract_first_group(r"#\s*Legendado\s*:\s*(.+)", block_text)
    classification_text = extract_first_group(r"#\s*Classifica[çc][aã]o\s*:\s*(.+)", block_text)
    seasons_text = extract_first_group(r"-\s*N[úu]mero\s+de\s+Temporadas\s*:\s*(.+)", block_text)
    episodes_text = extract_first_group(r"-\s*N[úu]mero\s+de\s+Epis[oó]dios\s*:\s*(.+)", block_text)
    updates_text = extract_first_group(r"\[\s*ATUALIZA[ÇC][AÃ]O\s*:\s*(.+?)\s*\]", block_text)
    synopsis_text = extract_first_group(r"Sinopse\s*:\s*(.+)", block_text)

    links = extract_links_from_ready_block(block_text)

    parsed_release = parse_pt_date_to_ddmmyyyy(release_text)
    normalized_genre = normalize_genre_from_text(genre_text) or "Action"
    audio_value, language_value = parse_audio_and_language(audio_text)
    subtitle_badges = re.findall(r"\[✅\]\(([^\)]+)\)", subtitle_text or "", flags=re.IGNORECASE)
    subtitle_value = normalize_subtitle_from_text(subtitle_badges[0] if subtitle_badges else subtitle_text)

    approval_digits = "".join(ch for ch in google_text if ch.isdigit())
    approval_value = normalize_google_approval(approval_digits)

    class_digits = "".join(ch for ch in classification_text if ch.isdigit())
    classification_value = f"+{class_digits}" if class_digits else "+16"
    if classification_value not in CLASSIFICATION_OPTIONS:
        classification_value = "+16"

    seasons_value = normalize_bounded_int_text(seasons_text, 1, 999)
    episodes_value = normalize_bounded_int_text(episodes_text, 1, 10000)

    if parsed_release:
        release_dates = [{
            "season": "Temporada 1",
            "episodes": episodes_value or "1",
            "date": parsed_release,
        }]
    else:
        release_dates = []

    if not updates_text:
        updates = ["SEM ATUALIZACAO"]
    else:
        cleaned_update = re.sub(r"^[\(\[]+|[\)\]]+$", "", updates_text).strip()
        updates = [cleaned_update or "SEM ATUALIZACAO"]

    return {
        "number": int(number),
        "title": as_clean_text(title),
        "history_rating": parse_star_rating(history_text),
        "animation_rating": parse_star_rating(animation_text),
        "soundtrack_rating": parse_star_rating(soundtrack_text),
        "opinion_rating": parse_opinion_rating(opinion_text),
        "genre": normalized_genre,
        "release_dates": release_dates,
        "google_approval": approval_value,
        "studio": studio_text,
        "writer": writer_text,
        "audio": audio_value,
        "language": language_value,
        "subtitle": subtitle_value if subtitle_value in SUBTITLE_OPTIONS else "Portugues (BR)",
        "classification": classification_value,
        "seasons": seasons_value,
        "episodes": episodes_value,
        "updates": updates,
        "synopsis": sanitize_synopsis_text(synopsis_text),
        "links": links,
        "image_local_path": "",
        "image_public_url": "",
    }


def parse_ready_text_entries(raw_text):
    text = clean_ready_text(raw_text)
    if not text:
        return []

    title_matches = []
    offset = 0
    for raw_line in text.splitlines(keepends=True):
        line = as_clean_text(raw_line)
        normalized_line = line.strip()
        normalized_line = re.sub(r"^[\-*>\s`~_]+", "", normalized_line)
        normalized_line = re.sub(r"[`~_]+$", "", normalized_line).strip()
        if normalized_line.startswith("**") and normalized_line.endswith("**") and len(normalized_line) > 4:
            normalized_line = normalized_line[2:-2].strip()

        match = re.match(r"\[\s*(\d+)\s*\]\s*\(\s*(.+?)\s*\)\s*$", normalized_line, flags=re.IGNORECASE)
        if not match:
            match = re.match(r"\[\s*(\d+)\s*\]\s*[-–:|]?\s*(.+?)\s*$", normalized_line, flags=re.IGNORECASE)
        if not match:
            match = re.match(r"(\d+)\s*[\.)-]\s*\(\s*(.+?)\s*\)\s*$", normalized_line, flags=re.IGNORECASE)

        if match:
            number = as_clean_text(match.group(1))
            title = as_clean_text(match.group(2))
            if number and title:
                title_matches.append(
                    {
                        "number": number,
                        "title": title,
                        "start": offset,
                    }
                )

        offset += len(raw_line)

    if not title_matches:
        return []

    entries = []
    for index, match in enumerate(title_matches):
        number = match["number"]
        title = match["title"]
        start = match["start"]
        end = title_matches[index + 1]["start"] if index + 1 < len(title_matches) else len(text)
        block_text = text[start:end]

        parsed = parse_ready_text_block(number, title, block_text)
        if as_clean_text(parsed.get("title")):
            entries.append(parsed)

    return entries


def compact_search_text(value):
    return re.sub(r"[^a-z0-9]+", "", normalize_search_text(value))


FRANCHISE_NOISE_TOKENS = {
    "season", "part", "arc", "cour", "the", "a", "an", "ii", "iii", "iv", "v",
}


def title_core_tokens(value):
    tokens = normalize_search_text(value).split()
    cleaned = []
    for token in tokens:
        if token in FRANCHISE_NOISE_TOKENS:
            continue
        if token.isdigit():
            continue
        if len(token) <= 1:
            continue
        cleaned.append(token)
    return cleaned


def title_similarity_score(query, candidate):
    compact_query = compact_search_text(query)
    compact_candidate = compact_search_text(candidate)
    if not compact_query or not compact_candidate:
        return 0.0
    return SequenceMatcher(None, compact_query, compact_candidate).ratio()


def is_related_title_match(query, candidate_title):
    normalized_query = normalize_search_text(query)
    normalized_title = normalize_search_text(candidate_title)
    compact_query = compact_search_text(query)
    compact_title = compact_search_text(candidate_title)

    if not compact_query or not compact_title:
        return False

    if compact_query == compact_title:
        return True

    if len(compact_query) >= 4 and compact_query in compact_title:
        return True

    if len(compact_title) >= 4 and compact_title in compact_query:
        return True

    query_tokens = set(title_core_tokens(normalized_query))
    title_tokens = set(title_core_tokens(normalized_title))

    if query_tokens and title_tokens:
        overlap = len(query_tokens.intersection(title_tokens))
        if len(query_tokens) == 1 and overlap >= 1:
            return True
        if overlap >= max(2, int(len(query_tokens) * 0.6)):
            return True

    similarity = title_similarity_score(query, candidate_title)
    if similarity >= 0.86:
        return True

    if len(query_tokens) <= 1 and compact_query and compact_title:
        if compact_title.startswith(compact_query) or compact_query.startswith(compact_title):
            return len(compact_query) >= 4 and len(compact_title) >= 4

    return False


def choose_best_search_result(query, candidates):
    normalized_query = normalize_search_text(query)
    compact_query = compact_search_text(query)
    query_tokens = set(title_core_tokens(normalized_query))
    wants_movie = any(token in normalized_query.split() for token in ["movie", "filme", "film"])
    wants_ova = "ova" in normalized_query.split()
    wants_special = "special" in normalized_query.split() or "especial" in normalized_query.split()

    def candidate_metrics(candidate):
        titles = [
            candidate.get("title"),
            candidate.get("title_english"),
            candidate.get("title_japanese"),
            *(candidate.get("title_synonyms") or []),
        ]
        normalized_titles = [normalize_search_text(item) for item in titles if item]
        compact_titles = [compact_search_text(item) for item in titles if item]
        candidate_type = as_clean_text(candidate.get("type")).lower()
        score = 0
        best_similarity = 0.0
        strong_match = False

        for title_variant in normalized_titles:
            if title_variant == normalized_query:
                score += 180
                strong_match = True
            elif normalized_query and normalized_query in title_variant:
                score += 95
            elif title_variant and title_variant in normalized_query:
                score += 55

            similarity = title_similarity_score(normalized_query, title_variant)
            best_similarity = max(best_similarity, similarity)
            if similarity >= 0.93:
                score += 140
                strong_match = True
            elif similarity >= 0.86:
                score += 95
                strong_match = True
            elif similarity >= 0.78:
                score += 55
            elif similarity >= 0.68:
                score += 18

            title_tokens = set(title_core_tokens(title_variant))
            if query_tokens and title_tokens:
                overlap = len(query_tokens.intersection(title_tokens))
                score += int((overlap / max(len(query_tokens), 1)) * 30)
                if len(query_tokens) == 1 and overlap >= 1:
                    strong_match = True
                elif overlap >= max(2, int(len(query_tokens) * 0.6)):
                    strong_match = True

        for compact_variant in compact_titles:
            if compact_variant == compact_query and compact_query:
                score += 170
                strong_match = True
            elif compact_query and len(compact_query) >= 4 and compact_query in compact_variant:
                score += 95
            elif compact_variant and len(compact_variant) >= 4 and compact_variant in compact_query:
                score += 45

        if best_similarity < 0.6:
            score -= 80

        if candidate_type == "tv":
            score += 30
        elif candidate_type == "ona":
            score += 20
        elif candidate_type == "ova":
            score += 5 if wants_ova else -20
        elif candidate_type == "movie":
            score += 5 if wants_movie else -40
        elif candidate_type == "special":
            score += 5 if wants_special else -25

        title_blob = " ".join(normalized_titles)
        if "movie" in title_blob or "film" in title_blob:
            score += 10 if wants_movie else -35
        if "ova" in title_blob:
            score += 10 if wants_ova else -20
        if "special" in title_blob:
            score += 10 if wants_special else -15

        if candidate.get("airing"):
            score += 12
        members = int(candidate.get("members") or 0)
        score += min(members // 50000, 20)

        return {
            "candidate": candidate,
            "score": score,
            "members": members,
            "best_similarity": best_similarity,
            "strong_match": strong_match,
        }

    ranked = [candidate_metrics(item) for item in candidates]
    high_confidence = [
        item for item in ranked
        if item["strong_match"] or item["best_similarity"] >= 0.84
    ]
    source = high_confidence if high_confidence else ranked
    best = max(source, key=lambda item: (item["score"], item["best_similarity"], item["members"]))
    return best["candidate"]


def build_tv_franchise_rows(primary_anime, title, max_rows=15):
    normalized_title = normalize_search_text(title)
    if not normalized_title:
        return []

    try:
        candidates = fetch_jikan_json(
            f"https://api.jikan.moe/v4/anime?q={quote_plus(title)}&type=tv&limit=25"
        ) or []
    except requests.RequestException:
        candidates = []

    rows = []
    seen_ids = set()

    def push_row(item):
        mal_id = item.get("mal_id")
        if not mal_id or mal_id in seen_ids:
            return

        item_title = (
            item.get("title")
            or item.get("title_english")
            or item.get("title_japanese")
            or ""
        )
        if not is_related_title_match(normalized_title, item_title):
            return

        aired_from = ((item.get("aired") or {}).get("from") or "")
        date_value = parse_iso_to_ddmmyyyy(aired_from)
        episodes_value = item.get("episodes")
        episodes_text = normalize_bounded_int_text(str(episodes_value), 1, 10000) if episodes_value else ""

        seen_ids.add(mal_id)
        rows.append(
            {
                "mal_id": mal_id,
                "date": date_value,
                "episodes": episodes_text,
            }
        )

    # Always include the selected anime as a season candidate when it is TV.
    if as_clean_text((primary_anime or {}).get("type")).lower() == "tv":
        push_row(primary_anime)

    for item in candidates:
        push_row(item)
        if len(rows) >= max_rows:
            break

    if len(rows) <= 1:
        return []

    def sort_key(item):
        raw_date = as_clean_text(item.get("date"))
        try:
            parsed = datetime.strptime(raw_date, "%d/%m/%Y")
        except ValueError:
            parsed = datetime.max
        return parsed

    rows.sort(key=sort_key)

    season_rows = []
    for index, item in enumerate(rows, start=1):
        season_rows.append(
            {
                "season": f"Temporada {index}",
                "episodes": item.get("episodes") or "1",
                "date": item.get("date") or "",
            }
        )

    return [row for row in season_rows if row.get("date")]


def fetch_wikipedia_season_rows(title):
    normalized_title = normalize_search_text(title)
    if not normalized_title:
        return []

    wiki_headers = {
        "User-Agent": "AnimeForge/1.0 (local development app; contact: localhost)",
    }

    def fetch_wikipedia_json(params, timeout=10, max_attempts=3):
        for attempt in range(max_attempts):
            try:
                response = requests.get(
                    "https://en.wikipedia.org/w/api.php",
                    params=params,
                    headers=wiki_headers,
                    timeout=timeout,
                )
                if response.status_code == 429:
                    retry_after = response.headers.get("Retry-After")
                    try:
                        retry_wait = float(retry_after) if retry_after is not None else 1.2
                    except ValueError:
                        retry_wait = 1.2
                    time.sleep(min(max(retry_wait, 0.5), 3.0) + (attempt * 0.35))
                    continue

                response.raise_for_status()
                return response.json()
            except requests.RequestException:
                if attempt == max_attempts - 1:
                    return None
                time.sleep(0.3 + (attempt * 0.2))
        return None

    search_payload = fetch_wikipedia_json(
        {
            "action": "query",
            "list": "search",
            "srsearch": f'"{title}" season',
            "srlimit": 50,
            "format": "json",
        }
    )
    if not search_payload:
        return []
    search_results = ((search_payload.get("query") or {}).get("search") or [])

    season_pages = []
    for item in search_results:
        page_title = as_clean_text(item.get("title"))
        match = re.fullmatch(rf"{re.escape(title)} season (\d+)", page_title, flags=re.IGNORECASE)
        if not match:
            continue
        season_pages.append((int(match.group(1)), page_title))

    if not season_pages:
        return []

    unique_pages = sorted({(number, page_title) for number, page_title in season_pages}, key=lambda item: item[0])

    season_rows = []
    for season_number, page_title in unique_pages[:20]:
        time.sleep(0.1)
        page_payload = fetch_wikipedia_json(
            {
                "action": "query",
                "prop": "revisions",
                "rvprop": "content",
                "rvslots": "main",
                "titles": page_title,
                "format": "json",
            }
        )
        if not page_payload:
            continue

        pages = ((page_payload.get("query") or {}).get("pages") or {}).values()
        raw_content = ""
        for page in pages:
            revisions = page.get("revisions") or []
            if revisions:
                raw_content = (((revisions[0].get("slots") or {}).get("main") or {}).get("*") or "")
                break

        if not raw_content:
            continue

        episode_count = len(re.findall(r"\|\s*OriginalAirDate\s*=", raw_content))
        date_match = re.search(
            r"\|\s*(?:first_aired|OriginalAirDate)\s*=\s*\{\{(?:Start date|#invoke:Date time\|generate_date)\|(\d{4})\|(\d{1,2})\|(\d{1,2})",
            raw_content,
        )
        if not episode_count or not date_match:
            continue

        year, month, day = date_match.groups()
        season_rows.append(
            {
                "season": f"Temporada {season_number}",
                "episodes": str(episode_count),
                "date": f"{int(day):02d}/{int(month):02d}/{year}",
            }
        )

    return season_rows


def fallback_release_rows_for_title(title):
    normalized_title = normalize_search_text(title)
    if normalized_title == "one piece":
        return json.loads(json.dumps(ONE_PIECE_SEASON_FALLBACK))
    return []


def fetch_episode_total(anime_id):
    if not anime_id:
        return ""
    try:
        first_response = requests.get(f"https://api.jikan.moe/v4/anime/{anime_id}/episodes?page=1", timeout=20)
        first_response.raise_for_status()
        first_payload = first_response.json()
        pagination = first_payload.get("pagination") or {}
        last_visible_page = int(pagination.get("last_visible_page") or 1)
        if last_visible_page <= 1:
            total = len(first_payload.get("data") or [])
            return str(total) if total > 0 else ""

        last_response = requests.get(
            f"https://api.jikan.moe/v4/anime/{anime_id}/episodes?page={last_visible_page}",
            timeout=20,
        )
        last_response.raise_for_status()
        last_payload = last_response.json()
        last_count = len(last_payload.get("data") or [])
        total = ((last_visible_page - 1) * 100) + last_count
        return str(total) if total > 0 else ""
    except requests.RequestException:
        return ""
    return ""


def fetch_source_manga_details(anime):
    relations = anime.get("relations") or []
    for relation in relations:
        if relation.get("relation") != "Adaptation":
            continue
        for entry in relation.get("entry") or []:
            if entry.get("type") != "manga":
                continue
            manga_id = entry.get("mal_id")
            if not manga_id:
                continue
            try:
                manga = fetch_jikan_json(f"https://api.jikan.moe/v4/manga/{manga_id}/full")
                if isinstance(manga, dict):
                    return manga
            except requests.RequestException:
                continue
    return None


def prioritize_links(title, anime_url, trailer_url, streaming_items, external_links):
    ordered = []

    def push_link(link):
        normalized = normalize_link(as_clean_text(link))
        if normalized and normalized not in ordered:
            ordered.append(normalized)

    def is_crunchyroll_url(link):
        normalized = normalize_link(link)
        if not normalized:
            return False
        host = (urlparse(normalized).netloc or "").lower()
        if "crunchyroll.com" in host:
            return True
        return "crunchyroll" in normalize_search_text(normalized)

    def is_crunchyroll_specific_url(link):
        normalized = normalize_link(link)
        if not normalized:
            return False

        parsed = urlparse(normalized)
        host = (parsed.netloc or "").lower()
        if "crunchyroll.com" not in host:
            return False

        path = (parsed.path or "").strip("/")
        if not path:
            return False

        segments = [segment for segment in path.split("/") if segment]
        if not segments:
            return False

        # Ignore locale prefix when present, e.g. /pt-br/series/...
        locale_match = re.fullmatch(r"[a-z]{2}(?:-[a-z]{2})?", segments[0], flags=re.IGNORECASE)
        if locale_match and len(segments) > 1:
            segments = segments[1:]
        if not segments:
            return False

        first = normalize_search_text(segments[0])
        if first in {"", "search", "videos", "news", "simulcastcalendar", "home", "pt-br", "en-us"}:
            return False

        if first in {"series", "watch"} and len(segments) >= 2:
            return True

        # Legacy paths like /series-257631 are too generic/unreliable unless they include slug segments.
        if re.fullmatch(r"series-\d+", first, flags=re.IGNORECASE):
            return len(segments) >= 2

        return len(segments) >= 2

    def find_crunchyroll_series_for_title(anime_title):
        normalized_title = as_clean_text(anime_title)
        if not normalized_title:
            return ""

        search_url = f"https://www.crunchyroll.com/pt-br/search?q={quote_plus(normalized_title)}"
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            )
        }

        try:
            response = requests.get(search_url, timeout=8, headers=headers)
            response.raise_for_status()
            html = response.text
        except requests.RequestException:
            return ""

        matches = re.findall(r'href=["\']([^"\']*?/series/[^"\']+)["\']', html, flags=re.IGNORECASE)
        for match in matches:
            raw_match = as_clean_text(match)
            if raw_match.startswith("/"):
                candidate = normalize_link(f"https://www.crunchyroll.com{raw_match}")
            else:
                candidate = normalize_link(raw_match)
            if is_crunchyroll_specific_url(candidate):
                return candidate

        return ""

    def find_known_crunchyroll_series(anime_title):
        normalized_title = normalize_search_text(anime_title)
        if not normalized_title:
            return ""

        for known_title, known_url in KNOWN_CRUNCHYROLL_SERIES.items():
            normalized_known = normalize_search_text(known_title)
            if not normalized_known:
                continue
            if normalized_known == normalized_title or normalized_known in normalized_title:
                return normalize_link(known_url)
        return ""

    def find_crunchyroll_series_from_web_search(anime_title):
        normalized_title = as_clean_text(anime_title)
        if not normalized_title:
            return ""

        search_query = f'site:crunchyroll.com "{normalized_title}" "series"'
        search_url = f"https://duckduckgo.com/html/?q={quote_plus(search_query)}"
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            )
        }

        try:
            response = requests.get(search_url, timeout=8, headers=headers)
            response.raise_for_status()
            html = response.text
        except requests.RequestException:
            return ""

        candidates = []
        direct_matches = re.findall(r'https?://[^"\'\s<>]*crunchyroll\.com/[^"\'\s<>]+', html, flags=re.IGNORECASE)
        candidates.extend(direct_matches)

        redirect_matches = re.findall(r'href=["\']([^"\']+)["\']', html, flags=re.IGNORECASE)
        for href in redirect_matches:
            if "duckduckgo.com/l/?" not in href:
                continue
            parsed = urlparse(href)
            query = parse_qs(parsed.query)
            target = ""
            if query.get("uddg"):
                target = unquote(query["uddg"][0])
            elif "uddg=" in href:
                target = unquote(href.split("uddg=", 1)[1].split("&", 1)[0])
            if target:
                candidates.append(target)

        for candidate in candidates:
            normalized_candidate = normalize_link(candidate)
            if is_crunchyroll_specific_url(normalized_candidate):
                return normalized_candidate

        return ""

    def normalize_crunchyroll_link(link):
        normalized = normalize_link(link)
        if not normalized:
            return ""

        if not is_crunchyroll_url(normalized):
            return normalized

        # Try to resolve legacy links to the final canonical anime page.
        try:
            response = requests.get(
                normalized,
                allow_redirects=True,
                timeout=6,
                headers={
                    "User-Agent": (
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                        "AppleWebKit/537.36 (KHTML, like Gecko) "
                        "Chrome/124.0.0.0 Safari/537.36"
                    )
                },
            )
            resolved = normalize_link(response.url)
            if is_crunchyroll_specific_url(resolved):
                return resolved
        except requests.RequestException:
            pass

        if is_crunchyroll_specific_url(normalized):
            return normalized

        fallback = find_crunchyroll_series_for_title(title)
        if fallback:
            return fallback

        fallback = find_crunchyroll_series_from_web_search(title)
        if fallback:
            return fallback

        fallback = find_known_crunchyroll_series(title)
        if fallback:
            return fallback

        # If we cannot resolve to a specific anime page, skip generic Crunchyroll links.
        return ""

    crunchyroll_items = []
    other_streaming = []
    for item in streaming_items or []:
        link = as_clean_text(item.get("url"))
        label = normalize_search_text(item.get("name") or "")
        if not link:
            continue
        if "crunchyroll" in normalize_search_text(link) or "crunchyroll" in label:
            crunchyroll_link = normalize_crunchyroll_link(link)
            if crunchyroll_link:
                crunchyroll_items.append(crunchyroll_link)
        else:
            other_streaming.append(link)

    for item in external_links or []:
        external_link = item.get("url") if isinstance(item, dict) else item
        normalized_external = normalize_link(as_clean_text(external_link))
        if not normalized_external:
            continue
        if is_crunchyroll_url(normalized_external):
            crunchyroll_link = normalize_crunchyroll_link(normalized_external)
            if crunchyroll_link:
                crunchyroll_items.append(crunchyroll_link)
        else:
            other_streaming.append(normalized_external)

    if not crunchyroll_items:
        fallback_crunchyroll = find_crunchyroll_series_for_title(title)
        if not fallback_crunchyroll:
            fallback_crunchyroll = find_crunchyroll_series_from_web_search(title)
        if not fallback_crunchyroll:
            fallback_crunchyroll = find_known_crunchyroll_series(title)
        if fallback_crunchyroll:
            crunchyroll_items.append(fallback_crunchyroll)

    push_link(anime_url)
    for link in crunchyroll_items:
        push_link(link)
    push_link(trailer_url)
    for link in other_streaming:
        push_link(link)
    return ordered


def resolve_writer(anime, staff_list=None):
    preferred_positions = [
        "Original Creator",
        "Creator",
        "Script",
        "Series Composition",
        "Screenplay",
        "Story",
        "Writer",
    ]

    for member in staff_list or []:
        positions = member.get("positions") or []
        if any(position in preferred_positions for position in positions):
            person = member.get("person") or {}
            name = as_clean_text(person.get("name"))
            if name:
                return name

    producers = anime.get("producers") or []
    if producers:
        return producers[0].get("name") or "Nao informado"

    licensors = anime.get("licensors") or []
    if licensors:
        return licensors[0].get("name") or "Nao informado"

    return "Nao informado"


def resolve_original_creator(anime, staff_list=None, source_manga=None):
    authors = (source_manga or {}).get("authors") or []
    if authors:
        manga_author = as_clean_text(authors[0].get("name"))
        if manga_author:
            return manga_author

    writer_name = resolve_writer(anime, staff_list)
    if writer_name and writer_name != "Nao informado":
        return writer_name

    return writer_name


def estimate_seasons(total_episodes):
    try:
        eps = int(total_episodes or 0)
    except (TypeError, ValueError):
        eps = 0

    if eps <= 0:
        return "1"
    if eps <= 13:
        return "1"
    if eps <= 26:
        return "2"
    if eps <= 39:
        return "3"
    return str(max(1, round(eps / 12)))


def choose_best_genre(*genre_groups):
    for group in genre_groups:
        for genre in group or []:
            if genre in GENRES:
                return genre
    return "Action"


def resolve_studio(anime):
    names = [s.get("name") for s in (anime.get("studios") or []) if s.get("name")]
    if names:
        return ", ".join(names)

    fallback_names = [s.get("name") for s in (anime.get("producers") or []) if s.get("name")]
    return ", ".join(fallback_names[:2]) or ""


def build_updates(anime, movie_count=0, ova_count=0):
    updates = []
    status = as_clean_text(anime.get("status"))
    season = as_clean_text(anime.get("season"))
    year = anime.get("year")
    duration = as_clean_text(anime.get("duration"))

    if status:
        updates.append(f"Status: {status}")
    if season and year:
        updates.append(f"Temporada de exibição: {season.title()} {year}")
    elif year:
        updates.append(f"Ano: {year}")
    if duration and duration.lower() != "unknown":
        updates.append(f"Duração: {duration}")

    updates.append(f"Filmes: {max(0, int(movie_count or 0))}")
    updates.append(f"OVAs: {max(0, int(ova_count or 0))}")

    return updates[:5]


def count_related_formats_from_search(title):
    normalized_title = normalize_search_text(title)
    if not normalized_title:
        return 0, 0

    def is_related(item):
        title_candidates = [
            item.get("title"),
            item.get("title_english"),
            item.get("title_japanese"),
            *(item.get("title_synonyms") or []),
        ]

        for candidate in title_candidates:
            if is_related_title_match(normalized_title, candidate):
                return True
        return False

    try:
        movie_data = fetch_jikan_json(f"https://api.jikan.moe/v4/anime?q={quote_plus(title)}&type=movie&limit=25") or []
    except requests.RequestException:
        movie_data = []

    try:
        ova_data = fetch_jikan_json(f"https://api.jikan.moe/v4/anime?q={quote_plus(title)}&type=ova&limit=25") or []
    except requests.RequestException:
        ova_data = []

    movie_count = sum(1 for item in movie_data if is_related(item))
    ova_count = sum(1 for item in ova_data if is_related(item))

    return movie_count, ova_count


def extract_related_movie_ova_entries(anime):
    relations = (anime or {}).get("relations") or []
    seen_ids = set()
    entries = []

    for relation in relations:
        for entry in relation.get("entry") or []:
            if as_clean_text(entry.get("type")).lower() != "anime":
                continue

            mal_id = entry.get("mal_id")
            if not mal_id or mal_id in seen_ids:
                continue

            name = as_clean_text(entry.get("name"))
            lower_name = name.lower()
            if "movie" in lower_name:
                kind = "movie"
            elif "ova" in lower_name:
                kind = "ova"
            else:
                continue

            seen_ids.add(mal_id)
            entries.append({"mal_id": mal_id, "kind": kind, "name": name})

    return entries


def build_related_release_rows(anime, title, max_rows=20):
    rows = []
    seen_ids = set()
    per_kind_limit = max(1, max_rows // 2)

    normalized_title = normalize_search_text(title)

    def is_related_search_item(item):
        title_candidates = [
            item.get("title"),
            item.get("title_english"),
            item.get("title_japanese"),
            *(item.get("title_synonyms") or []),
        ]
        for candidate in title_candidates:
            if is_related_title_match(normalized_title, candidate):
                return True
        return False

    for kind in ["movie", "ova"]:
        kind_count = 0
        try:
            candidates = fetch_jikan_json(
                f"https://api.jikan.moe/v4/anime?q={quote_plus(title)}&type={kind}&limit=25"
            ) or []
        except requests.RequestException:
            candidates = []

        for item in candidates:
            if not is_related_search_item(item):
                continue

            mal_id = item.get("mal_id")
            if not mal_id or mal_id in seen_ids:
                continue

            related_date = parse_iso_to_ddmmyyyy(((item.get("aired") or {}).get("from") or ""))
            if not related_date:
                continue

            if kind_count >= per_kind_limit:
                break

            seen_ids.add(mal_id)
            label = "Filme" if kind == "movie" else "OVA"
            rows.append({"season": label, "episodes": "N", "date": related_date})
            kind_count += 1

    def sort_key(item):
        try:
            return datetime.strptime(item.get("date") or "", "%d/%m/%Y")
        except ValueError:
            return datetime.max

    rows.sort(key=sort_key)

    movie_counter = 0
    ova_counter = 0
    for item in rows:
        season_label = as_clean_text(item.get("season"))
        if season_label.startswith("Filme"):
            movie_counter += 1
            item["season"] = f"Filme {movie_counter}"
        elif season_label.startswith("OVA"):
            ova_counter += 1
            item["season"] = f"OVA {ova_counter}"

    return rows


def count_related_formats(anime, title):
    relation_entries = extract_related_movie_ova_entries(anime)
    movie_count = sum(1 for entry in relation_entries if entry.get("kind") == "movie")
    ova_count = sum(1 for entry in relation_entries if entry.get("kind") == "ova")

    if movie_count > 0 and ova_count > 0:
        return movie_count, ova_count

    fallback_movie_count, fallback_ova_count = count_related_formats_from_search(title)
    if movie_count <= 0:
        movie_count = fallback_movie_count
    if ova_count <= 0:
        ova_count = fallback_ova_count

    return movie_count, ova_count


def fetch_anime_autofill(title):
    cache_key = normalize_search_text(title)
    cached_payload = get_cached_autofill_payload(cache_key)
    if cached_payload:
        return cached_payload

    url = f"https://api.jikan.moe/v4/anime?q={quote_plus(title)}&limit=10"
    data = fetch_jikan_json(url) or []

    if not data:
        raise ValueError("Nao encontrei anime para esse titulo")

    anime = choose_best_search_result(title, data)
    anime_id = anime.get("mal_id")
    full_anime = anime

    if anime_id:
        try:
            fetched_full = fetch_jikan_json(f"https://api.jikan.moe/v4/anime/{anime_id}/full")
            if isinstance(fetched_full, dict):
                full_anime = fetched_full
        except requests.RequestException:
            full_anime = anime

    score = full_anime.get("score")
    score_percent = int(round(float(score) * 10)) if score is not None else None

    genres = [g.get("name") for g in (full_anime.get("genres") or []) if g.get("name")]
    explicit_genres = [g.get("name") for g in (full_anime.get("explicit_genres") or []) if g.get("name")]
    themes = [g.get("name") for g in (full_anime.get("themes") or []) if g.get("name")]
    demographics = [g.get("name") for g in (full_anime.get("demographics") or []) if g.get("name")]
    manga_genres = []
    manga_demographics = []

    approval = f"{score_percent}%" if score_percent is not None else ""
    resolved_title = as_clean_text(full_anime.get("title") or title)

    anime_url = as_clean_text(full_anime.get("url"))
    trailer_url = as_clean_text(((full_anime.get("trailer") or {}).get("url") or ""))
    streaming_items = full_anime.get("streaming") or []
    external_links = full_anime.get("external") or []
    links = prioritize_links(resolved_title, anime_url, trailer_url, streaming_items, external_links)

    release_date = parse_iso_to_ddmmyyyy(((full_anime.get("aired") or {}).get("from") or ""))
    episodes_value = full_anime.get("episodes") or anime.get("episodes") or fetch_episode_total(anime_id) or ""
    episodes = str(episodes_value) if episodes_value else ""
    title_fallback_rows = fallback_release_rows_for_title(resolved_title)
    if title_fallback_rows:
        season_rows = title_fallback_rows
    else:
        tv_franchise_rows = build_tv_franchise_rows(full_anime, resolved_title)
        season_rows = tv_franchise_rows if tv_franchise_rows else fetch_wikipedia_season_rows(resolved_title)

    related_release_rows = build_related_release_rows(full_anime, resolved_title)
    if related_release_rows:
        season_rows = [*season_rows, *related_release_rows]

    has_temporada_row = any(
        normalize_search_text(item.get("season", "")).startswith("temporada") for item in season_rows
    )
    if not has_temporada_row and release_date:
        season_rows = [
            {"season": "Temporada 1", "episodes": episodes or "1", "date": release_date},
            *season_rows,
        ]

    season_rows = sort_release_rows_by_date(season_rows)

    if not season_rows and release_date:
        season_rows = [{"season": "Temporada 1", "episodes": episodes or "1", "date": release_date}]
    calculated_seasons, calculated_episodes = compute_release_totals(season_rows)
    if not calculated_episodes and episodes:
        calculated_episodes = episodes

    chosen_genre = choose_best_genre(genres, explicit_genres, themes, demographics, manga_genres, manga_demographics)
    movie_count = sum(1 for row in season_rows if normalize_search_text(row.get("season", "")).startswith("filme"))
    ova_count = sum(1 for row in season_rows if normalize_search_text(row.get("season", "")).startswith("ova"))

    rating_map = {
        "G": "+12",
        "PG": "+12",
        "PG-13": "+14",
        "R": "+16",
        "R+": "+18",
        "Rx": "+21",
    }
    raw_rating = as_clean_text(full_anime.get("rating"))
    classification = "+14" if raw_rating else "+16"
    for key, value in rating_map.items():
        if raw_rating.startswith(key):
            classification = value
            break

    synopsis = as_clean_text((full_anime.get("synopsis") or "").replace("\n", " "))
    if not synopsis:
        synopsis = as_clean_text((full_anime.get("background") or "").replace("\n", " "))
    synopsis = sanitize_synopsis_text(translate_text_to_ptbr(synopsis))

    payload = {
        "title": as_clean_text(full_anime.get("title") or full_anime.get("title_english") or title),
        "image_source_url": ((full_anime.get("images") or {}).get("jpg") or {}).get("large_image_url") or "",
        "history_rating": 5,
        "animation_rating": 5,
        "soundtrack_rating": 5,
        "opinion_rating": "",
        "genre": chosen_genre,
        "release_dates": season_rows,
        "google_approval": approval,
        "studio": resolve_studio(full_anime),
        "writer": resolve_original_creator(full_anime, None, None),
        "audio": "Original",
        "language": "Japones",
        "subtitle": "Portugues (BR)",
        "classification": classification,
        "seasons": calculated_seasons,
        "episodes": calculated_episodes,
        "updates": build_updates(full_anime, movie_count, ova_count),
        "synopsis": synopsis,
        "links": links[:6],
    }

    if cache_key:
        set_cached_autofill_payload(cache_key, payload)

    return payload


def build_wikipedia_only_autofill(title):
    season_rows = fetch_wikipedia_season_rows(title)
    if not season_rows:
        return None

    total_seasons, total_episodes = compute_release_totals(season_rows)
    return {
        "title": as_clean_text(title),
        "image_source_url": "",
        "history_rating": 5,
        "animation_rating": 5,
        "soundtrack_rating": 5,
        "opinion_rating": "",
        "genre": "Action",
        "release_dates": season_rows,
        "google_approval": "",
        "studio": "",
        "writer": "Nao informado",
        "audio": "Original",
        "language": "Japones",
        "subtitle": "Portugues (BR)",
        "classification": "+14",
        "seasons": total_seasons,
        "episodes": total_episodes,
        "updates": [],
        "synopsis": "",
        "links": [],
    }


def save_resized_image_bytes(image_bytes):
    if not image_bytes:
        raise ValueError("Arquivo de imagem invalido")

    try:
        with Image.open(io.BytesIO(image_bytes)) as source:
            fitted = ImageOps.fit(
                source.convert("RGB"),
                (IMAGE_TARGET_WIDTH, IMAGE_TARGET_HEIGHT),
                method=Image.Resampling.LANCZOS,
            )
            file_name = f"{uuid.uuid4().hex}.jpg"
            output_path = UPLOAD_DIR / file_name
            fitted.save(output_path, format="JPEG", quality=92)
            return file_name
    except Exception as exc:  # pylint: disable=broad-except
        raise ValueError(f"Falha ao processar imagem: {exc}") from exc


def save_uploaded_image(file_storage):
    original_name = secure_filename(file_storage.filename or "")
    if not original_name:
        raise ValueError("Arquivo de imagem invalido")

    ext = Path(original_name).suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        raise ValueError("Formato de imagem nao suportado")

    image_bytes = file_storage.read()
    return save_resized_image_bytes(image_bytes)


def download_image_from_url(image_url):
    normalized = normalize_link(image_url)
    response = requests.get(normalized, timeout=20)
    response.raise_for_status()

    content_type = response.headers.get("content-type", "").lower().split(";")[0]
    ext = mimetypes.guess_extension(content_type) if content_type else ""
    if not ext:
        ext = Path(normalized).suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        ext = ".jpg"

    return save_resized_image_bytes(response.content)


@app.route("/")
def home():
    return render_template("index.html")


@app.get("/uploads/<path:file_name>")
def serve_upload(file_name):
    return send_from_directory(UPLOAD_DIR, file_name)


@app.get("/api/admin/status")
def admin_status():
    admin_username, _ = get_admin_credentials()
    return jsonify({
        "is_admin": is_admin_authenticated(),
        "admin_username": admin_username,
    })


@app.post("/api/admin/login")
def admin_login():
    body = request.get_json(silent=True) or {}
    username = as_clean_text(body.get("username"))
    password = as_clean_text(body.get("password"))
    admin_username, admin_password = get_admin_credentials()

    if username != admin_username or password != admin_password:
        return jsonify({"error": "Usuário ou senha de admin inválidos"}), 401

    session[ADMIN_SESSION_KEY] = True
    return jsonify({"ok": True, "is_admin": True, "admin_username": admin_username})


@app.post("/api/admin/logout")
def admin_logout():
    session.pop(ADMIN_SESSION_KEY, None)
    return jsonify({"ok": True, "is_admin": False})


@app.get("/api/catalog")
def list_catalog():
    genre_filter = as_clean_text(request.args.get("genre")).lower()
    min_hearts_raw = as_clean_text(request.args.get("min_hearts"))
    min_hearts = 0
    if min_hearts_raw:
        try:
            min_hearts = max(0, min(10, int(min_hearts_raw)))
        except ValueError:
            return jsonify({"error": "Filtro de nota inválido"}), 400

    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT a.*, 
               COALESCE(ROUND(AVG(r.hearts), 2), 0) AS viewer_average_hearts,
               COUNT(r.nickname) AS viewer_ratings_count,
               (
                   SELECT COUNT(*)
                   FROM anime_comments c
                   WHERE c.anime_id = a.id
               ) AS comments_count
        FROM animes a
        LEFT JOIN anime_viewer_ratings r ON r.anime_id = a.id
        GROUP BY a.id
        ORDER BY a.number ASC, a.id ASC
        """
    ).fetchall()
    conn.close()

    items = []
    for row in rows:
        payload = row_to_response(row)
        payload["viewer_average_hearts"] = float(row["viewer_average_hearts"] or 0)
        payload["viewer_ratings_count"] = int(row["viewer_ratings_count"] or 0)
        payload["comments_count"] = int(row["comments_count"] or 0)
        items.append(payload)

    if genre_filter:
        items = [item for item in items if as_clean_text(item.get("genre")).lower() == genre_filter]

    if min_hearts > 0:
        items = [item for item in items if float(item.get("viewer_average_hearts") or 0) >= min_hearts]

    return jsonify(items)


@app.get("/api/animes/<int:anime_id>/community")
def anime_community(anime_id):
    conn = get_db_connection()
    anime_row = conn.execute("SELECT id FROM animes WHERE id = ?", (anime_id,)).fetchone()
    if not anime_row:
        conn.close()
        return jsonify({"error": "Anime nao encontrado"}), 404

    comments_rows = conn.execute(
        """
        SELECT id, nickname, hearts, comment_text, created_at
        FROM anime_comments
        WHERE anime_id = ?
        ORDER BY id DESC
        LIMIT 120
        """,
        (anime_id,),
    ).fetchall()
    summary = build_viewer_rating_summary(conn, anime_id)
    conn.close()

    grouped_comments = {}
    ordered_threads = []
    for row in comments_rows:
        nickname = as_clean_text(row["nickname"])
        thread_key = nickname.lower()
        comment_item = {
            "id": int(row["id"]),
            "nickname": nickname,
            "hearts": int(row["hearts"] or 0),
            "comment_text": as_clean_text(row["comment_text"]),
            "created_at": as_clean_text(row["created_at"]),
        }

        existing = grouped_comments.get(thread_key)
        if not existing:
            thread = {
                **comment_item,
                "history": [],
            }
            grouped_comments[thread_key] = thread
            ordered_threads.append(thread)
            continue

        existing["history"].append(comment_item)

    return jsonify({
        "anime_id": anime_id,
        "summary": summary,
        "comments": ordered_threads,
    })


@app.post("/api/animes/<int:anime_id>/community")
def add_anime_community_feedback(anime_id):
    body = request.get_json(silent=True) or {}
    try:
        nickname = normalize_nickname(body.get("nickname"))
        hearts = normalize_hearts(body.get("hearts"))
        comment_text = normalize_comment_text(body.get("comment_text"))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    now = now_iso()
    conn = get_db_connection()
    anime_row = conn.execute("SELECT id FROM animes WHERE id = ?", (anime_id,)).fetchone()
    if not anime_row:
        conn.close()
        return jsonify({"error": "Anime nao encontrado"}), 404

    conn.execute(
        """
        INSERT INTO anime_viewer_ratings (anime_id, nickname, hearts, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(anime_id, nickname)
        DO UPDATE SET hearts = excluded.hearts, updated_at = excluded.updated_at
        """,
        (anime_id, nickname, hearts, now),
    )

    existing_thread = conn.execute(
        "SELECT COUNT(*) AS total FROM anime_comments WHERE anime_id = ? AND nickname = ?",
        (anime_id, nickname),
    ).fetchone()

    conn.execute(
        """
        INSERT INTO anime_comments (anime_id, nickname, hearts, comment_text, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (anime_id, nickname, hearts, comment_text, now),
    )
    conn.commit()
    summary = build_viewer_rating_summary(conn, anime_id)
    comments_rows = conn.execute(
        """
        SELECT id, nickname, hearts, comment_text, created_at
        FROM anime_comments
        WHERE anime_id = ?
        ORDER BY id DESC
        LIMIT 120
        """,
        (anime_id,),
    ).fetchall()
    ordered_threads = build_comment_threads(comments_rows)
    conn.close()
    return jsonify({
        "ok": True,
        "summary": summary,
        "is_new_thread": int(existing_thread["total"] or 0) == 0,
        "comments": ordered_threads,
    })


@app.get("/api/config")
def get_config():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    config = get_delivery_config()
    return jsonify(
        {
            "delivery_mode": config["delivery_mode"],
            "webhook_url": config["webhook_url"],
            "bot_token": config["bot_token"],
            "bot_guild_id": config["bot_guild_id"],
            "bot_channel_id": config["bot_channel_id"],
            "bot_enabled": config["bot_enabled"],
            "delay_image_to_text1": config["delay_image_to_text1"],
            "delay_text1_to_text2": config["delay_text1_to_text2"],
            "delay_text2_to_separator": config["delay_text2_to_separator"],
        }
    )


@app.get("/api/options")
def get_options():
    return jsonify(
        {
            "genres": GENRES,
            "studios": STUDIO_OPTIONS,
            "audio": AUDIO_OPTIONS,
            "languages": LANGUAGE_OPTIONS,
            "subtitles": SUBTITLE_OPTIONS,
            "classifications": CLASSIFICATION_OPTIONS,
            "ratings": RATING_OPTIONS,
            "opinion_ratings": OPINION_RATING_OPTIONS,
        }
    )


@app.post("/api/config")
def save_config():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    config = get_delivery_config(body)
    set_setting("delivery_mode", config["delivery_mode"])
    set_setting("webhook_url", config["webhook_url"])
    set_setting("bot_token", config["bot_token"])
    set_setting("bot_guild_id", config["bot_guild_id"])
    set_setting("bot_channel_id", config["bot_channel_id"])
    set_setting("bot_enabled", "1" if config["bot_enabled"] else "0")
    set_setting("delay_image_to_text1", str(config["delay_image_to_text1"]))
    set_setting("delay_text1_to_text2", str(config["delay_text1_to_text2"]))
    set_setting("delay_text2_to_separator", str(config["delay_text2_to_separator"]))
    return jsonify({"ok": True})


@app.post("/api/webhook-test")
def webhook_test():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    webhook_url = as_clean_text(body.get("webhook_url") or get_setting("webhook_url", ""))
    if not webhook_url:
        return jsonify({"error": "Informe a URL do webhook"}), 400

    try:
        response = requests.post(
            webhook_url,
            json={"content": "Teste de conexao: WebHook Animes"},
            timeout=15,
        )
        if response.status_code >= 400:
            return jsonify({"error": f"Discord retornou erro {response.status_code}"}), 502
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True})


@app.post("/api/bot-test")
def bot_test():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    channel_id = as_clean_text(body.get("bot_channel_id") or get_setting("bot_channel_id", ""))
    if not token:
        return jsonify({"error": "Informe o token do bot"}), 400
    if not channel_id:
        return jsonify({"error": "Informe o ID do canal"}), 400

    try:
        validate_bot_config(token, channel_id)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True})


@app.post("/api/bot-clear-channel")
def bot_clear_channel():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    channel_id = as_clean_text(body.get("bot_channel_id"))
    if not token:
        return jsonify({"error": "Informe o token do bot"}), 400
    if not channel_id:
        return jsonify({"error": "Informe o ID do canal que deve ser limpo"}), 400

    try:
        result = clear_discord_bot_channel(token, channel_id)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.post("/api/bot/invite-url")
def bot_invite_url():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    if not token:
        return jsonify({"error": "Informe o token do bot"}), 400

    try:
        url = build_bot_invite_url(token)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, "url": url})


@app.post("/api/bot/clone-channels")
def bot_clone_channels():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    source_guild_id = as_clean_text(body.get("source_guild_id") or get_setting("bot_guild_id", ""))
    target_guild_id = as_clean_text(body.get("target_guild_id"))
    if not token:
        return jsonify({"error": "Informe o token do bot"}), 400
    if not source_guild_id:
        return jsonify({"error": "Informe o ID do servidor de origem"}), 400
    if not target_guild_id:
        return jsonify({"error": "Informe o ID do servidor novo"}), 400

    try:
        result = clone_guild_channels(token, source_guild_id, target_guild_id)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.post("/api/system/clear-database")
def system_clear_database():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    try:
        result = clear_system_database_data()
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.post("/api/bot-toggle")
def bot_toggle():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    enabled = bool(body.get("enabled"))
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    if not token:
        return jsonify({"error": "Informe o token do bot para alternar e notificar"}), 400

    set_setting("bot_enabled", "1" if enabled else "0")

    presence_status = get_bot_presence_status()
    if enabled:
        try:
            presence_status = start_bot_presence_process(token)
        except Exception as exc:  # pylint: disable=broad-except
            return jsonify({"error": str(exc)}), 502
    elif presence_status.get("running"):
        presence_status = stop_bot_presence_process()

    try:
        send_bot_toggle_confirmation(token, enabled, presence_status)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": f"Bot alternado, mas falhou ao notificar canal: {exc}", "bot_enabled": enabled, "presence": presence_status}), 502

    return jsonify({"ok": True, "bot_enabled": enabled, "presence": presence_status})


@app.get("/api/bot-presence/status")
def bot_presence_status():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    status = get_bot_presence_status()
    return jsonify({"ok": True, **status})


@app.post("/api/bot-presence/start")
def bot_presence_start():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    token = as_clean_text(body.get("bot_token") or get_setting("bot_token", ""))
    if not token:
        return jsonify({"error": "Informe o token do bot"}), 400

    try:
        status = start_bot_presence_process(token)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **status})


@app.post("/api/bot-presence/stop")
def bot_presence_stop():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    try:
        status = stop_bot_presence_process()
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502
    return jsonify({"ok": True, **status})


@app.get("/api/animes")
def list_animes():
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM animes ORDER BY number ASC, id ASC").fetchall()
    conn.close()
    return jsonify([row_to_response(row) for row in rows])


@app.get("/api/publications/overview")
def publications_overview():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    config = get_delivery_config()
    guild_id = as_clean_text(config.get("bot_guild_id"))
    channel_id = as_clean_text(config.get("bot_channel_id"))
    bot_token = as_clean_text(config.get("bot_token"))

    guild_name = ""
    channel_name = ""
    if bot_token and (guild_id or channel_id):
        guild_name, channel_name = fetch_discord_identity_names(bot_token, guild_id, channel_id)

    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT id, number, title, payload_json, published_message_ids_json, published_channel_id, published_mode, published_at
        FROM animes
        WHERE published_mode = 'bot' AND published_channel_id = ?
        ORDER BY number ASC, id ASC
        """,
        (channel_id,),
    ).fetchall()
    conn.close()

    publications = []
    for row in rows:
        row_title = as_clean_text(row["title"])
        try:
            payload = json.loads(row["payload_json"] or "{}")
        except ValueError:
            payload = {}

        message_items = read_published_items(row)
        first_message_id = as_clean_text(message_items[0].get("id")) if message_items else ""
        publication_state = build_publication_state(as_clean_text(row["published_at"]))
        publications.append(
            {
                "anime_id": int(row["id"]),
                "number": int(row["number"] or 0),
                "title": as_clean_text(payload.get("title")) or row_title,
                "published_at": as_clean_text(row["published_at"]),
                **publication_state,
                "messages_count": len(message_items),
                "first_message_id": first_message_id,
                "original_url": build_discord_message_link(guild_id, channel_id, first_message_id),
            }
        )

    return jsonify(
        {
            "guild": {
                "name": guild_name,
                "id": guild_id,
            },
            "channel": {
                "name": channel_name,
                "id": channel_id,
            },
            "publications": publications,
        }
    )


@app.get("/api/publications/by-server")
def publications_by_server():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    config = get_delivery_config()
    bot_token = as_clean_text(config.get("bot_token"))

    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT id, number, title, payload_json, published_message_ids_json, published_channel_id, published_mode, published_at
        FROM animes
        WHERE published_mode = 'bot' AND published_channel_id IS NOT NULL AND published_channel_id != ''
        ORDER BY number ASC, id ASC
        """
    ).fetchall()
    conn.close()

    channel_map = {}
    guild_map = {}

    if bot_token:
        channel_ids = sorted({as_clean_text(row["published_channel_id"]) for row in rows if as_clean_text(row["published_channel_id"])})
        for channel_id in channel_ids:
            try:
                channel_data = discord_bot_request("GET", f"/channels/{channel_id}", bot_token)
            except Exception:  # pylint: disable=broad-except
                channel_data = {}

            channel_name = as_clean_text(channel_data.get("name"))
            guild_id = as_clean_text(channel_data.get("guild_id"))
            channel_map[channel_id] = {
                "name": channel_name,
                "guild_id": guild_id,
            }

        guild_ids = sorted({meta.get("guild_id") for meta in channel_map.values() if meta.get("guild_id")})
        for guild_id in guild_ids:
            try:
                guild_data = discord_bot_request("GET", f"/guilds/{guild_id}", bot_token)
            except Exception:  # pylint: disable=broad-except
                guild_data = {}

            guild_name = as_clean_text(guild_data.get("name"))
            icon_hash = as_clean_text(guild_data.get("icon"))
            guild_map[guild_id] = {
                "name": guild_name,
                "icon_url": build_discord_guild_icon_url(guild_id, icon_hash),
            }

    grouped = {}
    for row in rows:
        channel_id = as_clean_text(row["published_channel_id"])
        channel_meta = channel_map.get(channel_id) or {}
        guild_id = as_clean_text(channel_meta.get("guild_id"))

        guild_key = guild_id or f"unknown:{channel_id}"
        guild_meta = guild_map.get(guild_id) or {}
        guild_name = as_clean_text(guild_meta.get("name")) or (f"Servidor {guild_id}" if guild_id else "Servidor não identificado")
        icon_url = as_clean_text(guild_meta.get("icon_url"))

        if guild_key not in grouped:
            grouped[guild_key] = {
                "guild": {
                    "id": guild_id,
                    "name": guild_name,
                    "icon_url": icon_url,
                },
                "channels": {},
                "publications_count": 0,
            }

        channel_key = channel_id or "unknown"
        if channel_key not in grouped[guild_key]["channels"]:
            grouped[guild_key]["channels"][channel_key] = {
                "id": channel_id,
                "name": as_clean_text(channel_meta.get("name")) or (f"canal-{channel_id}" if channel_id else "canal-desconhecido"),
                "publications": [],
            }

        row_title = as_clean_text(row["title"])
        try:
            payload = json.loads(row["payload_json"] or "{}")
        except ValueError:
            payload = {}

        message_items = read_published_items(row)
        first_message_id = as_clean_text(message_items[0].get("id")) if message_items else ""
        publication_state = build_publication_state(as_clean_text(row["published_at"]))
        grouped[guild_key]["channels"][channel_key]["publications"].append(
            {
                "anime_id": int(row["id"]),
                "number": int(row["number"] or 0),
                "title": as_clean_text(payload.get("title")) or row_title,
                "published_at": as_clean_text(row["published_at"]),
                **publication_state,
                "messages_count": len(message_items),
                "first_message_id": first_message_id,
                "original_url": build_discord_message_link(guild_id, channel_id, first_message_id),
            }
        )
        grouped[guild_key]["publications_count"] += 1

    servers = []
    for group in grouped.values():
        channels = list(group["channels"].values())
        channels.sort(key=lambda item: simplify_text(item.get("name") or ""))
        for channel in channels:
            channel["publications"].sort(key=lambda item: int(item.get("number") or 0))

        servers.append(
            {
                "guild": group["guild"],
                "channels": channels,
                "publications_count": group["publications_count"],
            }
        )

    servers.sort(key=lambda item: simplify_text((item.get("guild") or {}).get("name") or ""))
    return jsonify({"servers": servers})


@app.post("/api/simulate-batch")
def simulate_batch():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    ids = body.get("ids") or []
    config = get_delivery_config(body)
    if not ids:
        return jsonify({"error": "Nenhum anime selecionado para simulação"}), 400

    conn = get_db_connection()
    rows = conn.execute(
        f"SELECT * FROM animes WHERE id IN ({','.join(['?'] * len(ids))}) ORDER BY number ASC", ids
    ).fetchall()
    conn.close()
    if not rows:
        return jsonify({"error": "Nenhum anime encontrado para simulação"}), 404

    simulations = []
    total_seconds = 0
    total_messages = 0
    for row in rows:
        payload = row_to_response(row)
        simulation = build_send_simulation(payload, config)
        simulations.append(
            {
                "anime_id": int(row["id"]),
                "number": int(row["number"] or 0),
                "title": as_clean_text(payload.get("title")),
                **simulation,
            }
        )
        total_seconds += int(simulation.get("estimated_total_seconds") or 0)
        total_messages += int(simulation.get("estimated_total_messages") or 0)

    return jsonify(
        {
            "simulations": simulations,
            "totals": {
                "animes": len(simulations),
                "estimated_total_seconds": total_seconds,
                "estimated_total_messages": total_messages,
            },
        }
    )


@app.post("/api/schedule-batch")
def schedule_batch():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    ids = [int(item) for item in (body.get("ids") or []) if str(item).strip()]
    run_at_iso = parse_client_datetime_to_utc_iso(body.get("run_at"))
    run_at_dt = parse_iso_datetime(run_at_iso)
    if not run_at_dt:
        return jsonify({"error": "Data/hora inválida para agendamento"}), 400
    if run_at_dt <= datetime.now(UTC):
        return jsonify({"error": "Informe uma data/hora futura para agendamento"}), 400
    if not ids:
        return jsonify({"error": "Nenhum anime selecionado para agendamento"}), 400

    config = get_delivery_config(body)
    if config["delivery_mode"] == "webhook" and not config["webhook_url"]:
        return jsonify({"error": "Informe a URL do webhook"}), 400
    if config["delivery_mode"] == "bot":
        if not config["bot_token"]:
            return jsonify({"error": "Informe o token do bot"}), 400
        if not config["bot_channel_id"]:
            return jsonify({"error": "Informe o ID do canal"}), 400

    try:
        job_ids = queue_schedule_jobs(ids, run_at_iso, config)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify({"ok": True, "created": len(job_ids), "job_ids": job_ids, "run_at": run_at_iso})


@app.get("/api/schedule-jobs")
def schedule_jobs_list():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    conn = get_db_connection()
    rows = conn.execute(
        """
        SELECT s.id, s.anime_id, s.run_at, s.status, s.attempts, s.executed_at, s.last_error, s.created_at, s.updated_at,
               a.number AS anime_number, a.title AS anime_title
        FROM scheduled_publications s
        LEFT JOIN animes a ON a.id = s.anime_id
        ORDER BY s.run_at ASC, s.id ASC
        LIMIT 200
        """
    ).fetchall()
    conn.close()
    return jsonify({"jobs": [schedule_job_to_response(row) for row in rows]})


@app.delete("/api/schedule-jobs/<int:job_id>")
def schedule_job_cancel(job_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    conn = get_db_connection()
    row = conn.execute("SELECT status FROM scheduled_publications WHERE id = ?", (job_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Agendamento não encontrado"}), 404

    status = as_clean_text(row["status"])
    if status not in {"pending", "error"}:
        conn.close()
        return jsonify({"error": "Somente agendamentos pendentes/erro podem ser cancelados"}), 400

    conn.execute(
        "UPDATE scheduled_publications SET status = 'canceled', updated_at = ? WHERE id = ?",
        (now_iso(), job_id),
    )
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "id": job_id})


@app.get("/api/autofill")
def autofill_anime():
    title = (request.args.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Informe o titulo do anime"}), 400

    try:
        payload = fetch_anime_autofill(title)
    except requests.HTTPError as exc:
        cache_key = normalize_search_text(title)
        cached_payload = get_cached_autofill_payload(cache_key)
        if cached_payload:
            return jsonify(cached_payload)
        wiki_payload = build_wikipedia_only_autofill(title)
        if wiki_payload:
            return jsonify(wiki_payload)
        return jsonify({"error": f"Falha ao consultar API externa: {exc}"}), 502
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 404
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": f"Erro no auto-preenchimento: {exc}"}), 500

    return jsonify(payload)


@app.post("/api/parse-ready-text")
def parse_ready_text_endpoint():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    raw_text = body.get("raw_text") or ""
    entries = parse_ready_text_entries(raw_text)

    if not entries:
        return jsonify({"error": "Nao encontrei blocos no formato esperado"}), 400

    warnings = []
    for idx, entry in enumerate(entries, start=1):
        title = as_clean_text(entry.get("title"))
        if not title:
            warnings.append(f"Bloco {idx}: titulo nao encontrado")
            continue

        try:
            autofill = fetch_anime_autofill(title)
        except Exception as exc:  # pylint: disable=broad-except
            warnings.append(f"{title}: auto-preenchimento parcial indisponivel ({exc})")
            continue

        if not entry.get("release_dates") and autofill.get("release_dates"):
            entry["release_dates"] = clean_release_dates(autofill.get("release_dates"))
        if not entry.get("google_approval"):
            entry["google_approval"] = normalize_google_approval(autofill.get("google_approval"))
        if not entry.get("studio"):
            entry["studio"] = as_clean_text(autofill.get("studio"))
        if not entry.get("writer"):
            entry["writer"] = as_clean_text(autofill.get("writer"))
        if not entry.get("links") and autofill.get("links"):
            entry["links"] = [normalize_link(link) for link in clean_string_list(autofill.get("links"))][:6]
        if not entry.get("synopsis"):
            entry["synopsis"] = sanitize_synopsis_text(autofill.get("synopsis"))

        image_source_url = as_clean_text(autofill.get("image_source_url"))
        if image_source_url:
            try:
                file_name = download_image_from_url(image_source_url)
                entry["image_local_path"] = str((UPLOAD_DIR / file_name).resolve())
                entry["image_public_url"] = f"/uploads/{file_name}"
            except Exception as exc:  # pylint: disable=broad-except
                warnings.append(f"{title}: falha ao baixar imagem ({exc})")

    return jsonify({"entries": entries, "warnings": warnings})


@app.post("/api/import-ready-text-from-channel")
def import_ready_text_from_channel():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    config = get_delivery_config(body)
    bot_token = as_clean_text(body.get("bot_token") or config.get("bot_token"))
    channel_id = as_clean_text(body.get("channel_id") or config.get("bot_channel_id"))
    raw_max_messages = body.get("max_messages")
    max_messages = None
    if raw_max_messages not in (None, ""):
        try:
            parsed_max = int(raw_max_messages)
        except (TypeError, ValueError):
            return jsonify({"error": "max_messages inválido"}), 400
        if parsed_max <= 0:
            return jsonify({"error": "max_messages deve ser maior que zero"}), 400
        max_messages = parsed_max

    if not bot_token:
        return jsonify({"error": "Informe o token do bot para importar mensagens"}), 400
    if not channel_id:
        return jsonify({"error": "Informe o ID do canal para importar mensagens"}), 400

    try:
        discord_bot_request("GET", f"/channels/{channel_id}", bot_token)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": f"Falha ao acessar canal informado: {exc}"}), 502

    messages = []
    before_id = ""
    try:
        while True:
            if max_messages is None:
                page_size = 100
            else:
                remaining = max_messages - len(messages)
                if remaining <= 0:
                    break
                page_size = max(1, min(100, remaining))

            path = f"/channels/{channel_id}/messages?limit={page_size}"
            if before_id:
                path = f"{path}&before={before_id}"

            batch = discord_bot_request("GET", path, bot_token, timeout=25)
            if not isinstance(batch, list) or not batch:
                break

            messages.extend(batch)
            before_id = as_clean_text(batch[-1].get("id"))
            if len(batch) < page_size or not before_id:
                break
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": f"Falha ao baixar mensagens do canal: {exc}"}), 502

    messages.sort(key=lambda item: int(as_clean_text((item or {}).get("id") or "0") or "0"))
    text_parts = []
    for item in messages:
        content = as_clean_text((item or {}).get("content"))
        if content:
            text_parts.append(content)

    raw_text = "\n\n".join(text_parts).strip()
    return jsonify(
        {
            "channel_id": channel_id,
            "messages_count": len(messages),
            "text_messages_count": len(text_parts),
            "raw_text": raw_text,
        }
    )


@app.post("/api/upload-image")
def upload_image():
    image = request.files.get("image")
    if not image:
        return jsonify({"error": "Arquivo de imagem nao informado"}), 400

    try:
        file_name = save_uploaded_image(image)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify(
        {
            "file_name": file_name,
            "image_local_path": str((UPLOAD_DIR / file_name).resolve()),
            "image_public_url": f"/uploads/{file_name}",
        }
    )


@app.post("/api/import-image-url")
def import_image_url():
    body = request.get_json(silent=True) or {}
    image_url = as_clean_text(body.get("image_url"))
    if not image_url:
        return jsonify({"error": "URL da imagem nao informada"}), 400

    try:
        file_name = download_image_from_url(image_url)
    except requests.RequestException as exc:
        return jsonify({"error": f"Falha ao baixar imagem: {exc}"}), 502

    return jsonify(
        {
            "file_name": file_name,
            "image_local_path": str((UPLOAD_DIR / file_name).resolve()),
            "image_public_url": f"/uploads/{file_name}",
        }
    )


@app.get("/api/animes/next-number")
def next_number():
    conn = get_db_connection()
    row = conn.execute("SELECT COALESCE(MAX(number), 0) AS max_number FROM animes").fetchone()
    conn.close()
    return jsonify({"next_number": int(row["max_number"]) + 1})


@app.patch("/api/animes/<int:anime_id>/image")
def update_anime_image(anime_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    image_local_path = as_clean_text(body.get("image_local_path"))
    image_public_url = as_clean_text(body.get("image_public_url"))

    if not image_local_path and not image_public_url:
        return jsonify({"error": "Informe a imagem para atualizar"}), 400

    conn = get_db_connection()
    row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({"error": "Anime nao encontrado"}), 404

    payload = json.loads(row["payload_json"] or "{}")
    old_image_local_path = as_clean_text(payload.get("image_local_path"))

    payload["image_local_path"] = image_local_path
    payload["image_public_url"] = image_public_url

    now = now_iso()
    conn.execute(
        """
        UPDATE animes
        SET image_url = ?, payload_json = ?, updated_at = ?
        WHERE id = ?
        """,
        (image_public_url, json.dumps(payload, ensure_ascii=False), now, anime_id),
    )
    conn.commit()

    updated_row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    if old_image_local_path and old_image_local_path != image_local_path:
        old_path = Path(old_image_local_path)
        if old_path.exists() and old_path.is_file() and old_path.parent == UPLOAD_DIR:
            old_path.unlink(missing_ok=True)

    return jsonify(row_to_response(updated_row))


@app.post("/api/animes")
def save_anime():
    body = request.get_json(silent=True) or {}
    if body.get("id") and not is_admin_authenticated():
        return jsonify({"error": "Somente Admin pode editar animes existentes"}), 403

    try:
        payload = normalize_payload(body)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    now = now_iso()

    conn = get_db_connection()
    anime_id = payload.get("id")

    if anime_id:
        existing = conn.execute("SELECT id, number FROM animes WHERE id = ?", (anime_id,)).fetchone()
        if not existing:
            conn.close()
            return jsonify({"error": "Anime nao encontrado"}), 404

        payload["number"] = int(existing["number"])
        payload_json = json.dumps(payload, ensure_ascii=False)

        conn.execute(
            """
            UPDATE animes
            SET number = ?, title = ?, image_url = ?, payload_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (payload["number"], payload["title"], payload["image_public_url"], payload_json, now, anime_id),
        )
    else:
        max_row = conn.execute("SELECT COALESCE(MAX(number), 0) AS max_number FROM animes").fetchone()
        payload["number"] = int(max_row["max_number"]) + 1
        payload_json = json.dumps(payload, ensure_ascii=False)

        cur = conn.execute(
            """
            INSERT INTO animes (number, title, image_url, payload_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (payload["number"], payload["title"], payload["image_public_url"], payload_json, now, now),
        )
        anime_id = cur.lastrowid

    conn.commit()
    row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    return jsonify(row_to_response(row))


@app.delete("/api/animes/<int:anime_id>")
def delete_anime(anime_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    conn = get_db_connection()
    row = conn.execute("SELECT number, payload_json FROM animes WHERE id = ?", (anime_id,)).fetchone()

    if row:
        payload = json.loads(row["payload_json"])
        image_local_path = as_clean_text(payload.get("image_local_path"))
        if image_local_path:
            image_path = Path(image_local_path)
            if image_path.exists() and image_path.is_file() and image_path.parent == UPLOAD_DIR:
                image_path.unlink(missing_ok=True)

    conn.execute("DELETE FROM animes WHERE id = ?", (anime_id,))

    if row:
        removed_number = int(row["number"])
        now = now_iso()
        following_rows = conn.execute(
            "SELECT id, number, payload_json FROM animes WHERE number > ? ORDER BY number ASC",
            (removed_number,),
        ).fetchall()

        for following in following_rows:
            updated_number = int(following["number"]) - 1
            payload = json.loads(following["payload_json"])
            payload["number"] = updated_number
            conn.execute(
                "UPDATE animes SET number = ?, payload_json = ?, updated_at = ? WHERE id = ?",
                (updated_number, json.dumps(payload, ensure_ascii=False), now, int(following["id"])),
            )

    conn.commit()
    conn.close()
    return jsonify({"ok": True})


def post_to_discord(webhook_url, content, image_local_path=""):
    use_file_upload = bool(image_local_path) and not image_local_path.startswith("http")

    if use_file_upload:
        image_path = Path(image_local_path)
        if image_path.exists() and image_path.is_file():
            with image_path.open("rb") as image_file:
                response = requests.post(
                    webhook_url,
                    data={"payload_json": json.dumps({"content": content}, ensure_ascii=False)},
                    files={"file": (image_path.name, image_file, "application/octet-stream")},
                    timeout=20,
                )
        else:
            use_file_upload = False

    if not use_file_upload:
        response = requests.post(
            webhook_url,
            json={"content": content},
            timeout=15,
        )

    if response.status_code >= 400:
        try:
            details = response.json()
        except ValueError:
            details = response.text
        raise RuntimeError(f"Discord retornou erro {response.status_code}: {details}")


def post_image_to_discord(webhook_url, image_local_path):
    if not image_local_path:
        return

    image_path = Path(image_local_path)
    if not image_path.exists() or not image_path.is_file():
        return

    with image_path.open("rb") as image_file:
        response = requests.post(
            webhook_url,
            data={"payload_json": json.dumps({"content": ""}, ensure_ascii=False)},
            files={"file": (image_path.name, image_file, "application/octet-stream")},
            timeout=20,
        )

    if response.status_code >= 400:
        try:
            details = response.json()
        except ValueError:
            details = response.text
        raise RuntimeError(f"Discord retornou erro {response.status_code}: {details}")


def resolve_local_image_path(image_local_path):
    raw = as_clean_text(image_local_path)
    if not raw:
        return ""

    candidate = Path(raw)
    if not candidate.is_absolute():
        candidate = BASE_DIR / candidate

    return str(candidate)


def post_text_to_discord(webhook_url, content):
    response = requests.post(
        webhook_url,
        json={"content": content},
        timeout=15,
    )

    if response.status_code >= 400:
        try:
            details = response.json()
        except ValueError:
            details = response.text
        raise RuntimeError(f"Discord retornou erro {response.status_code}: {details}")


def post_separator_to_discord(webhook_url):
    separator = "▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂"
    post_text_to_discord(webhook_url, separator)


def split_content_for_discord(content, max_len=1900):
    if len(content) <= max_len:
        return [content]

    chunks = []
    current = ""

    for paragraph in content.split("\n\n"):
        piece = paragraph.strip("\n")
        if not piece:
            continue

        candidate = piece if not current else f"{current}\n\n{piece}"
        if len(candidate) <= max_len:
            current = candidate
            continue

        if current:
            chunks.append(current)
            current = ""

        if len(piece) <= max_len:
            current = piece
            continue

        lines = piece.split("\n")
        line_buffer = ""
        for line in lines:
            line_candidate = line if not line_buffer else f"{line_buffer}\n{line}"
            if len(line_candidate) <= max_len:
                line_buffer = line_candidate
                continue

            if line_buffer:
                chunks.append(line_buffer)
                line_buffer = ""

            while len(line) > max_len:
                chunks.append(line[:max_len])
                line = line[max_len:]
            line_buffer = line

        if line_buffer:
            current = line_buffer

    if current:
        chunks.append(current)

    return chunks


def send_payload_to_discord(webhook_url, payload, stage_delays=None):
    text_groups = build_delivery_text_groups(payload)
    main_text_chunks = text_groups["main_text_chunks"]
    secondary_text_chunks = text_groups["secondary_text_chunks"]
    links_chunks = text_groups["links_chunks"]
    stage_delays = stage_delays or DELIVERY_DELAY_DEFAULTS

    image_local_path = as_clean_text(payload.get("image_local_path"))
    interstitial_image_path = (
        as_clean_text(payload.get("links_separator_image_local_path"))
        or as_clean_text(get_setting("links_separator_image_local_path", ""))
    )
    if not interstitial_image_path:
        default_logo_path = UPLOAD_DIR / "logo_links.png"
        if default_logo_path.exists() and default_logo_path.is_file():
            interstitial_image_path = str(default_logo_path)
    interstitial_image_path = resolve_local_image_path(interstitial_image_path)

    if image_local_path:
        post_image_to_discord(webhook_url, image_local_path)
        if main_text_chunks or secondary_text_chunks:
            sleep_for_delivery_stage(stage_delays, "delay_image_to_text1")

    for chunk in main_text_chunks:
        post_text_to_discord(webhook_url, chunk)

    if secondary_text_chunks:
        if main_text_chunks:
            sleep_for_delivery_stage(stage_delays, "delay_text1_to_text2")
        for chunk in secondary_text_chunks:
            post_text_to_discord(webhook_url, chunk)
        if links_chunks and interstitial_image_path:
            post_image_to_discord(webhook_url, interstitial_image_path)

    sleep_for_delivery_stage(stage_delays, "delay_text2_to_separator")
    post_separator_to_discord(webhook_url)


def build_send_simulation(payload, stage_delays=None):
    text_groups = build_delivery_text_groups(payload)
    main_text_chunks = text_groups["main_text_chunks"]
    secondary_text_chunks = text_groups["secondary_text_chunks"]
    links_chunks = text_groups["links_chunks"]
    stage_delays = stage_delays or DELIVERY_DELAY_DEFAULTS

    image_local_path = as_clean_text(payload.get("image_local_path"))
    interstitial_image_path = (
        as_clean_text(payload.get("links_separator_image_local_path"))
        or as_clean_text(get_setting("links_separator_image_local_path", ""))
    )
    if not interstitial_image_path:
        default_logo_path = UPLOAD_DIR / "logo_links.png"
        if default_logo_path.exists() and default_logo_path.is_file():
            interstitial_image_path = str(default_logo_path)
    interstitial_image_path = resolve_local_image_path(interstitial_image_path)

    events = []
    elapsed = 0

    if image_local_path:
        events.append({"at_seconds": elapsed, "kind": "image", "label": "Imagem principal", "count": 1})

    if image_local_path and (main_text_chunks or secondary_text_chunks):
        delay = normalize_delivery_delay(stage_delays.get("delay_image_to_text1"), DELIVERY_DELAY_DEFAULTS["delay_image_to_text1"])
        elapsed += delay
        events.append({"at_seconds": elapsed, "kind": "delay", "label": "Delay Imagem -> Informativo", "seconds": delay})

    if main_text_chunks:
        events.append(
            {
                "at_seconds": elapsed,
                "kind": "text",
                "label": "Bloco Informativo",
                "count": len(main_text_chunks),
            }
        )

    if secondary_text_chunks:
        if main_text_chunks:
            delay = normalize_delivery_delay(stage_delays.get("delay_text1_to_text2"), DELIVERY_DELAY_DEFAULTS["delay_text1_to_text2"])
            elapsed += delay
            events.append(
                {
                    "at_seconds": elapsed,
                    "kind": "delay",
                    "label": "Delay Informativo -> Descritivo",
                    "seconds": delay,
                }
            )

        events.append(
            {
                "at_seconds": elapsed,
                "kind": "text",
                "label": "Bloco Descritivo",
                "count": len(secondary_text_chunks),
            }
        )
        if links_chunks and interstitial_image_path:
            events.append({"at_seconds": elapsed, "kind": "image", "label": "Imagem separadora de links", "count": 1})

    delay = normalize_delivery_delay(stage_delays.get("delay_text2_to_separator"), DELIVERY_DELAY_DEFAULTS["delay_text2_to_separator"])
    elapsed += delay
    events.append({"at_seconds": elapsed, "kind": "delay", "label": "Delay Descritivo -> Separador", "seconds": delay})
    events.append({"at_seconds": elapsed, "kind": "separator", "label": "Mensagem separadora", "count": 1})

    total_messages = sum(int(item.get("count") or 0) for item in events if item.get("kind") in {"text", "image", "separator"})
    return {
        "events": events,
        "estimated_total_seconds": elapsed,
        "estimated_total_messages": total_messages,
    }


def schedule_job_to_response(row):
    return {
        "id": int(row["id"]),
        "anime_id": int(row["anime_id"]),
        "anime_number": int(row["anime_number"] or 0),
        "anime_title": as_clean_text(row["anime_title"]),
        "run_at": as_clean_text(row["run_at"]),
        "status": as_clean_text(row["status"]),
        "attempts": int(row["attempts"] or 0),
        "executed_at": as_clean_text(row["executed_at"]),
        "last_error": as_clean_text(row["last_error"]),
        "created_at": as_clean_text(row["created_at"]),
        "updated_at": as_clean_text(row["updated_at"]),
    }


def queue_schedule_jobs(ids, run_at_iso, config):
    config_snapshot = {
        "delivery_mode": config.get("delivery_mode"),
        "webhook_url": config.get("webhook_url"),
        "bot_token": config.get("bot_token"),
        "bot_guild_id": config.get("bot_guild_id"),
        "bot_channel_id": config.get("bot_channel_id"),
        "bot_enabled": bool(config.get("bot_enabled")),
        "delay_image_to_text1": int(config.get("delay_image_to_text1") or DELIVERY_DELAY_DEFAULTS["delay_image_to_text1"]),
        "delay_text1_to_text2": int(config.get("delay_text1_to_text2") or DELIVERY_DELAY_DEFAULTS["delay_text1_to_text2"]),
        "delay_text2_to_separator": int(config.get("delay_text2_to_separator") or DELIVERY_DELAY_DEFAULTS["delay_text2_to_separator"]),
    }
    now = now_iso()

    conn = get_db_connection()
    existing_rows = conn.execute(
        f"SELECT id FROM animes WHERE id IN ({','.join(['?'] * len(ids))})",
        ids,
    ).fetchall()
    existing_ids = {int(item["id"]) for item in existing_rows}
    missing_ids = [int(item_id) for item_id in ids if int(item_id) not in existing_ids]
    if missing_ids:
        conn.close()
        raise ValueError(f"Anime(s) não encontrado(s): {', '.join(str(item) for item in missing_ids)}")

    created_ids = []
    for anime_id in ids:
        cur = conn.execute(
            """
            INSERT INTO scheduled_publications (anime_id, run_at, status, delivery_config_json, result_json, last_error, attempts, executed_at, created_at, updated_at)
            VALUES (?, ?, 'pending', ?, NULL, '', 0, NULL, ?, ?)
            """,
            (int(anime_id), run_at_iso, json.dumps(config_snapshot, ensure_ascii=False), now, now),
        )
        created_ids.append(int(cur.lastrowid))

    conn.commit()
    conn.close()
    return created_ids


def run_pending_schedules_once():
    now = now_iso()
    conn = get_db_connection()
    due_rows = conn.execute(
        """
        SELECT id, anime_id, run_at, delivery_config_json
        FROM scheduled_publications
        WHERE status = 'pending' AND run_at <= ?
        ORDER BY run_at ASC, id ASC
        LIMIT 6
        """,
        (now,),
    ).fetchall()
    conn.close()

    for job in due_rows:
        job_id = int(job["id"])
        anime_id = int(job["anime_id"])
        lock_conn = get_db_connection()
        updated = lock_conn.execute(
            "UPDATE scheduled_publications SET status = 'running', attempts = attempts + 1, updated_at = ? WHERE id = ? AND status = 'pending'",
            (now_iso(), job_id),
        )
        lock_conn.commit()
        lock_conn.close()

        if updated.rowcount != 1:
            continue

        try:
            config = json.loads(job["delivery_config_json"] or "{}")
            row_conn = get_db_connection()
            anime_row = row_conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
            row_conn.close()
            if not anime_row:
                raise ValueError(f"Anime {anime_id} não encontrado para agendamento")

            result = send_anime_row(anime_row, config)
            done_conn = get_db_connection()
            done_conn.execute(
                """
                UPDATE scheduled_publications
                SET status = 'sent', result_json = ?, last_error = '', executed_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (json.dumps(result, ensure_ascii=False), now_iso(), now_iso(), job_id),
            )
            done_conn.commit()
            done_conn.close()
        except Exception as exc:  # pylint: disable=broad-except
            fail_conn = get_db_connection()
            fail_conn.execute(
                """
                UPDATE scheduled_publications
                SET status = 'error', last_error = ?, result_json = NULL, executed_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (str(exc), now_iso(), now_iso(), job_id),
            )
            fail_conn.commit()
            fail_conn.close()


def schedule_worker_loop():
    while True:
        try:
            run_pending_schedules_once()
        except Exception as exc:  # pylint: disable=broad-except
            app.logger.exception("Falha no worker de agendamento: %s", exc)
        time.sleep(SCHEDULE_POLL_INTERVAL_SECONDS)


def start_schedule_worker():
    worker = threading.Thread(target=schedule_worker_loop, name="schedule-worker", daemon=True)
    worker.start()


@app.post("/api/send/<int:anime_id>")
def send_one(anime_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    config = get_delivery_config(body)
    if config["delivery_mode"] == "webhook" and not config["webhook_url"]:
        return jsonify({"error": "Informe a URL do webhook"}), 400
    if config["delivery_mode"] == "bot":
        if not config["bot_token"]:
            return jsonify({"error": "Informe o token do bot"}), 400
        if not config["bot_channel_id"]:
            return jsonify({"error": "Informe o ID do canal"}), 400

    conn = get_db_connection()
    row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    if not row:
        return jsonify({"error": "Anime nao encontrado"}), 404

    try:
        result = send_anime_row(row, config)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.post("/api/send-batch")
def send_batch():
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    ids = body.get("ids") or []
    config = get_delivery_config(body)

    if config["delivery_mode"] == "webhook" and not config["webhook_url"]:
        return jsonify({"error": "Informe a URL do webhook"}), 400
    if config["delivery_mode"] == "bot":
        if not config["bot_token"]:
            return jsonify({"error": "Informe o token do bot"}), 400
        if not config["bot_channel_id"]:
            return jsonify({"error": "Informe o ID do canal"}), 400
    if not ids:
        return jsonify({"error": "Nenhum anime selecionado"}), 400

    conn = get_db_connection()
    rows = conn.execute(
        f"SELECT * FROM animes WHERE id IN ({','.join(['?'] * len(ids))}) ORDER BY number ASC", ids
    ).fetchall()
    conn.close()

    if not rows:
        return jsonify({"error": "Nenhum anime encontrado"}), 404

    sent = 0
    failures = []

    for row in rows:
        try:
            send_anime_row(row, config)
            sent += 1
        except Exception as exc:  # pylint: disable=broad-except
            failures.append({"id": row["id"], "title": row["title"], "error": str(exc)})

    return jsonify({"sent": sent, "failed": failures, "total": len(rows)})


@app.post("/api/publications/<int:anime_id>/refresh")
def refresh_publication(anime_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    config = get_delivery_config(body)

    conn = get_db_connection()
    row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    if not row:
        return jsonify({"error": "Anime nao encontrado"}), 404

    try:
        delete_anime_publication(row, config)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    conn = get_db_connection()
    refreshed_row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    try:
        result = send_anime_row(refreshed_row, config)
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.delete("/api/publications/<int:anime_id>")
def delete_publication(anime_id):
    unauthorized = require_admin_api()
    if unauthorized:
        return unauthorized

    body = request.get_json(silent=True) or {}
    config = get_delivery_config(body)

    conn = get_db_connection()
    row = conn.execute("SELECT * FROM animes WHERE id = ?", (anime_id,)).fetchone()
    conn.close()

    if not row:
        return jsonify({"error": "Anime nao encontrado"}), 404

    try:
        result = delete_anime_publication(row, config)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:  # pylint: disable=broad-except
        return jsonify({"error": str(exc)}), 502

    return jsonify({"ok": True, **result})


@app.post("/api/client-log")
def client_log():
    body = request.get_json(silent=True) or {}
    level = str(body.get("level") or "error").lower()
    message = str(body.get("message") or "Log de cliente sem mensagem").strip()
    extra = body.get("extra") if isinstance(body.get("extra"), dict) else {}
    safe_extra = mask_sensitive_text(json.dumps(extra, ensure_ascii=False))

    line = f"CLIENT level={level} message={message} extra={safe_extra}"
    if level in {"warn", "warning"}:
        app.logger.warning(line)
    elif level == "info":
        app.logger.info(line)
    else:
        app.logger.error(line)

    return jsonify({"ok": True})


if __name__ == "__main__":
    debug_mode = True
    init_db()
    if (not debug_mode) or os.environ.get("WERKZEUG_RUN_MAIN") == "true":
        start_schedule_worker()
    app.run(host="127.0.0.1", port=5000, debug=debug_mode)
