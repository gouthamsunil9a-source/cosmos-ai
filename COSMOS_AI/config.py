import os
from pathlib import Path


PROJECT_DIR = Path(__file__).resolve().parent
PDF_DIR = PROJECT_DIR / "knowledge_base" / "PDFs"
CHROMA_DIR = PROJECT_DIR / "chroma_db"
SQLITE_PATH = PROJECT_DIR / "cosmos.sqlite3"

OLLAMA_URL = os.getenv("COSMOS_OLLAMA_URL", "http://127.0.0.1:11434/api/generate")
OLLAMA_MODEL = os.getenv("COSMOS_OLLAMA_MODEL", "llama3.2")
EMBEDDING_MODEL = os.getenv("COSMOS_EMBEDDING_MODEL", "all-MiniLM-L6-v2")
NASA_IMAGES_API = "https://images-api.nasa.gov/search"
COLLECTION_NAME = "space_knowledge"
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
MAX_PROMPT_HISTORY = 8
MIN_RETRIEVAL_DISTANCE = 0.62
FLASK_SECRET_KEY = os.getenv("COSMOS_SECRET_KEY", "local-cosmos-ai-development-key")

