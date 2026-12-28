# Space & Universe Terminal Chatbot

A terminal-only RAG chatbot built with Python, ChromaDB, Sentence Transformers,
PyPDF, Ollama, and Rich.

## Setup

Create a virtual environment and install dependencies:

```bash
cd Space_Chatbot
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Install and start Ollama, then ensure the model is available:

```bash
ollama serve
ollama pull llama3.2
```

Place PDF documents in `knowledge_base/PDFs/`. The existing Space & Universe PDF
is included.

## Run

From VS Code terminal:

```bash
cd /home/administrator/Desktop/universe/Space_Chatbot
python3 main.py
```

## Commands

- `/help` - Show commands
- `/clear` - Clear conversation memory
- `/new` - Start a new conversation
- `/history` - Show conversation history
- `/regenerate` - Regenerate the previous answer
- `/exit` - Exit the chatbot
