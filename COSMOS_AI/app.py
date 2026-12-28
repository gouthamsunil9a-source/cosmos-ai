import json
import sqlite3
import uuid
from datetime import datetime, timezone
from functools import lru_cache
from urllib.parse import quote, urlparse

from flask import Flask, jsonify, render_template, request
import requests
from werkzeug.utils import secure_filename

from chatbot import RAGChatbot
from config import (
    FLASK_SECRET_KEY,
    MAX_UPLOAD_BYTES,
    NASA_IMAGES_API,
    OLLAMA_MODEL,
    PDF_DIR,
    PROJECT_DIR,
    SQLITE_PATH,
)
from database import KnowledgeDatabase
from pdf_loader import index_existing_pdfs, index_pdf
from planet_data import PLANETS

app = Flask(__name__)
app.config.update(
    SECRET_KEY=FLASK_SECRET_KEY,
    MAX_CONTENT_LENGTH=MAX_UPLOAD_BYTES + 1024 * 1024,
    JSON_SORT_KEYS=False,
)
PDF_DIR.mkdir(parents=True, exist_ok=True)
db = KnowledgeDatabase()
chatbot = RAGChatbot(db)


def _connect():
    connection = sqlite3.connect(SQLITE_PATH, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _init_sqlite():
    with _connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                saved INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL REFERENCES conversations(id)
                    ON DELETE CASCADE,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                sources_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );
            """
        )


def _now():
    return datetime.now(timezone.utc).isoformat()


def _json_message(row):
    return {
        "id": row["id"],
        "role": row["role"],
        "content": row["content"],
        "sources": json.loads(row["sources_json"]),
        "created_at": row["created_at"],
    }


def _get_conversation(connection, conversation_id):
    return connection.execute(
        "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
    ).fetchone()


@app.get("/")
def home():
    return render_template("home.html")


@app.get("/chat")
def chat_page():
    return render_template("index.html")


@app.get("/solar-system")
def solar_system_page():
    return render_template("solar_system.html")


@app.get("/explorer")
def explorer_page():
    return render_template("explorer.html")


@app.get("/journey")
def journey_page():
    return render_template("journey.html")


@app.get("/knowledge")
def knowledge_page():
    return render_template("knowledge.html")


@app.get("/settings")
def settings_page():
    return render_template("settings.html")


@app.get("/api/health")
def health():
    ollama_status = "unknown"
    try:
        response = requests.get("http://127.0.0.1:11434/api/tags", timeout=2)
        ollama_status = "connected" if response.ok else "unavailable"
    except Exception:
        ollama_status = "unavailable"
    return jsonify(
        {
            "status": "ready",
            "vector_database": "ChromaDB",
            "indexed_chunks": db.collection.count(),
            "ollama": ollama_status,
            "model": OLLAMA_MODEL,
        }
    )


def _nasa_image_url(item):
    for link in item.get("links", []):
        href = link.get("href", "")
        host = urlparse(href).hostname
        if (
            link.get("render") == "image"
            and host == "images-assets.nasa.gov"
            and urlparse(href).scheme in {"http", "https"}
        ):
            return href.replace("http://", "https://", 1)
    return None


@lru_cache(maxsize=48)
def _search_nasa_images(query, page):
    response = requests.get(
        NASA_IMAGES_API,
        params={"q": query, "media_type": "image", "page": page},
        timeout=(5, 20),
    )
    response.raise_for_status()
    payload = response.json()
    collection = payload.get("collection", {})
    items = []
    for entry in collection.get("items", []):
        metadata = next(iter(entry.get("data", [])), {})
        if metadata.get("media_type") != "image":
            continue
        image_url = _nasa_image_url(entry)
        if not image_url:
            continue
        items.append(
            {
                "id": metadata.get("nasa_id", ""),
                "record_url": (
                    f"https://images.nasa.gov/details/{quote(metadata['nasa_id'], safe='')}"
                    if metadata.get("nasa_id")
                    else "https://images.nasa.gov/"
                ),
                "title": metadata.get("title", "Untitled NASA image"),
                "description": (
                    metadata.get("description_508")
                    or metadata.get("description")
                    or "NASA image from its public media library."
                )[:600],
                "date": metadata.get("date_created", ""),
                "image_url": image_url,
                "source_url": entry.get("href", ""),
                "creator": metadata.get("secondary_creator", "") or metadata.get("center", ""),
                "source": "NASA Image and Video Library",
            }
        )
    return items[:24], collection.get("metadata", {}).get("total_hits", 0)


@app.get("/api/nasa/search")
def nasa_search():
    query = request.args.get("q", "galaxy").strip()
    if not query or len(query) > 120:
        return jsonify({"error": "Search must contain 1–120 characters."}), 400
    try:
        page = int(request.args.get("page", "1"))
    except ValueError:
        return jsonify({"error": "Page must be a positive number."}), 400
    if not 1 <= page <= 50:
        return jsonify({"error": "Page must be between 1 and 50."}), 400
    try:
        images, total = _search_nasa_images(query, page)
    except (requests.RequestException, ValueError) as exc:
        app.logger.warning("NASA image search failed: %s", exc)
        return jsonify({"error": "NASA's image library is temporarily unavailable."}), 502
    return jsonify({"query": query, "page": page, "total": total, "items": images})


@app.get("/api/nasa/featured")
def nasa_featured():
    try:
        images, _total = _search_nasa_images("James Webb nebula", 1)
    except (requests.RequestException, ValueError) as exc:
        app.logger.warning("NASA featured image request failed: %s", exc)
        return jsonify({"error": "NASA's image library is temporarily unavailable."}), 502
    if not images:
        return jsonify({"error": "NASA did not return a featured image."}), 502
    return jsonify(images[0])


@app.get("/api/planets")
def planets():
    return jsonify(PLANETS)


@app.get("/api/conversations")
def list_conversations():
    with _connect() as connection:
        rows = connection.execute(
            """SELECT c.id, c.title, c.saved, c.created_at, c.updated_at,
                      (SELECT COUNT(*) FROM messages m
                       WHERE m.conversation_id = c.id) AS message_count
               FROM conversations c ORDER BY c.saved DESC, c.updated_at DESC"""
        ).fetchall()
    return jsonify([dict(row) for row in rows])


@app.post("/api/conversations")
def create_conversation():
    conversation_id = str(uuid.uuid4())
    title = "New conversation"
    now = _now()
    with _connect() as connection:
        connection.execute(
            "INSERT INTO conversations (id, title, created_at, updated_at) "
            "VALUES (?, ?, ?, ?)",
            (conversation_id, title, now, now),
        )
    return jsonify({"id": conversation_id, "title": title, "created_at": now}), 201


@app.get("/api/conversations/<conversation_id>")
def get_conversation(conversation_id):
    with _connect() as connection:
        conversation = _get_conversation(connection, conversation_id)
        if conversation is None:
            return jsonify({"error": "Conversation not found."}), 404
        messages = connection.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY rowid",
            (conversation_id,),
        ).fetchall()
    return jsonify(
        {
            "conversation": dict(conversation),
            "messages": [_json_message(row) for row in messages],
        }
    )


@app.patch("/api/conversations/<conversation_id>")
def rename_conversation(conversation_id):
    payload = request.get_json(silent=True) or {}
    fields = []
    values = []
    if "title" in payload:
        title = str(payload.get("title", "")).strip()
        if not title or len(title) > 100:
            return jsonify({"error": "Title must be 1–100 characters."}), 400
        fields.append("title = ?")
        values.append(title)
    if "saved" in payload:
        fields.append("saved = ?")
        values.append(1 if payload["saved"] else 0)
    if not fields:
        return jsonify({"error": "Provide a title or saved state."}), 400
    fields.append("updated_at = ?")
    values.extend([_now(), conversation_id])
    with _connect() as connection:
        cursor = connection.execute(
            f"UPDATE conversations SET {', '.join(fields)} WHERE id = ?",
            values,
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "Conversation not found."}), 404
    return jsonify({"id": conversation_id, **payload})


@app.delete("/api/conversations/<conversation_id>")
def delete_conversation(conversation_id):
    with _connect() as connection:
        cursor = connection.execute(
            "DELETE FROM conversations WHERE id = ?", (conversation_id,)
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "Conversation not found."}), 404
    return jsonify({"deleted": True})


@app.delete("/api/conversations/<conversation_id>/messages")
def clear_conversation(conversation_id):
    with _connect() as connection:
        if _get_conversation(connection, conversation_id) is None:
            return jsonify({"error": "Conversation not found."}), 404
        connection.execute(
            "DELETE FROM messages WHERE conversation_id = ?", (conversation_id,)
        )
        connection.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (_now(), conversation_id),
        )
    return jsonify({"cleared": True})


@app.post("/api/conversations/<conversation_id>/chat")
def chat(conversation_id):
    payload = request.get_json(silent=True) or {}
    text = payload.get("message", "")
    if not isinstance(text, str) or not text.strip():
        return jsonify({"error": "Enter a message first."}), 400
    text = text.strip()
    if len(text) > 8000:
        return jsonify({"error": "Message is too long (maximum 8,000 characters)."}), 400

    with _connect() as connection:
        conversation = _get_conversation(connection, conversation_id)
        if conversation is None:
            return jsonify({"error": "Conversation not found."}), 404
        history_rows = connection.execute(
            "SELECT role, content FROM messages WHERE conversation_id = ? "
            "ORDER BY rowid",
            (conversation_id,),
        ).fetchall()
        history = []
        for index in range(0, len(history_rows) - 1, 2):
            if (
                history_rows[index]["role"] == "user"
                and history_rows[index + 1]["role"] == "assistant"
            ):
                history.append(
                    {
                        "user_text": history_rows[index]["content"],
                        "assistant_text": history_rows[index + 1]["content"],
                    }
                )
        try:
            answer, sources = chatbot.answer(text, history)
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

        now = _now()
        user_message_id, ai_message_id = str(uuid.uuid4()), str(uuid.uuid4())
        connection.execute(
            "INSERT INTO messages (id, conversation_id, role, content, created_at) "
            "VALUES (?, ?, 'user', ?, ?)",
            (user_message_id, conversation_id, text, now),
        )
        connection.execute(
            "INSERT INTO messages "
            "(id, conversation_id, role, content, sources_json, created_at) "
            "VALUES (?, ?, 'assistant', ?, ?, ?)",
            (ai_message_id, conversation_id, answer, json.dumps(sources), now),
        )
        if conversation["title"] == "New conversation":
            title = text[:48] + ("…" if len(text) > 48 else "")
        else:
            title = conversation["title"]
        connection.execute(
            "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
            (title, now, conversation_id),
        )
    return jsonify(
        {
            "user_message": {
                "id": user_message_id,
                "role": "user",
                "content": text,
                "created_at": now,
            },
            "assistant_message": {
                "id": ai_message_id,
                "role": "assistant",
                "content": answer,
                "sources": sources,
                "created_at": now,
            },
        }
    )


@app.post("/api/conversations/<conversation_id>/regenerate")
def regenerate(conversation_id):
    with _connect() as connection:
        if _get_conversation(connection, conversation_id) is None:
            return jsonify({"error": "Conversation not found."}), 404
        rows = connection.execute(
            "SELECT * FROM messages WHERE conversation_id = ? "
            "ORDER BY rowid DESC LIMIT 2",
            (conversation_id,),
        ).fetchall()
        if len(rows) < 2 or rows[0]["role"] != "assistant" or rows[1]["role"] != "user":
            return jsonify({"error": "There is no last answer to regenerate."}), 400
        question = rows[1]["content"]
        connection.execute("DELETE FROM messages WHERE id = ?", (rows[0]["id"],))
        connection.execute("DELETE FROM messages WHERE id = ?", (rows[1]["id"],))
    with app.test_request_context(json={"message": question}):
        return chat(conversation_id)


def _list_documents():
    stats = db.document_stats()
    documents = []
    for path in sorted(PDF_DIR.glob("*.pdf")):
        try:
            from pypdf import PdfReader

            page_count = len(PdfReader(str(path), strict=True).pages)
        except Exception:
            page_count = None
        indexed = stats.get(path.name)
        documents.append(
            {
                "name": path.name,
                "pages": page_count,
                "chunks": indexed["chunks"] if indexed else 0,
                "status": "indexed" if indexed else "not indexed",
                "uploaded_at": datetime.fromtimestamp(
                    path.stat().st_mtime, timezone.utc
                ).isoformat(),
            }
        )
    return documents


@app.get("/api/documents")
def list_documents():
    return jsonify(_list_documents())


@app.post("/api/documents")
def upload_document():
    upload = request.files.get("file")
    if upload is None or not upload.filename:
        return jsonify({"error": "Choose a PDF file to upload."}), 400
    safe_name = secure_filename(upload.filename)
    if not safe_name or not safe_name.lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF files are accepted."}), 400
    content = upload.stream.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        return jsonify({"error": "PDF must be 25 MB or smaller."}), 413
    if not content.startswith(b"%PDF-"):
        return jsonify({"error": "The uploaded file is not a valid PDF."}), 400

    target = (PDF_DIR / safe_name).resolve()
    if target.parent != PDF_DIR.resolve():
        return jsonify({"error": "Invalid filename."}), 400
    temp_path = target.with_name(f".{uuid.uuid4().hex}.upload")
    previous_content = target.read_bytes() if target.exists() else None
    try:
        temp_path.write_bytes(content)
        temp_path.replace(target)
        result = index_pdf(target, db)
    except Exception as exc:
        if previous_content is None:
            target.unlink(missing_ok=True)
        else:
            target.write_bytes(previous_content)
        return jsonify({"error": f"Could not index PDF: {exc}"}), 422
    finally:
        temp_path.unlink(missing_ok=True)
    return jsonify(result), 201


@app.delete("/api/documents/<path:filename>")
def delete_document(filename):
    safe_name = secure_filename(filename)
    if safe_name != filename or not safe_name.lower().endswith(".pdf"):
        return jsonify({"error": "Invalid document name."}), 400
    target = (PDF_DIR / safe_name).resolve()
    if target.parent != PDF_DIR.resolve() or not target.is_file():
        return jsonify({"error": "Document not found."}), 404
    db.remove_source(safe_name)
    target.unlink()
    return jsonify({"deleted": True})


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify({"error": "Upload is too large. PDFs must be 25 MB or smaller."}), 413


@app.errorhandler(500)
def internal_error(_error):
    app.logger.exception("Unhandled server error")
    return jsonify({"error": "An internal server error occurred."}), 500


_init_sqlite()
try:
    index_existing_pdfs(db)
except Exception:
    app.logger.exception("Could not index existing PDFs")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)

