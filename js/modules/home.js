"use strict";

(function () {
  const GTA_APP = (window.GTA_APP = window.GTA_APP || {});

  const VICE_MARQUES = [
    { key: "grotti", en: "Grotti", zh: "古罗帝", real: "Ferrari", color: "#4c5fca", logo: "assets/logos/game/grotti.webp?v=20261127h" },
    { key: "vapid", en: "Vapid", zh: "威皮", real: "Ford", color: "#813dbb", logo: "assets/logos/game/vapid.webp?v=20261127h" },
    { key: "declasse", en: "Declasse", zh: "绝致", real: "Chevrolet", color: "#cc46a0", logo: "assets/logos/game/declasse.webp?v=20261127h" },
    { key: "bravado", en: "Bravado", zh: "冒险家", real: "Dodge", color: "#f76685", logo: "assets/logos/game/bravado.webp?v=20261127h" },
    { key: "pfister", en: "Pfister", zh: "菲斯特", real: "Porsche", color: "#ff885f", warm: true, logo: "assets/logos/game/pfister.webp?v=20261127h" },
    { key: "ubermacht", en: "Übermacht", zh: "绝品", real: "BMW", color: "#ffa948", warm: true, logo: "assets/logos/game/ubermacht.webp?v=20261127h" }
  ];

  const COUNTY_POSTCARDS = [
    { img: "assets/site/home/pc_vice_city.webp", title: "VICE CITY · 罪恶戴尔郡", sub: "罪恶城改车王 / 欧式汽车坊 / 百轮炸街等 7 家工坊", county: "罪恶戴尔郡" },
    { img: "assets/site/home/pc_leonida_keys.webp", title: "LEONIDA KEYS · 马里亚纳郡", sub: "海岸汽车护理 / 卡普里经典", county: "马里亚纳郡" },
    { img: "assets/site/home/pc_grassrivers.webp", title: "GRASSRIVERS · 凯莉郡", sub: "荒原越野 / 泥改铺 / 惠斯勒车业", county: "凯莉郡" },
    { img: "assets/site/home/pc_port_gellhorn.webp", title: "PORT GELLHORN · 伦纳德郡", sub: "独眼威利汽车店（终极版专属）", county: "伦纳德郡" },
    { img: "assets/site/home/pc_ambrosia.webp", title: "AMBROSIA · 鲁莫科斯郡", sub: "莱德福德摩托车改装店", county: "鲁莫科斯郡" },
    { img: "assets/site/home/pc_mount_kalaga.webp", title: "MOUNT KALAGA · 全州索引", sub: "莱昂尼达全境 14 家专精改装工坊", county: "全部" }
  ];

  const VALID_VIEWS = new Set(["home", "lookup", "brands", "prototypes", "modshops"]);

  function createHomeModule(ctx) {
    const viewEl = document.getElementById("view-home");
    if (!viewEl) return null;

    let currentView = document.body.classList.contains("is-home-view") ? "home" : "lookup";
    let isMorphing = false;

    function syncThemeMeta(view) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) return;
      meta.setAttribute("content", view === "home" || view === "brands" || view === "modshops" ? "#0c0d1b" : "#3b3943");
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
      currentView = next;
      const isHome = next === "home";
      const isPortal = next !== "lookup";
      document.body.classList.toggle("is-home-view", isHome);
      document.body.classList.toggle("is-portal-view", isPortal);
      viewEl.hidden = !isHome;
      ["brands", "prototypes", "modshops"].forEach(name => {
        const sub = document.getElementById("view-" + name);
        if (!sub) return;
        const active = next === name;
        sub.hidden = !active;
        sub.classList.toggle("is-active", active);
      });
      syncThemeMeta(next);
      if (pushHash) {
        try {
          const nextHash = "#" + next;
          const nextSearch = next === "home" ? "" : location.search;
          if (location.hash !== nextHash || location.search !== nextSearch) {
            history.pushState({ view: next }, "", location.pathname + nextSearch + nextHash);
          }
        } catch {}
      }
      if (!isPortal) {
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

    async function runCurtainTransition(targetView, onSwitch, gradient) {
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
      curtain.style.background = gradient;
      stage.appendChild(curtain);
      const dur = ctx.reducedMotion.matches ? 20 : 340;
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
        },
        "linear-gradient(125deg, #111222 0%, #2a0a42 60%, #b45b94 100%)"
      );
    }

    async function morphHomeToLookup(opts = {}) {
      if (isMorphing || currentView !== "home") return;
      const scroller = document.getElementById("appScroll");
      if (ctx.reducedMotion.matches || window.scrollY > window.innerHeight * 0.45) {
        await runCurtainTransition(
          "lookup",
          () => {
            applyViewDOM("lookup", { pushHash: true });
            applyLookupTargetOptions(opts);
            if (scroller) scroller.scrollTop = 0;
          },
          "linear-gradient(125deg, #111222 0%, #2a0a42 60%, #b45b94 100%)"
        );
        return;
      }

      isMorphing = true;
      const srcWordmark = document.querySelector("#heroTitlePiece .hero-wordmark");
      const srcVi = document.querySelector("#heroTitlePiece .hero-vi-numeral");
      const srcBtnWrap = document.getElementById("heroEntryTrigger");
      if (!srcWordmark || !srcBtnWrap) {
        applyViewDOM("lookup", { pushHash: true });
        applyLookupTargetOptions(opts);
        isMorphing = false;
        return;
      }

      const F = {
        wordmark: srcWordmark.getBoundingClientRect(),
        wordmarkFont: parseFloat(getComputedStyle(srcWordmark).fontSize) || 56,
        vi: srcVi ? srcVi.getBoundingClientRect() : null,
        viFont: srcVi ? (parseFloat(getComputedStyle(srcVi).fontSize) || 96) : 96,
        btn: srcBtnWrap.getBoundingClientRect()
      };

      const stage = document.createElement("div");
      stage.className = "morph-stage";
      document.body.appendChild(stage);
      const bgFade = document.createElement("div");
      bgFade.className = "morph-curtain";
      bgFade.style.background = "#111222";
      stage.appendChild(bgFade);

      const dstStage = document.getElementById("workspaceStage");
      if (dstStage) dstStage.style.opacity = "0";
      applyViewDOM("lookup", { pushHash: true });
      applyLookupTargetOptions(opts);
      if (scroller) scroller.scrollTop = 0;

      const dstTitleH1 = document.querySelector("#vaIntro h1");
      const dstKicker = document.querySelector("#vaIntro .kicker");
      const dstSearch = document.getElementById("vaHeroSearch");
      const dstMain = document.getElementById("appMain");

      if (!dstTitleH1 || !dstSearch) {
        if (dstStage) dstStage.style.opacity = "";
        stage.remove();
        isMorphing = false;
        return;
      }

      const L = {
        titleH1: dstTitleH1.getBoundingClientRect(),
        titleFont: parseFloat(getComputedStyle(dstTitleH1).fontSize) || 48,
        search: dstSearch.getBoundingClientRect()
      };

      const hiddenTargets = [dstTitleH1, dstSearch];
      hiddenTargets.forEach(el => el.classList.add("morph-hidden-target"));
      if (dstKicker) dstKicker.style.opacity = "0";
      if (dstMain) dstMain.style.opacity = "0";
      if (dstStage) dstStage.style.opacity = "";

      const dur = 390;
      const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
      const easeOut = "cubic-bezier(0.16, 1, 0.3, 1)";
      const anims = [];

      anims.push(bgFade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(dur * 0.48), easing: easeOut, fill: "forwards" }));

      if (F.vi && F.vi.width > 0) {
        const viClone = document.createElement("div");
        viClone.className = "morph-vi-clone";
        viClone.textContent = "VI";
        viClone.style.fontSize = F.viFont + "px";
        stage.appendChild(viClone);
        anims.push(
          viClone.animate(
            [
              { transform: `translate3d(${F.vi.left}px, ${F.vi.top}px, 0) scale(1)`, opacity: 0.96 },
              { transform: `translate3d(${F.vi.left}px, ${F.vi.top - 22}px, 0) scale(0.84)`, opacity: 0 }
            ],
            { duration: Math.round(dur * 0.56), easing: easeOut, fill: "forwards" }
          )
        );
      }

      const titleClone = document.createElement("div");
      titleClone.className = "morph-title-clone";
      titleClone.textContent = "VEHICLE INDEX.";
      titleClone.style.fontSize = F.wordmarkFont + "px";
      titleClone.style.letterSpacing = "0.04em";
      stage.appendChild(titleClone);
      const titleScale = L.titleFont / Math.max(1, F.wordmarkFont);
      anims.push(
        titleClone.animate(
          [
            { transform: `translate3d(${F.wordmark.left}px, ${F.wordmark.top}px, 0) scale(1)`, color: "#ffffff" },
            { color: "#191923", offset: 0.45 },
            { transform: `translate3d(${L.titleH1.left}px, ${L.titleH1.top}px, 0) scale(${titleScale.toFixed(4)})`, color: "#191923" }
          ],
          { duration: Math.round(dur * 0.72), easing, fill: "forwards" }
        )
      );

      const sx = F.btn.width / Math.max(1, L.search.width);
      const sy = F.btn.height / Math.max(1, L.search.height);
      const searchGroup = document.createElement("div");
      searchGroup.style.cssText = `position:fixed;left:0;top:0;width:${L.search.width}px;height:${L.search.height}px;transform-origin:top left;z-index:26;pointer-events:none;will-change:transform;`;
      searchGroup.innerHTML = `<div style="position:absolute;inset:0;transform:translate(4px,4px);background:var(--rose);"></div><div style="position:absolute;inset:0;background:#ffffff;box-shadow:inset 0 0 0 1.5px #191923;"></div>`;
      stage.appendChild(searchGroup);
      const btnDelay = 35;
      anims.push(
        searchGroup.animate(
          [
            { transform: `translate3d(${F.btn.left}px, ${F.btn.top}px, 0) skew(-11deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` },
            { transform: `translate3d(${L.search.left}px, ${L.search.top}px, 0) skew(0deg) scale(1, 1)` }
          ],
          { duration: Math.round(dur * 0.78), delay: btnDelay, easing, fill: "both" }
        )
      );

      const searchLabel = document.createElement("div");
      searchLabel.className = "morph-search-label";
      searchLabel.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg><span>搜索车辆、品牌或现实原型</span>`;
      stage.appendChild(searchLabel);
      anims.push(
        searchLabel.animate(
          [
            { transform: `translate3d(${F.btn.left + 18}px, ${F.btn.top + (F.btn.height - 20) / 2}px, 0)`, opacity: 0.9 },
            { transform: `translate3d(${L.search.left + 16}px, ${L.search.top + (L.search.height - 20) / 2}px, 0)`, opacity: 1 }
          ],
          { duration: Math.round(dur * 0.78), delay: btnDelay, easing, fill: "both" }
        )
      );

      const revealDelay = Math.round(dur * 0.54);
      const revealDur = Math.round(dur * 0.46);
      if (dstKicker) {
        anims.push(
          dstKicker.animate(
            [{ opacity: 0, transform: "translate3d(0, 8px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" }],
            { duration: revealDur, delay: revealDelay, easing: easeOut, fill: "forwards" }
          )
        );
      }
      if (dstMain) {
        anims.push(
          dstMain.animate(
            [{ opacity: 0, transform: "translate3d(0, 10px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" }],
            { duration: revealDur, delay: revealDelay, easing: easeOut, fill: "forwards" }
          )
        );
      }

      await Promise.all(anims.map(a => a.finished.catch(() => {})));
      hiddenTargets.forEach(el => el.classList.remove("morph-hidden-target"));
      [dstKicker, dstMain].filter(Boolean).forEach(el => {
        el.getAnimations().forEach(a => a.cancel());
        el.style.opacity = "";
      });
      stage.remove();
      isMorphing = false;
      focusAfterViewChange("lookup", opts);
    }

    async function morphLookupToHome() {
      if (isMorphing || currentView !== "lookup") return;
      ctx.drawer?.clearRequest?.();
      const scroller = document.getElementById("appScroll");
      const scrollTop = scroller ? scroller.scrollTop : 0;

      if (ctx.reducedMotion.matches || scrollTop > 180) {
        await runCurtainTransition(
          "home",
          () => {
            applyViewDOM("home", { pushHash: true });
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            resetHomeHeroState();
          },
          "linear-gradient(125deg, #111222 0%, #2a0a42 60%, #b45b94 100%)"
        );
        return;
      }

      const srcTitleH1 = document.querySelector("#vaIntro h1");
      const srcSearch = document.getElementById("vaHeroSearch");
      if (!srcTitleH1 || !srcSearch) {
        applyViewDOM("home", { pushHash: true });
        return;
      }

      isMorphing = true;
      const fTitle = srcTitleH1.getBoundingClientRect();
      const fTitleFont = parseFloat(getComputedStyle(srcTitleH1).fontSize) || 48;
      const fSearch = srcSearch.getBoundingClientRect();

      const stage = document.createElement("div");
      stage.className = "morph-stage";
      document.body.appendChild(stage);
      const bgFade = document.createElement("div");
      bgFade.className = "morph-curtain";
      bgFade.style.top = "54px";
      bgFade.style.background = "#faf7f1";
      stage.appendChild(bgFade);

      applyViewDOM("home", { pushHash: true });
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      resetHomeHeroState();

      const dstWordmark = document.querySelector("#heroTitlePiece .hero-wordmark");
      const dstVi = document.querySelector("#heroTitlePiece .hero-vi-numeral");
      const dstBtnWrap = document.getElementById("heroEntryTrigger");
      const dstShards = [...document.querySelectorAll("#heroCollage .geo-shard")];
      if (!dstWordmark || !dstBtnWrap) {
        stage.remove();
        isMorphing = false;
        return;
      }

      const hiddenTargets = [dstWordmark, dstBtnWrap];
      hiddenTargets.forEach(el => el.classList.add("morph-hidden-target"));
      dstShards.forEach(el => { el.style.opacity = "0"; });
      if (dstVi) dstVi.style.opacity = "0";

      const lrWordmark = dstWordmark.getBoundingClientRect();
      const lrWordmarkFont = parseFloat(getComputedStyle(dstWordmark).fontSize) || 56;
      const lrBtn = dstBtnWrap.getBoundingClientRect();

      const dur = 380;
      const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
      const easeOut = "cubic-bezier(0.16, 1, 0.3, 1)";
      const anims = [];

      anims.push(bgFade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(dur * 0.48), easing: easeOut, fill: "forwards" }));

      const titleClone = document.createElement("div");
      titleClone.className = "morph-title-clone";
      titleClone.textContent = "VEHICLE INDEX";
      titleClone.style.fontSize = fTitleFont + "px";
      titleClone.style.letterSpacing = "0.04em";
      stage.appendChild(titleClone);
      const revScale = lrWordmarkFont / Math.max(1, fTitleFont);
      anims.push(
        titleClone.animate(
          [
            { transform: `translate3d(${fTitle.left}px, ${fTitle.top}px, 0) scale(1)`, color: "#191923" },
            { color: "#ffffff", offset: 0.45 },
            { transform: `translate3d(${lrWordmark.left}px, ${lrWordmark.top}px, 0) scale(${revScale.toFixed(4)})`, color: "#ffffff" }
          ],
          { duration: Math.round(dur * 0.8), easing, fill: "forwards" }
        )
      );

      const sx = lrBtn.width / Math.max(1, fSearch.width);
      const sy = lrBtn.height / Math.max(1, fSearch.height);
      const searchGroup = document.createElement("div");
      searchGroup.style.cssText = `position:fixed;left:0;top:0;width:${fSearch.width}px;height:${fSearch.height}px;transform-origin:top left;z-index:26;pointer-events:none;will-change:transform;`;
      searchGroup.innerHTML = `<div style="position:absolute;inset:0;transform:translate(4px,4px);background:var(--rose);"></div><div style="position:absolute;inset:0;background:#ffffff;box-shadow:inset 0 0 0 1.5px #191923;"></div>`;
      stage.appendChild(searchGroup);
      anims.push(
        searchGroup.animate(
          [
            { transform: `translate3d(${fSearch.left}px, ${fSearch.top}px, 0) skew(0deg) scale(1, 1)` },
            { transform: `translate3d(${lrBtn.left}px, ${lrBtn.top}px, 0) skew(-11deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` }
          ],
          { duration: Math.round(dur * 0.8), easing, fill: "forwards" }
        )
      );

      const revealDelay = Math.round(dur * 0.5);
      const revealDur = Math.round(dur * 0.5);
      [...dstShards, ...(dstVi ? [dstVi] : [])].forEach(el => {
        anims.push(
          el.animate(
            [{ opacity: 0, transform: "scale(0.98)" }, { opacity: 1, transform: "scale(1)" }],
            { duration: revealDur, delay: revealDelay, easing: easeOut, fill: "forwards" }
          )
        );
      });

      await Promise.all(anims.map(a => a.finished.catch(() => {})));
      hiddenTargets.forEach(el => el.classList.remove("morph-hidden-target"));
      [...dstShards, ...(dstVi ? [dstVi] : [])].forEach(el => {
        el.getAnimations().forEach(a => a.cancel());
        el.style.opacity = "";
      });
      stage.remove();
      isMorphing = false;
      focusAfterViewChange("home");
    }

    function resetHomeHeroState() {
      const heroStage = document.getElementById("heroStage");
      const homeNav = document.getElementById("homeNav");
      if (heroStage) {
        heroStage.style.setProperty("--e", "0");
        heroStage.classList.remove("is-scrolled");
      }
      if (homeNav) homeNav.classList.remove("is-past-hero");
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
        stage.style.setProperty("--gx", cx.toFixed(3));
        stage.style.setProperty("--gy", cy.toFixed(3));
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
      let sRaf = 0;
      window.addEventListener("scroll", () => {
        if (currentView !== "home" || sRaf) return;
        sRaf = requestAnimationFrame(() => {
          sRaf = 0;
          const y = window.scrollY;
          const vh = window.innerHeight || 800;
          const eVal = Math.max(0, Math.min(1, y / (vh * 0.85)));
          stage.style.setProperty("--e", eVal.toFixed(4));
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

          const homeNav = document.getElementById("homeNav");
          const entryBtn = document.getElementById("heroEntryTrigger");
          const entryBot = entryBtn ? entryBtn.getBoundingClientRect().bottom : (vh * 0.52 - y);
          const pastHero = entryBtn ? entryBot < 64 : y > vh * 0.52;
          if (homeNav) homeNav.classList.toggle("is-past-hero", pastHero);

          const secIds = ["heroStage", "section-prototypes", "section-marques", "section-modshops"];
          let curSec = "heroStage";
          const heroStillProminent = entryBtn && entryBot > Math.min(130, vh * 0.18);
          if (!heroStillProminent) {
            const atBottom = y + vh >= document.documentElement.scrollHeight - 36;
            if (atBottom) {
              curSec = "section-modshops";
            } else {
              const focusY = Math.min(vh * 0.36, 280);
              for (const sid of secIds) {
                const el = document.getElementById(sid);
                if (el && el.getBoundingClientRect().top <= focusY) curSec = sid;
              }
            }
          }
          document.querySelectorAll("#homeNavLinks .home-nav-link").forEach(a => {
            const on = a.dataset.navSec === curSec;
            a.classList.toggle("is-active", on);
            if (on) a.setAttribute("aria-current", "page");
            else a.removeAttribute("aria-current");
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
        const warmCls = m.warm ? " is-warm" : "";
        return `<div class="marque-swatch">
          <button type="button" class="marque-chip${warmCls}" style="--chip-color:${m.color}" data-jump-brand="${m.key}" aria-label="在速查中筛选 ${m.zh}（${m.en}）">
            <span class="marque-chip-wordmark${longCls}">${m.en.toUpperCase()}</span>
            <span class="marque-chip-crest"><img class="marque-emblem-hero" src="${m.logo}" alt="${m.zh}" loading="lazy" decoding="async"></span>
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
          const targetTop = head
            ? Math.max(0, head.getBoundingClientRect().top + window.scrollY - 76)
            : Math.max(0, el.getBoundingClientRect().top + window.scrollY - 54);
          window.scrollTo({ top: targetTop, behavior });
        });
      });

      document.querySelectorAll('#view-home [data-action="enter-lookup"]').forEach(btn => {
        btn.addEventListener("click", () => morphHomeToLookup());
      });

      const trigger = document.getElementById("heroEntryTrigger");
      trigger?.addEventListener("click", () => morphHomeToLookup());
      trigger?.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          morphHomeToLookup();
        }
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
        document.getElementById("personalTrigger")?.setAttribute("aria-expanded", "false");
        morphLookupToHome();
      });

      document.querySelectorAll("[data-atlas-jump]").forEach(btn => {
        btn.addEventListener("click", () => {
          const panel = document.getElementById("personalDrawer");
          if (panel?.open) panel.close();
          document.getElementById("personalTrigger")?.setAttribute("aria-expanded", "false");
          const target = btn.dataset.atlasJump;
          transitionToView(target, { county: target === "modshops" ? "全部" : undefined });
        });
      });

      window.addEventListener("popstate", () => {
        if (ctx.overlays?.getOpenLayer?.()) ctx.overlays.closeOverlay();
        const panel = document.getElementById("personalDrawer");
        if (panel?.open) panel.close();
        document.getElementById("personalTrigger")?.setAttribute("aria-expanded", "false");
        ctx.drawer?.clearRequest?.();
        const h = (location.hash || "").replace(/^#/, "");
        const next = VALID_VIEWS.has(h) ? h : location.search ? "lookup" : "home";
        applyViewDOM(next, { pushHash: false });
        renderTargetView(next);
      });
    }

    function init({ initialView = "home" } = {}) {
      const start = VALID_VIEWS.has(initialView) ? initialView : "home";
      applyViewDOM(start, { pushHash: false });
      renderTargetView(start);
      initHeroMotion();
      initPeelStage();
      renderHomeMarques();
      renderHomePostcards();
      initHomeScrollReveals();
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
