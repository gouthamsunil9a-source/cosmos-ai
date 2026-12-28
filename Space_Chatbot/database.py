import chromadb
from chromadb.utils import embedding_functions

from config import CHROMA_DIR, COLLECTION_NAME, EMBEDDING_MODEL


class KnowledgeDatabase:
    def __init__(self):
        CHROMA_DIR.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        self.embedding_function = (
            embedding_functions.SentenceTransformerEmbeddingFunction(
                model_name=EMBEDDING_MODEL
            )
        )
        self.collection = self.client.get_or_create_collection(
            name=COLLECTION_NAME,
            embedding_function=self.embedding_function,
            metadata={"hnsw:space": "cosine"},
        )

    def add_documents(self, documents, metadatas, ids):
        if not documents:
            return 0

        existing = set(
            self.collection.get(ids=ids, include=[]).get("ids", [])
        )
        new_items = [
            (document, metadata, document_id)
            for document, metadata, document_id in zip(documents, metadatas, ids)
            if document_id not in existing
        ]
        if not new_items:
            return 0

        self.collection.upsert(
            documents=[item[0] for item in new_items],
            metadatas=[item[1] for item in new_items],
            ids=[item[2] for item in new_items],
        )
        return len(new_items)

    def search(self, question, n_results=4):
        return self.collection.query(
            query_texts=[question],
            n_results=n_results,
            include=["documents", "metadatas", "distances"],
        )

