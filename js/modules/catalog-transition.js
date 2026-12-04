"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const main = document.getElementById("appMain");
    const viewport = document.getElementById("appScroll");
    let stop = null;
    let stillVisible = null;

    function capture(before) {
      // If loading is still holding the old row, that is the row the user sees.
      const held = stillVisible;
      clear();
      before.covered = held;
    }

    function clear() {
      stop?.();
      stop = null;
      stillVisible = null;
    }

    function snapshot(layer, frame, origin, className = "") {
      const copy = frame.item.cloneNode(true);
      copy.removeAttribute("id");
      for (const descendant of copy.querySelectorAll("[id]")) descendant.removeAttribute("id");
      for (const label of copy.querySelectorAll(".catalog-photo-status")) label.remove();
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

    function play(before, cardMatches, headingMatches) {
      if (ctx.reducedMotion.matches || ctx.overlays.getOpenLayer()) return;
      const cards = [...cardMatches].filter(([, first]) => !first).map(([item]) => item);
      const headings = [...headingMatches].filter(([, first]) => !first).map(([item]) => item);
      const usedCards = new Set([...cardMatches.values()].filter(Boolean));
      const oldVisible = before.covered || [...before.cards.values()];
      const outgoing = oldVisible.filter(frame => {
        const image = frame.item.querySelector(".card-visual img");
        return !usedCards.has(frame) && image?.complete && image.naturalWidth > 0;
      });
      const firstTop = outgoing[0]?.top;
      const oldRow = outgoing.filter(frame => Math.abs(frame.top - firstTop) < 24).slice(0, 4);
      const usedHeadings = new Set(headingMatches.values());
      const oldHeading = [...before.groups.values()].find(frame => !usedHeadings.has(frame));
      const rowY = cards[0]?.getBoundingClientRect().top;
      const row = cards.filter(card => Math.abs(card.getBoundingClientRect().top - rowY) < 24).slice(0, 4);
      const waiting = row.map(card => ctx.catalog.prepareHandoffPhoto(card));
      if ((!cards.length || !oldRow.length) && (!headings.length || !oldHeading)) return;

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
      const finish = () => {
        live = false;
        clearTimeout(timeout);
        viewport.removeEventListener("scroll", cancelOnScroll);
        window.removeEventListener("resize", cancelOnScroll);
        ctx.reducedMotion.removeEventListener("change", cancelOnScroll);
        for (const motion of motions) motion.cancel();
        layer.remove();
        if (stop === finish) {
          stop = null;
          stillVisible = null;
        }
      };
      const cancelOnScroll = () => finish();
      stop = finish;
      viewport.addEventListener("scroll", cancelOnScroll, { once: true, passive: true });
      window.addEventListener("resize", cancelOnScroll, { once: true, passive: true });
      ctx.reducedMotion.addEventListener("change", cancelOnScroll, { once: true });

      if (headings.length && oldHeading) {
        const heading = snapshot(layer, oldHeading, origin);
        motions.push(heading.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 68, fill: "both" }));
      }
      for (const heading of headings) {
        motions.push(heading.animate([
          { opacity: 0, clipPath: "inset(0 0 100% 0)" },
          { opacity: 1, clipPath: "inset(0)" }
        ], { delay: oldHeading ? 72 : 52, duration: 140, easing, fill: "backwards" }));
      }
      if (!cards.length || !oldRow.length) {
        timeout = setTimeout(finish, 215);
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
            duration: 132, easing, fill: "both"
          }));
        }
        timeout = setTimeout(finish, 215);
      };
      // Even warm images get one short hold so the old row and new row read as one handoff.
      timeout = setTimeout(reveal, 200);
      Promise.allSettled([...waiting, new Promise(resolve => setTimeout(resolve, 45))]).then(() => {
        if (stillVisible === oldRow) reveal();
      });
    }

    return { capture, play, clear };
  }

  GTA_APP.modules.createCatalogTransition = createCatalogTransition;
})();
