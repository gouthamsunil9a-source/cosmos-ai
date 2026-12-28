"use strict";

window.Cosmos = (() => {
  const toastRegion = document.getElementById("toast-region");

  async function api(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  }

  function toast(message) {
    if (!toastRegion) return;
    const element = document.createElement("div");
    element.className = "toast";
    element.textContent = message;
    toastRegion.append(element);
    window.setTimeout(() => element.remove(), 3600);
  }

  function setTheme(theme) {
    const selected = theme === "light" ? "light" : "dark";
    document.body.classList.toggle("light-theme", selected === "light");
    localStorage.setItem("cosmos-theme", selected);
    document.querySelectorAll("[data-theme-option]").forEach((button) => {
      button.classList.toggle("active", button.dataset.themeOption === selected);
    });
  }

  setTheme(localStorage.getItem("cosmos-theme") || "dark");
  document.querySelectorAll("[data-theme-option]").forEach((button) => {
    button.addEventListener("click", () => setTheme(button.dataset.themeOption));
  });
  const themeToggle = document.getElementById("theme-toggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      setTheme(document.body.classList.contains("light-theme") ? "dark" : "light");
    });
  }
  const mobileMenu = document.getElementById("mobile-menu");
  if (mobileMenu) {
    mobileMenu.addEventListener("click", () => {
      document.getElementById("sidebar")?.classList.toggle("open");
    });
    document.addEventListener("click", (event) => {
      const sidebar = document.getElementById("sidebar");
      if (sidebar?.classList.contains("open") &&
          !sidebar.contains(event.target) && !mobileMenu.contains(event.target)) {
        sidebar.classList.remove("open");
      }
    });
  }

  const settingsModel = document.querySelector(".settings-value[data-model-name]");
  if (settingsModel) {
    api("/api/health")
      .then((health) => { settingsModel.textContent = health.model; })
      .catch((error) => toast(`Could not load model settings: ${error.message}`));
  }

  return { api, toast, setTheme };
})();
