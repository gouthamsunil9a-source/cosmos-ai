"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const grid = document.getElementById("gallery-grid");
  const input = document.getElementById("gallery-search");
  const searchButton = document.getElementById("gallery-search-button");
  const caption = document.getElementById("gallery-caption");
  const count = document.getElementById("gallery-count");
  const pageLabel = document.getElementById("gallery-page-label");
  const previous = document.getElementById("gallery-prev");
  const next = document.getElementById("gallery-next");
  const dialog = document.getElementById("image-lightbox");
  const lightboxImage = document.getElementById("lightbox-image");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxDescription = document.getElementById("lightbox-description");
  const lightboxSource = document.getElementById("lightbox-source");
  const fallback = "/static/images/image-unavailable.svg";
  let page = 1;
  let total = 0;
  let query = "nebula";
  let searching = false;

  function showSkeletons() {
    grid.replaceChildren();
    for (let index = 0; index < 9; index += 1) {
      const skeleton = document.createElement("div");
      skeleton.className = "gallery-skeleton";
      skeleton.setAttribute("aria-label", "Loading NASA image");
      grid.append(skeleton);
    }
  }

  function openLightbox(item) {
    lightboxImage.src = item.image_url;
    lightboxImage.alt = item.title;
    lightboxImage.onerror = () => {
      lightboxImage.onerror = null;
      lightboxImage.src = fallback;
    };
    lightboxTitle.textContent = item.title;
    lightboxDescription.textContent = item.description;
    lightboxSource.href = item.record_url || item.source_url || "https://images.nasa.gov/";
    dialog.showModal();
  }

  function createCard(item) {
    const card = document.createElement("article");
    card.className = "gallery-card";
    const imageButton = document.createElement("button");
    imageButton.type = "button";
    imageButton.className = "gallery-image-button";
    imageButton.setAttribute("aria-label", `View larger image: ${item.title}`);
    const image = document.createElement("img");
    image.src = item.image_url;
    image.alt = item.title;
    image.loading = "lazy";
    image.onerror = () => {
      image.onerror = null;
      image.src = fallback;
    };
    const open = document.createElement("span");
    open.className = "image-open-indicator";
    open.textContent = "View image ↗";
    imageButton.append(image, open);
    imageButton.addEventListener("click", () => openLightbox(item));

    const copy = document.createElement("div");
    copy.className = "gallery-card-copy";
    const heading = document.createElement("h3");
    heading.textContent = item.title;
    const description = document.createElement("p");
    description.textContent = item.description;
    const credits = document.createElement("div");
    credits.className = "gallery-credit";
    const credit = document.createElement("span");
    credit.textContent = item.creator ? `NASA · ${item.creator}` : "NASA · Image Library";
    const record = document.createElement("a");
    record.href = item.record_url || item.source_url || "https://images.nasa.gov/";
    record.target = "_blank";
    record.rel = "noopener noreferrer";
    record.textContent = "NASA record ↗";
    credits.append(credit, record);
    copy.append(heading, description, credits);
    card.append(imageButton, copy);
    return card;
  }

  async function searchNASA(nextQuery = input.value.trim(), nextPage = 1) {
    const cleaned = nextQuery.trim();
    if (!cleaned || searching) return;
    query = cleaned;
    page = nextPage;
    searching = true;
    searchButton.disabled = true;
    caption.textContent = `Searching NASA for “${query}”…`;
    count.textContent = "";
    pageLabel.textContent = `Page ${page}`;
    previous.disabled = page <= 1;
    next.disabled = true;
    showSkeletons();
    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.query.toLowerCase() === query.toLowerCase());
    });
    try {
      const result = await api(`/api/nasa/search?q=${encodeURIComponent(query)}&page=${page}`);
      total = result.total;
      grid.replaceChildren();
      if (!result.items.length) {
        const message = document.createElement("div");
        message.className = "gallery-error";
        message.textContent = "NASA returned no images for this search. Try another term.";
        grid.append(message);
      } else {
        result.items.forEach((item) => grid.append(createCard(item)));
      }
      caption.textContent = `NASA Image and Video Library · ${query}`;
      count.textContent = `${Number(total).toLocaleString()} results`;
      pageLabel.textContent = `Page ${page}`;
      previous.disabled = page <= 1;
      next.disabled = page * 100 >= total || result.items.length === 0;
    } catch (error) {
      grid.replaceChildren();
      const message = document.createElement("div");
      message.className = "gallery-error";
      message.textContent = `${error.message} Check your internet connection and try again.`;
      grid.append(message);
      caption.textContent = "NASA Image and Video Library";
      toast(error.message);
    } finally {
      searching = false;
      searchButton.disabled = false;
    }
  }

  searchButton.addEventListener("click", () => searchNASA(input.value));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchNASA(input.value);
    }
  });
  document.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      input.value = chip.dataset.query;
      searchNASA(chip.dataset.query);
    });
  });
  previous.addEventListener("click", () => {
    if (page > 1) searchNASA(query, page - 1);
  });
  next.addEventListener("click", () => {
    if (!next.disabled) searchNASA(query, page + 1);
  });
  document.getElementById("lightbox-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  searchNASA(query);
})();
