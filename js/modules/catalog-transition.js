"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const main = document.getElementById("appMain");
    const viewport = document.getElementById("appScroll");
    let stop = null;
    let stillVisible = null;
    let headingGhost = null;
    let depthSlots = [];
    let liveDepthFlights = new Map();

    function captureLiveDepth() {
      const poses = new Map();
      for (const [item, { motion, sample }] of liveDepthFlights) {
        poses.set(item, sample(Number(motion.currentTime) || 0));
        motion.cancel();
      }
      liveDepthFlights.clear();
      return poses;
    }

    function capture(before) {
      const mode = ctx.state.brandMode;
      before.brandMode = mode;
      before.brandKey = mode ? (ctx.state.brandFilters[mode] || "") : "";
      // If loading is still holding the old row, that is the row the user sees.
      const held = stillVisible;
      if (headingGhost?.node.isConnected) {
        const { node, key } = headingGhost;
        before.headingGhost = { key, opacity: Number(getComputedStyle(node).opacity) };
      }
      // Carry the displayed title dimness into an interrupted handoff.
      for (const frame of before.groups.values()) frame.opacity = stop ? Number(getComputedStyle(frame.item).opacity) : 1;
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
        else copy.querySelector(".card-visual img")?.decode().then(() => ctx.catalog.revealHandoffPhoto(status), () => {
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

    const brandHandoffBeat = 42;
    const stillPose = { y: 0, scale: 1, vy: 0, vs: 0 };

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

    function flyFace(face, target, duration, startTime) {
      const sample = flight(face.pose, target, duration);
      const count = Math.ceil(duration / 8);
      const frames = Array.from({ length: count + 1 }, (_, index) => drawPose(sample(duration * index / count)));
      face.sample = sample;
      face.motion = face.node.animate(frames, { duration, fill: "both" });
      if (startTime != null) face.motion.startTime = startTime;
      return face.motion;
    }

    function playDepthCards(before, cards, outgoing, cardMatches, cardRects, layer, origin, motions, finish, revealHeadings) {
      const unused = new Set(outgoing);
      const firstTop = cardRects.values().next().value?.top;
      const slots = [];
      const plans = new Map();
      const strengthFor = rect => Math.abs(rect.top - firstTop) < 24 ? 1 : .55;
      const backPose = strength => ({ y: -3 * strength, scale: 1 - .04 * strength });
      const timers = [];
      let live = true;
      let resizeObserver;
      const schedule = (fn, time) => timers.push(setTimeout(fn, time));
      const clearSlots = () => {
        live = false;
        resizeObserver?.disconnect();
        timers.forEach(clearTimeout);
        for (const slot of slots) slot.card.item.classList.remove("catalog-depth-live");
        liveDepthFlights.clear();
      };

      function addFace(slot, frame, pose, opacity = 1) {
        const node = snapshot(layer, frame, origin, "catalog-depth-face", true);
        node.style.opacity = String(opacity);
        Object.assign(node.style, drawPose(pose));
        const face = { node, frame, pose };
        slot.faces.push(face);
        return face;
      }

      for (const item of cards.slice(0, 12)) {
        const { left, top, width, height } = cardRects.get(item);
        const card = { item, left, top, width, height };
        const ready = ctx.catalog.prepareHandoffPhoto(item);
        let previous, nearest = Infinity;
        for (const frame of unused) {
          if (Math.abs(frame.left - card.left) >= 8) continue;
          const distance = Math.abs(frame.top - card.top);
          if (distance < nearest) { nearest = distance; previous = frame; }
        }
        if (!previous || nearest > card.height * .7) continue;
        unused.delete(previous);
        const prior = before.depthSlots.find(slot => slot.card.item === previous.item);
        const rear = prior?.faces[0];
        const oldFrame = rear?.frame || previous;
        const oldTop = oldFrame.top + (rear?.pose.y || 0);
        const strength = strengthFor(card);
        plans.set(item, {
          card, ready, prior, previous, strength, faces: [],
          oldBounds: sweptBounds({ ...oldFrame, top: oldTop }, oldFrame, -3 * strength),
          newBounds: sweptBounds(card, card, -3 * strength)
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
      const boundsEntries = [...liveBounds];
      let removed;
      do {
        removed = false;
        for (const [item, slot] of plans) {
          if (boundsEntries.some(([other, bounds]) => other !== item && !plans.has(other) &&
              (intersects(slot.oldBounds, bounds) || intersects(slot.newBounds, bounds)))) {
            plans.delete(item);
            removed = true;
          }
        }
      } while (removed);

      // Both branches share a depth trajectory. The live branch uses
      // transform for the local y-offset, separate from FLIP's layout translate.
      const liveCards = [];
      const incomingFades = [];
      const retreatTime = document.timeline.currentTime;
      function flyLive(item, start, target, duration, startTime) {
        const sample = flight(start, target, duration);
        const count = Math.ceil(duration / 8);
        const frames = Array.from({ length: count + 1 }, (_, i) => {
          const pose = sample(duration * i / count);
          return { transform: "translateY(" + pose.y + "px)", scale: String(pose.scale), transformOrigin: "50% 100%" };
        });
        const motion = item.animate(frames, { duration, fill: "both" });
        if (startTime != null) motion.startTime = startTime;
        liveDepthFlights.set(item, { motion, sample });
        motions.push(motion);
      }
      for (const [item, rect] of cardRects) {
        if (plans.has(item)) continue;
        const source = cardMatches.get(item);
        const start = before.liveDepth?.get(source?.item || item) || stillPose;
        flyLive(item, start, backPose(strengthFor(rect)), 116, retreatTime);
        liveCards.push(item);
        if (!source && strengthFor(rect) === 1) {
          const fade = item.animate([{ opacity: 0 }, { opacity: 1 }], { delay: brandHandoffBeat, duration: 50, fill: "both" });
          fade.pause();
          fade.currentTime = 0;
          incomingFades.push(fade);
          motions.push(fade);
        }
      }
      for (const [item, slot] of plans) {
        const { card, prior, previous } = slot;
        slots.push(slot);
        item.classList.add("catalog-depth-live");
        if (prior?.faces.length) {
          for (const face of prior.faces) addFace(slot, face.frame, face.pose, face.opacity);
        } else {
          // When the two cards occupy the same slot, keep the shared shell's
          // height stable while metadata changes underneath the photo.
          const inPlace = Math.abs(previous.top - card.top) < 1 && Math.abs(previous.width - card.width) < 1;
          const frame = inPlace ? { ...previous, height: card.height } : previous;
          addFace(slot, frame, before.liveDepth?.get(previous.item) || stillPose);
        }
        const rear = slot.faces.find(face => Number(face.node.style.opacity) > .5) || slot.faces[0];
        slot.rear = rear;
        motions.push(flyFace(rear, backPose(slot.strength), 116, retreatTime));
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
      const waiting = slots.filter(slot => slot.strength === 1 &&
        !slot.faces.some(face => face.frame.item.dataset.id === slot.card.item.dataset.id)).map(slot => slot.ready);
      let revealed = false;
      const show = () => {
        if (!live || revealed) return;
        revealed = true;
        revealHeadings();
        incomingFades.forEach(fade => fade.play());
        const settle = Math.max(220, 326 - (performance.now() - start));
        const handoffTime = document.timeline.currentTime;
        const lives = liveCards.map(item => ({ item, ...liveDepthFlights.get(item) }));
        const faces = slots.map(slot => ({
          slot, pose: slot.rear.sample(Number(slot.rear.motion.currentTime) || 0)
        }));
        for (const { item, motion, sample } of lives) {
          const pose = sample(Number(motion.currentTime) || 0);
          motion.cancel();
          flyLive(item, pose, stillPose, settle, handoffTime);
        }
        for (const { slot, pose } of faces) {
          const { card, rear } = slot;
          const front = rear.frame.item.dataset.id === card.item.dataset.id &&
            Math.abs(rear.frame.top - card.top) < 1 && Math.abs(rear.frame.height - card.height) < 1
            ? rear : addFace(slot, card, pose);
          front.pose = pose;
          for (const face of slot.faces) {
            if (face !== front && face !== rear) face.node.style.opacity = "0";
          }
          if (front !== rear) {
            const rearOpacity = Number(rear.node.style.opacity);
            rear.node.style.opacity = "0";
            front.node.style.opacity = "1";
            motions.push(rear.node.animate([{ opacity: rearOpacity }, { opacity: 0 }], { duration: brandHandoffBeat, fill: "both" }));
            motions.push(front.node.animate([{ opacity: 0 }, { opacity: 1 }], { delay: brandHandoffBeat, duration: 50, fill: "both" }));
          } else front.node.style.opacity = "1";
          motions.push(flyFace(front, stillPose, settle, handoffTime));
        }
        schedule(finish, settle + 20);
      };
      schedule(show, 200);
      Promise.allSettled(waiting).then(() => {
        if (live) schedule(show, Math.max(0, 60 - (performance.now() - start)));
      });
      return clearSlots;
    }

    function play(before, cardMatches, cardRects, headingMatches, viewportRect) {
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
      const oldHeading = [...before.groups.values()].find(frame => frame.opacity > .02 && !usedHeadings.has(frame));
      const rowY = !brandHandoff && cards.length ? cards[0].getBoundingClientRect().top : 0;
      const waiting = brandHandoff ? [] : cards.filter(card => Math.abs(card.getBoundingClientRect().top - rowY) < 24)
        .slice(0, 4).map(card => ctx.catalog.prepareHandoffPhoto(card));
      const hasCardHandoff = brandHandoff ? cardMatches.size > 0 : cards.length > 0 && oldRow.length > 0;
      if (!hasCardHandoff && (!headings.length || !oldHeading)) return;

      const edge = viewportRect ?? viewport.getBoundingClientRect();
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
          headingGhost = null;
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

      const headingAnimations = [];
      const animateHeading = (heading, frames, timing) => {
        const animation = heading.animate(frames, timing);
        motions.push(animation);
        if (brandHandoff) {
          // The title waits with the old row, then takes the same handoff cue.
          animation.pause();
          animation.currentTime = 0;
          headingAnimations.push(animation);
        }
      };

      if (headings.length && oldHeading) {
        const heading = snapshot(layer, oldHeading, origin);
        if (brandHandoff) headingGhost = { node: heading, key: oldHeading.item.parentElement.dataset.brandGroup };
        animateHeading(heading, [{ opacity: oldHeading.opacity }, { opacity: 0 }], { duration: brandHandoff ? brandHandoffBeat : 100, easing: brandHandoff ? "ease-out" : "linear", fill: "both" });
      }
      for (const heading of headings) {
        const retained = brandHandoff && before.headingGhost?.key === heading.parentElement.dataset.brandGroup
          ? before.headingGhost.opacity : 0;
        const frames = brandHandoff ? [{ opacity: retained }, { opacity: 1 }] : [
          { opacity: 0, clipPath: "inset(0 0 100% 0)" },
          { opacity: 1, clipPath: "inset(0)" }
        ];
        animateHeading(heading, frames, { delay: brandHandoff ? (oldHeading && retained <= .02 ? brandHandoffBeat : 0) : oldHeading ? 85 : 60, duration: brandHandoff ? 154 : 205, easing, fill: "backwards" });
      }
      if (brandHandoff) {
        clearDepth = playDepthCards(before, cards, outgoing, cardMatches, cardRects, layer, origin, motions, finish,
          () => headingAnimations.forEach(animation => animation.play()));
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

    return { capture, captureLiveDepth, play, clear, usesBrandHandoff };
  }

  GTA_APP.modules.createCatalogTransition = createCatalogTransition;
})();
