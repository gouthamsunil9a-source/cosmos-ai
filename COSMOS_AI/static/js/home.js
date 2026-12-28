"use strict";

(() => {
  const { api, toast } = window.Cosmos;
  const image = document.getElementById("featured-image");
  const loading = document.querySelector(".featured-loader");
  const title = document.getElementById("featured-title");
  const creator = document.getElementById("featured-creator");
  const sourceLink = document.getElementById("featured-credit");
  const fallback = "/static/images/image-unavailable.svg";

  api("/api/nasa/featured")
    .then((item) => {
      image.alt = item.title;
      image.onload = () => {
        image.hidden = false;
        loading.hidden = true;
      };
      image.onerror = () => {
        image.onerror = null;
        image.src = fallback;
        image.hidden = false;
        loading.hidden = true;
        title.textContent = "NASA image could not be loaded";
        creator.textContent = "NASA · Image and Video Library";
      };
      image.src = item.image_url;
      title.textContent = item.title;
      creator.textContent = item.creator
        ? `NASA · ${item.creator}`
        : "NASA · Image and Video Library";
      sourceLink.href = item.record_url || "https://images.nasa.gov/";
      sourceLink.target = "_blank";
      sourceLink.rel = "noopener noreferrer";
    })
    .catch((error) => {
      loading.hidden = true;
      image.hidden = false;
      image.src = fallback;
      image.alt = "NASA image library unavailable";
      title.textContent = "The universe is still out there";
      creator.textContent = "NASA's image service is temporarily unavailable";
      toast(error.message);
    });
})();
