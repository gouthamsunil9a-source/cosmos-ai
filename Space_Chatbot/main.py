from rich.console import Console
from rich.panel import Panel
from rich.align import Align
from rich.text import Text

from chatbot import SpaceChatbot
from config import PDF_DIR
from database import KnowledgeDatabase
from pdf_loader import load_knowledge_base


LOGO = r"""
      .   *        .       .         .
   *       .        .-.
          .       (   )  .-*-.  .        .
       *    .    (___)   |/  \|
   _   .       .     .  /  O  \
  / \  +     *   .      .  _|_   . *
 <   >  __  /|  . *    (  / \  )
  \_/  \__) \|        .  \___/
       /  \       THE UNIVERSE
      /|   |\     & SPACE AI
"""

COMMANDS = """
[bold]/help[/bold]       Show commands
[bold]/clear[/bold]      Clear conversation memory
[bold]/new[/bold]        Start a new conversation
[bold]/history[/bold]    Show conversation history
[bold]/regenerate[/bold] Regenerate the previous answer
[bold]/exit[/bold]       Exit chatbot
"""


def show_welcome(console):
    console.clear()
    logo = Text(LOGO, style="bold cyan")
    console.print(Align.center(logo))
    console.print(
        Align.center(
            Panel(
                "Knowledge Base: Connected\n"
                "Vector Database: ChromaDB\n"
                "AI Model: Llama 3.2\n"
                "Status: Ready",
                title="SPACE & UNIVERSE CHATBOT",
                border_style="bright_cyan",
                expand=False,
            )
        )
    )
    console.print()
    console.print(COMMANDS)


def main():
    console = Console()
    try:
        database = KnowledgeDatabase()
        pdf_count, added_count = load_knowledge_base(database, PDF_DIR)
        console.print(
            f"[green]Ready:[/] loaded {pdf_count} PDF(s); "
            f"{added_count} new chunk(s) indexed."
        )
    except Exception as exc:
        console.print(
            Panel(
                f"[bold red]Startup error:[/] {exc}",
                border_style="red",
                title="Could not start",
            )
        )
        return

    chatbot = SpaceChatbot(database, console)
    show_welcome(console)

    while True:
        try:
            console.print("[cyan]You:[/] ", end="")
            question = console.input()
        except (EOFError, KeyboardInterrupt):
            console.print("\n[bold cyan]Chatbot:[/] Goodbye!")
            break

        question = question.strip()
        if not question:
            continue

        lowered = question.lower()
        if lowered in {"/exit", "exit", "quit"}:
            console.print("[bold cyan]Chatbot:[/] Goodbye!")
            break
        if lowered == "/help":
            console.print(Panel(COMMANDS, title="Commands", border_style="cyan"))
            continue
        if lowered in {"/clear", "/new"}:
            chatbot.new_chat()
            console.print("[yellow]Conversation memory cleared. A new chat is ready.[/yellow]")
            continue
        if lowered == "/history":
            chatbot.show_history()
            continue
        if lowered == "/regenerate":
            try:
                with console.status("[bold cyan]Regenerating answer...[/bold cyan]"):
                    answer, citations = chatbot.regenerate()
                chatbot.print_answer(answer, citations)
            except Exception as exc:
                console.print(f"[bold red]Error:[/] {exc}")
            continue

        console.print(f"[bold cyan][USER][/bold cyan] {question}")
        try:
            with console.status("[bold cyan]Searching knowledge base...[/bold cyan]", spinner="dots"):
                answer, citations = chatbot.answer_question(question)
            chatbot.print_answer(answer, citations)
        except Exception as exc:
            console.print(
                Panel(
                    str(exc),
                    title="Error",
                    border_style="red",
                )
            )


if __name__ == "__main__":
    main()

