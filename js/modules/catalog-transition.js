"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const main = document.getElementById("appMain");
    const viewport = document.getElementById("appScroll");
    const narrow = window.matchMedia("(max-width: 720px)");
    let stop = null;
    let stillVisible = null;
    let depthSlots = [];
    let liveDepthFlights = new Map();

    function captureLiveDepth() {
      const poses = new Map();
      for (const [item, { motion, sample }] of liveDepthFlights) {
        poses.set(item, { ...sample(Number(motion.currentTime) || 0), opacity: Number(getComputedStyle(item.querySelector(".card-visual") || item).opacity) });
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

    const handoffEase = "cubic-bezier(.38, 0, .22, 1)";
    const handoffDuration = 294;
    const handoffCue = 34;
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

    function flyFace(face, target, duration) {
      const sample = flight(face.pose, target, duration);
      const count = Math.ceil(duration / 16);
      const frames = Array.from({ length: count + 1 }, (_, index) => drawPose(sample(duration * index / count)));
      face.sample = sample;
      face.motion = face.node.animate(frames, { duration, fill: "both" });
      return face.motion;
    }

    function playDepthCards(before, outgoing, cardMatches, cardRects, layer, origin, motions, finish) {
      const slots = [];
      const resultCue = before.brandMode === ctx.state.brandMode ? 42 : handoffCue;
      const firstTop = cardRects.values().next().value?.top;
      const unused = new Set(outgoing);
      const previousSlots = new Map(before.depthSlots.map(slot => [slot.card.item, slot]));
      const retained = [...cardMatches].filter(([, source]) => source).map(([item, source]) =>
        sweptBounds({ ...source, width: cardRects.get(item).width, height: cardRects.get(item).height }, cardRects.get(item)));
      const compact = narrow.matches;
      const fade = (node, from, to, duration, delay = 0) => {
        const motion = node.animate([{ opacity: from }, { opacity: to }], {
          duration, delay, easing: handoffEase, fill: "both"
        });
        motions.push(motion);
      };

      function exitFace(slot, frame, pose, opacity) {
        if (retained.some(bounds => intersects(sweptBounds(frame, frame, Math.min(-5, pose.y)), bounds))) return;
        const node = snapshot(layer, frame, origin, "catalog-depth-face catalog-art-only", true);
        const face = { node, frame, pose };
        slot.faces.push(face);
        motions.push(flyFace(face, { y: -5, scale: .986 }, 194));
        fade(node, opacity, 0, 112, resultCue - 5);
      }

      // The grid never waits for image decoding to start moving. Uncached
      // images keep the existing in-card loading treatment independently.
      for (const [item, rect] of cardRects) {
        const source = cardMatches.get(item);
        const heroRow = Math.abs(rect.top - firstTop) < 24;
        if (!source && heroRow) ctx.catalog.prepareHandoffPhoto(item);
        let previous;
        if (!source) {
          let nearest = Infinity;
          for (const frame of unused) {
            if (Math.abs(frame.left - rect.left) >= 8) continue;
            const distance = Math.abs(frame.top - rect.top);
            if (distance < nearest) { nearest = distance; previous = frame; }
          }
          if (nearest > rect.height * .7) previous = null;
          if (previous) unused.delete(previous);
        }
        if (!source && !previous && !heroRow && Math.abs(rect.top - firstTop) > 1.5 * rect.height) continue;
        const prior = previousSlots.get(previous?.item);
        const returning = prior?.faces.find(face => face.frame.item === item &&
          Math.abs(face.frame.top - rect.top) < 2 && Math.abs(face.frame.left - rect.left) < 2);
        const priorPose = returning ? { ...returning.pose, opacity: returning.opacity } :
          before.liveDepth?.get(source?.item || item);
        const brandPicked = before.brandMode === ctx.state.brandMode;
        const start = priorPose || { ...stillPose, y: compact ? 6 : heroRow ? 9 : 7, scale: (compact || brandPicked) ? .994 : .988 };
        const motionDuration = handoffDuration - resultCue;
        const delay = priorPose ? 0 : resultCue;
        const sample = flight(start, stillPose, motionDuration);
        const frames = Array.from({ length: 19 }, (_, i) => {
          const pose = sample(motionDuration * i / 18);
          return { transform: "translateY(" + pose.y + "px)", scale: String(pose.scale), transformOrigin: "50% 100%" };
        });
        const motion = item.animate(frames, { duration: motionDuration, delay, fill: "both" });
        liveDepthFlights.set(item, { motion, sample: time => sample(Math.max(0, time - delay)) });
        motions.push(motion);
        const art = item.querySelector(".card-visual");
        if (art && !source) fade(art, priorPose?.opacity ?? .52, 1, 155, priorPose ? 0 : resultCue + (brandPicked && !heroRow ? 10 : 0));
        else if (art && (priorPose?.opacity ?? 1) < 1) fade(art, priorPose.opacity, 1, 180);
        // A shared car moves with its peers even when its grid slot is unchanged.
        if (!previous || previous.item.dataset.id !== item.dataset.id) continue;
        // A slot can keep its own vehicle paint, never a different car than its caption.
        const card = { item };
        const slot = { card, faces: [] };
        slots.push(slot);
        const older = prior?.faces.slice().reverse().find(face => face !== returning);
        if (older) exitFace(slot, older.frame, older.pose, older.opacity);
        const old = before.liveDepth?.get(previous.item);
        if ((old?.opacity ?? 1) > .04) exitFace(slot, previous, old || stillPose, old?.opacity ?? 1);
      }
      // Preserve the disappearing row when the next brand has fewer cars.
      // Avoid ghosts over retained cars travelling through the same footprint.
      for (const frame of [...unused].slice(0, 6)) {
        const old = before.liveDepth?.get(frame.item);
        if ((old?.opacity ?? 1) > .04) exitFace({ faces: [] }, frame, old || stillPose, old?.opacity ?? 1);
      }
      depthSlots = slots;
      // WAAPI resolves all these pending starts on the first actual paint.
      // Use the completed motions, not wall time, to clean up after a long frame.
      Promise.allSettled(motions.map(motion => motion.finished)).then(() => {
        if (stop === finish) finish();
      });
      return () => {
        liveDepthFlights.clear();
      };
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
      if (!brandHandoff && before.isFilterRemoval) return;
      const hasCardHandoff = brandHandoff ? cardMatches.size > 0 || outgoing.length > 0 : cards.length > 0 && oldRow.length > 0;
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
      const easing = brandHandoff ? handoffEase : getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim();
      main.append(layer);
      const motions = [];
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
        if (event.target.closest("#contentRoot .lookup-card")) finish();
      };
      stop = finish;
      viewport.addEventListener("scroll", cancelOnScroll, { once: true, passive: true });
      window.addEventListener("resize", cancelOnScroll, { once: true, passive: true });
      ctx.reducedMotion.addEventListener("change", cancelOnScroll, { once: true });

      const animateHeading = (heading, frames, timing) => {
        const animation = heading.animate(frames, timing);
        motions.push(animation);
      };

      if (!brandHandoff && headings.length && oldHeading) {
        const heading = snapshot(layer, oldHeading, origin);
        animateHeading(heading, [{ opacity: oldHeading.opacity }, { opacity: 0 }], { duration: 100, easing: "linear", fill: "both" });
      }
      for (const heading of brandHandoff ? [] : headings) {
        const frames = [
          { opacity: 0, clipPath: "inset(0 0 100% 0)" },
          { opacity: 1, clipPath: "inset(0)" }
        ];
        animateHeading(heading, frames, { delay: oldHeading ? 85 : 60, duration: 205, easing, fill: "backwards" });
      }
      if (brandHandoff) {
        clearDepth = playDepthCards(before, outgoing, cardMatches, cardRects, layer, origin, motions, finish);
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
