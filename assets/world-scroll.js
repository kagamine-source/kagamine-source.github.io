// Inspired by Scroll World's continuous, scroll-scrubbed camera path.
// https://github.com/oso95/scroll-world
const world = document.querySelector("[data-scroll-world]");
const viewport = world.querySelector(".world-view");
const canvas = world.querySelector("[data-world-canvas]");
const links = [...world.querySelectorAll(".chapter-nav a")];
const chapters = links.map((link) => document.getElementById(link.hash.slice(1)));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let renderer;
let rendererModule;
let loading = false;
let frame = 0;
let active = -1;
let lastProgress = -1;
let chapterStops = [];

function measure() {
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  chapterStops = chapters.map((chapter, index) => {
    if (index === 0) return 0;
    const margin = parseFloat(getComputedStyle(chapter).scrollMarginTop) || 0;
    return Math.min(maxScroll, scrollY + chapter.getBoundingClientRect().top - margin);
  });
  lastProgress = -1;
  requestDraw();
}

function requestDraw() {
  if (!frame) frame = requestAnimationFrame(update);
}

function update() {
  frame = 0;
  const y = Math.max(0, scrollY);
  let index = chapterStops.length - 1;
  while (index > 0 && y < chapterStops[index]) index--;
  const next = chapterStops[index + 1];
  const location = next !== undefined && y >= next - 2 ? index + 1 : index;
  if (location !== active) {
    links[active]?.removeAttribute("aria-current");
    links[location].setAttribute("aria-current", "location");
    active = location;
  }

  if (!renderer || document.hidden || reducedMotion.matches) return;
  const fraction = next === undefined
    ? 0
    : Math.min(1, Math.max(0, (y - chapterStops[index]) / (next - chapterStops[index])));
  const progress = (index + fraction) / (chapterStops.length - 1);
  if (progress === lastProgress) return;
  renderer.draw(progress);
  world.classList.add("world-live");
  lastProgress = progress;
}

function disableRenderer() {
  renderer?.destroy();
  renderer = undefined;
  lastProgress = -1;
  world.classList.remove("world-live");
}

async function enableRenderer() {
  if (loading || renderer || reducedMotion.matches) return;
  loading = true;
  try {
    rendererModule ||= await import("./world-scene.js?v=1");
    if (!reducedMotion.matches) renderer = rendererModule.createOpticalWorld(canvas);
  } catch {
    // The poster and native chapter navigation are still available.
  } finally {
    loading = false;
    requestDraw();
  }
}

addEventListener("scroll", requestDraw, { passive: true });
addEventListener("resize", measure, { passive: true });
addEventListener("pageshow", measure);
document.addEventListener("visibilitychange", requestDraw);
if ("ResizeObserver" in window) {
  const observer = new ResizeObserver(measure);
  observer.observe(world);
  observer.observe(viewport);
}

canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  disableRenderer();
});
canvas.addEventListener("webglcontextrestored", enableRenderer);
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) disableRenderer();
  else enableRenderer();
  measure();
});

measure();
enableRenderer();
