const route = document.querySelector(".route-nav");
const links = [...route.querySelectorAll(".route-stops a")];
const sections = links.map((link) => document.querySelector(link.hash));
let activeStop = -1;
let framePending = false;

function updateRoute() {
  framePending = false;
  const end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const stops = sections.map((section, index) => {
    if (index === 0) return 0;
    const clearance = parseFloat(getComputedStyle(section).scrollMarginTop);
    return Math.max(0, Math.min(end, section.getBoundingClientRect().top + scrollY - clearance));
  });
  const current = Math.max(0, Math.min(end, scrollY));
  let stop = 0;
  if (current > 0) {
    for (let index = stops.length - 1; index > 0; index--) {
      if (stops[index] > current + 1) continue;
      stop = index;
      break;
    }
  }
  if (stop !== activeStop) {
    links[activeStop]?.removeAttribute("aria-current");
    links[stop].setAttribute("aria-current", "location");
    activeStop = stop;
  }
}

function scheduleRouteUpdate() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(updateRoute);
}

addEventListener("scroll", scheduleRouteUpdate, { passive: true });
addEventListener("resize", scheduleRouteUpdate);
addEventListener("load", scheduleRouteUpdate, { once: true });
updateRoute();

function portfolioOccupiedAreas(...additionalSurfaces) {
  const surfaces = "header, nav, main figure, main a, main button, main video, main table, .catalog-preview, .fuel-board";
  const boxes = [...document.querySelectorAll([surfaces, ...additionalSurfaces].join(", "))]
    .flatMap((element) => [...element.getClientRects()]);
  const range = document.createRange();
  const main = document.querySelector("main");
  for (const element of main.querySelectorAll("h1, h2, p, figcaption")) {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (text.nextNode()) {
      if (!text.currentNode.textContent.trim()) continue;
      range.selectNodeContents(text.currentNode);
      boxes.push(...range.getClientRects());
    }
  }
  return boxes.filter((box) => box.width && box.height && box.bottom > 0 && box.top < innerHeight);
}

const truckDialog = document.querySelector(".truck-dialog");
const turntable = truckDialog.querySelector("[data-truck-turntable]");
const { columns, rows, defaultFrame, frames } = globalThis.benzovozAtlas;
let angle = defaultFrame;
let drag = null;

function showTruckAngle(nextAngle) {
  angle = nextAngle;
  const frame = ((Math.round(angle) % frames.length) + frames.length) % frames.length;
  turntable.style.setProperty("--truck-column", (frame % columns) / (columns - 1) * 100 + "%");
  turntable.style.setProperty("--truck-row", Math.floor(frame / columns) / (rows - 1) * 100 + "%");
}

showTruckAngle(defaultFrame);
document.querySelector("[data-inspect]").addEventListener("click", () => truckDialog.showModal());

for (const button of truckDialog.querySelectorAll("[data-turn]")) {
  button.addEventListener("click", () => showTruckAngle(Math.round(angle) + Number(button.dataset.turn)));
}

truckDialog.addEventListener("keydown", (event) => {
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  showTruckAngle(Math.round(angle) + direction);
});

turntable.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  turntable.setPointerCapture(event.pointerId);
  const distancePerFrame = turntable.clientWidth / frames.length;
  drag = { id: event.pointerId, x: event.clientX, angle, distancePerFrame };
});

turntable.addEventListener("pointermove", (event) => {
  if (drag?.id !== event.pointerId) return;
  showTruckAngle(drag.angle + (event.clientX - drag.x) / drag.distancePerFrame);
});

turntable.addEventListener("lostpointercapture", () => { drag = null; });

const preview = document.querySelector(".catalog-preview");
for (const row of document.querySelectorAll(".project-row")) {
  const image = row.querySelector("img");
  const updatePreview = () => {
    preview.href = image.src;
    preview.querySelector("img").src = image.src;
    preview.querySelector("img").alt = image.alt;
  };
  row.addEventListener("pointerenter", updatePreview);
  row.addEventListener("focusin", updatePreview);
}
