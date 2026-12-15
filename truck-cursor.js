(() => {
  const atlas = globalThis.benzovozAtlas;
  if (!atlas) return;
  const anglePerFrame = 2 * Math.PI / atlas.frames.length;
  const frameHeading = (index) => index * anglePerFrame - Math.PI / 2;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  document.body.insertAdjacentHTML("beforeend", `
    <div class="truck-effect" aria-hidden="true" hidden>
      <svg class="truck-mask" width="0" height="0" focusable="false">
        <mask id="truck-content-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse"></mask>
      </svg>
      <canvas class="tire-traces"></canvas>
      <svg class="truck-flame" width="100%" height="100%" focusable="false">
        <defs>
          <linearGradient id="truck-flame-color" x2="100%" y2="0%">
            <stop offset="0" stop-color="#fff6bf"/>
            <stop offset=".3" stop-color="#ffbc3c"/>
            <stop offset=".72" stop-color="#f25718"/>
            <stop offset="1" stop-color="#e03808" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path fill="url(#truck-flame-color)" visibility="hidden"/>
      </svg>
      <canvas class="truck-particles"></canvas>
      <div class="truck-marker"><div class="truck-sprite"></div></div>
    </div>
  `);
  const effect = document.querySelector(".truck-effect");
  const fuelRun = document.querySelector("[data-fuel-run]");
  const fuelObject = fuelRun && document.querySelector("[data-fuel-object]");
  const marker = effect.querySelector(".truck-marker");
  const canvas = effect.querySelector(".tire-traces");
  const drawing = canvas.getContext("2d");
  const particleCanvas = effect.querySelector(".truck-particles");
  const exhaust = particleCanvas.getContext("2d");
  const flame = effect.querySelector(".truck-flame path");
  const mask = effect.querySelector("mask");
  const controls = "button, summary, [role=button], a.button, a.primary, .route-stops a";
  const tapControls = `${controls}, a, input, select, textarea, label, [role=link], [contenteditable]:not([contenteditable=false]), video, audio`;
  const main = document.querySelector("main");
  const surfaces = "h1, h2, h3, h4, h5, h6, a, button, video, table";
  const stickyNav = document.querySelector(".route-nav");
  const dialog = document.querySelector(".truck-dialog");
  const settings = {
    margin: 6,
    speed: 440,
    acceleration: 2600,
    arrivalRate: 10,
    startSlack: 4,
    stopTolerance: 0.6,
    followGap: 58,
    tapTravel: 10,
    tapDuration: 500,
    boostSpeed: 1050,
    boostTurnTime: 65,
    boostIgnitionLead: 85,
    boostDuration: 210,
    scrollForFullBoost: 120,
    trackBreakDistance: 110,
    steering: 14,
    directionHysteresis: 0.065,
    skidAngle: Math.PI / 3,
    tireOffset: 7,
    rearAxle: 11,
    trackSpacing: 6,
    trackDuration: 900,
    skidDuration: 2400,
    smokeInterval: 105,
    smokeRampTime: 1450,
    smokeStartStrength: 0.14,
    stackDelayMin: 1000,
    stackDelayMax: 5000,
    smokeIntensityMin: 0.55,
  };
  let cursor;
  let pointer;
  let space;
  let position;
  let reportedPosition;
  let touchDriving = false;
  let tap;
  let tracks = [];
  let particles = [];
  let smokeEmitters = [];
  let idling = false;
  let lastTrack;
  let parkedAt;
  let frame;
  let previousTime;
  let heading;
  let driveSpeed = 0;
  let displayedFrame = -1;
  let ignitionStart = 0;
  let boostStart = 0;
  let boostEnd = 0;
  let boostPower = 0;
  let boostHeading = 0;
  let lastScrollY = scrollY;
  let layoutChanged = false;
  let scrollingMask;
  let stickyCutout;
  let maskScrollY;

  function updateMask(width, height, obstacles) {
    mask.setAttribute("width", width);
    mask.setAttribute("height", height);
    const svg = mask.namespaceURI;
    const makeRect = ({ x, y, width, height }, color) => {
      const rect = document.createElementNS(svg, "rect");
      for (const [name, value] of Object.entries({ x, y, width, height, fill: color })) {
        rect.setAttribute(name, value);
      }
      return rect;
    };
    scrollingMask = document.createElementNS(svg, "g");
    scrollingMask.append(...obstacles.map(({ x, y, width, height }) =>
      makeRect({ x, y: y + scrollY, width, height }, "black")
    ));
    stickyCutout = makeRect({ x: 0, y: 0, width: 0, height: 0 }, "black");
    mask.textContent = "";
    mask.append(makeRect({ x: 0, y: 0, width, height }, "white"), scrollingMask, stickyCutout);
    maskScrollY = undefined;
    moveMask(scrollY);
  }

  function moveMask(pageY) {
    if (maskScrollY === pageY) return;
    maskScrollY = pageY;
    scrollingMask.setAttribute("transform", `translate(0 ${-pageY})`);
    if (stickyNav) {
      const { x, y, width, height } = stickyNav.getBoundingClientRect();
      for (const [name, value] of Object.entries({ x, y, width, height })) {
        stickyCutout.setAttribute(name, value);
      }
    }
  }

  function createSpace() {
    const size = getComputedStyle(effect);
    const markerWidth = parseFloat(size.getPropertyValue("--truck-width"));
    const markerHeight = parseFloat(size.getPropertyValue("--truck-height"));
    const radius = Math.ceil(Math.hypot(markerWidth, markerHeight) / 2) + settings.margin;
    const width = document.documentElement.clientWidth;
    const height = innerHeight;
    const content = [...main.querySelectorAll(surfaces)].filter((element) => !element.matches("a") || !element.querySelector("img"));
    const boxes = [...document.querySelectorAll(`header, nav, ${controls}`), ...content]
      .filter((element) => !stickyNav?.contains(element))
      .flatMap((element) => [...element.getClientRects()]);
    const range = document.createRange();
    for (const element of main.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, dt, dd, th, td, figcaption, a")) {
      const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (text.nextNode()) {
        if (!text.currentNode.textContent.trim()) continue;
        range.selectNodeContents(text.currentNode);
        boxes.push(...range.getClientRects());
      }
    }
    updateMask(width, height, boxes.filter((box) => box.width > 0 && box.height > 0));
    const scale = markerWidth / 64;
    return { width, height, radius, scale, markerWidth, markerHeight };
  }

  function distanceSquared(first, second) {
    return (first.x - second.x) ** 2 + (first.y - second.y) ** 2;
  }

  function keepInView({ x, y }) {
    const { width, height, radius } = space;
    const horizontalInset = Math.min(width / 2, radius);
    const verticalInset = Math.min(height / 2, radius);
    return {
      x: Math.max(horizontalInset, Math.min(x, width - horizontalInset)),
      y: Math.max(verticalInset, Math.min(y, height - verticalInset)),
    };
  }

  function parkingPoint(stop) {
    const box = stop.getBoundingClientRect();
    const { x, y } = keepInView(pointer);
    const { radius } = space;
    const options = [
      { x: box.left - radius, y },
      { x: box.right + radius, y },
      { x, y: box.top - radius },
      { x, y: box.bottom + radius },
    ].filter((point) => distanceSquared(point, keepInView(point)) === 0);
    options.sort((first, second) => distanceSquared(first, pointer) - distanceSquared(second, pointer));
    return options[0];
  }

  function updateDestination(element, force = false) {
    const stop = element?.closest(controls);
    if (stop && stop === parkedAt && !force) return;
    const parking = stop && parkingPoint(stop);
    parkedAt = parking ? stop : null;
    cursor = parking || keepInView(pointer);
    effect.dataset.parked = "false";
  }

  function drawTracks(now, pageY) {
    tracks = tracks.filter((track) => now - track.time < track.duration);
    drawing.clearRect(0, 0, space.width, space.height);
    drawing.lineCap = "round";
    for (const { from, to, skid, time, duration } of tracks) {
      drawing.lineWidth = 1.5 + skid * 3.3;
      drawing.strokeStyle = `rgb(26 27 24 / ${(0.24 + skid * 0.54) * (1 - (now - time) / duration)})`;
      drawing.beginPath();
      for (const [index, wheel] of from.entries()) {
        drawing.moveTo(wheel.x, wheel.y - pageY);
        drawing.lineTo(to[index].x, to[index].y - pageY);
      }
      drawing.stroke();
    }
  }

  function angleDifference(target, current) {
    return Math.atan2(Math.sin(target - current), Math.cos(target - current));
  }

  function leaveTracks(error, now, throttle, pageY) {
    const skid = Math.min(1, Math.abs(error) / settings.skidAngle + throttle * 0.8);
    const { scale } = space;
    if (lastTrack && distanceSquared(position, lastTrack.position) < (settings.trackSpacing * scale) ** 2) return;

    const forwardX = Math.cos(heading);
    const forwardY = Math.sin(heading);
    const wheels = [-1, 1].map((side) => ({
      x: position.x - (forwardX * settings.rearAxle + side * forwardY * settings.tireOffset) * scale,
      y: position.y + pageY - (forwardY * settings.rearAxle - side * forwardX * settings.tireOffset) * scale,
    }));
    if (lastTrack) {
      tracks.push({
        from: lastTrack.wheels,
        to: wheels,
        skid,
        time: now,
        duration: settings.trackDuration + skid * (settings.skidDuration - settings.trackDuration),
      });
    }
    lastTrack = { position, wheels };
  }

  function updateTruckFrame() {
    const count = atlas.frames.length;
    const index = heading === undefined
      ? atlas.defaultFrame
      : (Math.round((heading + Math.PI / 2) / anglePerFrame) % count + count) % count;
    if (index === displayedFrame) return;
    if (displayedFrame >= 0 && heading !== undefined &&
      Math.abs(angleDifference(heading, frameHeading(displayedFrame))) <
        anglePerFrame / 2 + settings.directionHysteresis) return;
    displayedFrame = index;
    const column = index % atlas.columns;
    const row = Math.floor(index / atlas.columns);
    marker.style.setProperty("--truck-column", `${column * 100 / (atlas.columns - 1)}%`);
    marker.style.setProperty("--truck-row", `${row * 100 / (atlas.rows - 1)}%`);
    marker.dataset.direction = String(index);
  }

  function exhaustPosition(name) {
    const { markerWidth, markerHeight } = space;
    const socket = atlas.frames[displayedFrame][name];
    return {
      x: position.x + (socket.x - 0.5) * markerWidth,
      y: position.y + (socket.y - 0.5) * markerHeight,
    };
  }

  function emitSmoke(now) {
    if (!idling) return;
    const { scale } = space;
    const rear = frameHeading(displayedFrame) + Math.PI;
    for (const emitter of smokeEmitters) {
      if (now < emitter.nextEmission) continue;
      const { socket, startedAt, intensity } = emitter;
      const elapsed = Math.min(1, Math.max(0, (now - startedAt) / settings.smokeRampTime));
      const ramp = elapsed ** 2 * (3 - 2 * elapsed);
      const strength = settings.smokeStartStrength + (1 - settings.smokeStartStrength) * ramp;
      emitter.nextEmission = now + settings.smokeInterval * (1.9 - 0.9 * ramp) / intensity;
      const tail = socket === "rear";
      particles.push({
        ...exhaustPosition(socket),
        dx: ((tail ? Math.cos(rear) * 25 : 0) + (Math.random() - 0.5) * 18) * scale,
        dy: ((tail ? Math.sin(rear) * 12 : 0) - 39 - Math.random() * 15) * scale,
        strength: strength * intensity * (tail ? 1 : 0.8),
        time: now,
        duration: 1250 + Math.random() * 350,
      });
    }
  }

  function drawFlame(now, throttle) {
    if (!throttle) {
      if (flame.getAttribute("visibility") !== "hidden") flame.setAttribute("visibility", "hidden");
      return;
    }
    if (flame.getAttribute("visibility") !== "visible") flame.setAttribute("visibility", "visible");
    const tail = exhaustPosition("flame");
    const scale = space.scale;
    const fade = Math.min(1, (now - ignitionStart + 10) / 45, (boostEnd - now) / 62);
    const length = (20 + 15 * throttle + 3 * Math.sin(now / 27)) * scale * fade;
    const width = (3 + throttle * 2.5) * scale * fade;
    const back = (frameHeading(displayedFrame) + Math.PI) * 180 / Math.PI;
    flame.setAttribute("transform", `translate(${tail.x} ${tail.y}) rotate(${back})`);
    flame.setAttribute("d",
      `M ${-2 * scale} ${-width * 0.38}
       Q ${length * 0.35} ${-width * 1.5} ${length} ${width * 0.12}
       Q ${length * 0.36} ${width * 1.45} ${-2 * scale} ${width * 0.38} Z`);
  }

  function drawExhaust(now) {
    particles = particles.filter((particle) => now - particle.time < particle.duration);
    exhaust.clearRect(0, 0, space.width, space.height);
    const { scale } = space;
    for (const particle of particles) {
      const seconds = (now - particle.time) / 1000;
      const life = 1 - (now - particle.time) / particle.duration;
      const x = particle.x + particle.dx * seconds;
      const y = particle.y + particle.dy * seconds;
      const opacity = particle.strength * life;
      const radius = (3.5 + seconds * 12) * scale;
      const puff = exhaust.createRadialGradient(x, y, 0, x, y, radius);
      puff.addColorStop(0, `rgb(83 87 88 / ${0.45 * opacity})`);
      puff.addColorStop(0.55, `rgb(116 122 124 / ${0.24 * opacity})`);
      puff.addColorStop(1, "rgb(131 137 139 / 0)");
      exhaust.fillStyle = puff;
      exhaust.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  function cancelBoost() {
    ignitionStart = boostStart = boostEnd = boostPower = 0;
  }

  function targetedFuel() {
    if (!fuelObject || fuelObject.hidden || idling || parkedAt) return null;
    const { aimX, aimY, aimRadius } = fuelObject.dataset;
    const point = { x: Number(aimX), y: Number(aimY) };
    return distanceSquared(pointer, point) <= Number(aimRadius) ** 2 ? point : null;
  }

  function animate(now) {
    frame = null;
    if (layoutChanged) {
      layoutChanged = false;
      const previousSpace = space;
      space = createSpace();
      if (space.width !== previousSpace.width || space.height !== previousSpace.height) {
        sizeCanvases();
        position = keepInView(position);
        lastTrack = undefined;
      }
      if (idling) cursor = position;
      else updateDestination(parkedAt, true);
    }
    const dt = previousTime ? Math.min(0.04, (now - previousTime) / 1000) : 1 / 60;
    previousTime = now;
    const pageY = scrollY;
    moveMask(pageY);
    if (parkedAt || idling) cancelBoost();
    const charging = now < boostStart;
    const ignited = ignitionStart > 0 && now >= ignitionStart && now < boostEnd;
    const firing = !charging && now < boostEnd;
    const throttle = firing ? boostPower : 0;
    const fuelTarget = targetedFuel();
    const target = fuelTarget || cursor;
    const gap = touchDriving || parkedAt || idling || firing || fuelTarget ? 0 : settings.followGap * space.scale;
    const dx = target.x - position.x;
    const dy = target.y - position.y;
    const distance = Math.hypot(dx, dy);
    const remaining = Math.max(0, distance - gap);
    const slack = driveSpeed || parkedAt || firing ? settings.stopTolerance : settings.startSlack;
    if (charging) {
      const direction = heading ?? frameHeading(atlas.defaultFrame);
      const turn = angleDifference(boostHeading, direction);
      const limit = Math.PI * dt * 1000 / settings.boostTurnTime;
      heading = ignited ? boostHeading : direction + Math.max(-limit, Math.min(limit, turn));
      driveSpeed = 0;
    } else if (firing || remaining > slack) {
      const speedLimit = firing ? settings.speed + (settings.boostSpeed - settings.speed) * throttle : settings.speed;
      const arrivalSpeed = Math.max(28, remaining * settings.arrivalRate);
      driveSpeed = firing ? speedLimit : Math.min(speedLimit, arrivalSpeed, driveSpeed + settings.acceleration * dt);
      const step = Math.min(remaining, driveSpeed * dt);
      const desired = Math.atan2(dy, dx);
      const error = angleDifference(desired, heading ?? desired);
      heading = firing ? boostHeading : (heading ?? desired) + error * Math.min(1, dt * settings.steering);
      if (step > 0) {
        position = step === distance ? target : { x: position.x + dx * step / distance, y: position.y + dy * step / distance };
        leaveTracks(firing ? angleDifference(desired, heading) : error, now, throttle, pageY);
      }
    } else {
      driveSpeed = 0;
    }
    marker.style.setProperty("--truck-x", `${position.x}px`);
    marker.style.setProperty("--truck-y", `${position.y}px`);
    updateTruckFrame();
    if (fuelRun && !idling && reportedPosition !== position) {
      reportedPosition = position;
      fuelRun.dispatchEvent(new CustomEvent("fuel-truck-position", { detail: position }));
    }
    const moving = Math.hypot(target.x - position.x, target.y - position.y) > gap + slack;
    marker.toggleAttribute("data-charging", charging);
    marker.toggleAttribute("data-boost", firing);
    marker.toggleAttribute("data-idling", idling);
    effect.dataset.parked = String(Boolean(parkedAt && !moving));
    document.body.classList.add("truck-driving");
    drawTracks(now, pageY);
    emitSmoke(now);
    drawExhaust(now);
    drawFlame(now, ignited ? boostPower : 0);
    if (moving || charging || firing || tracks.length || idling || particles.length) frame = requestAnimationFrame(animate);
    else previousTime = undefined;
  }

  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    effect.hidden = true;
    reportedPosition = undefined;
    fuelRun?.dispatchEvent(new CustomEvent("fuel-truck-position", { detail: null }));
    document.body.classList.remove("truck-driving");
    cursor = pointer = space = position = lastTrack = parkedAt = previousTime = undefined;
    tap = undefined;
    touchDriving = false;
    tracks = [];
    particles = [];
    idling = false;
    smokeEmitters = [];
    heading = undefined;
    driveSpeed = 0;
    displayedFrame = -1;
    cancelBoost();
    lastScrollY = scrollY;
    layoutChanged = false;
  }

  function follow(event) {
    if (reducedMotion.matches || event.pointerType !== "mouse" || event.buttons || dialog?.open) return;
    driveTo(event, false);
  }

  function sizeCanvases() {
    const pixelRatio = Math.min(devicePixelRatio, 2);
    for (const context of [drawing, exhaust]) {
      context.canvas.width = Math.round(space.width * pixelRatio);
      context.canvas.height = Math.round(space.height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
  }

  function driveTo(event, viaTouch) {
    if (idling) {
      idling = false;
      smokeEmitters = [];
    }
    touchDriving = viaTouch;
    pointer = { x: event.clientX, y: event.clientY };
    if (!space) {
      lastScrollY = scrollY;
      space = createSpace();
      sizeCanvases();
      const dock = document.querySelector(".truck-dock")?.getBoundingClientRect();
      const fallback = viaTouch ? { x: pointer.x, y: 0 } : pointer;
      const entry = dock && dock.bottom > 0 && dock.top < space.height
        ? { x: dock.x + dock.width / 2, y: dock.y + dock.height / 2 }
        : fallback;
      position = keepInView(entry);
    }
    updateDestination(event.target);
    effect.hidden = false;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function startTap(event) {
    if (event.pointerType !== "touch") return;
    tap = undefined;
    if (!event.isPrimary || reducedMotion.matches || dialog?.open || event.target.closest(tapControls)) return;
    tap = { id: event.pointerId, x: event.clientX, y: event.clientY, startedAt: event.timeStamp };
  }

  function cancelMovedTap(event) {
    if (tap?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > settings.tapTravel) tap = undefined;
  }

  function finishTap(event) {
    cancelMovedTap(event);
    if (tap?.id !== event.pointerId) return;
    const duration = event.timeStamp - tap.startedAt;
    tap = undefined;
    if (duration > settings.tapDuration || reducedMotion.matches || dialog?.open) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (!target || target.closest(tapControls)) return;
    driveTo(event, true);
  }

  function refreshLayout() {
    if (!space) return;
    layoutChanged = true;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function syncPageScroll() {
    const pageY = scrollY;
    const delta = pageY - lastScrollY;
    lastScrollY = pageY;
    if (!space) return;
    if (Math.abs(delta) > settings.trackBreakDistance) lastTrack = undefined;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function boostOnWheel(event) {
    if (event.ctrlKey || !event.deltaY || reducedMotion.matches || dialog?.open) return;
    if (!space || idling || touchDriving) {
      const { clientX, clientY, target } = event;
      follow({ clientX, clientY, target, pointerType: "mouse" });
    }
    const now = performance.now();
    const requestedHeading = Math.sign(event.deltaY) * Math.PI / 2;
    parkedAt = null;
    cursor = keepInView(pointer);
    if (now >= boostEnd || requestedHeading !== boostHeading) {
      boostPower = 0;
      ignitionStart = now + settings.boostTurnTime;
      boostStart = ignitionStart + settings.boostIgnitionLead;
      boostEnd = boostStart + settings.boostDuration;
    }
    boostHeading = requestedHeading;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    boostPower = Math.min(1, Math.max(boostPower, 0.78 + Math.abs(event.deltaY) * unit / settings.scrollForFullBoost));
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function idleOutside() {
    if (!position || idling) return;
    cursor = position;
    cancelBoost();
    reportedPosition = undefined;
    fuelRun?.dispatchEvent(new CustomEvent("fuel-truck-position", { detail: null }));
    marker.removeAttribute("data-boost");
    flame.setAttribute("visibility", "hidden");
    idling = true;
    const now = performance.now();
    const delay = settings.stackDelayMin + Math.random() * (settings.stackDelayMax - settings.stackDelayMin);
    const intensity = settings.smokeIntensityMin + Math.random() * (1 - settings.smokeIntensityMin);
    smokeEmitters = [
      { socket: "rear", startedAt: now, nextEmission: now, intensity },
      ...["leftStack", "rightStack"].map((socket) => ({ socket, startedAt: now + delay, nextEmission: now + delay, intensity })),
    ];
    if (!document.hidden && !frame) frame = requestAnimationFrame(animate);
  }

  function pauseInBackground() {
    if (document.hidden) {
      idleOutside();
      if (frame) cancelAnimationFrame(frame);
      frame = null;
      previousTime = undefined;
    } else if (idling && !frame) {
      frame = requestAnimationFrame(animate);
    }
  }

  addEventListener("pointermove", follow, { passive: true });
  addEventListener("pointerdown", startTap, { passive: true });
  addEventListener("pointermove", cancelMovedTap, { passive: true });
  addEventListener("pointerup", finishTap, { passive: true });
  addEventListener("pointercancel", (event) => {
    if (tap?.id === event.pointerId) tap = undefined;
  }, { passive: true });
  addEventListener("scroll", syncPageScroll, { passive: true });
  addEventListener("wheel", boostOnWheel, { passive: true });
  addEventListener("resize", () => {
    if (touchDriving || tap) refreshLayout();
    else reset();
  });
  addEventListener("blur", idleOutside);
  document.documentElement.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") idleOutside();
  });
  document.addEventListener("visibilitychange", pauseInBackground);
  document.addEventListener("toggle", refreshLayout, true);
  if ("ResizeObserver" in window) new ResizeObserver(refreshLayout).observe(main);
  document.querySelector("[data-inspect]")?.addEventListener("click", reset);
  reducedMotion.addEventListener("change", reset);
})();
