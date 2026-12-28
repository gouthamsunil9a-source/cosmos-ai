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
        existing_ids = set(self.collection.get(ids=ids, include=[]).get("ids", []))
        fresh = [
            (doc, metadata, item_id)
            for doc, metadata, item_id in zip(documents, metadatas, ids)
            if item_id not in existing_ids
        ]
        if fresh:
            self.collection.upsert(
                documents=[item[0] for item in fresh],
                metadatas=[item[1] for item in fresh],
                ids=[item[2] for item in fresh],
            )
        return len(fresh)

    def search(self, question, limit=5):
        total = self.collection.count()
        if total == 0:
            return []
        results = self.collection.query(
            query_texts=[question],
            n_results=min(limit, total),
            include=["documents", "metadatas", "distances"],
        )
        rows = []
        for doc, metadata, distance in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            rows.append(
                {
                    "text": doc,
                    "source": metadata.get("source", "Unknown PDF"),
                    "page": metadata.get("page", "?"),
                    "distance": float(distance),
                }
            )
        return rows

    def documents_for_source(self, source):
        return self.collection.get(
            where={"source": source},
            include=["metadatas"],
        )

    def remove_source(self, source):
        self.collection.delete(where={"source": source})

    def document_stats(self):
        result = self.collection.get(include=["metadatas"])
        stats = {}
        for metadata in result.get("metadatas", []):
            source = metadata.get("source")
            if not source:
                continue
            current = stats.setdefault(
                source,
                {"chunks": 0, "pages": set(), "hash": metadata.get("document_hash")},
            )
            current["chunks"] += 1
            current["pages"].add(metadata.get("page"))
        for value in stats.values():
            value["pages"] = len(value["pages"])
        return stats

