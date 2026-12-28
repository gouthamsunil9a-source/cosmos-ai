# COSMOS AI — Space & Universe Assistant

Explore the Solar System, browse NASA space imagery, and ask astronomy
questions using a local PDF-grounded AI assistant. This repository includes a
Flask web app and a separate terminal chatbot.

## COSMOS AI web app

The web app is in [`COSMOS_AI/`](./COSMOS_AI/). It combines:

- PDF question answering with ChromaDB retrieval, Sentence Transformers,
  PyPDF, and Ollama (`llama3.2` by default)
- A cinematic home page with NASA Earth imagery, animated space effects, and
  an interactive Three.js Solar System with selectable planets
- A NASA Image and Video Library gallery
- A controllable journey from the Sun to Neptune
- Conversation history and a local PDF knowledge base

### Run locally

Requirements: Python 3.10+ and [Ollama](https://ollama.com/).

```bash
cd COSMOS_AI
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
ollama pull llama3.2
```

In another terminal, start Ollama if it is not already running:

```bash
ollama serve
```

Start the app:

```bash
cd COSMOS_AI
source .venv/bin/activate
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The app runs locally;
the Flask development server is not intended for public deployment.

See the [COSMOS AI setup guide](./COSMOS_AI/README.md) for configuration,
knowledge-base instructions, available pages, and troubleshooting.

## Terminal chatbot

The separate terminal application is in [`Space_Chatbot/`](./Space_Chatbot/).
See its [README](./Space_Chatbot/README.md) for installation and usage.

## Local data

PDFs, ChromaDB files, and conversation history may contain user data. Review
files before committing or sharing them, and do not publish private documents
or credentials.
