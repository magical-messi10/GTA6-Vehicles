"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  const VICE_MARQUES = [
    { key: "grotti", en: "Grotti", zh: "古罗帝", real: "Ferrari", color: "#4c5fca", colorLogo: true, logo: "assets/logos/vi/game/grotti.webp" },
    { key: "vapid", en: "Vapid", zh: "威皮", real: "Ford", color: "#813dbb", colorLogo: true, logo: "assets/logos/game/vapid.webp" },
    { key: "declasse", en: "Declasse", zh: "绝致", real: "Chevrolet", color: "#cc46a0", colorLogo: true, logo: "assets/logos/vi/game/declasse.webp" },
    { key: "bravado", en: "Bravado", zh: "冒险家", real: "Dodge", color: "#f76685", warm: true, colorLogo: true, logo: "assets/logos/vi/game/bravado.webp" },
    { key: "pfister", en: "Pfister", zh: "菲斯特", real: "Porsche", color: "#ff885f", warm: true, colorLogo: true, logo: "assets/logos/game/pfister.webp" },
    { key: "ubermacht", en: "Übermacht", zh: "绝品", real: "BMW", color: "#ffa948", warm: true, logo: "assets/logos/vi/game/ubermacht.png" }
  ];

  GTA_APP.marqueColors = new Map(VICE_MARQUES.map(item => [item.key, item.color]));

  const COUNTY_POSTCARDS = [
    { img: "assets/site/home/pc_vice_city.webp", title: "VICE CITY · 罪恶戴尔郡", sub: "罪恶城改车王 / 欧式汽车坊 / 百轮炸街等 7 家工坊", county: "罪恶戴尔郡" },
    { img: "assets/site/home/pc_leonida_keys.webp", title: "LEONIDA KEYS · 马里亚纳郡", sub: "海岸汽车护理 / 卡普里经典", county: "马里亚纳郡" },
    { img: "assets/site/home/pc_grassrivers.webp", title: "GRASSRIVERS · 凯莉郡", sub: "荒原越野 / 泥改铺 / 惠斯勒车业", county: "凯莉郡" },
    { img: "assets/site/home/pc_port_gellhorn.webp", title: "PORT GELLHORN · 伦纳德郡", sub: "独眼威利汽车店（终极版专属）", county: "伦纳德郡" },
    { img: "assets/site/home/pc_ambrosia.webp", title: "AMBROSIA · 鲁莫科斯郡", sub: "莱德福德摩托车改装店", county: "鲁莫科斯郡" },
    { img: "assets/site/home/pc_mount_kalaga.webp", title: "MOUNT KALAGA · 全州索引", sub: "莱昂尼达全境 14 家专精改装工坊", county: "全部" }
  ];

  const VALID_VIEWS = new Set(["home", "lookup", "garage", "brands", "prototypes", "modshops"]);

  // Native lazy loading can fetch both comparison images while the cover is
  // still downloading. Start them on the first scroll even if data is late.
  function schedulePeelPhotos() {
    const stage = document.getElementById("peelStage");
    if (!stage) return;
    const events = new AbortController();
    const release = event => {
      if (events.signal.aborted) return;
      events.abort();
      clearTimeout(deadline);
      for (const image of stage.querySelectorAll("img[data-src]")) {
        if (event && document.body.classList.contains("is-home-view")) image.loading = "eager";
        image.src = image.dataset.src;
        image.removeAttribute("data-src");
      }
    };
    const deadline = setTimeout(release, 1500);
    if (!document.body.classList.contains("is-home-view") || window.scrollY > 0) return release();
    for (const type of ["touchmove", "wheel", "scroll"]) {
      window.addEventListener(type, release, { passive: true, signal: events.signal });
    }
    const pending = [...document.querySelectorAll("#heroCollage img")].filter(img => !img.complete && img.decode);
    Promise.allSettled(pending.map(GTA_APP.utils.decodeImage)).then(() => release());
  }

  schedulePeelPhotos();

  function createHomeModule(ctx) {
    const viewEl = document.getElementById("view-home");
    if (!viewEl) return null;

    let currentView = document.body.classList.contains("is-home-view") ? "home" : "lookup";
    let isMorphing = false;
    let activeNavigation = null;
    let navRevision = 0;
    let homeReady = false;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const lookupTheme = () => ctx.desktopWorkbench.matches ? "#f1f0ee" : "#f7f8fa";
    ctx.desktopWorkbench.addEventListener("change", () => {
      if (themeColor && currentView === "lookup") themeColor.content = lookupTheme();
    });

    function focusAfterViewChange(view, opts = {}) {
      if (view === "lookup") {
        if (opts.openCarId) return;
        const search = document.getElementById("vaHeroSearch");
        const heading = document.querySelector("#vaIntro h1");
        const target = search?.getClientRects().length && getComputedStyle(search).visibility !== "hidden" ? search : heading;
        if (target === heading && heading) heading.tabIndex = -1;
        target?.focus?.({ preventScroll: true });
        return;
      }
      if (view === "home") {
        document.getElementById("homeLogoTop")?.focus?.({ preventScroll: true });
        return;
      }
      if (view === "garage") {
        const focusGarage = () => {
          if (currentView === "garage") document.getElementById("garageTitle")?.focus({ preventScroll: true });
        };
        focusGarage();
        if (ctx.reducedMotion.matches) requestAnimationFrame(focusGarage);
        return;
      }
      const subTitle = document.querySelector(`#view-${view} .subpage-title`);
      if (subTitle) {
        if (!subTitle.hasAttribute("tabindex")) subTitle.setAttribute("tabindex", "-1");
        subTitle.focus({ preventScroll: true });
      }
    }

    function applyViewDOM(view, { pushHash = false } = {}) {
      const next = VALID_VIEWS.has(view) ? view : "home";
      const previous = currentView;
      if (previous === "lookup" && next !== "lookup") ctx.searchOverlay?.close({ forNavigation: true });
      currentView = next;
      if (previous === "garage" && next !== "garage") ctx.garage.leave();
      if (next === "garage" && previous !== "garage") ctx.garage.enter(previous);
      const isHome = next === "home";
      const isPortal = next !== "lookup" && next !== "garage";
      document.body.classList.toggle("is-garage-view", next === "garage");
      document.title = next === "garage" ? "我的车库 · GTA 6 车辆速查" : "GTA 6 车辆速查";
      if (themeColor) themeColor.content = next === "lookup" ? lookupTheme() : !isPortal ? "#f1f0ee" : next === "prototypes" ? "#f4f1ec" : "#111222";
      document.body.classList.toggle("is-home-view", isHome);
      document.body.classList.toggle("is-portal-view", isPortal);
      ctx.syncLookupPresentation?.();
      viewEl.hidden = !isHome;
      if (isHome) ensureHomeReady();
      ["brands", "prototypes", "modshops"].forEach(name => {
        const sub = document.getElementById("view-" + name);
        if (!sub) return;
        const active = next === name;
        sub.hidden = !active;
        sub.classList.toggle("is-active", active);
      });
      if (pushHash) {
        try {
          const nextHash = "#" + next;
          const nextSearch = next === "home" ? "" : location.search;
          if (location.hash !== nextHash || location.search !== nextSearch) {
            history.pushState({ view: next, fromLookup: next === "garage" && previous === "lookup" }, "", location.pathname + nextSearch + nextHash);
          }
        } catch {}
      }
      if (next === "lookup") {
        if (previous === "garage") ctx.garage.restoreLookup();
        ctx.syncLookupLayout?.();
        ctx.syncUrlState?.();
        requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
      }
    }

    function renderTargetView(view, opts = {}) {
      if (view === "brands") ctx.atlas?.renderBrandsPage?.();
      else if (view === "prototypes") ctx.atlas?.renderPrototypesPage?.();
      else if (view === "modshops") ctx.atlas?.renderModshopsPage?.(opts.county);
      else if (view === "lookup") {
        applyLookupTargetOptions(opts);
        if (opts.atlasHistoryFilters) ctx.renderMain?.({ reason: "history-lookup" });
        else ctx.ensureCatalogRendered?.();
        if (opts.openCarId) {
          requestAnimationFrame(() => {
            ctx.drawer?.openDrawer?.(opts.openCarId, document.getElementById("resultToolbar"), { force: true });
          });
        }
      }
    }

    function applyLookupTargetOptions({ brandMode = "", brandKey = "", expandBrands = false, resetFilters = false } = {}) {
      let changed = false;
      if (resetFilters) {
        if (ctx.state.search) { ctx.state.search = ""; changed = true; }
        if (ctx.state.types.size) { ctx.state.types.clear(); changed = true; }
        if (ctx.state.trackers.size) { ctx.state.trackers.clear(); changed = true; }
        if (ctx.state.domains.size) { ctx.state.domains.clear(); changed = true; }
        if (ctx.state.favoritesOnly) { ctx.state.favoritesOnly = false; changed = true; }
        if (ctx.state.brandFilters.game || ctx.state.brandFilters.real) {
          ctx.state.brandFilters.game = "";
          ctx.state.brandFilters.real = "";
          changed = true;
        }
        const searchInput = document.getElementById("searchInput");
        if (searchInput) searchInput.value = "";
      }
      if (brandMode && ctx.state.brandMode !== brandMode) {
        ctx.state.brandMode = brandMode;
        changed = true;
      }
      if (brandKey) {
        const mode = brandMode || "game";
        ctx.state.brandMode = mode;
        ctx.state.brandFilters[mode] = brandKey;
        ctx.state.brandFilters[mode === "game" ? "real" : "game"] = "";
        changed = true;
      }
      if (changed && ctx.renderMain) {
        ctx.renderMain({ reason: "home-jump" });
      }
      if (expandBrands && ctx.brands && !ctx.brands.isDirectoryOpen()) {
        document.getElementById("brandDirectoryToggle")?.click();
      }
    }


    const handoffEase = "cubic-bezier(.2,.72,.22,1)";
    const sectionOrder = ["home", "lookup", "prototypes", "brands", "modshops"];
    const navSpec = (duration, delay = 0, easing = handoffEase) => ({ duration, delay, easing, fill: "both" });
    const lockupFor = (view) => document.querySelector(
      view === "home" ? "#heroTitlePiece .hero-lockup" : "#vaIntro .lookup-lockup"
    );

    function surfaceFor(view) {
      if (view === "lookup") return document.getElementById("appScroll");
      if (view === "garage") return document.getElementById("garageView");
      if (view === "home") return document.getElementById("heroStage");
      return document.querySelector("#view-" + view + " .subpage-shell");
    }

    function canFly(rect) {
      return rect?.width > 1 && rect.height > 1 && rect.bottom > 28 && rect.top < innerHeight - 32;
    }

    function snapshotLayer(node, rect, className) {
      const layer = document.createElement("div");
      layer.className = className;
      Object.assign(layer.style, {
        position: "absolute", left: "0", top: "0", width: rect.width + "px",
        height: rect.height + "px", transformOrigin: "0 0"
      });
      const copy = node.cloneNode(true);
      for (const el of [copy, ...copy.querySelectorAll("[id]")]) el.removeAttribute("id");
      if (copy instanceof SVGElement) {
        copy.querySelector("[data-film-plate]")?.remove();
        copy.style.width = "100%";
        copy.style.height = "100%";
      }
      layer.append(copy);
      return layer;
    }

    function mountStage(background, top = 0) {
      const stage = document.createElement("div");
      stage.className = "morph-stage";
      stage.setAttribute("aria-hidden", "true");
      stage.inert = true;
      const matte = document.createElement("div");
      Object.assign(matte.style, {
        position: "absolute", inset: top + "px 0 0", background, overflow: "hidden"
      });
      stage.append(matte);
      document.body.append(stage);
      return { stage, matte };
    }

    function finishNavigation(flight, focus) {
      if (activeNavigation !== flight) return;
      activeNavigation = null;
      isMorphing = false;
      flight.hidden?.classList.remove("morph-hidden-target");
      flight.stage?.remove();
      flight.animations.forEach(animation => animation.cancel());
      if (focus && currentView === flight.next) {
        const active = document.activeElement;
        const targetHeader = flight.next === "lookup" ? "#appTopbar" : "#view-" + flight.next + " > .va-topbar";
        const inLiveHeader = active?.closest(targetHeader) && active.getClientRects().length &&
          getComputedStyle(active).visibility === "visible" && !active.closest("[inert],[hidden],[aria-hidden=true]");
        const userMoved = active && active !== flight.initialFocus && active !== document.body &&
          (surfaceFor(flight.next)?.contains(active) || active.closest("dialog[open]") || inLiveHeader);
        if (!userMoved) focusAfterViewChange(flight.next, flight.opts);
      }
    }

    function trackNavigation(next, opts, stage, animations, hidden, frames, viewport = { width: innerWidth, height: innerHeight }) {
      if (!animations.length) {
        stage?.remove();
        focusAfterViewChange(next, opts);
        return;
      }
      const flight = activeNavigation = { next, opts, stage, animations, hidden, frames, initialFocus: document.activeElement, width: viewport.width, height: viewport.height };
      isMorphing = true;
      Promise.allSettled(animations.map(animation => animation.finished)).then(() => finishNavigation(flight, true));
    }

    function readLockup(view, frames) {
      const visibleFrame = frames?.findLast(layer => Number(getComputedStyle(layer).opacity) >= .5) || frames?.[0];
      const svg = visibleFrame?.querySelector("svg") || lockupFor(view);
      const rect = svg?.getBoundingClientRect();
      if (!canFly(rect)) return null;
      return { svg, rect, layer: snapshotLayer(svg, rect, "morph-lockup-clone") };
    }

    function readPortalArt() {
      const collage = document.getElementById("heroCollage");
      const rect = collage?.getBoundingClientRect();
      if (!canFly(rect) || !collage.querySelector(".tile-cheetah img")?.naturalWidth) return null;
      // Keep a bounded, inert copy of only the five cover images. It keeps
      // the photo wall alive for the opening beat, not a blank dark screen.
      const layer = snapshotLayer(collage, rect, "morph-cover-plate");
      Object.assign(layer.style, { left: rect.left + "px", top: rect.top + "px", transformOrigin: "50% 50%" });
      const cover = layer.firstElementChild;
      cover.style.height = "100%";
      cover.style.transform = "none";
      cover.style.setProperty("--e", document.getElementById("heroStage").style.getPropertyValue("--e") || "0");
      for (const pane of cover.querySelectorAll(".geo-shard.is-entering")) pane.classList.remove("is-entering");
      return layer;
    }

    function readCoverChrome() {
      const pieces = [];
      for (const node of document.querySelectorAll("#homeNav,#heroEntryTrigger,.folio-next,#section-prototypes .band-head")) {
        const rect = node.getBoundingClientRect();
        if (!canFly(rect)) continue;
        const cue = node.id === "heroEntryTrigger";
        const layer = snapshotLayer(node,rect,cue ? "vi-film-key" : "vi-film-chrome");
        Object.assign(layer.style,{left:rect.left+"px",top:rect.top+"px",transformOrigin:"50% 50%"});
        const copy = layer.firstElementChild;
        Object.assign(copy.style,{position:"relative",inset:"auto",width:"100%",height:"100%",
          margin:"0",animation:"none",pointerEvents:"none"});
        pieces.push(layer);
      }
      return pieces;
    }

    function stagePortalCatalogue() {
      const flight = activeNavigation;
      const portal = flight?.portal;
      if (!portal || flight.next !== "lookup" || portal.rows) return;
      const root = document.getElementById("contentRoot");
      if (!root) return;
      portal.rows = true;
      const elapsed = Number(portal.clock.currentTime || 0);
      const add = (el,ms,at,frames,curve="cubic-bezier(.17,.75,.16,1)") => {
        if (!el || elapsed >= at+ms) return;
        const animation = el.animate(frames, navSpec(ms,at,curve));
        animation.currentTime = elapsed;
        flight.animations.push(animation);
      };
      const cadence = (index,limit) => limit*(1-Math.exp(-index*.255));
      const lift = (el,ms,at,x,y) => add(el,ms,at,[
        {opacity:0,translate:x+"px "+y+"px"},{opacity:1,translate:"0 0"}
      ]);
      lift(document.getElementById("appTopbar"),370,1180,0,-6);
      lift(document.querySelector("#vaIntro .kicker"),324,1240,-12,0);
      const search = document.getElementById(ctx.desktopWorkbench.matches ? "searchTrack" : "vaHeroSearch");
      add(search,430,1270,[
        {opacity:0,clipPath:"inset(-5px 100% -5px -5px)"},{opacity:1,clipPath:"inset(-5px -5px -5px -5px)"}
      ],"cubic-bezier(.23,.33,.13,1)");
      lift(search?.querySelector("span"),373,1284,-16,0);
      lift(document.getElementById("brandBrowser"),356,1225,0,13);
      lift(document.getElementById("resultToolbar"),365,1322,0,13);
      lift(document.querySelector("#appMain .lookup-sidebar > :last-child:not(.lookup)"),360,1340,0,14);
      const choices = [...document.querySelectorAll("#quickBrands .brand-choice")].slice(0,12);
      choices.forEach((el,i) => {
        add(el.querySelector(".emblem"),380,1235+cadence(i,145),[
          {opacity:0,scale:.77,translate:"0 12px"},{opacity:1,scale:1,translate:"0 0"}
        ],"cubic-bezier(.22,.49,.12,1)");
        lift(el.querySelector(".brand-copy"),310,1281+cadence(i,145),0,9);
      });
      lift(root,326,1304,0,8);
      const cards = [...root.querySelectorAll(".lookup-card")].slice(0,16);
      const visible = cards.filter(card => card.getBoundingClientRect().top < innerHeight+12);
      visible.forEach((card,i) => {
        const at = 1351 + cadence(i,151);
        add(card.querySelector(".card-visual"),390,at,[
          {opacity:0,translate:"-16px 9px",scale:.93},{opacity:1,translate:"0 0",scale:1}
        ],"cubic-bezier(.21,.45,.12,1)");
        lift(card.querySelector(".card-copy"),301,at+88,0,10);
      });
    }

    function playPortalFlight(old,next,opts,deferred = false) {
      const target = readLockup(next);
      if (!target) return false;
      const home = next === "home";
      const { stage,matte } = mountStage(home ? "#f7f8fa" : "var(--night-grad,#111222)");
      const { animations,clock } = GTA_APP.modules.createCoverFilm({stage,matte,old,target,home});
      if (!home) {
        // This clock also owns the catalogue animations added after first render.
        animations.push(stage.animate([{visibility:"visible"},{visibility:"visible"}],navSpec(1900)));
      }
      trackNavigation(next,opts,stage,animations,target.svg,[old.layer,target.layer]);
      if (!home && activeNavigation) {
        activeNavigation.portal = {clock,rows:false};
        if (!deferred) stagePortalCatalogue();
      }
      return true;
    }

    function pageAccent(previous, next, opts, clipTop, viewport) {
      const garage = previous === "garage" || next === "garage";
      const direction = (sectionOrder.indexOf(next) > sectionOrder.indexOf(previous) ? 1 : -1);
      const surface = surfaceFor(next);
      if (!surface) {
        focusAfterViewChange(next, opts);
        return;
      }
      let stage = null;
      const animations = [];
      if (garage) {
        const enter = next === "garage";
        const top = Math.max(0, document.getElementById("appTopbar").getBoundingClientRect().bottom);
        const bounds = { top, bottom: viewport.height, left: 0, right: viewport.width };
        const inView = (node) => {
          const rect = node?.getBoundingClientRect();
          return rect && rect.width > 2 && rect.top > top - 2 && rect.bottom < viewport.height;
        };
        const garageHeader = surface.querySelector(".garage-heading-main");
        const grid = surface.querySelector(enter ? "#garageContents" : "#contentRoot");
        const cards = grid ? ctx.motion.visibleFlipItems(grid.querySelectorAll(".lookup-card"), null, 12, true, bounds) : [];
        const firstY = cards[0]?.rect.top;
        const brandHead = !enter ? cards[0]?.item.closest(".brand-group")?.querySelector(".brand-gallery-head") : null;
        const incomingHeading = enter ? garageHeader :
          [brandHead, surface.querySelector("#vaIntro .lookup-lockup")].find(inView);
        const rows = new Map();
        for (const { item, rect } of cards) {
          const y = rect.top;
          const found = [...rows.keys()].find(key => Math.abs(key - y) < 12);
          const key = found ?? y;
          if (!rows.has(key)) rows.set(key, []);
          rows.get(key).push(item);
        }
        const cadence = "cubic-bezier(.2,.62,.22,1)";
        const softStop = "cubic-bezier(.27,.69,.29,1)";
        if (incomingHeading && inView(incomingHeading)) {
          animations.push(incomingHeading.animate([
            { opacity: enter ? .78 : .91, translate: enter ? "-7px 1px" : "0 -7px" },
            { opacity: 1, translate: "0 0" }
          ], navSpec(362, 0, cadence)));
        }
        const actualRail = enter ? garageHeader : surface.querySelector("#resultToolbar");
        const railRect = actualRail?.getBoundingClientRect();
        // A real heading/toolbar edge divides fixed controls from the first
        // catalog row; on a scrolled return, use the real fixed chrome edge.
        const rail = railRect && railRect.bottom > top && railRect.bottom < (firstY ?? viewport.height)
          ? railRect.bottom : top;
        let rowNumber = 0;
        for (const [rowY, items] of rows) {
          const first = Math.abs(rowY - firstY) < 12;
          const travel = first ? 13 : 6;
          const offset = enter ? travel : -travel;
          // Sample the actual gap; never erase a partially visible top row or
          // crop the vehicle independently of its name and underlying metadata.
          const gap = Math.max(0, rowY - rail);
          const bite = !enter && first && gap > 3 ? Math.max(0, travel - gap) : 0;
          const begin = (incomingHeading ? (enter ? 25 : 29) : 0) + Math.min(rowNumber, 2) * 23;
          for (const [i, item] of items.entries()) {
            const motion = [
              { opacity: first ? .82 : .78, translate: "0 " + offset + "px",
                clipPath: bite ? "inset(" + bite + "px -12px -20px)" : "none" },
              { opacity: 1, translate: "0 0",
                clipPath: bite ? "inset(0 -12px -20px)" : "none" }
            ];
            animations.push(item.animate(motion,
              navSpec(first ? 348 : 300, begin + Math.min(i,4)*18, softStop)));
            const photo = item.querySelector(".card-visual");
            const words = item.querySelector(".card-copy");
            if (photo) animations.push(photo.animate([
              {scale: enter ? .95 : 1.025,opacity:.48,translate:enter ? "7px 0" : "-5px 0"},
              {scale:1,opacity:1,translate:"0 0"}
            ],navSpec(425,begin+i*16,cadence)));
            if (words) animations.push(words.animate([
              {opacity:.18,translate:"0 7px"},{opacity:1,translate:"0 0"}
            ],navSpec(312,begin+42+i*14,cadence)));
          }
          rowNumber++;
        }
        const empty = enter ? surface.querySelector(".garage-empty:not([hidden])") : null;
        if (empty) animations.push(empty.animate([
          { opacity: .76, translate: "0 9px" },
          { opacity: 1, translate: "0 0" }
        ], navSpec(419, 48, softStop)));
      } else {
        // The chapter changes beneath a fixed navigation rail. Fade only a
        // single flat matte and move the new page on a short, directional axis.
        const previousTone = previous === "lookup" ? "var(--lookup-results-ground,#f7f8fa)"
          : previous === "prototypes" ? "#f4f1ec" : "var(--night-elevated)";
        const { stage: plane, matte } = mountStage(previousTone, clipTop);
        stage = plane;
        const chapter = next === "brands" || next === "prototypes" || next === "modshops";
        const matteOpacity = chapter ? ((previous === "prototypes") === (next === "prototypes") ? .22 : .36)
          : (previous === "prototypes") === (next === "prototypes") ? .32 : .57;
        animations.push(matte.animate([{ opacity: matteOpacity }, { opacity: 0 }], navSpec(chapter ? 172 : 194)));
        // Move only the header/toolbar when the main surface is a scroller
        // or contains a fixed/sticky navigation system.
        const part = next === "lookup" ? document.querySelector("#vaIntro")
          : next === "home" ? document.getElementById("heroFloatingCenter") : surface;
        if (part && !chapter) animations.push(part.animate([
          { opacity: .84, translate: (direction * (viewport.width <= 720 ? 6 : 10)) + "px 0px" },
          { opacity: 1, translate: "0px 0px" }
        ],navSpec(449)));
        if (chapter) {
          const title = surface.querySelector(".subpage-title");
          if (title) animations.push(title.animate([
            {opacity:.24,translate:direction*18+"px 0"},{opacity:1,translate:"0 0"}
          ],navSpec(365)));
          // The workshop ledger has its own CSS entrance, including county swaps.
          const pieces = [...surface.querySelectorAll(".marque-swatch,.real-archive-card:not([hidden])")]
            .slice(0,15).filter(node => {
              const rect = node.getBoundingClientRect();
              return rect.top < innerHeight && rect.bottom > clipTop;
            });
          pieces.forEach((node,i)=>animations.push(node.animate([
            {opacity:.2,translate:direction*9+"px 12px",scale:next === "brands" ? .978 : 1},
            {opacity:1,translate:"0 0",scale:1}
          ],navSpec(386,32+Math.min(i*16,106)))));
        }
      }
      trackNavigation(next, opts, stage, animations, undefined, undefined, viewport);
    }

    let topicMotionRules;
    function prepareTopicMotion(view) {
      const grid = view === "brands" ? document.getElementById("brandsAtlasGrid")
        : view === "prototypes" ? document.getElementById("protoFullGrid") : null;
      if (!grid || grid.hasAttribute("data-topic-navigation-motion")) return;
      if (!topicMotionRules) {
        topicMotionRules = document.createElement("style");
        // This route owns a single chapter entry. Do not also replay the
        // legacy per-item stagger underneath it on every hidden/visible flip.
        topicMotionRules.textContent = "[data-topic-navigation-motion] > :is(.marque-swatch,.real-archive-card){animation:none}";
        document.head.append(topicMotionRules);
      }
      grid.setAttribute("data-topic-navigation-motion", "");
    }

    let leavingLookup = null;
    function releaseLookup(next,opts) {
      const elements = ["#appMain","#vaHeroSearch","#appTopbar","#vaIntro .kicker"];
      const clips = elements.map((q,i) => document.querySelector(q)?.animate([
        {opacity:1,translate:"0 0"},
        {opacity:0,translate:i<2 ? "0 17px" : "0 -8px"}
      ],navSpec(163-i*10,i*8,"cubic-bezier(.36,0,.61,1)"))).filter(Boolean);
      leavingLookup = clips;
      Promise.allSettled(clips.map(a=>a.finished)).then(()=>{
        if (leavingLookup!==clips) return;
        transitionToView(next,{...opts,released:true});
      });
    }

    function transitionToView(targetView, opts = {}) {
      if (leavingLookup) {
        leavingLookup.forEach(a=>a.cancel());
        leavingLookup = null;
      }
      const next = VALID_VIEWS.has(targetView) ? targetView : "home";
      const previous = currentView;
      const inFlight = activeNavigation;
      if (previous === next && !opts.fromHistory) {
        if (next === "modshops" && opts.county) ctx.atlas?.renderModshopsPage?.(opts.county);
        return;
      }
      const revision = ++navRevision;
      const viewport = { width: innerWidth, height: innerHeight };
      const oldScroll = window.scrollY;
      const topicToTopic = !["home", "lookup", "garage"].includes(previous) && !["home", "lookup", "garage"].includes(next);
      const oldNav = topicToTopic ? document.querySelector("#view-" + previous + " .va-topbar") : null;
      const topicClipTop = Math.max(0, oldNav?.getBoundingClientRect().bottom ?? 0);
      const reduce = ctx.reducedMotion.matches || typeof Element.prototype.animate !== "function";
      const portalPair = (previous === "home" && next === "lookup") || (previous === "lookup" && next === "home");
      const scroller = document.getElementById("appScroll");
      const scrollNearTop = previous === "home" ? window.scrollY <= innerHeight * .45 : (scroller?.scrollTop || 0) <= 180;
      const old = portalPair && !reduce && !opts.curtain && scrollNearTop ? readLockup(previous, inFlight?.frames) : null;
      if (old && next==="home" && !inFlight && !opts.released && !ctx.searchOverlay?.isOpen()) {
        releaseLookup(next,opts);
        return;
      }
      if (old && previous === "home" && !inFlight) {
        old.art = readPortalArt();
        const camera = old.art?.querySelector(".tile-cheetah img");
        const photo = document.querySelector("#heroCollage .tile-cheetah img");
        if (camera && photo) {
          const r = photo.getBoundingClientRect();
          const w = Math.max(r.width,r.height*16/9), h = w*9/16;
          const [x,y] = getComputedStyle(photo).objectPosition.split(" ").map(s => parseFloat(s)/100);
          old.camera = {x:r.left+(r.width-w)*x+w/2,y:r.top+(r.height-h)*y+h/2,w,h};
        }
        old.chrome = readCoverChrome();
      }
      if (inFlight) finishNavigation(inFlight, false);
      if (portalPair && next === "home" && !opts.fromHistory) ctx.drawer?.clearRequest?.();
      // Hydrate static topics while the destination is still hidden. This
      // avoids laying out new rows before the title and controls turn over.
      const prepareTopic = previous !== next && (next === "brands" || next === "prototypes");
      if (prepareTopic) renderTargetView(next, opts);
      applyViewDOM(next, { pushHash: opts.pushHash !== false });
      if (previous === "lookup" && next === "garage") {
        // Suppress only this route's generic whole-shell CSS start, including
        // its zero-opacity first frame when the user prefers reduced motion.
        // The fixed chrome and live destination are already committed.
        for (const running of document.getElementById("garageView")?.getAnimations?.() || []) {
          if (running.transitionProperty === "opacity" || running.transitionProperty === "transform") running.cancel();
        }
      }
      if (previous !== next && !opts.fromHistory) {
        if (next === "lookup" && previous !== "garage" && scroller) scroller.scrollTop = 0;
        else if (next !== "lookup" && next !== "garage") {
          if (oldScroll) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
          if (next === "home") resetHomeHeroState();
        }
      }
      // On plain cover entry, give the already-built logo animation one paint
      // before the synchronous first catalog build. Deep links, filters and
      // reduced motion still render immediately. Leaving invalidates the work.
      const deferredCatalog = old && next === "lookup" && !opts.brandMode && !opts.brandKey &&
        !opts.openCarId && !opts.expandBrands && !opts.resetFilters && playPortalFlight(old, next, opts, true);
      if (deferredCatalog) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (currentView === "lookup" && navRevision === revision) {
            renderTargetView(next, opts);
            stagePortalCatalogue();
          }
        }));
        return;
      }
      // A topic heading and its first real row enter together. The static
      // data is usually prepared on intent; a cold tap commits the DOM now
      // without measuring the destination grid in the click handler.
      if (!prepareTopic) renderTargetView(next, opts);
      if (topicToTopic && opts.focusOnCommit) focusAfterViewChange(next, opts);
      if (reduce && prepareTopic) {
        // Prevent a forced layout while committing a cold topic. Focus is
        // still moved on the first available frame unless the visitor has
        // already tabbed into the newly visible section.
        requestAnimationFrame(() => {
          if (navRevision !== revision || currentView !== next) return;
          if (!surfaceFor(next)?.contains(document.activeElement)) focusAfterViewChange(next, opts);
        });
      } else if (reduce || previous === next) focusAfterViewChange(next, opts);
      else if (!old || !playPortalFlight(old, next, opts)) pageAccent(previous, next, opts, topicClipTop, viewport);
    }

    window.addEventListener("resize", () => {
      const flight = activeNavigation;
      if (!flight) return;
      // A synthetic resize dispatched by lookup is not a viewport change.
      // A real rotation invalidates snapshot geometry, so land on live DOM.
      if (Math.abs(innerWidth - flight.width) > 1 || Math.abs(innerHeight - flight.height) > 160) {
        finishNavigation(flight, true);
      }
    }, { passive: true });
    ctx.reducedMotion.addEventListener("change", event => {
      if (event.matches && activeNavigation) finishNavigation(activeNavigation, true);
    });

    function morphHomeToLookup(opts = {}) {
      if (currentView === "home") transitionToView("lookup", opts);
    }

    function morphLookupToHome() {
      if (currentView === "lookup") transitionToView("home");
    }

    function resetHomeHeroState() {
      const heroStage = document.getElementById("heroStage");
      const homeNav = document.getElementById("homeNav");
      if (heroStage) {
        heroStage.style.setProperty("--e", "0");
        heroStage.classList.remove("is-scrolled");
      }
      if (homeNav) homeNav.classList.remove("is-past-hero", "is-paper-nav");
      document.getElementById("homeNavCtaWrap").inert = true;
      document.querySelectorAll("#homeNavLinks .home-nav-link").forEach(a => {
        const on = a.dataset.navSec === "heroStage";
        a.classList.toggle("is-active", on);
        if (on) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      });
    }

    function initHeroMotion() {
      const stage = document.getElementById("heroStage");
      const collage = document.getElementById("heroCollage");
      if (!stage || !collage) return;

      setTimeout(() => {
        document.querySelectorAll("#heroCollage .geo-shard.is-entering").forEach(el => el.classList.remove("is-entering"));
      }, 1250);

      let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
      function tick() {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        collage.style.setProperty("--rx", (cy * -3.4).toFixed(3) + "deg");
        collage.style.setProperty("--ry", (cx * 4.0).toFixed(3) + "deg");
        if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) raf = requestAnimationFrame(tick);
        else raf = 0;
      }

      stage.addEventListener("pointermove", e => {
        if (currentView !== "home" || isMorphing || window.innerWidth <= 760 || ctx.reducedMotion.matches) return;
        const r = stage.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
        if (!raf) raf = requestAnimationFrame(tick);
      });
      stage.addEventListener("pointerleave", () => {
        tx = 0;
        ty = 0;
        if (!raf) raf = requestAnimationFrame(tick);
      });

      const heroShards = [...collage.querySelectorAll(".geo-shard")];
      heroShards.forEach(sh => {
        sh.addEventListener("pointerenter", e => {
          if (e.pointerType !== "mouse" || window.innerWidth <= 760) return;
          collage.classList.add("has-spot");
          heroShards.forEach(x => x.classList.toggle("is-spot", x === sh));
        });
        sh.addEventListener("pointerleave", e => {
          if (e.pointerType !== "mouse") return;
          collage.classList.remove("has-spot");
          sh.classList.remove("is-spot");
        });
      });

      const supportsViewTimeline = typeof CSS !== "undefined" && CSS.supports && CSS.supports("animation-timeline: view()");
      const homeNav = document.getElementById("homeNav");
      const entryBtn = document.getElementById("heroEntryTrigger");
      const paperSection = document.getElementById("section-marques");
      const navCta = document.getElementById("homeNavCtaWrap");
      const navLinks = document.querySelectorAll("#homeNavLinks .home-nav-link");
      const stops = ["heroStage", "section-prototypes", "section-marques", "section-modshops"]
        .map(id => document.getElementById(id)).filter(Boolean);
      let sRaf = 0;
      window.addEventListener("scroll", () => {
        if (currentView !== "home" || sRaf) return;
        sRaf = requestAnimationFrame(() => {
          sRaf = 0;
          const y = window.scrollY;
          const vh = window.innerHeight || 800;
          const eVal = Math.max(0, Math.min(1, y / (vh * 0.85)));
          const progress = eVal.toFixed(4);
          if (stage.style.getPropertyValue("--e") !== progress) stage.style.setProperty("--e", progress);
          stage.classList.toggle("is-scrolled", eVal > 0.03);

          if (!supportsViewTimeline && !ctx.reducedMotion.matches) {
            const fin = document.getElementById("section-finale");
            if (fin) {
              const fr = fin.getBoundingClientRect();
              if (fr.top < vh && fr.bottom > 0) {
                const fp = Math.max(0, Math.min(1, (vh - fr.top) / (vh + fr.height)));
                const fbg = document.getElementById("img-finale-bg");
                const fbody = fin.querySelector(".cinema-finale-body");
                if (fbg) fbg.style.setProperty("--fin-bg", ((fp - 0.5) * 34).toFixed(2) + "px");
                if (fbody) fbody.style.setProperty("--fin-y", ((0.5 - fp) * 30).toFixed(2) + "px");
              }
            }
          }

          const entryBot = entryBtn ? entryBtn.getBoundingClientRect().bottom : (vh * 0.52 - y);
          const navBottom = homeNav?.getBoundingClientRect().bottom ?? 54;
          const pastHero = entryBtn ? entryBot < navBottom + 10 : y > vh * 0.52;
          if (homeNav) {
            const paper = paperSection?.getBoundingClientRect();
            const overPaper = Boolean(paper && paper.top <= navBottom && paper.bottom > navBottom);
            homeNav.classList.toggle("is-past-hero", pastHero);
            homeNav.classList.toggle("is-paper-nav", overPaper);
            const tone = overPaper ? "#f4f1ec" : "#111222";
            if (themeColor && themeColor.content !== tone) themeColor.content = tone;
          }
          if (navCta.inert === pastHero) navCta.inert = !pastHero;
          let curSec = "heroStage";
          const heroStillProminent = entryBtn && entryBot > Math.min(130, vh * 0.18);
          if (!heroStillProminent) {
            const atBottom = y + vh >= document.documentElement.scrollHeight - 36;
            if (atBottom) {
              curSec = "section-modshops";
            } else {
              const focusY = Math.min(vh * 0.36, 280);
              for (const el of stops) if (el.getBoundingClientRect().top <= focusY) curSec = el.id;
            }
          }
          navLinks.forEach(a => {
            const on = a.dataset.navSec === curSec;
            a.classList.toggle("is-active", on);
            if (on && a.getAttribute("aria-current") !== "page") a.setAttribute("aria-current", "page");
            else if (!on && a.hasAttribute("aria-current")) a.removeAttribute("aria-current");
          });
        });
      }, { passive: true });
    }

    function initPeelStage() {
      const stage = document.getElementById("peelStage");
      if (!stage) return;

      const DRAG_MIN = 8;
      const DRAG_MAX = 92;
      let cur = 50, target = 50, dragging = false, pointerId = null, rafId = 0, hasInteracted = false;
      const hintTimers = [];

      function cancelHints() {
        hintTimers.forEach(t => clearTimeout(t));
        hintTimers.length = 0;
      }

      function applyVisual(p) {
        stage.style.setProperty("--split", p.toFixed(3));
        stage.setAttribute("aria-valuenow", String(Math.round(p)));
        const gameOp = p < 20 ? Math.max(0, (p - 10) / 10) : 1;
        const realOp = p > 80 ? Math.max(0, (90 - p) / 10) : 1;
        stage.style.setProperty("--op-game", gameOp.toFixed(2));
        stage.style.setProperty("--op-real", realOp.toFixed(2));
        const bladeOp = p <= 1 || p >= 99 ? 0 : p < 5 ? p / 5 : p > 95 ? (100 - p) / 5 : 1;
        stage.style.setProperty("--blade-op", bladeOp.toFixed(2));
      }

      function tick() {
        const ease = dragging ? 0.38 : 0.16;
        const diff = target - cur;
        if (Math.abs(diff) < 0.04) {
          cur = target;
          applyVisual(cur);
          rafId = 0;
          return;
        }
        cur += diff * ease;
        applyVisual(cur);
        rafId = requestAnimationFrame(tick);
      }

      function setTarget(val) {
        target = Math.max(DRAG_MIN, Math.min(DRAG_MAX, val));
        if (!rafId) rafId = requestAnimationFrame(tick);
      }

      function pctFromPointer(clientX) {
        const rect = stage.getBoundingClientRect();
        return Math.max(DRAG_MIN, Math.min(DRAG_MAX, ((clientX - rect.left) / rect.width) * 100));
      }

      stage.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        hasInteracted = true;
        cancelHints();
        dragging = true;
        pointerId = e.pointerId;
        stage.classList.add("is-dragging");
        stage.setPointerCapture?.(e.pointerId);
        setTarget(pctFromPointer(e.clientX));
      });
      stage.addEventListener("pointermove", e => {
        if (!dragging || e.pointerId !== pointerId) return;
        setTarget(pctFromPointer(e.clientX));
      });
      const endDrag = e => {
        if (!dragging || (e.pointerId != null && e.pointerId !== pointerId)) return;
        dragging = false;
        pointerId = null;
        stage.classList.remove("is-dragging");
      };
      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);

      stage.addEventListener("keydown", e => {
        hasInteracted = true;
        cancelHints();
        const step = e.shiftKey ? 10 : 4;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setTarget(target - step);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          setTarget(target + step);
        }
      });

      applyVisual(50);

      if ("IntersectionObserver" in window && !ctx.reducedMotion.matches) {
        const ioPeel = new IntersectionObserver(entries => {
          if (entries.some(e => e.isIntersecting)) {
            ioPeel.disconnect();
            if (hasInteracted || ctx.reducedMotion.matches) return;
            stage.classList.add("is-nudge");
            hintTimers.push(setTimeout(() => { if (!hasInteracted) setTarget(41); }, 160));
            hintTimers.push(setTimeout(() => { if (!hasInteracted) setTarget(57); }, 540));
            hintTimers.push(setTimeout(() => { if (!hasInteracted) setTarget(50); }, 940));
            hintTimers.push(setTimeout(() => stage.classList.remove("is-nudge"), 1350));
          }
        }, { threshold: 0.35 });
        ioPeel.observe(stage);
      }
    }

    function renderHomeMarques() {
      const wrap = document.getElementById("homeMarqueSwatches");
      if (!wrap) return;
      wrap.innerHTML = VICE_MARQUES.map(m => {
        const longCls = m.en.length >= 8 ? " is-long" : "";
        const toneClass = m.warm ? " is-warm" : m.color === "#cc46a0" ? " is-flamingo" : "";
        return `<div class="marque-swatch">
          <button type="button" class="marque-chip${toneClass}" style="--chip-color:${m.color}" data-jump-brand="${m.key}" aria-label="在速查中筛选 ${m.zh}（${m.en}）">
            <span class="marque-chip-wordmark${longCls}">${m.en.toUpperCase()}</span>
            <span class="marque-chip-crest"><img class="marque-emblem-hero${m.colorLogo ? "" : " is-monochrome"}" src="${m.logo}" alt="${m.zh}" loading="lazy" decoding="async"></span>
          </button>
          <div class="marque-meta-below"><span class="marque-meta-zh">${m.zh}</span><span class="marque-meta-real">${m.real}</span></div>
        </div>`;
      }).join("");

      wrap.querySelectorAll(".marque-chip").forEach(chip => {
        chip.addEventListener("click", () => {
          morphHomeToLookup({ brandMode: "game", brandKey: chip.dataset.jumpBrand, resetFilters: true });
        });
      });
    }

    function renderHomePostcards() {
      const grid = document.getElementById("officialPostcardsGrid");
      if (!grid) return;
      grid.innerHTML = COUNTY_POSTCARDS.map(c => `<div class="pc-slot">
        <button type="button" class="official-pc" data-pc-county="${c.county}">
          <div class="official-pc-frame"><img src="${c.img}" alt="${c.title}" loading="lazy" decoding="async"></div>
          <div><div class="official-pc-title">${c.title}</div><div class="official-pc-sub">${c.sub}</div></div>
        </button>
      </div>`).join("");

      const pcs = [...grid.querySelectorAll(".official-pc")];
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(entries => {
          entries.forEach(e => {
            if (e.isIntersecting) {
              e.target.classList.add("is-inview");
              io.unobserve(e.target);
            }
          });
        }, { threshold: 0.14, rootMargin: "0px 0px -30px 0px" });
        pcs.forEach(pc => io.observe(pc));
      } else {
        pcs.forEach(pc => pc.classList.add("is-inview"));
      }

      pcs.forEach(pc => {
        pc.addEventListener("pointermove", e => {
          if (window.innerWidth <= 760 || ctx.reducedMotion.matches) return;
          const r = pc.getBoundingClientRect();
          pc.classList.add("is-tilting");
          pc.style.setProperty("--px", (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
          pc.style.setProperty("--py", (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
        });
        pc.addEventListener("pointerleave", () => {
          pc.classList.remove("is-tilting");
          pc.style.setProperty("--px", "0");
          pc.style.setProperty("--py", "0");
        });
        pc.addEventListener("click", () => {
          transitionToView("modshops", { county: pc.dataset.pcCounty || "全部" });
        });
      });
    }

    function initHomeScrollReveals() {
      const titles = [...document.querySelectorAll("#view-home .band-display")];
      const links = [...document.querySelectorAll("#view-home .band-head .editorial-link")];
      titles.forEach(t => t.classList.add("unveil-title"));
      links.forEach(l => l.classList.add("unveil-link"));

      const swatches = [...document.querySelectorAll("#homeMarqueSwatches .marque-swatch")];
      swatches.forEach((el, i) => {
        el.classList.add("reveal-el");
        const step = window.innerWidth <= 760 ? (i % 2) * 70 : i * 70;
        el.style.setProperty("--rv-delay", step + "ms");
      });

      if ("IntersectionObserver" in window) {
        const ioTitle = new IntersectionObserver(entries => {
          entries.forEach(e => {
            if (e.isIntersecting) {
              e.target.querySelector(".unveil-title")?.classList.add("is-in");
              e.target.querySelector(".unveil-link")?.classList.add("is-in");
              ioTitle.unobserve(e.target);
            }
          });
        }, { threshold: 0.05 });
        document.querySelectorAll("#view-home .band-head").forEach(h => ioTitle.observe(h));

        const ioReveal = new IntersectionObserver(entries => {
          entries.forEach(e => {
            if (e.isIntersecting) {
              e.target.classList.add("is-revealed");
              ioReveal.unobserve(e.target);
            }
          });
        }, { threshold: 0.12, rootMargin: "0px 0px -20px 0px" });
        swatches.forEach(el => ioReveal.observe(el));
      } else {
        titles.forEach(t => t.classList.add("is-in"));
        links.forEach(l => l.classList.add("is-in"));
        swatches.forEach(el => el.classList.add("is-revealed"));
      }
    }

    function bindTopicWarmup() {
      if (typeof requestIdleCallback !== "function" || navigator.connection?.saveData) return;
      const selectors = "[data-switch-view], [data-atlas-jump], [data-home-jump]";
      let pending;
      const clear = target => {
        if (!pending || pending.target !== target) return;
        clearTimeout(pending.timer);
        if (pending.idle) cancelIdleCallback(pending.idle);
        pending = null;
      };
      const prepare = target => {
        const jump = target.dataset.homeJump;
        const view = target.dataset.switchView || target.dataset.atlasJump ||
          (jump === "real-brands" ? "prototypes" : jump === "game-brands" ? "brands" : "");
        if (view !== "prototypes" && view !== "brands") return;
        const grid = document.getElementById(view === "prototypes" ? "protoFullGrid" : "brandsAtlasGrid");
        if (!grid || grid.childElementCount) return;
        if (pending) clear(pending.target);
        const revision = navRevision;
        const job = pending = { target };
        job.timer = setTimeout(() => {
          let attempts = 0;
          const warmWhenIdle = deadline => {
            if (pending !== job) return;
            if (document.hidden || navRevision !== revision || grid.childElementCount || !target.getClientRects().length) {
              pending = null;
              return;
            }
            if (deadline.timeRemaining() < 4) {
              if (++attempts < 4) job.idle = requestIdleCallback(warmWhenIdle);
              else pending = null;
              return;
            }
            pending = null;
            // Atlas initializers are idempotent and don't change catalog
            // filters. Do not warm county views, whose state is mutable.
            if (view === "prototypes") ctx.atlas?.renderPrototypesPage();
            else ctx.atlas?.renderBrandsPage();
          };
          job.idle = requestIdleCallback(warmWhenIdle);
        }, 82);
      };
      document.addEventListener("pointerover", event => {
        if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
        const target = event.target.closest(selectors);
        if (target && !target.contains(event.relatedTarget)) prepare(target);
      });
      document.addEventListener("pointerout", event => {
        const target = event.target.closest(selectors);
        if (target && !target.contains(event.relatedTarget)) clear(target);
      });
      document.addEventListener("focusin", event => {
        const target = event.target.closest(selectors);
        if (target && target.matches(":focus-visible")) prepare(target);
      });
      document.addEventListener("focusout", event => {
        const target = event.target.closest(selectors);
        if (target) clear(target);
      });
    }

    function bindHomeEvents() {
      bindTopicWarmup();
      document.getElementById("homeLogoTop")?.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: ctx.reducedMotion.matches ? "auto" : "smooth" });
      });

      document.querySelectorAll("#view-home [data-scroll-to]").forEach(btn => {
        btn.addEventListener("click", () => {
          const sid = btn.dataset.scrollTo;
          const el = document.getElementById(sid);
          if (!el) return;
          const behavior = ctx.reducedMotion.matches ? "auto" : "smooth";
          if (sid === "heroStage") {
            window.scrollTo({ top: 0, behavior });
            return;
          }
          const head = el.querySelector(".band-head");
          const navBottom = document.getElementById("homeNav")?.getBoundingClientRect().bottom ?? 54;
          const targetTop = head
            ? Math.max(0, head.getBoundingClientRect().top + window.scrollY - navBottom - 22)
            : Math.max(0, el.getBoundingClientRect().top + window.scrollY - navBottom);
          window.scrollTo({ top: targetTop, behavior });
        });
      });

      document.querySelectorAll('#view-home [data-action="enter-lookup"]').forEach(btn => {
        btn.addEventListener("click", () => morphHomeToLookup());
      });

      const trigger = document.getElementById("heroEntryTrigger");
      trigger?.addEventListener("click", () => morphHomeToLookup());
      document.addEventListener("keydown", event => {
        if (event.code !== "KeyF" || event.defaultPrevented || event.repeat || event.isComposing ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            currentView !== "home") return;
        if (event.target.closest?.("input, textarea, select, [role='textbox']") || event.target.isContentEditable) return;
        const entryBottom = trigger?.getBoundingClientRect().bottom ?? 0;
        const navBottom = document.getElementById("homeNav")?.getBoundingClientRect().bottom ?? 0;
        if (entryBottom <= navBottom) return;
        event.preventDefault();
        trigger.click();
      });

      document.querySelectorAll("#view-home [data-home-jump]").forEach(btn => {
        btn.addEventListener("click", () => {
          const target = btn.dataset.homeJump;
          if (target === "real-brands") {
            transitionToView("prototypes");
          } else if (target === "game-brands") {
            transitionToView("brands");
          } else if (target === "modshops") {
            transitionToView("modshops", { county: "全部" });
          }
        });
      });

      document.querySelectorAll("[data-return-home]").forEach(btn => {
        btn.addEventListener("click", () => transitionToView("home"));
      });

      document.querySelectorAll("[data-switch-view]").forEach(btn => {
        btn.addEventListener("click", event => transitionToView(btn.dataset.switchView, { focusOnCommit: event.detail === 0 }));
      });

      document.getElementById("btnPersonalHome")?.addEventListener("click", () => {
        const panel = document.getElementById("personalDrawer");
        if (panel?.open) panel.close();
        document.getElementById("siteMenuTrigger")?.setAttribute("aria-expanded", "false");
        transitionToView("home");
      });

      document.querySelectorAll("[data-atlas-jump]").forEach(btn => {
        btn.addEventListener("click", () => {
          const panel = document.getElementById("personalDrawer");
          if (panel?.open) panel.close();
          document.getElementById("siteMenuTrigger")?.setAttribute("aria-expanded", "false");
          const target = btn.dataset.atlasJump;
          transitionToView(target, { county: target === "modshops" ? "全部" : undefined });
        });
      });

      window.addEventListener("popstate", () => {
        const rawSearch = location.search;
        const h = (location.hash || "").replace(/^#/, "");
        const next = VALID_VIEWS.has(h) ? h : rawSearch ? "lookup" : "home";
        const apply = (atlasHistoryFilters = false) => {
          if (ctx.overlays?.getOpenLayer?.()) ctx.overlays.closeOverlay();
          const panel = document.getElementById("personalDrawer");
          if (panel?.open) panel.close();
          document.getElementById("siteMenuTrigger")?.setAttribute("aria-expanded", "false");
          ctx.drawer?.clearRequest?.();
          if (ctx.drawer.isLightboxOpen()) ctx.drawer.closeLightbox();
          transitionToView(next, { pushHash: false, fromHistory: true, atlasHistoryFilters });
        };
        const historicalAtlasLookup = next === "lookup" && (currentView === "brands" || currentView === "prototypes");
        if (historicalAtlasLookup && ctx.withHistoricalAtlasLookup?.(rawSearch, apply)) return;
        apply();
      });
    }

    const warmedLookupPhotos = new Set();
    function canWarmPhotos() {
      const network = navigator.connection;
      return !network?.saveData && !/(^|-)2g$/.test(network?.effectiveType || "");
    }

    function warmLocalPhoto(src) {
      if (!src || warmedLookupPhotos.has(src) || new URL(src, document.baseURI).origin !== location.origin) return;
      warmedLookupPhotos.add(src);
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      image.src = src;
      image.decode().catch(() => warmedLookupPhotos.delete(src));
    }

    function warmPlainLookupEntry() {
      const mode = ctx.state.brandMode;
      // Only predict an untouched, default lookup. A filtered or sorted
      // destination uses its live catalog loader and makes no speculative requests.
      if (!ctx.catalog || !canWarmPhotos() || currentView !== "home" ||
          ctx.state.view !== "cards" || ctx.state.sortField !== "default" || ctx.state.favoritesOnly ||
          ctx.state.search.trim() || ctx.state.brandFilters[mode] || ctx.filters.advancedFilterCount()) return;
      const hero = viewEl.querySelector(".tile-cheetah img");
      const revision = navRevision;
      const idle = window.requestIdleCallback || (fn => setTimeout(fn, 350));
      if (!hero?.decode) return;
      GTA_APP.utils.decodeImage(hero).then(() => idle(() => {
        if (currentView !== "home" || navRevision !== revision || document.hidden) return;
        ctx.brands.warmBrandArt(mode);
        const group = ctx.brands.modes[mode].pinned.find(key => (ctx.brands.staticBrandCounts[mode].get(key) || 0) >= 3);
        const first = ctx.brands.brandMembers[mode].get(group);
        if (!first) return;
        const limit = innerWidth < 352 ? 2 : innerWidth <= 720 ? 4 : 8;
        for (const vehicle of [...first].sort((a,b) => a._defaultRank - b._defaultRank).slice(0, limit)) {
          warmLocalPhoto(ctx.catalog.getVehicleThumbnail(vehicle)?.src);
        }
      }), () => {});
    }

    function warmGarageOnIntent() {
      if (currentView !== "lookup" || !canWarmPhotos() || document.hidden) return;
      const limit = innerWidth <= 720 ? 4 : 8;
      const saved = ctx.garage.list();
      for (const car of saved.slice(0, limit)) {
        const src = ctx.garage.garagePhotos(car, saved.length === 1)[0]?.src ||
          ctx.catalog.getVehicleThumbnail(car)?.src;
        warmLocalPhoto(src);
      }
    }

    function ensureHomeReady() {
      if (homeReady) return;
      homeReady = true;
      initHeroMotion();
      initPeelStage();
      renderHomeMarques();
      renderHomePostcards();
      initHomeScrollReveals();
      warmPlainLookupEntry();
    }

    function init({ initialView = "home" } = {}) {
      const start = VALID_VIEWS.has(initialView) ? initialView : "home";
      prepareTopicMotion("brands");
      prepareTopicMotion("prototypes");
      applyViewDOM(start, { pushHash: false });
      renderTargetView(start);
      bindHomeEvents();
      document.getElementById('personalTrigger')?.addEventListener('pointerenter', warmGarageOnIntent, { passive: true });
      document.getElementById('personalTrigger')?.addEventListener('focus', warmGarageOnIntent);
      document.querySelectorAll('[data-open-garage]').forEach(link => {
        link.addEventListener('pointerdown', warmGarageOnIntent, { passive: true });
      });
    }

    return {
      init,
      transitionToView,
      transitionToLookup: (opts = {}) => transitionToView("lookup", opts),
      morphHomeToLookup,
      morphLookupToHome,
      isHomeActive: () => currentView === "home",
      isLookupActive: () => currentView === "lookup"
    };
  }

  GTA_APP.modules = GTA_APP.modules || {};
  GTA_APP.modules.createHomeModule = createHomeModule;
})();
