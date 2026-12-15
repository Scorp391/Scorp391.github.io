(() => {
  const bar = document.querySelector(".case-bar");
  if (!bar) return;

  const toc = bar.querySelector(".case-toc");
  const back = bar.querySelector("[data-case-back]");
  const narrow = matchMedia("(max-width: 63.99rem)");
  const sections = [...toc.querySelectorAll('a[href^="#"]')]
    .map((link) => ({ link, target: document.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter(({ target }) => target)
    .sort((a, b) => a.target.compareDocumentPosition(b.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  let pending = false;

  if (document.referrer) {
    const prior = new URL(document.referrer);
    if (location.protocol.startsWith("http") && prior.origin === location.origin &&
        prior.pathname !== location.pathname && prior.pathname.includes("/projects/")) {
      back.href = prior.href;
    }
  }

  function updateActive() {
    pending = false;
    if (!sections.length) return;
    let active = sections[0];
    for (const item of sections) {
      if (item.target.getBoundingClientRect().top <= bar.offsetHeight + 24) active = item;
    }
    for (const { link } of sections) {
      if (link === active.link) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function scheduleUpdate() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(updateActive);
  }

  function measureBar() {
    document.documentElement.style.setProperty("--case-bar-height", bar.offsetHeight + "px");
    scheduleUpdate();
  }

  function syncLayout() {
    toc.open = !narrow.matches;
    measureBar();
  }

  toc.addEventListener("click", (event) => {
    if (narrow.matches && event.target.closest("a")) toc.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && narrow.matches && toc.open) {
      toc.open = false;
      toc.querySelector("summary").focus();
    }
  });
  narrow.addEventListener("change", syncLayout);
  addEventListener("scroll", scheduleUpdate, { passive: true });
  addEventListener("hashchange", scheduleUpdate);
  new ResizeObserver(measureBar).observe(bar);
  syncLayout();
})();
