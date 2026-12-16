(() => {
  const results = document.querySelector("[data-fuel-run]");
  const object = document.querySelector("[data-fuel-object]");
  const label = object.querySelector("[data-fuel-label]");
  const popupOpen = () => document.querySelector("dialog[open]");
  const input = matchMedia("(any-pointer: fine), (any-pointer: coarse)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const compactInput = matchMedia("(max-width: 720px) and (any-pointer: coarse)");
  const fuelRun = window.portfolioFuelRun;
  const cargo = document.querySelector("[data-fuel-cargo]");
  const collected = results.querySelector("[data-fuel-collected]");
  const delivered = results.querySelector("[data-fuel-delivered]");
  const total = results.querySelector("[data-fuel-total]");
  const status = results.querySelector("[data-fuel-status]");

  const config = {
    startDelay: [15000, 30000],
    roundDelay: [6000, 12000],
    scrollSettle: 150,
    placementRetry: 850,
    gridStep: 24,
    compactGridStep: 12,
    safetyMargin: 10,
    truckClearance: 76,
    deliveryClearance: 155,
    minimumDeliveryClearance: 92,
  };
  const itemKinds = {
    can: { label: "Канистра", hitRadius: 29 },
    station: { label: "АЗС", hitRadius: 34 },
  };
  let counts = fuelRun.read();
  let kind = "can";
  let readyAt;
  let wakeTimer;
  let scrollTimer;
  let location;
  let pickupLocation;
  let truck;
  let announcement = "Ожидаем первую канистру.";

  function randomBetween([min, max]) {
    return min + Math.random() * (max - min);
  }

  function playable() {
    return !reducedMotion.matches && (input.matches || navigator.maxTouchPoints > 0);
  }

  function updateStatus() {
    status.textContent = playable() ? announcement : "Мини-рейс доступен с мышью или касанием, когда разрешена анимация.";
  }

  function updateScore() {
    collected.textContent = counts.collected;
    delivered.textContent = counts.delivered;
    total.textContent = counts.delivered;
    fuelRun.save(counts);
    cargo.hidden = counts.collected === counts.delivered;
  }

  function viewportPoint(point) {
    return { x: point.x - scrollX, y: point.y - scrollY };
  }

  function distanceSquared(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  }

  function findPosition(saved) {
    const style = getComputedStyle(object);
    const halfWidth = parseFloat(style.width) / 2 + config.safetyMargin;
    const halfHeight = parseFloat(style.height) / 2 + config.safetyMargin;
    const width = document.documentElement.clientWidth;
    const height = innerHeight;
    const blocked = portfolioOccupiedAreas();
    const fits = ({ x, y }) =>
      x >= halfWidth && x <= width - halfWidth && y >= halfHeight && y <= height - halfHeight &&
      !blocked.some((box) =>
        x + halfWidth > box.left && x - halfWidth < box.right &&
        y + halfHeight > box.top && y - halfHeight < box.bottom
      );
    if (saved && fits(saved)) return saved;

    const fromPickup = pickupLocation && viewportPoint(pickupLocation);
    const candidates = [];
    const step = compactInput.matches ? config.compactGridStep : config.gridStep;
    for (let y = halfHeight; y <= height - halfHeight; y += step) {
      for (let x = halfWidth; x <= width - halfWidth; x += step) {
        const point = { x, y };
        if (!fits(point) || (truck && distanceSquared(point, truck) < config.truckClearance ** 2)) continue;
        if (fromPickup && distanceSquared(point, fromPickup) < config.minimumDeliveryClearance ** 2) continue;
        candidates.push(point);
      }
    }
    const preferred = fromPickup
      ? candidates.filter((point) => distanceSquared(point, fromPickup) >= config.deliveryClearance ** 2)
      : candidates;
    const choices = preferred.length ? preferred : candidates;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  function showWhenReady() {
    clearTimeout(wakeTimer);
    if (readyAt === undefined || !playable() || document.hidden || popupOpen() || scrollTimer !== undefined) {
      object.hidden = true;
      return;
    }

    const wait = readyAt - performance.now();
    if (wait > 0) {
      wakeTimer = setTimeout(showWhenReady, wait);
      return;
    }

    const point = findPosition(location && viewportPoint(location));
    if (!point) {
      object.hidden = true;
      wakeTimer = setTimeout(showWhenReady, config.placementRetry);
      return;
    }

    location = { x: point.x + scrollX, y: point.y + scrollY };
    object.dataset.kind = kind;
    object.dataset.aimX = point.x;
    object.dataset.aimY = point.y;
    object.dataset.aimRadius = itemKinds[kind].hitRadius;
    object.style.setProperty("--fuel-x", `${point.x}px`);
    object.style.setProperty("--fuel-y", `${point.y}px`);
    label.textContent = itemKinds[kind].label;
    object.hidden = false;
    announcement = kind === "can" ? "Подберите канистру." : "Канистра на борту. Доставьте её на АЗС.";
    if (status.textContent !== announcement) updateStatus();
  }

  function schedulePlacement() {
    object.hidden = true;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      scrollTimer = undefined;
      showWhenReady();
    }, config.scrollSettle);
  }

  function intersectsTruck(from, to, item) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx ** 2 + dy ** 2;
    const projection = lengthSquared
      ? ((item.x - from.x) * dx + (item.y - from.y) * dy) / lengthSquared
      : 0;
    const along = Math.max(0, Math.min(1, projection));
    return distanceSquared(item, { x: from.x + dx * along, y: from.y + dy * along }) <= itemKinds[kind].hitRadius ** 2;
  }

  results.addEventListener("fuel-truck-position", ({ detail }) => {
    const previous = truck || detail;
    truck = detail;
    if (!truck || object.hidden || document.hidden || popupOpen()) return;
    if (!intersectsTruck(previous, truck, viewportPoint(location))) return;

    object.hidden = true;
    if (kind === "can") {
      counts.collected++;
      pickupLocation = location;
      kind = "station";
      readyAt = performance.now();
      announcement = "Канистра на борту. Ищем место для АЗС.";
    } else {
      counts.delivered++;
      pickupLocation = null;
      kind = "can";
      readyAt = performance.now() + randomBetween(config.roundDelay);
      announcement = "Топливо доставлено. Следующая канистра скоро появится.";
    }
    location = null;
    updateScore();
    updateStatus();
    showWhenReady();
  });

  function start() {
    const carrying = counts.collected > counts.delivered;
    kind = carrying ? "station" : "can";
    location = null;
    pickupLocation = null;
    truck = null;
    readyAt = performance.now() + (carrying ? 0 : randomBetween(config.startDelay));
    announcement = carrying ? "Канистра на борту. Ищем место для АЗС." : "Ожидаем первую канистру.";
    updateScore();
    updateStatus();
    showWhenReady();
  }

  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    const saved = fuelRun.read();
    if (saved.collected === counts.collected && saved.delivered === counts.delivered) return;
    counts = saved;
    start();
  });

  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });

  document.addEventListener("visibilitychange", showWhenReady);
  function refreshAvailability() {
    updateStatus();
    showWhenReady();
  }
  input.addEventListener("change", refreshAvailability);
  reducedMotion.addEventListener("change", refreshAvailability);
  addEventListener("scroll", schedulePlacement, { passive: true });
  addEventListener("resize", schedulePlacement);
  document.addEventListener("close", (event) => {
    if (event.target instanceof HTMLDialogElement) showWhenReady();
  }, true);
})();
