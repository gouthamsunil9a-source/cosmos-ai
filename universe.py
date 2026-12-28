
import chromadb
from chromadb.utils import embedding_functions
from pypdf import PdfReader
import requests
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PDF_PATH = BASE_DIR / "universe_space_knowledge_guide.pdf"
CHROMA_PATH = BASE_DIR / "chroma_db"

# 1. Initialize ChromaDB
client = chromadb.PersistentClient(path=str(CHROMA_PATH))

embedding_function = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="all-MiniLM-L6-v2"
)

collection = client.get_or_create_collection(
    name="space_knowledge",
    embedding_function=embedding_function
)

# 2. Read PDF
def load_pdf():
    reader = PdfReader(str(PDF_PATH))

    documents = []
    metadatas = []
    ids = []

    for page_num, page in enumerate(reader.pages):
        text = page.extract_text() or ""

        # Split text into smaller chunks
        chunks = [
            text[i:i+900]
            for i in range(0, len(text), 750)
            if text[i:i+900].strip()
        ]

        for j, chunk in enumerate(chunks):
            documents.append(chunk)
            metadatas.append({"page": page_num + 1})
            ids.append(f"page_{page_num+1}_chunk_{j}")

    # Store in ChromaDB
    if documents:
        collection.upsert(
            documents=documents,
            metadatas=metadatas,
            ids=ids
        )

    print("Knowledge base loaded successfully!")


# 3. Search relevant information
def search_knowledge(question):
    results = collection.query(
        query_texts=[question],
        n_results=3
    )

    documents = results["documents"][0]
    metadatas = results["metadatas"][0]

    context = ""

    for doc, metadata in zip(documents, metadatas):
        context += (
            f"\nSource: PDF Page {metadata['page']}\n"
            f"{doc}\n"
        )

    return context


# 4. Generate AI answer
def generate_answer(question, context):

    prompt = f"""
    You are a Space and Universe AI assistant.

    Answer the user's question using ONLY the
    information provided in the context.

    If the answer is not available, say:
    I couldn't find enough information in my
    space knowledge base.

    Give simple and beginner-friendly answers.
    Mention the PDF page numbers used.

    Context:
    {context}

    Question:
    {question}

    Answer:
    """

    response = requests.post(
        "http://localhost:11434/api/generate",
        json={
            "model": "llama3.2",
            "prompt": prompt,
            "stream": False
        },
        timeout=180
    )

    response.raise_for_status()
    data = response.json()
    if "response" not in data:
        raise ValueError("Ollama returned an invalid response")

    return data["response"]


# 5. Start chatbot
def start_chatbot():

    print("\n================================")
    print("     SPACE & UNIVERSE CHATBOT")
    print("================================")
    print("Ask anything about space!")
    print("Type 'exit' to stop.\n")

    while True:
        try:
            question = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nChatbot: Goodbye!")
            break

        if question.lower() == "exit":
            print("Chatbot: Goodbye!")
            break

        if not question:
            continue

        normalized_question = re.sub(r"[^a-z0-9 ]", "", question.lower()).strip()
        if (
            normalized_question in {"hi", "hello", "hey", "good morning", "good evening"}
            or re.match(r"^(hi|hello|hey)\b", normalized_question)
        ):
            print("\nChatbot: Hello! Ask me anything about space or the universe.\n")
            continue

        try:
            context = search_knowledge(question)

            answer = generate_answer(question, context)

            print("\nChatbot:", answer, "\n")

        except requests.RequestException as e:
            print("AI connection error:", e)

        except Exception as e:
            print("Error:", e)


# Main program
if __name__ == "__main__":

    if not PDF_PATH.is_file():
        print("PDF file not found!")
    else:
        load_pdf()
        start_chatbot()
