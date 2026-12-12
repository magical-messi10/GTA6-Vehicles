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
        previous: ctx.state.brandFilters[ctx.state.brandMode],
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
      const key = ctx.state.brandFilters[ctx.state.brandMode];
      const rail = document.getElementById("quickBrands");
      const badge = [...rail.querySelectorAll("[data-brand-key]")].find(el => el.dataset.brandKey === (key || story.previous));
      const heading = root.querySelector(".brand-gallery-head");
      const source = badge?.getBoundingClientRect();
      const anchor = source?.width ? source.x + source.width/2 : innerWidth*.5;
      const direction = key ? 1 : -1;
      const accent = (el,frames,duration,delay=0,easing="cubic-bezier(.17,.78,.2,1)") => {
        if (el) incoming.push(el.animate(frames,{duration,delay,easing,fill:"backwards"}));
      };
      // Pick up the pressure on the badge, then let the new heading and cars
      // answer in order of their distance from that point.
      accent(badge?.querySelector(".emblem"),[
        {scale:.91,easing:"cubic-bezier(.25,.53,.25,1)"},{scale:1.115,offset:.29,easing:"cubic-bezier(.23,.1,.15,1)"},{scale:1}
      ],370,0,"linear");
      if (heading && heading.getBoundingClientRect().top < innerHeight) {
        accent(heading.querySelector(".emblem"),[
          {opacity:0,translate:"0 -9px",scale:.78},{opacity:1,translate:"0 0",scale:1}
        ],411,34);
        accent(heading.querySelector(".brand-gallery-title"),[
          {opacity:0,translate:"-9px 0"},{opacity:1,translate:"0 0"}
        ],395,56);
        accent(heading.querySelector(".brand-gallery-count"),[
          {opacity:0,translate:"9px 0"},{opacity:1,translate:"0 0"}
        ],389,98);
      }
      const enter = subjects => {
        const boxes = subjects.map(item => item.getBoundingClientRect());
        const top = Math.min(...boxes.map(r=>r.top));
        for (const [i,card] of subjects.entries()) {
          const r = boxes[i];
          const distance = Math.abs(r.left+r.width/2-anchor)*.20 + (r.top-top)*.37;
          const delay = story.lead*.35 + 148*(1-Math.exp(-distance/148));
          const dx = Math.max(-21,Math.min(21,(anchor-r.left-r.width/2)*.085));
          const photo = card.querySelector(".card-visual");
          const copy = card.querySelector(".card-copy");
          accent(photo || card,[
            {opacity:0,translate:dx+"px 13px",scale:.914,easing:"cubic-bezier(.235,.18,.128,1)"},
            {opacity:1,translate:"0 -1.25px",scale:1.008,offset:.60,easing:"cubic-bezier(.25,0,.17,1)"},
            {opacity:1,translate:"0 0",scale:1}
          ],540,delay,"linear");
          accent(copy,[{opacity:0,translate:"0 12px"},{opacity:1,translate:"0 0"}],379,delay+104,"cubic-bezier(.19,.60,.13,1)");
          accent(copy?.querySelector(".prototype-line"),[
            {opacity:0,translate:(-7*direction)+"px 0"},{opacity:1,translate:"0 0"}
          ],329,delay+148,"cubic-bezier(.24,.47,.19,1)");
        }
      };
      const cards = [...root.querySelectorAll(".lookup-card")];
      if (!cards.length) {
        enter([...root.querySelectorAll(".empty-state")].slice(0,1));
      } else if (story.scroll <= 140 || !("IntersectionObserver" in window)) {
        enter(cards.slice(0,16).filter(card=>card.getBoundingClientRect().top < innerHeight + 20));
      } else {
        const observer = new IntersectionObserver(entries => {
          if (entryObserver !== observer) return;
          observer.disconnect();
          entryObserver = null;
          enter(entries.filter(e => e.isIntersecting).slice(0,16).map(e=>e.target));
        }, {root:viewport});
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
