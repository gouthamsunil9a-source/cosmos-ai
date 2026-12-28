"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const input = document.getElementById("message-input");
  const sendButton = document.getElementById("send-button");
  const messageList = document.getElementById("messages");
  const welcome = document.getElementById("welcome");
  const chatList = document.getElementById("conversation-list");
  const search = document.getElementById("chat-search");
  let activeConversation = null;
  let conversations = [];
  let busy = false;

  function safeMarkup(value) {
    const escaped = value.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
    return escaped
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  function timestamp(value) {
    return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function makeMessage(role, content, createdAt = new Date().toISOString(), sources = [], id = "") {
    const article = document.createElement("article");
    article.className = `message ${role}`;
    article.dataset.messageId = id;
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "Y" : "✦";
    const body = document.createElement("div");
    body.className = "message-content";
    const meta = document.createElement("div");
    meta.className = "message-meta";
    meta.textContent = `${role === "user" ? "You" : "COSMOS AI"} · ${timestamp(createdAt)}`;
    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.innerHTML = safeMarkup(content);
    body.append(meta, bubble);
    if (role === "assistant") {
      if (sources.length) {
        const sourceList = document.createElement("div");
        sourceList.className = "source-list";
        sources.forEach((source) => {
          const chip = document.createElement("span");
          chip.className = "source-chip";
          chip.textContent = `◇ ${source.source}`;
          const page = document.createElement("small");
          page.textContent = `p. ${source.page} · ${source.distance < 0.45 ? "Strong match" : "Relevant match"}`;
          chip.append(page);
          sourceList.append(chip);
        });
        body.append(sourceList);
        const sourceNote = document.createElement("div");
        sourceNote.className = "source-note";
        sourceNote.textContent = "Retrieval match describes source similarity, not guaranteed answer accuracy.";
        body.append(sourceNote);
      }
      const tools = document.createElement("div");
      tools.className = "message-tools";
      const copy = document.createElement("button");
      copy.className = "tool-button";
      copy.textContent = "▢ Copy";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(content);
          toast("Answer copied to clipboard.");
        } catch {
          toast("Clipboard access is unavailable in this browser.");
        }
      });
      tools.append(copy);
      if (id) {
        const regenerate = document.createElement("button");
        regenerate.className = "tool-button";
        regenerate.textContent = "↻ Regenerate";
        regenerate.addEventListener("click", regenerateLast);
        tools.append(regenerate);
      }
      body.append(tools);
    }
    if (role === "user") article.append(body, avatar);
    else article.append(avatar, body);
    messageList.append(article);
    return article;
  }

  function renderConversationList() {
    if (!chatList) return;
    const needle = (search?.value || "").trim().toLowerCase();
    chatList.replaceChildren();
    const visible = conversations.filter((item) => item.title.toLowerCase().includes(needle));
    visible.forEach((item) => {
      const row = document.createElement("div");
      row.className = `conversation-item${item.id === activeConversation ? " selected" : ""}`;
      const title = document.createElement("span");
      title.className = "conversation-title";
      title.textContent = item.title;
      title.title = "Double-click to rename";
      title.addEventListener("click", () => selectConversation(item.id));
      title.addEventListener("dblclick", () => renameConversation(item));
      const save = document.createElement("button");
      save.className = "conversation-action";
      save.title = item.saved ? "Unsave conversation" : "Save conversation";
      save.textContent = item.saved ? "★" : "☆";
      save.addEventListener("click", () => toggleSaved(item));
      const remove = document.createElement("button");
      remove.className = "conversation-action";
      remove.title = "Delete conversation";
      remove.textContent = "×";
      remove.addEventListener("click", () => deleteConversation(item));
      row.append(title, save, remove);
      chatList.append(row);
    });
  }

  async function refreshConversations() {
    conversations = await api("/api/conversations");
    renderConversationList();
  }

  async function selectConversation(id) {
    try {
      const data = await api(`/api/conversations/${encodeURIComponent(id)}`);
      activeConversation = id;
      messageList.replaceChildren();
      welcome.hidden = data.messages.length > 0;
      data.messages.forEach((message) => makeMessage(
        message.role, message.content, message.created_at, message.sources, message.id,
      ));
      renderConversationList();
      scrollToBottom();
    } catch (error) {
      toast(error.message);
    }
  }

  async function createConversation() {
    const result = await api("/api/conversations", { method: "POST", body: "{}" });
    activeConversation = result.id;
    messageList.replaceChildren();
    welcome.hidden = false;
    await refreshConversations();
  }

  async function renameConversation(item) {
    const title = window.prompt("Rename conversation", item.title);
    if (title === null || !title.trim()) return;
    try {
      await api(`/api/conversations/${encodeURIComponent(item.id)}`, {
        method: "PATCH", body: JSON.stringify({ title: title.trim() }),
      });
      await refreshConversations();
    } catch (error) { toast(error.message); }
  }

  async function toggleSaved(item) {
    try {
      await api(`/api/conversations/${encodeURIComponent(item.id)}`, {
        method: "PATCH", body: JSON.stringify({ saved: !item.saved }),
      });
      await refreshConversations();
    } catch (error) { toast(error.message); }
  }

  async function deleteConversation(item) {
    if (!window.confirm(`Delete “${item.title}” and its messages?`)) return;
    try {
      await api(`/api/conversations/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (activeConversation === item.id) {
        activeConversation = null;
        messageList.replaceChildren();
        welcome.hidden = false;
      }
      await refreshConversations();
    } catch (error) { toast(error.message); }
  }

  function scrollToBottom() {
    const container = document.getElementById("chat-scroll");
    container.scrollTop = container.scrollHeight;
  }

  function setBusy(value) {
    busy = value;
    sendButton.disabled = value || !input.value.trim();
    input.disabled = value;
    if (value) {
      const node = document.createElement("article");
      node.className = "message assistant";
      node.id = "typing-indicator";
      node.innerHTML = '<div class="message-avatar">✦</div><div class="message-content"><div class="message-meta">COSMOS AI · thinking</div><div class="message-bubble"><span class="typing-dots"><i></i><i></i><i></i></span></div></div>';
      messageList.append(node);
      scrollToBottom();
    } else {
      document.getElementById("typing-indicator")?.remove();
      input.disabled = false;
      input.focus();
    }
  }

  async function sendMessage(message = input.value) {
    const text = message.trim();
    if (!text || busy) return;
    if (!activeConversation) {
      try { await createConversation(); }
      catch (error) {
        toast(error.message);
        return;
      }
    }
    welcome.hidden = true;
    input.value = "";
    input.style.height = "auto";
    sendButton.disabled = true;
    const pendingUser = makeMessage("user", text);
    setBusy(true);
    try {
      const result = await api(`/api/conversations/${encodeURIComponent(activeConversation)}/chat`, {
        method: "POST", body: JSON.stringify({ message: text }),
      });
      pendingUser.remove();
      makeMessage(result.user_message.role, result.user_message.content, result.user_message.created_at, [], result.user_message.id);
      makeMessage(result.assistant_message.role, result.assistant_message.content, result.assistant_message.created_at, result.assistant_message.sources, result.assistant_message.id);
      await refreshConversations();
      const followups = document.createElement("div");
      followups.className = "message-tools";
      ["Tell me more", "What evidence supports this?", "Explain it simply"].forEach((suggestion) => {
        const button = document.createElement("button");
        button.className = "tool-button";
        button.textContent = suggestion;
        button.addEventListener("click", () => sendMessage(suggestion));
        followups.append(button);
      });
      messageList.append(followups);
    } catch (error) {
      toast(error.message);
      makeMessage("assistant", `I couldn't complete that request. ${error.message}`);
    } finally {
      setBusy(false);
      scrollToBottom();
    }
  }

  async function regenerateLast() {
    if (!activeConversation || busy) return;
    const assistants = [...messageList.querySelectorAll(".message.assistant")];
    const last = assistants[assistants.length - 1];
    setBusy(true);
    try {
      const result = await api(`/api/conversations/${encodeURIComponent(activeConversation)}/regenerate`, {
        method: "POST", body: "{}",
      });
      if (last) last.remove();
      const message = result.assistant_message;
      makeMessage(message.role, message.content, message.created_at, message.sources, message.id);
    } catch (error) { toast(error.message); }
    finally { setBusy(false); scrollToBottom(); }
  }

  document.getElementById("new-chat")?.addEventListener("click", () => {
    createConversation().catch((error) => toast(error.message));
  });
  document.getElementById("clear-chat")?.addEventListener("click", async () => {
    if (!activeConversation) return;
    if (!window.confirm("Clear all messages in this conversation?")) return;
    try {
      await api(`/api/conversations/${encodeURIComponent(activeConversation)}/messages`, {
        method: "DELETE",
      });
      messageList.replaceChildren();
      welcome.hidden = false;
      await refreshConversations();
      toast("Conversation cleared.");
    } catch (error) { toast(error.message); }
  });
  sendButton?.addEventListener("click", () => sendMessage());
  input?.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
    sendButton.disabled = busy || !input.value.trim();
  });
  input?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
  document.querySelectorAll("[data-prompt]").forEach((card) => {
    card.addEventListener("click", () => sendMessage(card.dataset.prompt));
  });
  search?.addEventListener("input", renderConversationList);
  document.getElementById("pdf-upload")?.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    try {
      await api("/api/documents", { method: "POST", body: form });
      toast(`${file.name} added to your knowledge base.`);
    } catch (error) { toast(error.message); }
    event.target.value = "";
  });

  (async () => {
    try {
      const health = await api("/api/health");
      document.querySelectorAll("[data-model-name]").forEach((element) => {
        element.textContent = health.model;
      });
      const label = document.getElementById("connection-label");
      const dot = document.getElementById("status-dot");
      if (health.ollama === "connected") {
        label.textContent = "Ollama connected";
      } else {
        label.textContent = "Ollama unavailable";
        dot.classList.add("offline");
      }
      await refreshConversations();
      const planetQuestion = new URLSearchParams(window.location.search).get("ask");
      if (planetQuestion) {
        await createConversation();
        window.history.replaceState({}, "", "/chat");
        await sendMessage(planetQuestion);
        return;
      }
      const mostRecent = conversations[0];
      if (mostRecent) await selectConversation(mostRecent.id);
    } catch (error) {
      toast(`COSMOS AI API unavailable: ${error.message}`);
      document.getElementById("connection-label").textContent = "API unavailable";
      document.getElementById("status-dot").classList.add("offline");
    }
  })();
})();
