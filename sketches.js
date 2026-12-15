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
  const stop = current === 0 ? 0 : stops.findLastIndex((offset) => offset <= current + 1);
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
  const surfaces = "header, nav, main :is(figure, a, button, video, table), .catalog-preview, .fuel-board";
  const boxes = [...document.querySelectorAll([surfaces, ...additionalSurfaces].join(", "))]
    .flatMap((element) => [...element.getClientRects()]);
  const range = document.createRange();
  for (const element of document.querySelectorAll("main :is(h1, h2, p, figcaption)")) {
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
document.querySelector("[data-inspect]").addEventListener("click", () => truckDialog.showModal());

const preview = document.querySelector(".catalog-preview img");
for (const link of document.querySelectorAll(".project-list a")) {
  const image = link.querySelector("img");
  const updatePreview = () => { preview.src = image.src; };
  link.addEventListener("pointerenter", updatePreview);
  link.addEventListener("focus", updatePreview);
}
