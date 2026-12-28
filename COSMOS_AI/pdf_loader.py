import hashlib
import re
from pathlib import Path

from pypdf import PdfReader

from config import PDF_DIR


def _chunk_page(text, chunk_size=950, overlap=140):
    text = re.sub(r"\s+", " ", (text or "").replace("\x00", " ")).strip()
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            boundary = text.rfind(" ", start, end)
            if boundary > start + chunk_size // 2:
                end = boundary
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(start + 1, end - overlap)
    return chunks


def index_pdf(path, database):
    path = Path(path)
    reader = PdfReader(str(path), strict=True)
    if reader.is_encrypted:
        raise ValueError("Password-protected PDFs are not supported.")

    file_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    documents, metadatas, ids = [], [], []
    for page_number, page in enumerate(reader.pages, start=1):
        for chunk_number, chunk in enumerate(
            _chunk_page(page.extract_text() or ""), start=1
        ):
            item_id = hashlib.sha256(
                f"{path.name}:{file_hash}:{page_number}:{chunk_number}".encode()
            ).hexdigest()
            documents.append(chunk)
            metadatas.append(
                {
                    "source": path.name,
                    "page": page_number,
                    "chunk": chunk_number,
                    "document_hash": file_hash,
                }
            )
            ids.append(item_id)

    if not documents:
        raise ValueError("No searchable text was found in this PDF.")

    # Save the new version before removing old chunks so failed indexing does
    # not make an already indexed copy of this PDF disappear.
    added = database.add_documents(documents, metadatas, ids)
    database.collection.delete(
        where={
            "$and": [
                {"source": path.name},
                {"document_hash": {"$ne": file_hash}},
            ]
        }
    )
    return {
        "name": path.name,
        "pages": len(reader.pages),
        "chunks": len(documents),
        "added_chunks": added,
        "document_hash": file_hash,
    }


def index_existing_pdfs(database):
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    indexed = []
    for path in sorted(PDF_DIR.glob("*.pdf")):
        indexed.append(index_pdf(path, database))
    return indexed

