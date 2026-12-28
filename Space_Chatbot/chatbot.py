import re
import time

import requests
from rich.console import Console, Group
from rich.live import Live
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from config import OLLAMA_MODEL, OLLAMA_URL


class SpaceChatbot:
    def __init__(self, database, console):
        self.database = database
        self.console = console
        self.history = []
        self.last_request = None

    def _is_greeting(self, question):
        normalized = re.sub(r"[^a-z0-9 ]", "", question.lower()).strip()
        return bool(re.match(r"^(hi|hello|hey|good morning|good evening)\b", normalized))

    def clear_memory(self):
        self.history.clear()
        self.last_request = None

    def new_chat(self):
        self.clear_memory()

    def search(self, question, n_results=4):
        try:
            results = self.database.search(question, n_results=n_results)
        except Exception as exc:
            raise RuntimeError(f"Knowledge search failed: {exc}") from exc

        documents = results.get("documents", [[]])[0]
        metadatas = results.get("metadatas", [[]])[0]
        distances = results.get("distances", [[]])[0]

        citations = []
        for document, metadata, distance in zip(documents, metadatas, distances):
            citations.append(
                {
                    "document": document,
                    "source": metadata.get("source", "Unknown PDF"),
                    "page": metadata.get("page", "?"),
                    "distance": distance,
                }
            )
        return citations

    def _build_prompt(self, question, citations):
        context = "\n\n".join(
            f"[Source: {item['source']} - Page {item['page']}]\n{item['document']}"
            for item in citations
        )

        memory = ""
        for turn in self.history[-6:]:
            memory += f"User: {turn['question']}\nAssistant: {turn['answer']}\n"

        return f"""You are a professional Space and Universe AI assistant.
Use ONLY the retrieved PDF context and the recent conversation to answer.
Do not invent facts. If the context does not contain the answer, say:
"I could not find enough information in the space knowledge base."
Keep answers clear and beginner-friendly.
Always include the source PDF name and page number used.

Recent conversation:
{memory or "No previous conversation."}

Retrieved context:
{context or "No relevant context was retrieved."}

Current question:
{question}

Answer:"""

    def answer_question(self, question):
        if self._is_greeting(question):
            answer = "Hello! Ask me anything about space or the universe."
            self.last_request = (question, [], answer)
            self.history.append({"question": question, "answer": answer})
            return answer, []

        citations = self.search(question)
        prompt = self._build_prompt(question, citations)

        try:
            response = requests.post(
                OLLAMA_URL,
                json={
                    "model": OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False,
                },
                timeout=180,
            )
            response.raise_for_status()
            data = response.json()
        except requests.Timeout as exc:
            raise RuntimeError("The AI model took too long to respond.") from exc
        except requests.ConnectionError as exc:
            raise RuntimeError(
                "Cannot connect to Ollama. Start it with 'ollama serve'."
            ) from exc
        except requests.RequestException as exc:
            raise RuntimeError(f"Ollama request failed: {exc}") from exc
        except ValueError as exc:
            raise RuntimeError("Ollama returned an invalid JSON response.") from exc

        answer = data.get("response")
        if not isinstance(answer, str) or not answer.strip():
            raise RuntimeError("Ollama returned an empty answer.")

        answer = answer.strip()
        self.last_request = (question, citations, answer)
        self.history.append({"question": question, "answer": answer})
        return answer, citations

    def regenerate(self):
        if not self.last_request:
            raise RuntimeError("There is no previous answer to regenerate.")
        question, _, _ = self.last_request
        if question in [turn["question"] for turn in self.history]:
            for index in range(len(self.history) - 1, -1, -1):
                if self.history[index]["question"] == question:
                    del self.history[index]
                    break
        return self.answer_question(question)

    def show_history(self):
        if not self.history:
            self.console.print("[yellow]No conversation history yet.[/yellow]")
            return
        for index, turn in enumerate(self.history, start=1):
            self.console.print(
                Panel(
                    f"[bold cyan]User:[/] {turn['question']}\n\n"
                    f"[bold green]AI:[/] {turn['answer']}",
                    title=f"Turn {index}",
                    border_style="bright_blue",
                )
            )

    def print_answer(self, answer, citations):
        self.console.print()
        visible_text = Text()
        with Live(
            console=self.console,
            refresh_per_second=30,
            transient=False,
        ) as live:
            for word in answer.split():
                visible_text.append(word + " ")
                live.update(
                    Panel(
                        visible_text,
                        title="[bold green]SPACE AI[/bold green]",
                        border_style="green",
                        padding=(1, 2),
                    )
                )
                time.sleep(0.012)
        if citations:
            table = Table(title="Source References", border_style="blue")
            table.add_column("Document", style="cyan")
            table.add_column("Page", justify="center")
            table.add_column("Retrieval", style="yellow")
            for item in citations:
                distance = item["distance"]
                if distance is None:
                    label = "Relevance not reported"
                elif distance < 0.35:
                    label = "Strong match"
                elif distance < 0.55:
                    label = "Moderate match"
                else:
                    label = "Limited match"
                table.add_row(
                    item["source"],
                    str(item["page"]),
                    label,
                )
            self.console.print(table)
            self.console.print(
                "[dim]Relevance labels indicate retrieval proximity, not guaranteed answer accuracy.[/dim]"
            )

    def typing_effect(self, answer, delay=0.012):
        for word in answer.split():
            self.console.print(word, end=" ")
            self.console.file.flush()
            time.sleep(delay)

