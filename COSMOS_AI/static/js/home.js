"use strict";

const { api, toast } = window.Cosmos;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fallbackImage = "/static/images/image-unavailable.svg";
const threeModuleUrl = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const hero = document.querySelector(".cinema-hero");
const heroPlanet = document.getElementById("hero-planet");
const featuredImage = document.getElementById("featured-image");
const featuredTitle = document.getElementById("featured-title");
const featuredCreator = document.getElementById("featured-creator");
const featuredCredit = document.getElementById("featured-credit");
const stage = document.getElementById("solar-stage-frame");
const canvas = document.getElementById("solar-canvas");
const loadingPanel = document.getElementById("solar-loading");
const fallbackPanel = document.getElementById("solar-fallback");
const selector = document.getElementById("planet-selector");
const info = {
  index: document.getElementById("planet-index"),
  type: document.getElementById("selected-planet-type"),
  name: document.getElementById("selected-planet-name"),
  intro: document.getElementById("selected-planet-intro"),
  distance: document.getElementById("selected-planet-distance"),
  distanceMeter: document.getElementById("distance-meter-fill"),
  au: document.getElementById("selected-planet-au"),
  diameter: document.getElementById("selected-planet-diameter"),
  period: document.getElementById("selected-planet-period"),
  rotation: document.getElementById("selected-planet-rotation"),
  moons: document.getElementById("selected-planet-moons"),
  photo: document.getElementById("planet-photo"),
  image: document.getElementById("selected-planet-image"),
  imageLoader: document.getElementById("planet-photo-loader"),
  source: document.getElementById("selected-planet-source"),
  facts: document.getElementById("selected-planet-facts"),
  ask: document.getElementById("ask-selected-planet"),
};

let planets = [];
let solarScene = null;
let selectedPlanetId = null;
let distanceFrame = 0;
let lastDistanceKm = 0;
let photoRequest = 0;
const photoCache = new Map();

function setupNavigation() {
  const toggle = document.getElementById("cinema-menu-toggle");
  const links = document.getElementById("cinema-links");
  if (!toggle || !links) return;

  const closeMenu = () => {
    links.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
  };
  toggle.addEventListener("click", () => {
    const isOpen = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
  links.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

function setupScrollReveals() {
  const revealItems = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    revealItems.forEach((element) => element.classList.add("is-visible"));
    return;
  }

  document.body.classList.add("motion-ready");
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });
  revealItems.forEach((element) => observer.observe(element));
}

function setupHeroParallax() {
  if (!hero || !heroPlanet || reduceMotion || window.matchMedia("(pointer: coarse)").matches) return;
  let frame = 0;
  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      heroPlanet.style.setProperty("--parallax-x", `${(-x * 15).toFixed(1)}px`);
      heroPlanet.style.setProperty("--parallax-y", `${(-y * 11).toFixed(1)}px`);
    });
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    heroPlanet.style.setProperty("--parallax-x", "0px");
    heroPlanet.style.setProperty("--parallax-y", "0px");
  }, { passive: true });
}

async function loadEarthImage() {
  try {
    const result = await api("/api/nasa/search?q=Earth%20Blue%20Marble%20NASA&page=1");
    const item = result.items?.[0];
    if (!item) throw new Error("NASA returned no Earth images.");

    await new Promise((resolve, reject) => {
      featuredImage.onload = resolve;
      featuredImage.onerror = reject;
      featuredImage.src = item.image_url;
    });
    featuredImage.alt = `${item.title} — NASA`;
    featuredImage.hidden = false;
    document.getElementById("earth-sphere").classList.remove("fallback");
    featuredTitle.textContent = item.title;
    featuredCreator.textContent = item.creator ? `NASA · ${item.creator}` : "NASA · Image and Video Library";
    featuredCredit.href = item.record_url || "https://images.nasa.gov/";
  } catch {
    featuredImage.onerror = null;
    featuredImage.onload = null;
    featuredImage.src = fallbackImage;
    featuredImage.alt = "NASA Earth image unavailable; showing a local visual fallback";
    featuredImage.hidden = true;
    document.getElementById("earth-sphere").classList.add("fallback");
    featuredTitle.textContent = "Earth, our pale blue dot";
    featuredCreator.textContent = "NASA image service temporarily unavailable";
    featuredCredit.href = "https://images.nasa.gov/";
  }
}

function formatDistance(kilometers) {
  if (kilometers >= 1_000_000_000) {
    return `${(kilometers / 1_000_000_000).toFixed(2)} billion km`;
  }
  return `${(kilometers / 1_000_000).toFixed(1)} million km`;
}

function animateDistance(targetKm) {
  cancelAnimationFrame(distanceFrame);
  const startKm = lastDistanceKm;
  const startedAt = performance.now();
  const duration = reduceMotion ? 0 : 850;

  const draw = (now) => {
    const progress = duration ? Math.min((now - startedAt) / duration, 1) : 1;
    const eased = 1 - (1 - progress) ** 4;
    const currentKm = startKm + (targetKm - startKm) * eased;
    info.distance.textContent = formatDistance(currentKm);
    info.distanceMeter.style.width = `${Math.max(1.3, (currentKm / 4_495_100_000) * 100)}%`;
    info.au.textContent = `${(currentKm / 149_597_870.7).toFixed(2)} AU from the Sun on average`;
    if (progress < 1) {
      distanceFrame = requestAnimationFrame(draw);
    } else {
      lastDistanceKm = targetKm;
      info.distance.textContent = formatDistance(targetKm);
    }
  };
  distanceFrame = requestAnimationFrame(draw);
}

function renderPlanetSelector() {
  selector.replaceChildren();
  planets.forEach((planet, index) => {
    const button = document.createElement("button");
    button.className = "planet-select-button";
    button.type = "button";
    button.textContent = planet.name;
    button.dataset.planetId = planet.id;
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", `Focus on ${planet.name}`);
    button.addEventListener("click", () => selectPlanet(planet, index));
    selector.append(button);
  });
}

async function loadPlanetPhoto(planet) {
  const requestId = ++photoRequest;
  info.photo.hidden = false;
  info.image.hidden = true;
  info.imageLoader.hidden = false;
  info.imageLoader.textContent = "Loading NASA image…";
  info.source.href = "https://images.nasa.gov/";
  info.source.textContent = "NASA IMAGE ARCHIVE ↗";

  try {
    const item = photoCache.get(planet.id) ||
      (await api(`/api/nasa/search?q=${encodeURIComponent(planet.image_query)}&page=1`)).items?.[0];
    if (!item) throw new Error(`No NASA image was found for ${planet.name}.`);
    photoCache.set(planet.id, item);
    if (requestId !== photoRequest) return;

    info.image.onload = () => {
      if (requestId !== photoRequest) return;
      info.image.hidden = false;
      info.imageLoader.hidden = true;
    };
    info.image.onerror = () => {
      if (requestId !== photoRequest) return;
      info.imageLoader.textContent = "NASA image could not be loaded.";
    };
    info.image.alt = `${item.title} — NASA`;
    info.source.href = item.record_url || "https://images.nasa.gov/";
    info.image.src = item.image_url;
  } catch (error) {
    if (requestId !== photoRequest) return;
    info.imageLoader.textContent = "NASA image temporarily unavailable.";
    toast(error.message);
  }
}

function clearPlanetSelection() {
  selectedPlanetId = null;
  photoRequest += 1;
  cancelAnimationFrame(distanceFrame);
  if (solarScene) solarScene.focus(null);
  selector.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", "false"));
  info.index.textContent = "00 / 08";
  info.type.textContent = "SELECT A PLANET";
  info.name.textContent = "Your next world awaits.";
  info.intro.textContent = "Select any orbiting planet to move the camera and reveal its distance, scale, and NASA field notes.";
  info.distance.textContent = "—";
  info.distanceMeter.style.width = "0";
  info.au.textContent = "Select a planet to see its average orbital distance";
  info.diameter.textContent = "—";
  info.period.textContent = "—";
  info.rotation.textContent = "—";
  info.moons.textContent = "—";
  info.photo.hidden = true;
  info.facts.hidden = true;
  info.ask.hidden = true;
  lastDistanceKm = 0;
}

function selectPlanet(planet, index = planets.findIndex((item) => item.id === planet.id)) {
  if (!planet) return;
  selectedPlanetId = planet.id;
  selector.querySelectorAll("button").forEach((button) => {
    const selected = button.dataset.planetId === planet.id;
    button.setAttribute("aria-pressed", String(selected));
  });
  info.index.textContent = `${String(index + 1).padStart(2, "0")} / 08`;
  info.type.textContent = planet.type.toUpperCase();
  info.name.textContent = planet.name;
  info.intro.textContent = planet.intro;
  info.diameter.textContent = `${planet.diameter_km.toLocaleString()} km`;
  info.period.textContent = planet.orbital_period;
  info.rotation.textContent = planet.rotation_period;
  info.moons.textContent = `${planet.moons} recognized`;
  info.facts.href = planet.facts_url;
  info.facts.hidden = false;
  info.ask.href = `/chat?ask=${encodeURIComponent(`Tell me about ${planet.name}: ${planet.intro}`)}`;
  info.ask.hidden = false;
  animateDistance(planet.distance_km);
  loadPlanetPhoto(planet);
  if (solarScene) solarScene.focus(planet.id);
}

function seededRandom(seed) {
  let state = 0;
  for (const character of seed) state = (state * 31 + character.charCodeAt(0)) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createSurfaceTexture(THREE, planet) {
  const palettes = {
    mercury: ["#8b8276", "#65605c", "#b2a898", "#403e3d"],
    venus: ["#b88453", "#d9b477", "#8e6648", "#e0c493"],
    earth: ["#174c73", "#2c7890", "#38815e", "#8e9470"],
    mars: ["#884336", "#bd7253", "#d79568", "#603632"],
    jupiter: ["#ad7959", "#d8b38b", "#81594c", "#e3c7a2"],
    saturn: ["#bca27b", "#dfcba2", "#927f64", "#e8d8b4"],
    uranus: ["#5e9ba8", "#81c1c3", "#4b8297", "#aed8d4"],
    neptune: ["#244992", "#3968b8", "#182d69", "#6092cf"],
  };
  const canvasTexture = document.createElement("canvas");
  canvasTexture.width = 1024;
  canvasTexture.height = 512;
  const context = canvasTexture.getContext("2d");
  const [base, light, shade, accent] = palettes[planet.id] || palettes.earth;
  const random = seededRandom(planet.id);
  const gradient = context.createLinearGradient(0, 0, canvasTexture.width, canvasTexture.height);
  gradient.addColorStop(0, shade);
  gradient.addColorStop(.38, base);
  gradient.addColorStop(.68, light);
  gradient.addColorStop(1, shade);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvasTexture.width, canvasTexture.height);

  if (["jupiter", "saturn", "uranus", "neptune"].includes(planet.id)) {
    const bands = planet.id === "jupiter" ? 22 : 15;
    const bandHeight = canvasTexture.height / bands;
    for (let index = 0; index < bands; index += 1) {
      const tone = index % 3 === 0 ? shade : index % 3 === 1 ? light : accent;
      context.globalAlpha = .15 + random() * .28;
      context.fillStyle = tone;
      const bend = Math.sin(index * 2.2) * 13;
      context.fillRect(0, index * bandHeight + bend, canvasTexture.width, bandHeight * (.35 + random() * .85));
    }
    if (planet.id === "jupiter") {
      context.globalAlpha = .56;
      context.fillStyle = "#a85d4d";
      context.beginPath();
      context.ellipse(690, 318, 46, 22, -.08, 0, Math.PI * 2);
      context.fill();
    }
  } else if (planet.id === "earth") {
    for (let landmass = 0; landmass < 16; landmass += 1) {
      const centerX = random() * canvasTexture.width;
      const centerY = random() * canvasTexture.height;
      const width = 25 + random() * 100;
      const height = 16 + random() * 58;
      context.globalAlpha = .38 + random() * .26;
      context.fillStyle = random() > .5 ? "#61916a" : "#c1ad77";
      context.beginPath();
      for (let point = 0; point <= 13; point += 1) {
        const angle = (point / 13) * Math.PI * 2;
        const noise = .68 + random() * .48;
        const x = centerX + Math.cos(angle) * width * noise;
        const y = centerY + Math.sin(angle) * height * noise;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
    }
    context.globalAlpha = .12;
    context.fillStyle = "#e7f2eb";
    for (let cloud = 0; cloud < 95; cloud += 1) {
      context.beginPath();
      context.ellipse(random() * 1024, random() * 512, 8 + random() * 40, 2 + random() * 9, random(), 0, Math.PI * 2);
      context.fill();
    }
  } else {
    context.globalAlpha = .23;
    for (let crater = 0; crater < 175; crater += 1) {
      const radius = 2 + random() * (planet.id === "venus" ? 7 : 12);
      const x = random() * canvasTexture.width;
      const y = random() * canvasTexture.height;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = crater % 2 ? shade : accent;
      context.fill();
      context.beginPath();
      context.arc(x - radius * .18, y - radius * .2, radius * .7, 0, Math.PI * 2);
      context.fillStyle = light;
      context.globalAlpha = .11;
      context.fill();
      context.globalAlpha = .23;
    }
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvasTexture);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function createPlanetLabel(THREE, name) {
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 512;
  labelCanvas.height = 96;
  const context = labelCanvas.getContext("2d");
  context.font = "600 34px 'DM Sans', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "rgba(227, 236, 250, .88)";
  context.fillText(name.toUpperCase(), labelCanvas.width / 2, labelCanvas.height / 2);
  const texture = new THREE.CanvasTexture(labelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(4.4, .83, 1);
  return sprite;
}

function createStarfield(THREE, scene) {
  const positions = [];
  const colors = [];
  const colorChoices = [0x9ebde3, 0xe9efff, 0xc3b9eb, 0x86c8dd];
  for (let index = 0; index < 1800; index += 1) {
    const radius = 42 + Math.random() * 82;
    const theta = Math.random() * Math.PI * 2;
    const vertical = Math.random() * 2 - 1;
    const planar = Math.sqrt(1 - vertical * vertical);
    positions.push(radius * planar * Math.cos(theta), radius * vertical, radius * planar * Math.sin(theta));
    const color = new THREE.Color(colorChoices[Math.floor(Math.random() * colorChoices.length)]);
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: .13,
    vertexColors: true,
    transparent: true,
    opacity: .73,
    sizeAttenuation: true,
    depthWrite: false,
  });
  const stars = new THREE.Points(geometry, material);
  scene.add(stars);
  return stars;
}

async function createSolarScene(THREE) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 220);
  const overviewPosition = new THREE.Vector3(0, 46, 68);
  const overviewTarget = new THREE.Vector3(0, 0, 0);
  camera.position.copy(overviewPosition);
  camera.lookAt(overviewTarget);
  scene.add(new THREE.AmbientLight(0x8999bd, 1.35));
  const solarLight = new THREE.PointLight(0xffcf91, 920, 115, 1.45);
  solarLight.position.set(0, 0, 0);
  scene.add(solarLight);
  const stars = createStarfield(THREE, scene);
  const sunGlowCanvas = document.createElement("canvas");
  sunGlowCanvas.width = 256;
  sunGlowCanvas.height = 256;
  const sunContext = sunGlowCanvas.getContext("2d");
  const sunGlow = sunContext.createRadialGradient(128, 128, 9, 128, 128, 128);
  sunGlow.addColorStop(0, "rgba(255,221,159,.8)");
  sunGlow.addColorStop(.22, "rgba(255,169,97,.26)");
  sunGlow.addColorStop(1, "rgba(255,139,71,0)");
  sunContext.fillStyle = sunGlow;
  sunContext.fillRect(0, 0, 256, 256);
  const sunGlowTexture = new THREE.CanvasTexture(sunGlowCanvas);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunGlowTexture,
    color: 0xffc887,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  sunSprite.scale.set(9.5, 9.5, 1);
  scene.add(sunSprite);
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 48, 36),
    new THREE.MeshBasicMaterial({ color: 0xffca7c }),
  );
  scene.add(sun);

  const orbitRadii = [4.1, 5.7, 7.5, 9.6, 12.6, 15.8, 19.1, 22.4];
  const planetRadii = {
    mercury: .21, venus: .29, earth: .33, mars: .25,
    jupiter: .76, saturn: .67, uranus: .51, neptune: .5,
  };
  const planetColors = {
    mercury: 0xaca394, venus: 0xd4b080, earth: 0x4c9bd2, mars: 0xc86d50,
    jupiter: 0xc9916d, saturn: 0xd9c298, uranus: 0x83c1c6, neptune: 0x5281d4,
  };
  const bodies = [];
  planets.forEach((planet, index) => {
    const orbitRadius = orbitRadii[index];
    const orbitPoints = [];
    for (let point = 0; point <= 240; point += 1) {
      const angle = (point / 240) * Math.PI * 2;
      orbitPoints.push(new THREE.Vector3(Math.cos(angle) * orbitRadius, 0, Math.sin(angle) * orbitRadius));
    }
    const orbitGeometry = new THREE.BufferGeometry().setFromPoints(orbitPoints);
    const orbitMaterial = new THREE.LineBasicMaterial({
      color: index < 3 ? 0x7890ae : 0x657891,
      transparent: true,
      opacity: index < 3 ? .22 : .16,
    });
    scene.add(new THREE.LineLoop(orbitGeometry, orbitMaterial));

    const radius = planetRadii[planet.id] || .3;
    const geometry = new THREE.SphereGeometry(radius, 36, 28);
    const material = new THREE.MeshStandardMaterial({
      map: createSurfaceTexture(THREE, planet),
      roughness: .91,
      metalness: .015,
      emissive: new THREE.Color(0x000000),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.planetId = planet.id;
    const group = new THREE.Group();
    group.add(mesh);

    if (planet.id === "earth") {
      const atmosphere = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.08, 32, 24),
        new THREE.MeshBasicMaterial({
          color: 0x66b9ed,
          transparent: true,
          opacity: .11,
          side: THREE.BackSide,
          depthWrite: false,
        }),
      );
      group.add(atmosphere);
    }
    if (planet.id === "saturn") {
      const rings = new THREE.Mesh(
        new THREE.RingGeometry(radius * 1.28, radius * 2.05, 96),
        new THREE.MeshStandardMaterial({
          color: 0xdac79e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: .66,
          roughness: 1,
        }),
      );
      rings.rotation.x = -Math.PI / 2;
      rings.userData.planetId = planet.id;
      group.add(rings);
    }

    const label = createPlanetLabel(THREE, planet.name);
    label.position.set(0, radius + .72, 0);
    group.add(label);
    scene.add(group);
    bodies.push({
      planet,
      group,
      mesh,
      label,
      orbitRadius,
      radius,
      angle: (index / planets.length) * Math.PI * 2 + .24,
      angularSpeed: .115 / Math.sqrt(orbitRadius / 4.1),
    });
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clock = new THREE.Clock();
  let selectedId = selectedPlanetId;
  let visible = true;
  let currentTarget = overviewTarget.clone();
  let currentCameraGoal = overviewPosition.clone();

  const resize = () => {
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    renderer.setSize(bounds.width, bounds.height, false);
    camera.aspect = bounds.width / bounds.height;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resize();

  canvas.addEventListener("pointerup", (event) => {
    const bounds = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(bodies.map((body) => body.group), true)
      .find((intersection) => intersection.object.userData.planetId);
    if (!hit) return;
    const body = bodies.find((item) => item.planet.id === hit.object.userData.planetId);
    if (body) selectPlanet(body.planet);
  });

  const resetButton = document.getElementById("reset-camera");
  resetButton.addEventListener("click", clearPlanetSelection);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) clock.getDelta();
  }, { threshold: .01 });
  visibilityObserver.observe(stage);

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), .05);
    if (!visible || document.hidden) return;
    if (!reduceMotion) {
      bodies.forEach((body) => {
        body.angle += body.angularSpeed * delta;
        body.group.position.set(
          Math.cos(body.angle) * body.orbitRadius,
          0,
          Math.sin(body.angle) * body.orbitRadius,
        );
        body.mesh.rotation.y += delta * (body.planet.id === "jupiter" ? .42 : .2);
        const selected = body.planet.id === selectedId;
        body.label.visible = !selected;
        body.mesh.material.emissive.setHex(selected ? planetColors[body.planet.id] : 0x000000);
        body.mesh.material.emissiveIntensity = selected ? .18 : 0;
      });
      stars.rotation.y += delta * .0014;
    }

    const selectedBody = bodies.find((body) => body.planet.id === selectedId);
    if (selectedBody) {
      currentTarget.lerp(selectedBody.group.position, 1 - Math.exp(-delta * 2.2));
      const closeOffset = new THREE.Vector3(3.2, 2.35, 5.7);
      const goal = selectedBody.group.position.clone().add(closeOffset);
      currentCameraGoal.lerp(goal, 1 - Math.exp(-delta * 2));
    } else {
      currentTarget.lerp(overviewTarget, 1 - Math.exp(-delta * 1.3));
      currentCameraGoal.lerp(overviewPosition, 1 - Math.exp(-delta * 1.3));
    }
    camera.position.lerp(currentCameraGoal, 1 - Math.exp(-delta * 1.8));
    camera.lookAt(currentTarget);
    renderer.render(scene, camera);
  }
  animate();

  return {
    focus(planetId) {
      selectedId = planetId;
    },
  };
}

async function initialize() {
  setupNavigation();
  setupScrollReveals();
  setupHeroParallax();
  loadEarthImage();

  try {
    planets = await api("/api/planets");
    renderPlanetSelector();
    const THREE = await import(threeModuleUrl);
    solarScene = await createSolarScene(THREE);
    if (selectedPlanetId) solarScene.focus(selectedPlanetId);
    loadingPanel.hidden = true;
    fallbackPanel.hidden = true;
  } catch (error) {
    loadingPanel.hidden = true;
    fallbackPanel.hidden = false;
    const message = fallbackPanel.querySelector("span");
    if (message) message.textContent = "Interactive 3D could not load. The complete field guide is still available.";
    toast(`3D Solar System unavailable: ${error.message}`);
  }
}

initialize();
