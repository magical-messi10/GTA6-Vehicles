(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const active = new WeakMap();
  const flipActive = new Map();
  const dialogCloses = new WeakMap();
  const initializedRolls = new WeakSet();

  const tokens = getComputedStyle(document.documentElement);
  const easing = tokens.getPropertyValue("--ease-out").trim() || "cubic-bezier(.16, 1, .3, 1)";
  const easeSnap = tokens.getPropertyValue("--ease-snap").trim() || "cubic-bezier(.22, 1, .36, 1)";
  const panel = parseFloat(tokens.getPropertyValue("--dur-panel")) || 380;
  const ui = parseFloat(tokens.getPropertyValue("--dur-ui")) || 280;

  reduced.addEventListener("change", event => {
    if (!event.matches) return;
    for (const animation of flipActive.values()) animation.cancel();
    flipActive.clear();
    for (const animation of document.getAnimations()) {
      if (animation.id === "vi-count" || animation.id === "vi-reveal") animation.cancel();
    }
  });

  function cancelElementMotion(el) {
    const anim = active.get(el);
    if (anim) {
      anim.cancel();
      active.delete(el);
    }
  }

  function rollText(element, text, { dir = 0, instant = false } = {}) {
    if (!element) return;
    const nextText = String(text ?? "");
    const prevText = element.dataset.rollValue ?? element.textContent ?? "";

    if (!initializedRolls.has(element) || prevText === "" || instant || reduced.matches || element.hidden || !element.animate) {
      cancelElementMotion(element);
      if (element.textContent !== nextText || element.childElementCount) element.textContent = nextText;
      if (element.dataset.rollValue !== nextText) element.dataset.rollValue = nextText;
      if (element.hasAttribute("data-roll-labeled")) {
        element.removeAttribute("aria-label");
        element.removeAttribute("data-roll-labeled");
      }
      initializedRolls.add(element);
      return;
    }

    if (prevText === nextText) return;

    let direction = dir;
    if (!direction) {
      const numA = parseFloat(prevText.replace(/,/g, ""));
      const numB = parseFloat(nextText.replace(/,/g, ""));
      if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
        direction = numB > numA ? 1 : -1;
      } else {
        direction = 1;
      }
    }

    element.dataset.rollValue = nextText;
    cancelElementMotion(element);

    if (/^\d+$/.test(nextText) && /^\d+$/.test(prevText)) {
      element.setAttribute("aria-label", nextText);
      element.setAttribute("data-roll-labeled", "");
      const fragment = document.createDocumentFragment();
      const animated = [];
      for (let i = 0; i < nextText.length; i++) {
        const place = nextText.length - 1 - i;
        const oldIndex = prevText.length - 1 - place;
        const oldChar = oldIndex >= 0 ? prevText[oldIndex] : "";
        const span = document.createElement("span");
        span.className = "roll-digit";
        span.setAttribute("aria-hidden", "true");
        span.textContent = nextText[i];
        fragment.appendChild(span);
        if (nextText[i] !== oldChar) animated.push(span);
      }
      element.replaceChildren(fragment);
      for (const span of animated) {
        span.animate(
          [
            { opacity: 0.35, transform: `translateY(${direction * 5}px)` },
            { opacity: 1, transform: "none" }
          ],
          { duration: 236, easing: easeSnap, id: "vi-count" }
        );
      }
      return;
    }

    if (element.hasAttribute("data-roll-labeled")) {
      element.removeAttribute("aria-label");
      element.removeAttribute("data-roll-labeled");
    }
    element.textContent = nextText;
    active.set(
      element,
      element.animate(
        [
          { opacity: 0.58, transform: `translateY(${direction * 4}px)` },
          { opacity: 1, transform: "none" }
        ],
        { duration: 226, easing: easeSnap, id: "vi-count" }
      )
    );
  }

  function transitionHeight(container, update, open = true) {
    transitionHeights([{container, update, open}]);
  }

  function transitionHeights(changes) {
    const e04 = window.GTA_E04_CARD_MOTION;
    if (e04 && changes.length && changes.every(item => item.container?.classList.contains("card-panels"))) {
      return e04.run(changes, originalTransitionHeights);
    }
    return originalTransitionHeights(changes);
  }

  function originalTransitionHeights(changes) {
    const fromHeights = changes.map(({container}) => container.hidden ? 0 : container.getBoundingClientRect().height);
    for (const {container, update, open} of changes) {
      cancelElementMotion(container);
      container.classList.remove("is-resizing");
      container.hidden = false;
      container.inert = !open;
      update();
    }
    const toHeights = changes.map(({container, open}) => open ? container.getBoundingClientRect().height : 0);
    changes.forEach(({container, open}, index) => {
      const from = fromHeights[index], to = toHeights[index];
      if (reduced.matches || Math.abs(to - from) < 1 || !container.animate) {
        container.hidden = !open;
        return;
      }
      container.classList.add("is-resizing");
      const motion = container.animate([{height: from + "px"}, {height: to + "px"}], {duration: panel, easing});
      active.set(container, motion);
      motion.onfinish = () => {
        if (active.get(container) !== motion) return;
        container.hidden = !open;
        container.classList.remove("is-resizing");
        active.delete(container);
      };
    });
  }

  function closeDialogAnimated(dialog, leavingClass = "is-leaving") {
    if (!dialog.open) return Promise.resolve();
    if (dialogCloses.has(dialog)) return dialogCloses.get(dialog);
    if (reduced.matches) {
      dialog.close();
      return Promise.resolve();
    }
    const style = getComputedStyle(dialog);
    dialog.style.setProperty("--personal-close-transform", style.transform);
    dialog.style.setProperty("--personal-close-opacity", style.opacity);
    dialog.classList.add(leavingClass);
    const closing = Promise.allSettled(dialog.getAnimations().map(animation => animation.finished)).then(() => {
      dialog.close();
      dialog.classList.remove(leavingClass);
      dialog.style.removeProperty("--personal-close-transform");
      dialog.style.removeProperty("--personal-close-opacity");
      dialogCloses.delete(dialog);
    });
    dialogCloses.set(dialog, closing);
    return closing;
  }

  function spatialReveal(
    items,
    {
      origin = "top-center",
      columns = 0,
      limit = 24,
      step = 35,
      maxDelay = 100,
      duration = ui,
      scale = 0.94,
      y = 6,
      x = 0,
      opacityFrom = 0,
      extraDelay = 0,
      viewportEl = null
    } = {}
  ) {
    if (reduced.matches) return;
    let list = Array.from(items);
    if (viewportEl) {
      const vp = viewportEl.getBoundingClientRect();
      list = list.filter(el => {
        const r = el.getBoundingClientRect();
        return r.bottom >= vp.top && r.top <= vp.bottom;
      });
    }
    list = list.slice(0, limit);
    if (!list.length) return;

    let cols = columns;
    if (!cols) {
      const firstTop = list[0].offsetTop;
      cols = list.findIndex(el => el.offsetTop > firstTop + 2);
      if (cols <= 0) cols = Math.min(4, list.length);
    }
    const rows = Math.max(1, Math.ceil(list.length / cols));

    let ox = (cols - 1) / 2;
    let oy = 0;
    if (origin === "top-left") {
      ox = 0;
      oy = 0;
    } else if (origin === "top-right") {
      ox = Math.max(0, cols - 1);
      oy = 0;
    } else if (origin === "left") {
      ox = 0;
      oy = Math.max(0, (rows - 1) / 2);
    } else if (origin === "right") {
      ox = Math.max(0, cols - 1);
      oy = Math.max(0, (rows - 1) / 2);
    }

    list.forEach((item, index) => {
      if (!item.animate) return;
      cancelElementMotion(item);
      const col = index % cols;
      const row = Math.floor(index / cols);
      const dist = Math.hypot(col - ox, row - oy);
      const delay = Math.min(maxDelay, Math.round(dist * step)) + extraDelay;
      const anim = item.animate(
        [
          { opacity: opacityFrom, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})` },
          { opacity: 1, transform: "none" }
        ],
        { duration, delay, fill: "backwards", easing, id: "vi-reveal" }
      );
      active.set(item, anim);
      anim.onfinish = anim.oncancel = () => {
        if (active.get(item) === anim) active.delete(item);
      };
    });
  }

  function revealGroup(items, limit = 8) {
    spatialReveal(items, {
      origin: "top-left",
      columns: 1,
      limit,
      step: 14,
      maxDelay: limit * 14,
      scale: 1,
      y: 10,
      opacityFrom: 0.68
    });
  }

  function* gridsInViewport(grids, top, bottom) {
    if (!grids.length) return;
    const first = grids[0].getBoundingClientRect();
    let start = 0;
    if (first.bottom < top) {
      start = 1;
      let end = grids.length;
      // Brand groups are stacked vertically, even when their cards use columns.
      while (start < end) {
        const mid = (start + end) >>> 1;
        if (grids[mid].getBoundingClientRect().bottom < top) start = mid + 1;
        else end = mid;
      }
    }
    for (let i = start; i < grids.length; i++) {
      const bounds = i === 0 ? first : grids[i].getBoundingClientRect();
      if (bounds.top >= bottom) break;
      yield grids[i];
    }
  }

  function visibleFlipItems(items, viewportEl, maxItems, ordered, viewportRect) {
    const vp = viewportRect ?? viewportEl?.getBoundingClientRect();
    const visible = [];
    let start = 0;
    const end = items.length;
    if (ordered && vp) {
      // This range includes adjacent rows whose active transforms can put them
      // inside the viewport before their layout boxes get there.
      const nearTop = vp.top - 180;
      let hi = end;
      while (start < hi) {
        const mid = (start + hi) >>> 1;
        if (items[mid].getBoundingClientRect().bottom < nearTop) start = mid + 1;
        else hi = mid;
      }
    }
    for (let index = start; index < end; index++) {
      const item = items[index];
      if (!item.isConnected) continue;
      const rect = item.getBoundingClientRect();
      if (ordered && vp && rect.top > vp.bottom + 180) break;
      if (rect.width === 0 && rect.height === 0) continue;
      if (vp) {
        if (rect.top > vp.bottom || rect.bottom < vp.top ||
            rect.left > vp.right || rect.right < vp.left) continue;
      }
      visible.push({ item, rect });
      if (visible.length >= maxItems) break;
    }
    return visible;
  }

  const layoutFlights = new WeakMap();

  function layoutPose(animation) {
    const flight = layoutFlights.get(animation);
    if (!flight || animation.playState === "idle") return { x: 0, y: 0, vx: 0, vy: 0 };
    return flight(Math.max(0, Number(animation.currentTime) || 0));
  }

  // Sample a finite curve with a continuous first derivative. A reversal uses
  // the previous flight's tangent, then comes to rest at the new destination.
  function moveLayout(item, { x, y = 0, vx = 0, vy = 0, toX = 0, toY = 0, duration = 280 }) {
    const pose = ms => {
      const t = Math.min(1, ms / duration);
      const r = 1 - t;
      const distance = r ** 3 * (1 + 3 * t);
      const momentum = t * r ** 3;
      const speed = -12 * t * r ** 2 / duration;
      const tangent = r ** 2 * (1 - 4 * t);
      return {
        x: toX + (x - toX) * distance + vx * duration * momentum,
        y: toY + (y - toY) * distance + vy * duration * momentum,
        vx: (x - toX) * speed + vx * tangent,
        vy: (y - toY) * speed + vy * tangent
      };
    };
    const steps = Math.ceil(duration / 8);
    const frames = Array.from({ length: steps + 1 }, (_, index) => {
      const p = pose(index / steps * duration);
      return { translate: `${p.x}px ${p.y}px` };
    });
    const motion = item.animate(frames, { duration, fill: "both" });
    layoutFlights.set(motion, pose);
    return motion;
  }

  function captureFlip(items, { keyOf = item => item.dataset.id, viewportEl, maxItems = 20, ordered = false, viewportRect } = {}) {
    const map = new Map();
    if (!items) return map;
    if (!reduced.matches) {
      const orderedNow = ordered && (flipActive.size === 0 || !Array.prototype.some.call(items, item => flipActive.has(item)));
      for (const { item, rect } of visibleFlipItems(items, viewportEl, maxItems, orderedNow, viewportRect)) {
        const key = keyOf(item);
        if (key) {
          const animation = flipActive.get(item);
          const opacity = animation ? Number(getComputedStyle(item).opacity) : 1;
          const { vx, vy } = layoutPose(animation);
          map.set(key, { left: rect.left, top: rect.top, width: rect.width, height: rect.height, opacity, vx, vy, item });
        }
      }
    }
    if (flipActive.size) {
      for (const item of items) {
        flipActive.get(item)?.cancel();
        flipActive.delete(item);
      }
    }
    return map;
  }

  function playFlip(items, prevRects, {
    keyOf = item => item.dataset.id, viewportEl, maxItems = 20, duration = panel, ordered = false,
    enter = ui, enterDelay = 0, enterOpacity = .75, enterY = 8, fallback,
    layoutEasing = easeSnap, maxDistance = Infinity, retainVelocity = false, scaleSize = false, wrapRows = 0, measurements
  } = {}) {
    if (reduced.matches || !items || !prevRects) return;
    for (const { item, rect: last } of measurements ?? visibleFlipItems(items, viewportEl, maxItems, ordered)) {
      if (!item.animate) continue;
      const first = prevRects.get(keyOf(item)) || fallback?.(item, last);
      let anim = null;
      if (first) {
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        const distance = Math.hypot(dx, dy);
        const sx = scaleSize && last.width ? first.width / last.width : 1;
        const sy = scaleSize && last.height ? first.height / last.height : 1;
        const resized = Math.abs(sx - 1) + Math.abs(sy - 1) > .01;
        if (wrapRows && Math.abs(dx) > last.width * .85 && Math.abs(dy) > last.height * .55) {
          // A row break is a cut. Keep both ends local instead of flying across another vehicle.
          const dir = wrapRows;
          const full = "polygon(-12% 0,112% 0,100% 100%,-24% 100%)";
          const cut = dir > 0 ? "polygon(112% 0,112% 0,100% 100%,100% 100%)" : "polygon(-12% 0,-12% 0,-24% 100%,-24% 100%)";
          const enter = dir < 0 ? "polygon(112% 0,112% 0,100% 100%,100% 100%)" : "polygon(-12% 0,-12% 0,-24% 100%,-24% 100%)";
          const firstPose = x => "translate3d(" + (dx + x) + "px," + dy + "px,0) scale(" + sx + "," + sy + ")";
          anim = item.animate([
            { transform:firstPose(0), clipPath:full, opacity:first.opacity, easing:"ease-in" },
            { transform:firstPose(dir*20), clipPath:cut, opacity:0, offset: .404 },
            { transform:"translateX(" + (-dir*20) + "px)", clipPath:enter, opacity:0, offset:.405, easing:layoutEasing },
            { transform:"none", clipPath:full, opacity:1 }
          ].map(frame => ({...frame,transformOrigin:"top left"})), {duration:420});
        } else if (distance <= maxDistance && (distance > 0.5 || resized || first.opacity < .99 ||
            (retainVelocity && Math.hypot(first.vx || 0, first.vy || 0) > .01))) {
          anim = retainVelocity && !resized
            ? moveLayout(item, { x: dx, y: dy, vx: first.vx, vy: first.vy, duration })
            : item.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`, transformOrigin: "top left", opacity: first.opacity },
              { transform: "none", transformOrigin: "top left", opacity: 1 }
            ],
            { duration, easing: layoutEasing }
          );
        }
      } else if (enter) {
        anim = item.animate(
          [
            { opacity: enterOpacity, transform: `translate3d(0, ${enterY}px, 0)` },
            { opacity: 1, transform: "none" }
          ],
          { duration: enter, delay: enterDelay, easing, fill: "backwards" }
        );
      }
      if (anim) {
        flipActive.set(item, anim);
        anim.oncancel = () => {
          if (flipActive.get(item) === anim) flipActive.delete(item);
        };
        anim.onfinish = () => {
          anim.oncancel();
          anim.cancel();
        };
      }
    }
  }

  function createSpringDrawer({
    panel: sheet,
    handleSelector = null,
    scrollEl = null,
    backdrop = null,
    isEnabled = () => true,
    isOpen = () => true,
    onDismissRequest = null,
    onReopen = null,
    onSettled = null,
    stiffness = 380,
    damping = 39,
    mass = 1,
    resistance = 0.23,
    backdropExponent = 1.8,
    velocityWindow = 90,
    maxVelocity = 2400,
    e02 = true,
    getBgTargets = null,
    backgroundMotion,
    getLayerMap = null,
    getBarFills = null,
    getBarTracks = null
  }) {
    if (e02 && window.E02DrawerMotion) {
      return window.E02DrawerMotion.createEngine({
        sheet,
        backdrop,
        handleSelector,
        scrollEl,
        getBgTargets,
        backgroundMotion,
        getLayerMap,
        getBarFills,
        getBarTracks,
        isEnabled,
        isOpen,
        isReducedMotion: () => reduced.matches,
        onDismissRequest,
        onReopen,
        onSettled
      });
    }
    let position = 0;
    let velocity = 0;
    let target = 0;
    let height = 1;
    let raf = 0;
    let lastTime = 0;
    let state = "closed";
    let samples = [];
    let pointerDrag = null;
    let touchDrag = null;
    const events = new AbortController();
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const isControl = node => Boolean(node?.closest?.("button, a, input, textarea, select, [data-no-drag]"));

    function measure() {
      height = Math.max(1, sheet.offsetHeight + 4);
      return height;
    }

    function readY() {
      const t = getComputedStyle(sheet).transform;
      return t === "none" ? 0 : new DOMMatrixReadOnly(t).m42;
    }

    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function render() {
      sheet.style.transform = `translate3d(0, ${position}px, 0)`;
      if (backdrop) {
        const progress = clamp(1 - Math.max(0, position) / height, 0, 1);
        backdrop.style.opacity = String(1 - (1 - progress) ** backdropExponent);
      }
    }

    function releaseStyles() {
      stop();
      velocity = 0;
      sheet.classList.remove("spring-moving");
      sheet.style.removeProperty("transform");
      sheet.style.removeProperty("transition");
      if (backdrop) {
        backdrop.style.removeProperty("opacity");
        backdrop.style.removeProperty("transition");
      }
    }

    function finish(to) {
      stop();
      position = to;
      velocity = 0;
      state = to > 0 ? "closed" : "open";
      releaseStyles();
      onSettled?.({ closed: to > 0, position: to, state });
    }

    function sample() {
      const now = performance.now();
      samples.push({ time: now, position });
      samples = samples.filter(item => now - item.time <= velocityWindow);
    }

    function getVelocity() {
      const now = performance.now();
      const recent = samples.filter(item => now - item.time <= velocityWindow);
      if (recent.length < 2) return 0;
      const first = recent[0];
      const elapsed = Math.max(0.008, (now - first.time) / 1000);
      return clamp((position - first.position) / elapsed, -maxVelocity, maxVelocity);
    }

    function releasePointerDrag() {
      if (!pointerDrag) return;
      const id = pointerDrag.id;
      pointerDrag = null;
      if (sheet.hasPointerCapture?.(id)) {
        try { sheet.releasePointerCapture(id); } catch {}
      }
    }

    function settle(to, from = position, initialVelocity = 0) {
      stop();
      if (to === 0 && !isOpen()) onReopen?.();
      if (!isEnabled() || reduced.matches) {
        finish(to);
        return;
      }
      measure();
      target = to;
      position = Math.min(height, from);
      velocity = clamp(initialVelocity, -maxVelocity, maxVelocity);
      state = to > 0 ? "closing" : "settling";
      sheet.classList.add("spring-moving");
      sheet.style.transition = "none";
      if (backdrop) backdrop.style.transition = "none";
      render();
      lastTime = performance.now();

      function tick(now) {
        let dt = clamp((now - lastTime) / 1000, 0, 0.04);
        lastTime = now;
        while (dt > 0) {
          const step = Math.min(dt, 1 / 240);
          const acc = (-stiffness * (position - target) - damping * velocity) / mass;
          velocity += acc * step;
          position += velocity * step;
          dt -= step;
        }
        render();
        if (Math.abs(target - position) < 0.75 && Math.abs(velocity) < 18) {
          finish(target);
          return;
        }
        raf = requestAnimationFrame(tick);
      }

      raf = requestAnimationFrame(tick);
    }

    function open(from = null, initialVelocity = velocity) {
      releasePointerDrag();
      touchDrag = null;
      const startY = from !== null ? from : state === "closed" ? measure() : readY();
      settle(0, startY, initialVelocity);
    }

    function close(from = null, initialVelocity = velocity) {
      releasePointerDrag();
      touchDrag = null;
      const startY = from !== null ? from : readY();
      measure();
      settle(height, startY, initialVelocity);
    }

    function applyDragTravel(travel) {
      position = travel < 0
        ? (travel * resistance) / (1 + Math.abs(travel) / 75)
        : Math.min(travel, height + 16);
      sample();
      render();
    }

    function shouldDismiss(vel) {
      return position > 12 && position + vel * 0.13 > Math.min(160, height * 0.3);
    }

    const listen = (el, type, fn, opts) => el.addEventListener(type, fn, { ...opts, signal: events.signal });

    const canGrab = () => isEnabled() && (isOpen() || state === "closing");

    listen(sheet, "pointerdown", event => {
      if (!canGrab() || !event.isPrimary || event.button !== 0 || isControl(event.target)) return;
      const inHandle = !handleSelector || Boolean(event.target.closest(handleSelector));
      const inScrollFallback = Boolean(scrollEl && event.pointerType !== "touch" && scrollEl.contains(event.target) && scrollEl.scrollTop <= 0);
      if (!inHandle && !inScrollFallback) return;

      const y = readY();
      const caughtClosing = state === "closing";
      stop();
      measure();
      position = y;
      samples = [{ time: performance.now(), position: y }];
      sheet.classList.add("spring-moving");
      sheet.style.transition = "none";
      if (backdrop) backdrop.style.transition = "none";
      render();
      pointerDrag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        offset: y,
        fromScroll: !inHandle,
        caughtClosing,
        dragging: false
      };
      try { sheet.setPointerCapture?.(event.pointerId); } catch {}
    });

    listen(sheet, "pointermove", event => {
      if (!pointerDrag || pointerDrag.id !== event.pointerId) return;
      const dx = event.clientX - pointerDrag.startX;
      const dy = event.clientY - pointerDrag.startY;
      const slop = pointerDrag.fromScroll ? 12 : event.pointerType === "touch" ? 8 : 3;
      if (!pointerDrag.dragging) {
        if (pointerDrag.fromScroll && (dy < 0 || (scrollEl && scrollEl.scrollTop > 0))) {
          releasePointerDrag();
          settle(0, position, 0);
          return;
        }
        if (Math.abs(dx) > Math.max(slop, Math.abs(dy))) {
          releasePointerDrag();
          settle(0, position, 0);
          return;
        }
        if ((pointerDrag.fromScroll ? dy : Math.abs(dy)) < slop) return;
        if (pointerDrag.fromScroll && dy <= Math.abs(dx) * 1.4) return;
        pointerDrag.dragging = true;
        state = "dragging";
      }
      applyDragTravel(pointerDrag.offset + dy);
    });

    function finishPointer(event) {
      const drag = pointerDrag;
      if (!drag || drag.id !== event.pointerId) return;
      releasePointerDrag();
      const vel = event.type === "pointerup" ? getVelocity() : 0;
      if (event.type === "pointerup" && (drag.dragging || drag.caughtClosing) && shouldDismiss(vel)) {
        velocity = vel;
        if (onDismissRequest) onDismissRequest(vel, position);
        else close(position, vel);
      } else {
        settle(0, position, vel);
      }
    }

    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => listen(sheet, type, finishPointer));

    if (scrollEl) {
      listen(
        scrollEl,
        "touchstart",
        event => {
          if (!canGrab() || event.touches.length !== 1 || isControl(event.target)) return;
          if (scrollEl.scrollTop > 0) return;
          const t = event.touches[0];
          const caughtClosing = state === "closing";
          if (caughtClosing) stop();
          touchDrag = {
            id: t.identifier,
            startX: t.clientX,
            startY: t.clientY,
            offset: readY(),
            caughtClosing,
            lockedScroll: false,
            dragging: false
          };
        },
        { passive: true }
      );

      listen(
        scrollEl,
        "touchmove",
        event => {
          if (!touchDrag || touchDrag.lockedScroll) return;
          if (event.touches.length !== 1) {
            touchDrag.lockedScroll = true;
            return;
          }
          const t = Array.from(event.touches).find(item => item.identifier === touchDrag.id) || event.touches[0];
          const dx = t.clientX - touchDrag.startX;
          const dy = t.clientY - touchDrag.startY;
          if (!touchDrag.dragging) {
            if (dy < -2 || scrollEl.scrollTop > 0) {
              touchDrag.lockedScroll = true;
              return;
            }
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
              touchDrag.lockedScroll = true;
              return;
            }
            if (dy <= 12 || dy <= Math.abs(dx) * 1.4) return;
            touchDrag.dragging = true;
            state = "dragging";
            stop();
            measure();
            position = touchDrag.offset;
            samples = [{ time: performance.now(), position }];
            sheet.classList.add("spring-moving");
            sheet.style.transition = "none";
            if (backdrop) backdrop.style.transition = "none";
          }
          event.preventDefault();
          applyDragTravel(touchDrag.offset + dy);
        },
        { passive: false }
      );

      const finishTouch = event => {
        if (!touchDrag) return;
        const drag = touchDrag;
        touchDrag = null;
        if (!drag.dragging && !drag.caughtClosing) return;
        const vel = event.type === "touchend" ? getVelocity() : 0;
        if (event.type === "touchend" && (drag.dragging || drag.caughtClosing) && shouldDismiss(vel)) {
          velocity = vel;
          if (onDismissRequest) onDismissRequest(vel, position);
          else close(position, vel);
        } else {
          settle(0, position, vel);
        }
      };

      listen(scrollEl, "touchend", finishTouch);
      listen(scrollEl, "touchcancel", finishTouch);
    }

    let observer = null;
    if ("ResizeObserver" in window) {
      observer = new ResizeObserver(() => {
        if (state === "closed" || !isEnabled()) return;
        const prev = height;
        measure();
        if (state === "closing" && prev !== height) settle(height, position, velocity);
      });
      observer.observe(sheet);
    }

    listen(reduced, "change", () => {
      if (reduced.matches && raf) finish(target);
    });

    function reset() {
      releasePointerDrag();
      touchDrag = null;
      releaseStyles();
      state = isOpen() ? "open" : "closed";
    }

    function destroy() {
      releasePointerDrag();
      touchDrag = null;
      releaseStyles();
      events.abort();
      observer?.disconnect();
    }

    return {
      open,
      close,
      stop,
      reset,
      releaseStyles,
      readY,
      isDragging: () => Boolean(pointerDrag?.dragging || touchDrag?.dragging),
      isMoving: () => Boolean(raf || pointerDrag?.dragging || touchDrag?.dragging),
      destroy,
      get state() { return state; },
      get position() { return position; },
      get velocity() { return velocity; }
    };
  }

  // Closed-form damped-spring trajectory (same curve as the E01 A03.2 prototype):
  // evaluated from elapsed wall time, so the curve never stretches on low-frame-rate devices.
  function evalSpring(from, v0, to, omega, zeta, elapsedSec) {
    const t = Math.max(0, elapsedSec);
    const x0 = from - to;
    if (zeta >= 1 - 1e-6) {
      const decay = Math.exp(-omega * t);
      const B = v0 + omega * x0;
      return {
        p: to + (x0 + B * t) * decay,
        v: (v0 - omega * B * t) * decay
      };
    }
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const B = (v0 + zeta * omega * x0) / wd;
    const decay = Math.exp(-zeta * omega * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    return {
      p: to + decay * (x0 * cos + B * sin),
      v: decay * ((B * wd - zeta * omega * x0) * cos - (x0 * wd + zeta * omega * B) * sin)
    };
  }

  const springFallback = "cubic-bezier(.22, 1, .36, 1)";
  const springStops = new Map();
  function appleSpring({ response, dampingRatio = 1 }) {
    if (!(response > 0) || !(dampingRatio > 0 && dampingRatio <= 1)) {
      throw new RangeError("Expected a positive response and a damping ratio in (0, 1]");
    }
    const omega = 2 * Math.PI / response;
    return { mass: 1, stiffness: omega ** 2, damping: 2 * dampingRatio * omega, omega, dampingRatio };
  }

  function springTiming(response, dampingRatio = 1) {
    const key = response + ":" + dampingRatio;
    if (!springStops.has(key)) {
      const { omega } = appleSpring({ response, dampingRatio });
      const sample = t => evalSpring(0, 0, 1, omega, dampingRatio, t);
      // Bound the residual; sample through the next beat for an underdamped curve.
      let end = response;
      for (; end < response * 4; end += .001) {
        const tail = [sample(end), sample(end + response / 8), sample(end + response / 4)];
        if (tail.every(({p, v}) => Math.abs(1 - p) <= .005 && Math.abs(v) <= .25)) break;
      }
      const count = 51;
      const stops = Array.from({length: count}, (_, i) =>
        i === count - 1 ? 1 : +sample(end * i / (count - 1)).p.toFixed(6));
      const easing = "linear(" + stops.join(", ") + ")";
      springStops.set(key, {
        duration: Math.round(end * 1000),
        easing: CSS.supports("animation-timing-function", easing) ? easing : springFallback
      });
    }
    return springStops.get(key);
  }

  function createContinuousSpring({ stiffness = 420, damping = 41, mass = 1,
    positionEpsilon = .0005, velocityEpsilon = .005, onUpdate, onRest } = {}) {
    let value = 0;
    let velocity = 0;
    let target = 0;
    let raf = 0;
    let run = null;

    function stop() {
      run = null;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }

    function snap(nextValue) {
      stop();
      target = nextValue;
      value = nextValue;
      velocity = 0;
      onUpdate?.(value, velocity);
      onRest?.(value);
    }

    function arm() {
      if (!raf && run) raf = requestAnimationFrame(tick);
    }

    function tick(now) {
      raf = 0;
      if (!run) return;
      const runAt = run;
      const elapsed = Math.max(0, (now - runAt.at) / 1000);
      const state = evalSpring(runAt.from, runAt.v0, runAt.to, runAt.omega, runAt.zeta, elapsed);
      value = state.p;
      velocity = state.v;
      const settled = Math.abs(runAt.to - value) < positionEpsilon && Math.abs(velocity) < velocityEpsilon;
      if (settled) {
        value = runAt.to;
        velocity = 0;
        if (run === runAt) run = null;
        onUpdate?.(value, 0);
        onRest?.(value);
      } else {
        onUpdate?.(value, velocity);
        arm();
      }
    }

    function startRun() {
      const omega = Math.sqrt(Math.max(1e-6, stiffness / mass));
      const zeta = damping / (2 * Math.sqrt(Math.max(1e-6, stiffness * mass)));
      run = { from: value, v0: velocity, to: target, omega, zeta, at: performance.now() };
      arm();
    }

    function readLive() {
      if (!run) return;
      const state = evalSpring(run.from, run.v0, run.to, run.omega, run.zeta,
        (performance.now() - run.at) / 1000);
      value = state.p;
      velocity = state.v;
    }
    function setTarget(nextTarget, params) {
      readLive();
      if (params) {
        stiffness = params.stiffness;
        damping = params.damping;
      }
      target = nextTarget;
      if (reduced.matches) {
        snap(nextTarget);
        return;
      }
      startRun();
    }

    function setParams(nextStiffness, nextDamping) {
      if (Number.isFinite(nextStiffness)) stiffness = nextStiffness;
      if (Number.isFinite(nextDamping)) damping = nextDamping;
      if (run) startRun();
    }

    function setMotion(nextValue, nextVelocity = 0) {
      value = Number.isFinite(nextValue) ? nextValue : value;
      velocity = Number.isFinite(nextVelocity) ? nextVelocity : 0;
      if (run) startRun();
    }

    reduced.addEventListener("change", () => {
      if (reduced.matches && raf) snap(target);
    });

    return {
      setTarget,
      setParams,
      setMotion,
      snap,
      stop,
      get value() { return value; },
      get velocity() { return velocity; },
      get target() { return target; }
    };
  }

  window.GTA_MOTION = {
    rollText,
    transitionHeight,
    transitionHeights,
    cancelElementMotion,
    closeDialogAnimated,
    spatialReveal,
    revealGroup,
    captureFlip,
    playFlip,
    moveLayout,
    layoutPose,
    visibleFlipItems,
    gridsInViewport,
    createSpringDrawer,
    createContinuousSpring,
    appleSpring,
    springTiming
  };
})();
