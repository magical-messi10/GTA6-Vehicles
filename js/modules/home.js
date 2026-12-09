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

  const COUNTY_POSTCARDS = [
    { img: "assets/site/home/pc_vice_city.webp", title: "VICE CITY · 罪恶戴尔郡", sub: "罪恶城改车王 / 欧式汽车坊 / 百轮炸街等 7 家工坊", county: "罪恶戴尔郡" },
    { img: "assets/site/home/pc_leonida_keys.webp", title: "LEONIDA KEYS · 马里亚纳郡", sub: "海岸汽车护理 / 卡普里经典", county: "马里亚纳郡" },
    { img: "assets/site/home/pc_grassrivers.webp", title: "GRASSRIVERS · 凯莉郡", sub: "荒原越野 / 泥改铺 / 惠斯勒车业", county: "凯莉郡" },
    { img: "assets/site/home/pc_port_gellhorn.webp", title: "PORT GELLHORN · 伦纳德郡", sub: "独眼威利汽车店（终极版专属）", county: "伦纳德郡" },
    { img: "assets/site/home/pc_ambrosia.webp", title: "AMBROSIA · 鲁莫科斯郡", sub: "莱德福德摩托车改装店", county: "鲁莫科斯郡" },
    { img: "assets/site/home/pc_mount_kalaga.webp", title: "MOUNT KALAGA · 全州索引", sub: "莱昂尼达全境 14 家专精改装工坊", county: "全部" }
  ];

  const VALID_VIEWS = new Set(["home", "lookup", "garage", "brands", "prototypes", "modshops"]);

  function createHomeModule(ctx) {
    const viewEl = document.getElementById("view-home");
    if (!viewEl) return null;

    let currentView = document.body.classList.contains("is-home-view") ? "home" : "lookup";
    let isMorphing = false;
    let returningHome = false;
    let queuedLookup = null;
    let homeReady = false;
    const themeColor = document.querySelector('meta[name="theme-color"]');

    function measureHeroLockup() {
      const svg = document.querySelector("#heroTitlePiece .hero-lockup");
      const upper = svg?.querySelector("[data-hero-monogram]");
      const lower = svg?.querySelector("[data-hero-index]");
      if (!upper || !lower) return null;
      return {
        svg,
        bounds: svg.getBoundingClientRect(),
        top: upper.getBoundingClientRect().top,
        index: lower.getBoundingClientRect()
      };
    }

    function focusAfterViewChange(view, opts = {}) {
      if (view === "lookup") {
        if (opts.openCarId) return;
        const target = document.getElementById("vaHeroSearch") || document.getElementById("resultToolbar");
        target?.focus?.({ preventScroll: true });
        return;
      }
      if (view === "home") {
        document.getElementById("homeLogoTop")?.focus?.({ preventScroll: true });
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
      if (themeColor) themeColor.content = !isPortal ? "#f1f0ee" : next === "prototypes" ? "#f4f1ec" : "#111222";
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
        ctx.ensureCatalogRendered?.();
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

    let activeCurtainStage = null;

    async function runCurtainTransition(targetView, onSwitch) {
      if (isMorphing) return;
      isMorphing = true;
      if (activeCurtainStage) {
        activeCurtainStage.remove();
        activeCurtainStage = null;
      }
      const stage = document.createElement("div");
      stage.className = "morph-stage";
      document.body.appendChild(stage);
      activeCurtainStage = stage;
      const curtain = document.createElement("div");
      curtain.className = "morph-curtain";
      curtain.style.background = "var(--night-elevated)";
      stage.appendChild(curtain);
      const dur = ctx.reducedMotion.matches ? 20 : 370;
      const easing = "cubic-bezier(0.19, 1, 0.22, 1)";
      await curtain.animate(
        [
          { clipPath: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)", opacity: 0.96 },
          { clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", opacity: 1 }
        ],
        { duration: Math.round(dur * 0.48), easing, fill: "forwards" }
      ).finished.catch(() => {});
      onSwitch();
      // Unlock interaction immediately after DOM swap so fast tab clicks during reveal are never dropped
      isMorphing = false;
      await curtain.animate(
        [
          { clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", opacity: 1 },
          { clipPath: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 12%)", opacity: 0 }
        ],
        { duration: Math.round(dur * 0.54), easing, fill: "forwards" }
      ).finished.catch(() => {});
      if (stage.isConnected) stage.remove();
      if (activeCurtainStage === stage) activeCurtainStage = null;
    }

    async function transitionToView(targetView, opts = {}) {
      const next = VALID_VIEWS.has(targetView) ? targetView : "home";
      if (isMorphing) return;
      if (next !== currentView && (next === "garage" || currentView === "garage")) {
        applyViewDOM(next, { pushHash: opts.pushHash !== false });
        renderTargetView(next, opts);
        if (next === "garage") document.getElementById("garageTitle").focus({ preventScroll: true });
        return;
      }
      if (next === "lookup" && currentView === "home" && !opts.curtain) {
        return morphHomeToLookup(opts);
      }
      if (next === "home" && currentView === "lookup" && !opts.curtain) {
        return morphLookupToHome();
      }
      if (currentView === next) {
        if (next === "modshops" && opts.county) ctx.atlas?.renderModshopsPage?.(opts.county);
        return;
      }
      const scroller = document.getElementById("appScroll");
      await runCurtainTransition(
        next,
        () => {
          applyViewDOM(next, { pushHash: opts.pushHash !== false });
          if (next === "lookup") {
            if (scroller) scroller.scrollTop = 0;
          } else {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            if (next === "home") resetHomeHeroState();
          }
          renderTargetView(next, opts);
          focusAfterViewChange(next, opts);
        }
      );
    }

    const handoffEase = "cubic-bezier(0.22, 1, 0.36, 1)";
    const handoffOptions = (duration, delay = 0) => ({ duration, delay, easing: handoffEase, fill: "both" });

    function createHandoffStage(background) {
      const stage = document.createElement("div");
      stage.className = "morph-stage";
      stage.setAttribute("aria-hidden", "true");
      stage.inert = true;
      const curtain = document.createElement("div");
      curtain.className = "morph-curtain";
      curtain.style.background = background;
      stage.appendChild(curtain);
      document.body.appendChild(stage);
      return { stage, curtain };
    }

    function flyTitle(stage, lockup, heading, titleRect, duration, direction = "normal") {
      const { bounds, top, index } = lockup;
      const lockupClone = document.createElement("div");
      lockupClone.className = "morph-lockup-clone";
      lockupClone.style.width = bounds.width + "px";
      lockupClone.appendChild(lockup.svg.cloneNode(true));

      const titleClone = heading.cloneNode(true);
      titleClone.classList.add("morph-title-clone");
      titleClone.style.width = titleRect.width + "px";
      stage.append(lockupClone, titleClone);

      const startScale = Math.min(1.35, bounds.width / titleRect.width);
      const startX = bounds.left + (bounds.width - titleRect.width * startScale) / 2;
      const startY = bounds.top + (bounds.height - titleRect.height * startScale) / 2;
      const options = { ...handoffOptions(duration), direction };
      return [
        lockupClone.animate([
          { transform: `translate3d(${bounds.left}px, ${bounds.top}px, 0)`, opacity: 1 },
          { opacity: 0, offset: 0.68 },
          { transform: `translate3d(${bounds.left}px, ${bounds.top - (index.top - top) * 0.24}px, 0) scale(0.94)`, opacity: 0 }
        ], options),
        titleClone.animate([
          { transform: `translate3d(${startX}px, ${startY}px, 0) scale(${startScale})`, opacity: 0 },
          { opacity: 0, offset: 0.20 },
          { opacity: 0.58, offset: 0.47 },
          { opacity: 1, offset: 0.72 },
          { transform: `translate3d(${titleRect.left}px, ${titleRect.top}px, 0)`, opacity: 1 }
        ], options)
      ];
    }

    async function morphHomeToLookup(opts = {}) {
      if (currentView !== "home") return;
      if (isMorphing) {
        if (returningHome) queuedLookup = opts;
        return;
      }
      const scroller = document.getElementById("appScroll");
      const enterLookup = () => {
        if (scroller) scroller.scrollTop = 0;
        applyViewDOM("lookup", { pushHash: true });
        renderTargetView("lookup", opts);
      };
      if (ctx.reducedMotion.matches || window.scrollY > window.innerHeight * 0.45) {
        await runCurtainTransition("lookup", () => {
          enterLookup();
          focusAfterViewChange("lookup", opts);
        });
        return;
      }

      const lockup = measureHeroLockup();
      const entry = document.getElementById("heroEntryTrigger");
      const heading = document.querySelector("#vaIntro h1");
      const kicker = document.querySelector("#vaIntro .kicker");
      const search = document.getElementById("vaHeroSearch");
      const main = document.getElementById("appMain");
      if (!lockup || !entry || !heading || !kicker || !search || !main) {
        enterLookup();
        focusAfterViewChange("lookup", opts);
        return;
      }

      isMorphing = true;
      const entryRect = entry.getBoundingClientRect();
      const { stage, curtain } = createHandoffStage("var(--night-elevated)");
      const prompt = entry.cloneNode(true);
      prompt.removeAttribute("id");
      prompt.classList.add("morph-entry-clone");
      prompt.style.left = entryRect.left + "px";
      prompt.style.top = entryRect.top + "px";
      stage.appendChild(prompt);

      enterLookup();
      const titleRect = heading.getBoundingClientRect();
      heading.classList.add("morph-hidden-target");
      const fly = flyTitle(stage, lockup, heading, titleRect, 375);
      const anims = [
        ...fly,
        curtain.animate([{ opacity: 1 }, { opacity: 0 }], handoffOptions(375)),
        prompt.animate([
          { opacity: 1, transform: "translateX(0)" },
          { opacity: 0, transform: "translateX(12px)" }
        ], handoffOptions(130)),
        kicker.animate([
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], handoffOptions(230, 120)),
        search.animate([
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], handoffOptions(220, 160)),
        main.animate([{ opacity: 0 }, { opacity: 1 }], handoffOptions(235, 180))
      ];

      await Promise.all(anims.map(animation => animation.finished.catch(() => {})));
      heading.classList.remove("morph-hidden-target");
      anims.forEach(animation => animation.cancel());
      stage.remove();
      isMorphing = false;
      if (currentView === "lookup") focusAfterViewChange("lookup", opts);
    }

    function finishHomeMorph() {
      isMorphing = false;
      returningHome = false;
      const retry = queuedLookup;
      queuedLookup = null;
      if (currentView !== "home") return;
      if (retry) morphHomeToLookup(retry);
      else focusAfterViewChange("home");
    }

    async function morphLookupToHome() {
      if (isMorphing || currentView !== "lookup") return;
      ctx.drawer?.clearRequest?.();
      const scroller = document.getElementById("appScroll");
      const enterHome = () => {
        applyViewDOM("home", { pushHash: true });
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        resetHomeHeroState();
      };
      if (ctx.reducedMotion.matches || scroller?.scrollTop > 180) {
        await runCurtainTransition("home", () => {
          enterHome();
          focusAfterViewChange("home");
        });
        return;
      }

      const heading = document.querySelector("#vaIntro h1");
      const entry = document.getElementById("heroEntryTrigger");
      const lookupItems = [...document.querySelectorAll("#vaIntro .kicker, #vaHeroSearch")];
      if (!heading || !entry) {
        enterHome();
        focusAfterViewChange("home");
        return;
      }

      isMorphing = true;
      returningHome = true;
      const exits = lookupItems.map((el, index) => el.animate([
        { opacity: getComputedStyle(el).opacity, transform: "translateY(0)" },
        { opacity: 0, transform: "translateY(10px)" }
      ], handoffOptions(90, index === 0 ? 10 : 0)));
      await Promise.all(exits.map(animation => animation.finished.catch(() => {})));
      if (currentView !== "lookup") {
        exits.forEach(animation => animation.cancel());
        finishHomeMorph();
        return;
      }

      const titleRect = heading.getBoundingClientRect();
      const { stage, curtain } = createHandoffStage(getComputedStyle(scroller || document.body).backgroundColor);
      enterHome();
      exits.forEach(animation => animation.cancel());
      const lockup = measureHeroLockup();
      if (!lockup) {
        stage.remove();
        finishHomeMorph();
        return;
      }

      lockup.svg.classList.add("morph-hidden-target");
      const anims = [
        ...flyTitle(stage, lockup, heading, titleRect, 310, "reverse"),
        curtain.animate([{ opacity: 1 }, { opacity: 0 }], handoffOptions(310)),
        entry.animate([
          { opacity: 0, transform: "translateX(12px)" },
          { opacity: 1, transform: "translateX(0)" }
        ], handoffOptions(130, 150))
      ];
      await Promise.all(anims.map(animation => animation.finished.catch(() => {})));
      lockup.svg.classList.remove("morph-hidden-target");
      anims.forEach(animation => animation.cancel());
      stage.remove();
      finishHomeMorph();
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

    function bindHomeEvents() {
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
            currentView !== "home" || isMorphing) return;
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
        btn.addEventListener("click", () => transitionToView(btn.dataset.switchView));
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
        if (ctx.overlays?.getOpenLayer?.()) ctx.overlays.closeOverlay();
        const panel = document.getElementById("personalDrawer");
        if (panel?.open) panel.close();
        document.getElementById("siteMenuTrigger")?.setAttribute("aria-expanded", "false");
        ctx.drawer?.clearRequest?.();
        if (ctx.drawer.isLightboxOpen()) ctx.drawer.closeLightbox();
        const h = (location.hash || "").replace(/^#/, "");
        const next = VALID_VIEWS.has(h) ? h : location.search ? "lookup" : "home";
        applyViewDOM(next, { pushHash: false });
        renderTargetView(next);
        if (next === "garage") document.getElementById("garageTitle").focus({ preventScroll: true });
      });
    }

    function ensureHomeReady() {
      if (homeReady) return;
      homeReady = true;
      initHeroMotion();
      initPeelStage();
      renderHomeMarques();
      renderHomePostcards();
      initHomeScrollReveals();
    }

    function init({ initialView = "home" } = {}) {
      const start = VALID_VIEWS.has(initialView) ? initialView : "home";
      applyViewDOM(start, { pushHash: false });
      renderTargetView(start);
      bindHomeEvents();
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
