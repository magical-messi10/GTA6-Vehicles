"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const main = document.getElementById("appMain");
    const viewport = document.getElementById("appScroll");
    let stop = null;
    let stillVisible = null;
    let depthSlots = [];
    const retainedFlights = new Map();

    function capture(before) {
      const mode = document.querySelector("#brandBrowser [data-brand-mode][aria-pressed='true']")?.dataset.brandMode;
      before.brandMode = mode;
      before.brandKey = mode ? document.querySelector(`#activeFilterChips [data-filter="${mode}"]`)?.dataset.value || "" : "";
      // If loading is still holding the old row, that is the row the user sees.
      const held = stillVisible;
      before.depthSlots = depthSlots.map(slot => ({
        card: slot.card,
        faces: slot.faces.map(face => {
          const rect = face.node.getBoundingClientRect();
          const pose = face.sample?.(Number(face.motion.currentTime) || 0) || face.pose;
          return {
            frame: face.frame,
            pose: { ...pose, y: rect.bottom - face.frame.top - face.frame.height, scale: rect.width / face.frame.width },
            opacity: Number(getComputedStyle(face.node).opacity)
          };
        }).filter(face => face.opacity > .04)
      }));
      clear();
      before.covered = held;
    }

    function captureRetained() {
      const poses = new Map();
      for (const [item, { motion, sample }] of retainedFlights) {
        poses.set(item, sample(Number(motion.currentTime) || 0));
        motion.cancel();
      }
      retainedFlights.clear();
      return poses;
    }

    function clear() {
      stop?.();
      stop = null;
      stillVisible = null;
      depthSlots = [];
    }

    function snapshot(layer, frame, origin, className = "", keepStatus = false) {
      const copy = frame.item.cloneNode(true);
      copy.removeAttribute("id");
      copy.classList.remove("catalog-depth-live");
      for (const descendant of copy.querySelectorAll("[id]")) descendant.removeAttribute("id");
      const photo = frame.item.querySelector(".card-visual img");
      const status = copy.querySelector(".catalog-photo-status");
      if (status) {
        if (!keepStatus || photo?.naturalWidth) status.remove();
        else copy.querySelector(".card-visual img")?.decode().then(() => status.remove(), () => {
          status.textContent = "车图暂不可用";
        });
      }
      const holder = document.createElement("div");
      holder.className = "catalog-handoff-copy " + className;
      Object.assign(holder.style, {
        left: frame.left - origin.left + "px",
        top: frame.top - origin.top + "px",
        width: frame.width + "px",
        height: frame.height + "px"
      });
      holder.append(copy);
      layer.append(holder);
      return holder;
    }

    function usesBrandHandoff(before) {
      const mode = ctx.state.brandMode;
      return before.story && before.brandMode && ctx.state.view === "cards" &&
        (before.brandMode !== mode || before.brandKey !== ctx.state.brandFilters[mode]);
    }

    const stillPose = { y: 0, scale: 1, vy: 0, vs: 0 };

    function cardFrame(item) {
      const { left, top, width, height } = item.getBoundingClientRect();
      return { item, left, top, width, height };
    }

    function sweptBounds(first, last, extraY = 0) {
      return {
        left: Math.min(first.left, last.left),
        right: Math.max(first.left + first.width, last.left + last.width),
        top: Math.min(first.top, last.top) + Math.min(0, extraY),
        bottom: Math.max(first.top + first.height, last.top + last.height) + Math.max(0, extraY)
      };
    }

    function intersects(a, b) {
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    }

    function drawPose(pose) {
      return { translate: `0px ${pose.y}px`, scale: String(pose.scale) };
    }

    function flight(start, target, duration) {
      // Match the position and derivative at take-over, and end at rest.
      return ms => {
        const t = Math.min(1, ms / duration);
        const r = 1 - t;
        const distance = r ** 3 * (1 + 3 * t);
        const momentum = t * r ** 3;
        const speed = -12 * t * r ** 2 / duration;
        const tangent = r ** 2 * (1 - 4 * t);
        return {
          y: target.y + (start.y - target.y) * distance + start.vy * duration * momentum,
          scale: target.scale + (start.scale - target.scale) * distance + start.vs * duration * momentum,
          vy: (start.y - target.y) * speed + start.vy * tangent,
          vs: (start.scale - target.scale) * speed + start.vs * tangent
        };
      };
    }

    function flyFace(face, target, duration) {
      const sample = flight(face.pose, target, duration);
      const count = Math.max(4, Math.ceil(duration / 16));
      const frames = Array.from({ length: count + 1 }, (_, index) => drawPose(sample(duration * index / count)));
      face.sample = sample;
      face.motion = face.node.animate(frames, { duration, fill: "both" });
      return face.motion;
    }

    function playRetainedFace(item, start, strength) {
      const handoff = 60;
      const duration = 235;
      const retreat = flight(start, { y: 0, scale: 1 - .04 * strength }, 105);
      const settle = flight({ ...stillPose, scale: 1 - .025 * strength }, stillPose, duration - handoff);
      const sample = ms => ms < handoff ? retreat(ms) : settle(ms - handoff);
      // Keep depth within the live card's footprint while FLIP moves its position.
      const frames = [];
      for (const [curve, offset, length] of [[retreat, 0, handoff], [settle, handoff, duration - handoff]]) {
        const steps = Math.max(3, Math.ceil(length / 16));
        for (let i = 0; i <= steps; i++) {
          const time = length * i / steps;
          frames.push({
            scale: String(Math.min(1, curve(time).scale)),
            transformOrigin: "50% 100%",
            offset: (offset + time) / duration
          });
        }
      }
      const motion = item.animate(frames, { duration });
      retainedFlights.set(item, { motion, sample });
      motion.onfinish = () => {
        if (retainedFlights.get(item)?.motion === motion) retainedFlights.delete(item);
      };
      return motion;
    }

    function playDepthCards(before, cards, outgoing, cardMatches, cardRects, layer, origin, motions, finish) {
      const unused = new Set(outgoing);
      const firstTop = cardRects.values().next().value?.top;
      const slots = [];
      const plans = new Map();
      const timers = [];
      let live = true;
      let resizeObserver;
      const schedule = (fn, time) => timers.push(setTimeout(fn, time));
      const clearSlots = () => {
        live = false;
        retainedFlights.clear();
        resizeObserver?.disconnect();
        timers.forEach(clearTimeout);
        for (const slot of slots) slot.card.item.classList.remove("catalog-depth-live");
      };

      function addFace(slot, frame, pose, opacity = 1) {
        const node = snapshot(layer, frame, origin, "catalog-depth-face", true);
        node.style.opacity = String(opacity);
        Object.assign(node.style, drawPose(pose));
        const face = { node, frame, pose };
        slot.faces.push(face);
        return face;
      }

      const maxSlots = ctx.desktopWorkbench.matches ? 8 : 4;
      for (const item of cards.slice(0, maxSlots)) {
        const card = cardFrame(item);
        const ready = ctx.catalog.prepareHandoffPhoto(item);
        const previous = [...unused].filter(frame => Math.abs(frame.left - card.left) < 8)
          .sort((a, b) => Math.abs(a.top - card.top) - Math.abs(b.top - card.top))[0];
        if (!previous || Math.abs(previous.top - card.top) > card.height * .7) continue;
        unused.delete(previous);
        const prior = before.depthSlots.find(slot => slot.card.item === previous.item);
        const rear = prior?.faces[0];
        const oldFrame = rear?.frame || previous;
        const oldTop = oldFrame.top + (rear?.pose.y || 0);
        const strength = Math.abs(card.top - firstTop) < 24 ? 1 : .55;
        plans.set(item, {
          card, ready, prior, previous, strength, faces: [],
          oldBounds: sweptBounds({ ...oldFrame, top: oldTop }, oldFrame, -3 * strength),
          newBounds: sweptBounds(card, card, 10 * strength)
        });
      }

      const liveBounds = new Map(Array.from(cardRects, ([item, rect]) => {
        const source = cardMatches.get(item);
        if (!source) return [item, sweptBounds(rect, rect)];
        // FLIP translates the new card at its current size, even at the old position.
        const start = { left: source.left, top: source.top, width: rect.width, height: rect.height };
        return [item, sweptBounds(start, rect)];
      }));
      // An uninterrupted live car keeps its layout motion. Only stage slots
      // whose old and new faces have room alongside those live cars.
      let removed;
      do {
        removed = false;
        for (const [item, slot] of plans) {
          if ([...liveBounds].some(([other, bounds]) => other !== item && !plans.has(other) &&
              (intersects(slot.oldBounds, bounds) || intersects(slot.newBounds, bounds)))) {
            plans.delete(item);
            removed = true;
          }
        }
      } while (removed);

      const previouslyVisible = new Set(Array.from(before.cards.values(), frame => frame.item.dataset.id));
      for (const [item, source] of cardMatches) {
        if (plans.has(item) || (!source && !previouslyVisible.has(item.dataset.id))) continue;
        const strength = Math.abs(cardRects.get(item).top - firstTop) < 24 ? 1 : .55;
        const start = before.retainedPoses.get(source?.item || item) || stillPose;
        motions.push(playRetainedFace(item, start, strength));
      }

      for (const [item, slot] of plans) {
        const { card, prior, previous } = slot;
        slots.push(slot);
        item.classList.add("catalog-depth-live");
        if (prior?.faces.length) {
          for (const face of prior.faces) addFace(slot, face.frame, face.pose, face.opacity);
        } else {
          addFace(slot, previous, before.retainedPoses.get(previous.item) || stillPose);
        }
        const rear = slot.faces[0];
        const restingRear = { y: -3 * slot.strength, scale: 1 - .04 * slot.strength };
        if (slot.faces.length === 1 && rear.frame.item.dataset.id !== card.item.dataset.id) {
          motions.push(flyFace(rear, restingRear, 105));
        }
      }

      if (!slots.length) {
        schedule(finish, retainedFlights.size ? 255 : 215);
        return clearSlots;
      }

      // A later panel expansion or line wrap invalidates the viewport snapshots.
      if ("ResizeObserver" in window) {
        resizeObserver = new ResizeObserver(() => {
          if (!live) return;
          const drifted = slots.some(({ card }) => {
            const rect = card.item.getBoundingClientRect();
            return Math.abs(rect.top - card.top) > 1 || Math.abs(rect.left - card.left) > 1 ||
              Math.abs(rect.height - card.height) > 1 || Math.abs(rect.width - card.width) > 1;
          });
          if (drifted) finish();
        });
        for (const { card } of slots) {
          resizeObserver.observe(card.item);
        }
        const grids = new Set(slots.map(({ card }) => card.item.parentElement));
        for (const grid of grids) resizeObserver.observe(grid);
      }

      depthSlots = slots;
      const start = performance.now();
      const waiting = [];
      const reveal = slot => {
        const { card, faces, strength } = slot;
        const carried = faces.find(face => face.frame.item.dataset.id === card.item.dataset.id);
        const front = carried || addFace(slot, card, { ...stillPose, y: 10 * strength, scale: 1 - .025 * strength });
        const duration = carried ? 235 : Math.max(185, 285 - (performance.now() - start));
        // Switch the whole face in one paint. A visible strip of the rear
        // photo behind the moving front would read as a wipe.
        for (const face of faces) face.node.style.opacity = face === front ? "1" : "0";
        motions.push(flyFace(front, { y: card.top - front.frame.top, scale: 1 }, duration));
        return duration;
      };
      let latest = 0;
      const carried = slot => slot.faces.some(face => face.frame.item.dataset.id === slot.card.item.dataset.id);
      const pending = slots.filter(slot => !carried(slot));
      for (const slot of slots) {
        if (carried(slot)) latest = Math.max(latest, reveal(slot));
        else if (slot.strength === 1) waiting.push(slot.ready);
      }
      if (!pending.length) {
        schedule(finish, latest + 20);
        return clearSlots;
      }
      let revealed = false;
      const show = () => {
        if (!live || revealed) return;
        revealed = true;
        let duration = latest;
        for (const slot of pending) duration = Math.max(duration, reveal(slot));
        schedule(finish, duration + 20);
      };
      schedule(show, 200);
      Promise.allSettled(waiting).then(() => {
        if (live) schedule(show, Math.max(0, 60 - (performance.now() - start)));
      });
      return clearSlots;
    }

    function play(before, cardMatches, cardRects, headingMatches) {
      if (ctx.reducedMotion.matches || ctx.overlays.getOpenLayer()) return;
      const cards = [...cardMatches].filter(([, first]) => !first).map(([item]) => item);
      const headings = [...headingMatches].filter(([, first]) => !first).map(([item]) => item);
      const brandHandoff = usesBrandHandoff(before);
      const usedCards = new Set([...cardMatches.values()].filter(Boolean));
      const oldVisible = before.covered || [...before.cards.values()];
      const outgoing = oldVisible.filter(frame => {
        const image = frame.item.querySelector(".card-visual img");
        const wasCovered = brandHandoff && before.depthSlots.some(slot => slot.card.item === frame.item && slot.faces.length);
        return !usedCards.has(frame) && (wasCovered || (image?.complete && image.naturalWidth > 0));
      });
      const firstTop = outgoing[0]?.top;
      const oldRow = outgoing.filter(frame => Math.abs(frame.top - firstTop) < 24).slice(0, 4);
      const usedHeadings = new Set(headingMatches.values());
      const oldHeading = [...before.groups.values()].find(frame => !usedHeadings.has(frame));
      const rowY = cards[0]?.getBoundingClientRect().top;
      const row = cards.filter(card => Math.abs(card.getBoundingClientRect().top - rowY) < 24).slice(0, 4);
      const waiting = brandHandoff ? [] : row.map(card => ctx.catalog.prepareHandoffPhoto(card));
      const hasCardHandoff = brandHandoff ? cardMatches.size > 0 : cards.length > 0 && oldRow.length > 0;
      if (!hasCardHandoff && (!headings.length || !oldHeading)) return;

      const edge = viewport.getBoundingClientRect();
      const top = Math.max(edge.top, document.getElementById("appTopbar").getBoundingClientRect().bottom);
      const origin = { left: edge.left, top };
      const layer = document.createElement("div");
      layer.className = "catalog-handoff";
      layer.inert = true;
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, {
        left: edge.left + "px", top: top + "px",
        width: edge.width + "px", height: Math.max(0, edge.bottom - top) + "px"
      });
      main.append(layer);
      const motions = [];
      const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim();
      const direction = ctx.state.brandMode === "real" && before.uniqueCards ? "right" : "left";
      let timeout;
      let live = true;
      let clearDepth;
      const finish = () => {
        live = false;
        clearDepth?.();
        clearTimeout(timeout);
        viewport.removeEventListener("scroll", cancelOnScroll);
        window.removeEventListener("resize", cancelOnScroll);
        ctx.reducedMotion.removeEventListener("change", cancelOnScroll);
        main.removeEventListener("focusin", revealFocusedCard);
        for (const motion of motions) motion.cancel();
        layer.remove();
        if (stop === finish) {
          stop = null;
          stillVisible = null;
          depthSlots = [];
        }
      };
      const cancelOnScroll = () => finish();
      const revealFocusedCard = event => {
        if (event.target.closest(".catalog-depth-live")) finish();
      };
      stop = finish;
      viewport.addEventListener("scroll", cancelOnScroll, { once: true, passive: true });
      window.addEventListener("resize", cancelOnScroll, { once: true, passive: true });
      ctx.reducedMotion.addEventListener("change", cancelOnScroll, { once: true });

      if (headings.length && oldHeading) {
        const heading = snapshot(layer, oldHeading, origin);
        motions.push(heading.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: "both" }));
      }
      for (const heading of headings) {
        const frames = brandHandoff ? [{ opacity: 0 }, { opacity: 1 }] : [
          { opacity: 0, clipPath: "inset(0 0 100% 0)" },
          { opacity: 1, clipPath: "inset(0)" }
        ];
        motions.push(heading.animate(frames, { delay: oldHeading ? 85 : 60, duration: brandHandoff ? 140 : 190, easing, fill: "backwards" }));
      }
      if (brandHandoff) {
        clearDepth = playDepthCards(before, cards, outgoing, cardMatches, cardRects, layer, origin, motions, finish);
        main.addEventListener("focusin", revealFocusedCard);
        return;
      }
      if (!cards.length || !oldRow.length) {
        timeout = setTimeout(finish, 280);
        return;
      }
      const ghosts = oldRow.map(frame => snapshot(layer, frame, origin, "catalog-handoff-card"));
      stillVisible = oldRow;
      const reveal = () => {
        if (!live) return;
        clearTimeout(timeout);
        stillVisible = null;
        const clip = direction === "right" ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
        for (const ghost of ghosts) {
          motions.push(ghost.animate([{ clipPath: "inset(0)" }, { clipPath: clip }], {
            duration: 185, easing, fill: "both"
          }));
        }
        timeout = setTimeout(finish, 280);
      };
      // Even warm images get one short hold so the old row and new row read as one handoff.
      timeout = setTimeout(reveal, 260);
      Promise.allSettled([...waiting, new Promise(resolve => setTimeout(resolve, 45))]).then(() => {
        if (stillVisible === oldRow) reveal();
      });
    }

    return { capture, captureRetained, play, clear, usesBrandHandoff };
  }

  GTA_APP.modules.createCatalogTransition = createCatalogTransition;
})();
