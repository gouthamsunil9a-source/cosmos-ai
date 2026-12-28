"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const detail = {
    type: document.getElementById("planet-type"),
    name: document.getElementById("planet-name"),
    intro: document.getElementById("planet-intro"),
    stats: document.getElementById("planet-stats"),
    facts: document.getElementById("planet-facts"),
    image: document.getElementById("planet-image"),
    imageLoading: document.getElementById("planet-image-loading"),
    credit: document.getElementById("planet-credit"),
    source: document.getElementById("planet-source-link"),
    ask: document.getElementById("ask-planet"),
  };
  const fallback = "/static/images/image-unavailable.svg";
  const imageCache = new Map();
  let planets = [];

  function addStat(label, value) {
    const cell = document.createElement("div");
    cell.className = "planet-stat";
    const title = document.createElement("small");
    title.textContent = label;
    const content = document.createElement("b");
    content.textContent = value;
    cell.append(title, content);
    detail.stats.append(cell);
  }

  async function loadPlanetImage(planet) {
    detail.imageLoading.hidden = false;
    detail.image.src = fallback;
    detail.image.alt = `Loading NASA image for ${planet.name}`;
    if (imageCache.has(planet.id)) {
      detail.image.src = imageCache.get(planet.id);
      detail.imageLoading.hidden = true;
      return;
    }
    try {
      const result = await api(`/api/nasa/search?q=${encodeURIComponent(planet.image_query)}`);
      if (!result.items.length) throw new Error("No matching NASA image was found.");
      const imageUrl = result.items[0].image_url;
      imageCache.set(planet.id, imageUrl);
      detail.image.alt = `${result.items[0].title} — NASA`;
      detail.image.onload = () => { detail.imageLoading.hidden = true; };
      detail.image.onerror = () => {
        detail.image.onerror = null;
        detail.image.src = fallback;
        detail.imageLoading.hidden = true;
      };
      detail.image.src = imageUrl;
    } catch (error) {
      detail.image.src = fallback;
      detail.image.alt = `NASA image unavailable for ${planet.name}`;
      detail.imageLoading.hidden = true;
      toast(error.message);
    }
  }

  function selectPlanet(planet) {
    document.querySelectorAll(".orbit-planet").forEach((button) => {
      const selected = button.dataset.planet === planet.id;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    detail.type.textContent = planet.type.toUpperCase();
    detail.name.textContent = planet.name;
    detail.intro.textContent = planet.intro;
    detail.stats.replaceChildren();
    addStat("AVERAGE SUN DISTANCE", planet.distance_label);
    addStat("DIAMETER", `${planet.diameter_km.toLocaleString()} km`);
    addStat("ORBITAL PERIOD", planet.orbital_period);
    addStat("ROTATION PERIOD", planet.rotation_period);
    addStat("KNOWN MOONS", `${planet.moons} officially recognized`);
    detail.facts.replaceChildren();
    planet.facts.forEach((fact) => {
      const item = document.createElement("li");
      item.textContent = fact;
      detail.facts.append(item);
    });
    detail.source.href = planet.facts_url;
    detail.credit.innerHTML = "";
    const factsText = document.createTextNode("Facts: ");
    const factsLink = document.createElement("a");
    factsLink.href = planet.facts_url;
    factsLink.target = "_blank";
    factsLink.rel = "noopener noreferrer";
    factsLink.textContent = "NASA Planetary Science";
    const separator = document.createTextNode(" · Moon count: ");
    const moonsLink = document.createElement("a");
    moonsLink.href = planet.moon_url;
    moonsLink.target = "_blank";
    moonsLink.rel = "noopener noreferrer";
    moonsLink.textContent = "NASA moon data";
    detail.credit.append(factsText, factsLink, separator, moonsLink);
    const ask = `Tell me about ${planet.name}: ${planet.intro}`;
    detail.ask.href = `/chat?ask=${encodeURIComponent(ask)}`;
    loadPlanetImage(planet);
  }

  document.querySelectorAll(".orbit-planet").forEach((button) => {
    button.addEventListener("click", () => {
      const planet = planets.find((item) => item.id === button.dataset.planet);
      if (planet) selectPlanet(planet);
    });
  });

  api("/api/planets")
    .then((items) => {
      planets = items;
      const earth = planets.find((planet) => planet.id === "earth");
      if (earth) selectPlanet(earth);
    })
    .catch((error) => toast(`Could not load planet data: ${error.message}`));
})();
