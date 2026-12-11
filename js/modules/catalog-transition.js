"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const viewport = document.getElementById("appScroll");
    const chrome = document.getElementById("appTopbar");
    let outgoing = null;
    let outgoingState = null;
    let incoming = [];
    let entryObserver = null;

    function clear() {
      entryObserver?.disconnect();
      entryObserver = null;
      outgoingState?.motion?.cancel();
      outgoing?.remove();
      outgoing = null;
      outgoingState = null;
      for (const motion of incoming) motion.cancel();
      incoming = [];
    }

    function storyIdentity() {
      const mode = ctx.state.brandMode;
      return mode + ":" + (ctx.state.brandFilters[mode] || "");
    }

    function captureStory(root) {
      if (ctx.reducedMotion.matches || ctx.state.view !== "cards") return { brandStory: true };
      const oldRoot = root.firstElementChild;
      if (!oldRoot) return { brandStory: true };
      const bounds = oldRoot.getBoundingClientRect();
      const scroller = viewport.getBoundingClientRect();
      const top = Math.max(scroller.top, chrome.getBoundingClientRect().bottom);
      const grouped = oldRoot.classList.contains("brand-groups");
      const groups = grouped ? Array.from(oldRoot.children) : [];
      const visible = grouped ? [...ctx.motion.gridsInViewport(groups, top, scroller.bottom)] : [];
      return {
        brandStory: true, oldRoot, bounds, scroller, top, scroll: viewport.scrollTop, identity: storyIdentity(),
        groups, visible: new Set(visible), originTop: visible[0]?.getBoundingClientRect().top ?? bounds.top
      };
    }

    function retainStory(story, root) {
      const previous = outgoingState;
      // On a quick A → B → A, the same decoded A cards re-enter. Catch their
      // current outgoing pose instead of shielding B then restarting A at zero.
      if (previous && previous.identity === storyIdentity() && Math.abs(previous.scroll - story.scroll) < 2) {
        const elapsed = Number(previous.motion?.currentTime ?? 0);
        const progress = Math.min(1, Math.max(0, (elapsed - previous.delay) / 140));
        if (progress < 1) {
          const keys = Array.from(outgoing.querySelectorAll(".lookup-card")).slice(0, 5)
            .filter(card => {
              const photo = card.querySelector(".card-visual img");
              return photo?.complete && photo.naturalWidth;
            }).map(card => card.dataset.cardKey);
          story.recatch = { keys: new Set(keys), opacity: 1 - progress, y: -4 * progress };
        }
      }
      clear();
      if (!story.oldRoot || story.scroller.bottom <= story.top || story.bounds.bottom < story.top) return;
      const { oldRoot, bounds, scroller, top } = story;
      const layer = document.createElement("div");
      layer.className = "brand-catalog-outgoing";
      layer.inert = true;
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, {
        left: scroller.left + "px", top: top + "px", width: scroller.width + "px",
        height: scroller.bottom - top + "px"
      });
      const align = document.createElement("div");
      Object.assign(align.style, {
        position: "absolute", left: bounds.left - scroller.left + "px",
        top: story.originTop - top + "px", width: bounds.width + "px"
      });
      ctx.catalog.rotateCatalogContainer(oldRoot);
      for (const group of story.groups) if (!story.visible.has(group)) group.remove();
      align.append(oldRoot);
      layer.append(align);
      // Attach once the new container is mounted, preserving its existing CSS scope.
      story.attachOutgoing = () => root.append(layer);
      outgoing = layer;
      outgoingState = {identity: story.identity, scroll: story.scroll, motion: null, delay: 0};
    }

    function playStory(root, story) {
      if (ctx.reducedMotion.matches) return;
      story.attachOutgoing?.();
      const timing = ctx.motion.springTiming(.40);
      const layer = outgoing;
      const lead = layer ? 34 : 0;
      function fadeOutgoing() {
        if (!layer || outgoing !== layer) return;
        const exit = layer.animate([
          {opacity: 1, transform: "translate3d(0,0,0)"},
          {opacity: 0, transform: "translate3d(0,-4px,0)"}
        ], {duration: 140, delay: lead + 25, easing: "linear", fill: "both"});
        outgoingState.motion = exit;
        outgoingState.delay = lead + 25;
        exit.onfinish = () => {
          layer.remove();
          if (outgoing === layer) {
            outgoing = null;
            outgoingState = null;
          }
        };
      }
      const enter = subjects => {
        incoming = subjects.flatMap((card, i) => {
          // Leave entry response, delay, and displacement alone. Only the photo zooms.
          const options = {...timing, delay: lead + i * 12, fill: "backwards"};
          const returning = story.recatch?.keys.has(card.dataset.cardKey) ? story.recatch : null;
          const entrance = card.animate([
            {opacity: returning?.opacity ?? 0, transform: "translate3d(0," + (returning?.y ?? 12) + "px,0)"},
            {opacity: 1, transform: "translate3d(0,0,0)"}
          ], options);
          const photo = card.querySelector(".card-visual");
          return photo && !returning ? [entrance, photo.animate([
            {transform: "scale(.975)"}, {transform: "scale(1)"}
          ], options)] : [entrance];
        });
        fadeOutgoing();
      };
      const cards = Array.from(root.firstElementChild?.querySelectorAll(".lookup-card") || []);
      if (!cards.length) {
        enter(Array.from(root.querySelectorAll(".empty-state")).slice(0, 1));
      } else if (story.scroll <= 140 || !("IntersectionObserver" in window)) {
        enter(cards.slice(0, 5));
      } else {
        const observer = new IntersectionObserver(entries => {
          if (entryObserver !== observer) return;
          observer.disconnect();
          entryObserver = null;
          enter(entries.filter(e => e.isIntersecting).slice(0, 5).map(e => e.target));
        }, {root: viewport});
        entryObserver = observer;
        for (const card of cards) observer.observe(card);
      }
    }

    // Generic filter transitions continue to use the existing FLIP path in app.js.
    function capture(before) { before.brandMode = ctx.state.brandMode; }
    return {
      captureStory, retainStory, playStory, clear, capture,
      captureLiveDepth: () => new Map(), usesBrandHandoff: before => Boolean(before?.brandStory), play: () => {}
    };
  }

  GTA_APP.modules.createCatalogTransition = createCatalogTransition;
})();
