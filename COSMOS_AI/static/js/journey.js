"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const track = document.getElementById("route-track");
  const ship = document.getElementById("spacecraft");
  const progressLine = document.getElementById("route-progress");
  const progressBar = document.getElementById("journey-progress-bar");
  const progressLabel = document.getElementById("journey-progress-label");
  const distanceReadout = document.getElementById("distance-readout");
  const auReadout = document.getElementById("au-readout");
  const approachReadout = document.getElementById("approach-readout");
  const timeReadout = document.getElementById("journey-time");
  const play = document.getElementById("journey-play");
  const pause = document.getElementById("journey-pause");
  const restart = document.getElementById("journey-restart");
  const speed = document.getElementById("journey-speed");
  const markers = document.getElementById("route-markers");
  const worldList = document.getElementById("journey-worlds");
  const auKm = 149_597_870.7;
  const scaleBaseKm = 50_000_000;
  const totalDurationMs = 30_000;
  let planets = [];
  let elapsedMs = 0;
  let previousFrame = 0;
  let frameId = null;
  let playing = false;

  function positionForDistance(distance) {
    const maxDistance = planets[planets.length - 1]?.distance_km || 1;
    return Math.log1p(distance / scaleBaseKm) / Math.log1p(maxDistance / scaleBaseKm) * 100;
  }

  function formatDistance(kilometres) {
    if (kilometres === 0) return "0 km";
    if (kilometres < 1_000_000) return `${Math.round(kilometres).toLocaleString()} km`;
    const size = kilometres >= 1_000_000_000 ? 1_000_000_000 : 1_000_000;
    const unit = size === 1_000_000_000 ? "billion" : "million";
    return `${(kilometres / size).toFixed(kilometres > 100_000_000 ? 2 : 1)} ${unit} km`;
  }

  function setProgress(fraction) {
    const clamped = Math.max(0, Math.min(1, fraction));
    const maxDistance = planets[planets.length - 1]?.distance_km || 0;
    const logRange = Math.log1p(maxDistance / scaleBaseKm);
    const distance = scaleBaseKm * Math.expm1(clamped * logRange);
    const percent = positionForDistance(distance);
    ship.style.left = `${percent}%`;
    progressLine.style.width = `${percent}%`;
    progressBar.style.width = `${clamped * 100}%`;
    progressLabel.textContent = `${Math.round(clamped * 100)}%`;
    distanceReadout.textContent = formatDistance(distance);
    auReadout.textContent = `${(distance / auKm).toFixed(distance < 100_000 ? 4 : 2)} AU`;
    const target = planets.find((planet) => planet.distance_km > distance + 1);
    approachReadout.textContent = target ? target.name : "Neptune reached";
    const elapsedSeconds = elapsedMs / 1000;
    timeReadout.textContent = `${elapsedSeconds.toFixed(1)} s simulated · not flight time`;
    document.querySelectorAll(".route-marker").forEach((marker) => {
      const reached = Number(marker.dataset.distance) <= distance;
      const approaching = marker.dataset.name === target?.name;
      marker.classList.toggle("passed", reached);
      marker.classList.toggle("active", approaching || (!target && marker.dataset.name === "Neptune"));
    });
    document.querySelectorAll(".journey-world").forEach((world) => {
      world.classList.toggle(
        "active",
        world.dataset.name === target?.name || (!target && world.dataset.name === "Neptune"),
      );
    });
  }

  function renderPlanets() {
    const sun = document.createElement("div");
    sun.className = "route-marker sun-marker passed";
    sun.style.left = "0%";
    sun.innerHTML = "<i></i><span>Sun</span>";
    markers.append(sun);
    planets.forEach((planet, index) => {
      const position = positionForDistance(planet.distance_km);
      const marker = document.createElement("div");
      marker.className = "route-marker";
      marker.dataset.distance = String(planet.distance_km);
      marker.dataset.name = planet.name;
      marker.style.left = `${position}%`;
      marker.style.setProperty("--marker-size", `${Math.min(14, 6 + index)}px`);
      marker.style.setProperty("--marker-color", `var(--journey-${planet.id})`);
      const dot = document.createElement("i");
      const name = document.createElement("span");
      name.textContent = planet.name;
      marker.append(dot, name);
      markers.append(marker);

      const world = document.createElement("div");
      world.className = "journey-world";
      world.dataset.name = planet.name;
      world.style.setProperty("--marker-color", `var(--journey-${planet.id})`);
      const worldDot = document.createElement("i");
      const text = document.createElement("span");
      const worldName = document.createElement("b");
      worldName.textContent = planet.name;
      const distance = document.createElement("small");
      distance.textContent = planet.distance_label;
      text.append(worldName, distance);
      world.append(worldDot, text);
      worldList.append(world);
    });
  }

  function tick(timestamp) {
    if (!playing) return;
    if (!previousFrame) previousFrame = timestamp;
    const delta = timestamp - previousFrame;
    previousFrame = timestamp;
    elapsedMs = Math.min(totalDurationMs, elapsedMs + delta * Number(speed.value));
    const fraction = elapsedMs / totalDurationMs;
    setProgress(fraction);
    if (fraction >= 1) {
      playing = false;
      frameId = null;
      play.disabled = false;
      pause.disabled = true;
      play.innerHTML = "↻ <span>Replay</span>";
      return;
    }
    frameId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (playing) return;
    if (elapsedMs >= totalDurationMs) elapsedMs = 0;
    playing = true;
    previousFrame = 0;
    play.disabled = true;
    pause.disabled = false;
    play.innerHTML = "▶ <span>Playing</span>";
    frameId = window.requestAnimationFrame(tick);
  }

  function stop() {
    playing = false;
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    frameId = null;
    previousFrame = 0;
    play.disabled = false;
    pause.disabled = true;
    play.innerHTML = elapsedMs ? "▶ <span>Resume</span>" : "▶ <span>Play</span>";
  }

  function reset() {
    stop();
    elapsedMs = 0;
    play.innerHTML = "▶ <span>Play</span>";
    setProgress(0);
  }

  play.addEventListener("click", start);
  pause.addEventListener("click", stop);
  restart.addEventListener("click", reset);

  api("/api/planets")
    .then((items) => {
      planets = items;
      renderPlanets();
      setProgress(0);
    })
    .catch((error) => {
      approachReadout.textContent = "Unavailable";
      toast(`Could not load solar system data: ${error.message}`);
    });
})();
