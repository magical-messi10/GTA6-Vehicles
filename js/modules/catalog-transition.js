"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  function createCatalogTransition(ctx) {
    const viewport = document.getElementById("appScroll");
    let incoming = [];
    let entryObserver = null;

    function clear() {
      entryObserver?.disconnect();
      entryObserver = null;
      for (const motion of incoming) motion.cancel();
      incoming = [];
    }

    function captureStory(root) {
      const cards = ctx.state.view === "cards";
      return {
        brandStory: true, cards, scroll: viewport.scrollTop,
        lead: cards && root.firstElementChild ? 34 : 0
      };
    }

    function retainStory(story, root) {
      clear();
      // Detach the previous list in the same render task. Never keep a live
      // outgoing layer: only the incoming list may occupy the content root.
      if (story.cards) root.replaceChildren();
    }

    function playStory(root, story) {
      if (!story.cards || ctx.reducedMotion.matches) return;
      const timing = ctx.motion.springTiming(.40);
      const enter = subjects => {
        incoming = subjects.flatMap((card, i) => {
          // Leave entry response, delay, and displacement alone. Only the photo zooms.
          const options = {...timing, delay: story.lead + i * 12, fill: "backwards"};
          const entrance = card.animate([
            {opacity: 0, transform: "translate3d(0,12px,0)"},
            {opacity: 1, transform: "translate3d(0,0,0)"}
          ], options);
          const photo = card.querySelector(".card-visual");
          return photo ? [entrance, photo.animate([
            {transform: "scale(.975)"}, {transform: "scale(1)"}
          ], options)] : [entrance];
        });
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
