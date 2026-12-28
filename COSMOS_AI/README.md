# COSMOS AI

Explore the Solar System, browse NASA space imagery, and ask questions about
astronomy with a PDF-grounded AI assistant.

COSMOS AI is a local-first Flask application. Its chat uses ChromaDB for
semantic retrieval, Sentence Transformers for embeddings, PyPDF for document
text, and Ollama for response generation. The site also includes an
interactive Solar System, a NASA image gallery, and a distance journey from
the Sun to Neptune.

## Features

- **PDF-grounded chat:** Ask questions about indexed astronomy PDFs and see
  source document and page citations.
- **Persistent knowledge base:** ChromaDB stores embeddings locally and avoids
  re-indexing unchanged document chunks.
- **Cinematic home page:** NASA Earth imagery, animated space effects, subtle
  pointer parallax, and scroll-revealed exploration sections.
- **Interactive 3D Solar System:** Three.js renders the Sun and orbiting
  planets; select a world for a smooth camera focus, animated distance readout,
  NASA image, and planetary facts.
- **NASA Space Explorer:** Search the public NASA Image and Video Library,
  browse results, and open images with their NASA archive records and available
  creator credits.
- **Interactive Solar System:** Select a planet to see its NASA-linked facts,
  average distance, diameter, orbital and rotation periods, and known moons.
- **Journey through the Solar System:** Play, pause, restart, and change the
  speed of the trip; distances are real averages, but the visualization is
  compressed and not to scale.
- **Conversation management:** Saved chat history with rename, search, delete,
  clear, and regenerate actions.
- **PDF management:** Upload PDFs through the Knowledge Base page; uploads are
  limited to 25 MiB.
- **Responsive interface:** Dark/light themes and layouts for desktop and
  mobile.

## Technology

- Python and Flask
- ChromaDB and Sentence Transformers
- PyPDF
- Ollama (default model: `llama3.2`)
- HTML, CSS, and JavaScript
- Three.js (loaded as an ES module from jsDelivr)
- NASA Image and Video Library API

## Requirements

- Python 3.10 or later
- [Ollama](https://ollama.com/) installed and running locally
- Enough memory and disk space to run the selected language and embedding
  models

## Install

Clone the repository, then change into its project directory:

```bash
git clone <your-repository-url>
cd COSMOS_AI
```

Create a virtual environment and install dependencies:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Download the default Ollama model:

```bash
ollama pull llama3.2
```

If Ollama is not already running, start it in a separate terminal:

```bash
ollama serve
```

## Run

From the project directory, with the virtual environment activated:

```bash
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000) in your browser. The app
binds to the local machine; the Flask development server is intended for local
development, not direct public deployment.

## Configuration

The application works with defaults. Optional environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `COSMOS_OLLAMA_MODEL` | `llama3.2` | Ollama model name |
| `COSMOS_OLLAMA_URL` | `http://127.0.0.1:11434/api/generate` | Ollama generate API URL |
| `COSMOS_EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence Transformers model |
| `COSMOS_SECRET_KEY` | Local development key | Flask session signing key; set a private random value for your environment |

Example (Linux/macOS):

```bash
export COSMOS_OLLAMA_MODEL=llama3.2
export COSMOS_OLLAMA_URL=http://127.0.0.1:11434/api/generate
export COSMOS_EMBEDDING_MODEL=all-MiniLM-L6-v2
export COSMOS_SECRET_KEY='replace-with-a-private-random-value'
```

NASA Image and Video Library search is public and does not require an API key.
NASA image URLs are validated by the backend before being passed to the
browser. NASA archive entries may include third-party material; check the
linked record for specific credit and usage details.

## Add knowledge PDFs

Place PDF files in `knowledge_base/PDFs/` or upload them from the **Knowledge
Base** section in the app. Uploaded files are processed and indexed before the
application reports success. The upload limit is 25 MiB per file.

## Pages

| Page | URL |
| --- | --- |
| Home | `/` |
| Solar System | `/solar-system` |
| Space Explorer | `/explorer` |
| Journey | `/journey` |
| COSMOS AI Chat | `/chat` |
| Knowledge Base | `/knowledge` |
| Settings | `/settings` |

## Project layout

```text
COSMOS_AI/
├── app.py                 # Flask pages and API endpoints
├── chatbot.py             # Retrieval and Ollama response generation
├── config.py              # Paths and environment-backed configuration
├── database.py            # Persistent ChromaDB access
├── pdf_loader.py          # PDF extraction, chunking, and indexing
├── planet_data.py         # Planet facts and orbital distances
├── requirements.txt
├── README.md              # Project overview and setup
├── templates/             # HTML page templates
├── static/                # CSS, JavaScript, and local image fallback
├── knowledge_base/PDFs/   # Local source PDFs
├── chroma_db/             # Persistent vector database
└── cosmos.sqlite3         # Chat history database, created at runtime
```

## Local data and Git

PDFs, ChromaDB data, and `cosmos.sqlite3` are stored locally by the application.
Before publishing or pushing this project, review staged files and only include
documents and database data that you have permission to share. Never commit
private credentials or secrets.

## Troubleshooting

- **Ollama unavailable:** Start `ollama serve`, confirm the configured URL, and
  check that the model is installed with `ollama list`.
- **Model missing:** Run `ollama pull llama3.2`, or set
  `COSMOS_OLLAMA_MODEL` to a model already installed.
- **No relevant answer:** Add an appropriate PDF to the Knowledge Base and wait
  for indexing to complete. The assistant may say when the retrieved library
  does not support an answer.
- **NASA images unavailable:** The gallery and featured image need an internet
  connection to reach NASA's public image service; the app displays a local
  fallback when an image cannot be loaded.
