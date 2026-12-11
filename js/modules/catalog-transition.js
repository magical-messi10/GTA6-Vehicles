"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const viewport = document.getElementById("appScroll");
    const chrome = document.getElementById("appTopbar");
    let outgoing = null;
    let incoming = [];
    let entryObserver = null;

    function clear() {
      entryObserver?.disconnect();
      entryObserver = null;
      outgoing?.remove();
      outgoing = null;
      for (const motion of incoming) motion.cancel();
      incoming = [];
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
        brandStory: true, oldRoot, bounds, scroller, top, scroll: viewport.scrollTop,
        groups, visible: new Set(visible), originTop: visible[0]?.getBoundingClientRect().top ?? bounds.top
      };
    }

    function retainStory(story, root) {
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
    }

    function playStory(root, story) {
      if (ctx.reducedMotion.matches) return;
      story.attachOutgoing?.();
      const timing = ctx.motion.springTiming(.40);
      if (outgoing) {
        const layer = outgoing;
        const exit = layer.animate([
          {opacity: 1, transform: "translate3d(0,0,0)"},
          {opacity: 0, transform: "translate3d(0,-4px,0)"}
        ], {duration: 140, easing: "linear", fill: "both"});
        exit.onfinish = () => { layer.remove(); if (outgoing === layer) outgoing = null; };
      }
      const lead = outgoing ? 34 : 0;
      const enter = subjects => {
        incoming = subjects.map((card, i) => card.animate([
          {opacity: 0, transform: "translate3d(0,12px,0) scale(.98)"},
          {opacity: 1, transform: "translate3d(0,0,0) scale(1)"}
        ], {...timing, delay: lead + i * 12, fill: "backwards"}));
      };
      const cards = Array.from(root.firstElementChild?.querySelectorAll(".lookup-card") || []);
      if (!cards.length) {
        enter(Array.from(root.querySelectorAll(".empty-state")).slice(0, 1));
      } else if (story.scroll <= 140 || !("IntersectionObserver" in window)) {
        enter(cards.slice(0, 5));
      } else {
        entryObserver = new IntersectionObserver(entries => {
          entryObserver?.disconnect();
          entryObserver = null;
          enter(entries.filter(e => e.isIntersecting).slice(0, 5).map(e => e.target));
        }, {root: viewport});
        for (const card of cards) entryObserver.observe(card);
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
