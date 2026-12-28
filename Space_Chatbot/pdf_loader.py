import hashlib
from pathlib import Path

from pypdf import PdfReader
from rich.progress import Progress, SpinnerColumn, TextColumn


def _clean_text(text):
    return " ".join(text.replace("\x00", " ").split())


def chunk_text(text, chunk_size=900, overlap=150):
    text = _clean_text(text)
    if not text:
        return []

    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end == len(text):
            break
        start = end - overlap
    return chunks


def load_knowledge_base(database, pdf_directory):
    pdf_directory = Path(pdf_directory)
    pdf_files = sorted(
        path for path in pdf_directory.glob("*")
        if path.is_file() and path.suffix.lower() == ".pdf"
    )
    if not pdf_files:
        raise FileNotFoundError(f"No PDF files found in {pdf_directory}")

    added = 0
    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
    ) as progress:
        for pdf_path in pdf_files:
            task = progress.add_task(f"Indexing {pdf_path.name}", total=None)
            pdf_bytes = pdf_path.read_bytes()
            file_hash = hashlib.sha256(pdf_bytes).hexdigest()[:12]
            reader = PdfReader(str(pdf_path))

            documents = []
            metadatas = []
            ids = []
            for page_number, page in enumerate(reader.pages, start=1):
                text = page.extract_text() or ""
                for chunk_number, chunk in enumerate(
                    chunk_text(text), start=1
                ):
                    document_id = hashlib.sha256(
                        f"{pdf_path.name}:{file_hash}:{page_number}:{chunk_number}".encode(
                            "utf-8"
                        )
                    ).hexdigest()
                    documents.append(chunk)
                    metadatas.append(
                        {
                            "source": pdf_path.name,
                            "document_title": pdf_path.stem.replace("_", " "),
                            "page": page_number,
                            "chunk": chunk_number,
                            "document_hash": file_hash,
                        }
                    )
                    ids.append(document_id)

            added += database.add_documents(documents, metadatas, ids)
            progress.remove_task(task)

    return len(pdf_files), added

