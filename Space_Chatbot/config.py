from pathlib import Path


PROJECT_DIR = Path(__file__).resolve().parent
PDF_DIR = PROJECT_DIR / "knowledge_base" / "PDFs"
CHROMA_DIR = PROJECT_DIR / "chroma_db"

COLLECTION_NAME = "space_knowledge"
EMBEDDING_MODEL = "all-MiniLM-L6-v2"
OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_MODEL = "llama3.2"

