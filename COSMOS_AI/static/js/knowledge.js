"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const list = document.getElementById("document-list");
  const count = document.getElementById("document-count");
  const subtitle = document.getElementById("kb-subtitle");

  function render(documents) {
    count.textContent = String(documents.length);
    subtitle.textContent = documents.length
      ? `${documents.reduce((sum, item) => sum + (item.chunks || 0), 0)} searchable chunks indexed`
      : "No PDF documents have been added yet.";
    list.replaceChildren();
    if (!documents.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Your library is ready. Add a PDF to ground COSMOS AI answers in your own sources.";
      list.append(empty);
      return;
    }
    documents.forEach((docInfo) => {
      const card = document.createElement("article");
      card.className = "document-card";
      const icon = document.createElement("div");
      icon.className = "pdf-icon";
      icon.textContent = "PDF";
      const info = document.createElement("div");
      info.className = "document-info";
      const name = document.createElement("div");
      name.className = "document-name";
      name.textContent = docInfo.name;
      const meta = document.createElement("div");
      meta.className = "document-meta";
      meta.textContent = `${docInfo.pages ?? "?"} pages · ${docInfo.chunks} indexed chunks · Added ${new Date(docInfo.uploaded_at).toLocaleDateString()}`;
      info.append(name, meta);
      const status = document.createElement("span");
      status.className = `document-status${docInfo.status === "indexed" ? "" : " pending"}`;
      status.textContent = docInfo.status;
      const remove = document.createElement("button");
      remove.className = "delete-document";
      remove.type = "button";
      remove.title = "Delete document and indexed chunks";
      remove.textContent = "⌫";
      remove.addEventListener("click", async () => {
        if (!window.confirm(`Delete ${docInfo.name} and its indexed data?`)) return;
        try {
          await api(`/api/documents/${encodeURIComponent(docInfo.name)}`, { method: "DELETE" });
          toast("Document and its vectors deleted.");
          await refresh();
        } catch (error) { toast(error.message); }
      });
      card.append(icon, info, status, remove);
      list.append(card);
    });
  }

  async function refresh() {
    try { render(await api("/api/documents")); }
    catch (error) { subtitle.textContent = error.message; }
  }

  document.getElementById("knowledge-upload")?.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    const button = document.querySelector(".upload-cta");
    if (button) button.classList.add("is-loading");
    try {
      const result = await api("/api/documents", { method: "POST", body: form });
      toast(`Indexed ${result.chunks} chunks from ${result.name}.`);
      await refresh();
    } catch (error) { toast(error.message); }
    finally {
      if (button) button.classList.remove("is-loading");
      event.target.value = "";
    }
  });

  refresh();
})();
