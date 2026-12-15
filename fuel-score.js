(() => {
  const key = "portfolio-fuel-run";
  const scores = document.querySelectorAll("[data-fuel-score]");
  let current = { collected: 0, delivered: 0 };

  function read() {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw !== null) {
        const saved = JSON.parse(raw);
        if (Number.isSafeInteger(saved?.delivered) && saved.delivered >= 0 &&
            Number.isSafeInteger(saved.collected) && saved.collected >= saved.delivered &&
            saved.collected - saved.delivered <= 1) current = saved;
      }
    } catch {
      // The current page can still display earned points if storage is unavailable.
    }
    return { ...current };
  }

  function render({ delivered }) {
    for (const score of scores) score.textContent = delivered;
  }

  function save(counts) {
    current = { ...counts };
    try {
      sessionStorage.setItem(key, JSON.stringify(current));
    } catch {
      // Keep using the in-memory score for this page.
    }
    render(current);
  }

  window.portfolioFuelRun = { read, save };
  render(read());
  addEventListener("pageshow", () => render(read()));
})();
