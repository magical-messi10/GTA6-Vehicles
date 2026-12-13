/* GTA 6 Vehicle Index · E04 Card Boundary Motion (Scheme D: Anchored Reveal, 400ms)
   Finalized production controller combining continuous boundary height motion,
   visible-area-driven reveal (2.4px value / 4.0px performance micro-shift),
   width-driven bar growth preserving 2px end-caps, and reading-anchor arbitration. */
(() => {
  "use strict";

  const DURATION_MS = 400;

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function easeRevealBoundary(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.pow(1 - t, 3.85);
  }

  function easeAnchoredDamped(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const k = 7.2;
    const raw = 1 - (1 + k * t) * Math.exp(-k * t);
    const norm = 1 - (1 + k) * Math.exp(-k);
    return clamp(raw / norm, 0, 1);
  }

  function easeAnchoredReveal(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return lerp(easeAnchoredDamped(t), easeRevealBoundary(t), 0.35);
  }

  class ScrollControlArbitrator {
    constructor(scroller) {
      this.scroller = scroller;
      this.userOwnsScroll = false;
      this.isTouching = false;
      this.expectedProgrammaticTop = null;
      this.lastProgrammaticTs = 0;
      this.releaseTimer = 0;
      this.bind();
    }

    resetForNewIntent() {
      if (!this.isTouching) {
        this.userOwnsScroll = false;
        clearTimeout(this.releaseTimer);
      }
    }

    claimByUser(holdMs = 280) {
      this.userOwnsScroll = true;
      clearTimeout(this.releaseTimer);
      if (!this.isTouching) {
        this.releaseTimer = setTimeout(() => {
          if (!this.isTouching) this.userOwnsScroll = false;
        }, holdMs);
      }
    }

    bind() {
      const s = this.scroller;
      if (!s || s.__e04ArbBound) return;
      s.__e04ArbBound = true;
      const opts = { passive: true };
      s.addEventListener("wheel", () => this.claimByUser(320), opts);
      s.addEventListener("touchstart", () => { this.isTouching = true; this.claimByUser(400); }, opts);
      s.addEventListener("touchmove", () => { this.isTouching = true; this.claimByUser(400); }, opts);
      s.addEventListener("touchend", () => { this.isTouching = false; this.claimByUser(340); }, opts);
      s.addEventListener("touchcancel", () => { this.isTouching = false; this.claimByUser(240); }, opts);
      s.addEventListener("pointerdown", e => {
        if (!e.target.closest("button, a, input, select")) this.claimByUser(300);
      }, opts);
      s.addEventListener("scroll", () => {
        const isOwnWrite =
          this.expectedProgrammaticTop !== null &&
          Math.abs(s.scrollTop - this.expectedProgrammaticTop) < 1.5 &&
          (performance.now() - this.lastProgrammaticTs) < 80;
        if (isOwnWrite) return;
        this.expectedProgrammaticTop = null;
        this.claimByUser(260);
      }, opts);
      if (s === document.getElementById("appScroll")) {
        window.addEventListener("keydown", e => {
          if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Space", "Home", "End"].includes(e.code)) {
            if (!e.target.closest("input, textarea")) this.claimByUser(280);
          }
        }, opts);
      }
    }

    canCompensate() {
      return !this.userOwnsScroll && !this.isTouching;
    }

    applyCompensation(deltaPx) {
      if (!this.scroller || !this.canCompensate() || Math.abs(deltaPx) <= 0.25) return 0;
      const maxScroll = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
      const before = this.scroller.scrollTop;
      const next = clamp(before + deltaPx, 0, maxScroll);
      if (Math.abs(next - before) < 0.1) return 0;
      this.expectedProgrammaticTop = next;
      this.lastProgrammaticTs = performance.now();
      this.scroller.scrollTop = next;
      return next - before;
    }
  }

  function getAnchorElement(scroller) {
    if (!scroller) return null;
    const vp = scroller.getBoundingClientRect();
    const topbar = document.getElementById("appTopbar");
    const safeTop = scroller === document.getElementById("appScroll") && topbar
      ? Math.max(vp.top, topbar.getBoundingClientRect().bottom + 4)
      : vp.top + 4;
    const vpBottom = vp.bottom;
    const readingCenterY = safeTop + (vpBottom - safeTop) * 0.38;

    // Card height changes do not require measuring every offscreen card.
    const cards = [];
    const grids = scroller.querySelectorAll("#contentRoot .cards-grid");
    for (const grid of window.GTA_MOTION.gridsInViewport(grids, safeTop - 180, vpBottom + 180)) {
      cards.push(...grid.children);
    }
    let best = null;
    let bestScore = Infinity;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      if (r.bottom <= safeTop + 12 || r.top >= vpBottom - 12) continue;
      const visibleH = Math.min(r.bottom, vpBottom) - Math.max(r.top, safeTop);
      if (visibleH < Math.min(60, r.height * 0.4)) continue;
      const mid = (r.top + r.bottom) * 0.5;
      const score = Math.abs(mid - readingCenterY);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  class MotionSession {
    constructor(scroller) {
      this.scroller = scroller;
      this.arbitrator = new ScrollControlArbitrator(scroller);
      this.rafId = 0;
      this.active = null;
      this.rowStateMap = new WeakMap();
      this.barStateMap = new WeakMap();
    }

    restoreBarWidth(barEl) {
      barEl.classList.remove("e04-bar-managed");
      if (barEl.dataset.e04TargetPct != null) {
        barEl.style.width = barEl.dataset.e04TargetPct + "%";
      }
    }

    cleanupItems(items, finalizeVisibility = true, excludeSet = null) {
      for (const it of items) {
        const c = it.container;
        c.style.height = "";
        c.classList.remove("e04-clip", "is-resizing");
        if (finalizeVisibility && (!excludeSet || !excludeSet.has(c))) {
          c.hidden = !it.open;
          c.inert = !it.open;
        }
        for (const row of it.rows) {
          row.el.style.opacity = "";
          row.el.style.transform = "";
        }
        for (const bar of it.bars) {
          this.restoreBarWidth(bar.el);
          bar.el.style.removeProperty("--e04-progress");
        }
      }
    }

    clearStateMaps() {
      this.rowStateMap = new WeakMap();
      this.barStateMap = new WeakMap();
    }

    cancel() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      if (this.active) {
        this.cleanupItems(this.active.items, true);
        this.active = null;
      }
      this.clearStateMaps();
    }

    prepare(changes) {
      this.arbitrator.resetForNewIntent();
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const prevSession = this.active;
      const prevHeights = new Map();
      const preCleanupRowOpacity = new Map();

      if (prevSession) {
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        }
        for (const it of prevSession.items) {
          prevHeights.set(it.container, it.currentH);
          for (const row of it.rows) {
            const parsedOp = parseFloat(getComputedStyle(row.el).opacity);
            preCleanupRowOpacity.set(row.el, Number.isFinite(parsedOp) ? clamp(parsedOp, 0, 1) : 1);
          }
        }
      } else {
        this.clearStateMaps();
      }

      const anchorEl = this.scroller && this.scroller.scrollTop > 4 ? getAnchorElement(this.scroller) : null;
      const anchorStartTop = anchorEl ? anchorEl.getBoundingClientRect().top : 0;

      const captured = changes.map(({ container }) => {
        const prevChild = [...container.children].find(x => !x.hidden);
        const h = prevHeights.has(container)
          ? prevHeights.get(container)
          : (container.hidden ? 0 : container.getBoundingClientRect().height);
        return { container, fromH: h, prevChild };
      });

      if (prevSession) {
        const nextSet = new Set(changes.map(c => c.container));
        this.cleanupItems(prevSession.items, true, nextSet);
      }

      for (const { container, update, open } of changes) {
        // Cancel the tracked fallback without flushing styles between panel updates.
        window.GTA_MOTION.cancelElementMotion(container);
        container.classList.remove("is-resizing", "e04-clip");
        container.style.height = "";
        container.hidden = false;
        container.inert = !open;
        update();
      }

      if (reduced) {
        for (const { container, open } of changes) {
          container.hidden = !open;
          container.inert = !open;
        }
        this.active = null;
        return null;
      }

      const items = changes.map(({ container, open }, idx) => {
        const cap = captured[idx];
        const child = [...container.children].find(x => !x.hidden);
        const cRect = container.getBoundingClientRect();
        const targetH = open ? cRect.height : 0;
        const isPerf = !!(child && child.classList.contains("card-performance"));
        const changedPanel = child !== cap.prevChild;

        const rawRows = child
          ? (isPerf ? [...child.querySelectorAll(".meter-row, .ratings")] : [...child.children])
          : [];

        const samePanelLive = !!prevSession && !changedPanel && cap.fromH > 1.5;
        const rows = rawRows.map((el, rIdx) => {
          const rr = el.getBoundingClientRect();
          const needsOpacityRead = !open || (cap.fromH > 1.5 && !changedPanel);
          const rawOp = needsOpacityRead ? (preCleanupRowOpacity.get(el) ?? parseFloat(getComputedStyle(el).opacity)) : 1;
          const computedOpacity = Number.isFinite(rawOp) ? clamp(rawOp, 0, 1) : 1;
          const prevSt = samePanelLive ? this.rowStateMap.get(el) : null;
          const validInherited = !!(prevSt && Math.abs(prevSt.opacity - computedOpacity) < 0.35);
          const startOpacity = validInherited
            ? prevSt.opacity
            : (open ? (cap.fromH > 1.5 && !changedPanel ? computedOpacity : 0) : computedOpacity);
          const startShiftY = validInherited ? prevSt.shiftY : (open ? (isPerf ? 4.0 : 2.4) : 0);
          return {
            el,
            index: rIdx,
            top: Math.max(0, rr.top - cRect.top),
            height: Math.max(14, rr.height),
            startOpacity,
            startShiftY,
            hasInherited: validInherited
          };
        });

        const bars = child && isPerf
          ? [...child.querySelectorAll(".meter-track > i")].map((el, bIdx) => {
              if (el.dataset.e04TargetPct == null) {
                const parsed = parseFloat(el.style.width);
                el.dataset.e04TargetPct = Number.isFinite(parsed) ? String(parsed) : "0";
              }
              const targetPct = parseFloat(el.dataset.e04TargetPct) || 0;
              const prevBar = samePanelLive ? this.barStateMap.get(el) : null;
              const startProgress = prevBar ? prevBar.progress : (open ? 0 : 1);
              const rowEl = el.closest(".meter-row");
              const rowInfo = rows.find(r => r.el === rowEl);
              return { el, index: bIdx, targetPct, startProgress, hasInherited: !!prevBar, rowInfo };
            })
          : [];

        return {
          idx,
          container,
          child,
          open,
          isPerf,
          fromH: cap.fromH,
          toH: targetH,
          currentH: cap.fromH,
          rows,
          bars
        };
      });

      for (const it of items) {
        it.container.classList.add("e04-clip", "is-resizing");
        for (const row of it.rows) this.rowStateMap.set(row.el, row);
        for (const b of it.bars) {
          b.el.classList.add("e04-bar-managed");
          this.barStateMap.set(b.el, b);
        }
      }

      this.active = {
        duration: DURATION_MS,
        elapsed: 0,
        lastTs: performance.now(),
        items,
        anchorEl,
        anchorStartTop,
        userTookOver: false
      };

      this.renderFrame(0);
      return this.active;
    }

    start(changes) {
      const session = this.prepare(changes);
      if (session) this.scheduleNext();
    }

    scheduleNext() {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(ts => {
        if (!this.active) return;
        const simDt = Math.min(64, Math.max(0.5, ts - this.active.lastTs));
        this.active.lastTs = ts;
        this.active.elapsed = Math.min(this.active.duration, this.active.elapsed + simDt);
        this.renderFrame(this.active.elapsed);
        if (this.active && this.active.elapsed < this.active.duration) {
          this.scheduleNext();
        } else if (this.active) {
          this.finish();
        }
      });
    }

    renderFrame(elapsedMs) {
      const s = this.active;
      if (!s) return;
      const localT = clamp(elapsedMs / Math.max(1, s.duration), 0, 1);
      const p = easeAnchoredReveal(localT);
      const inheritBlend = smoothstep(0, 0.24, localT);

      for (const it of s.items) {
        const h = lerp(it.fromH, it.toH, p);
        it.currentH = h;
        const height = h.toFixed(2) + "px";
        if (it.container.style.height !== height) it.container.style.height = height;

        if (it.child) {
          const maxShift = it.isPerf ? 4.0 : 2.4;
          for (const row of it.rows) {
            const exposedPx = h - row.top;
            const vis = clamp(exposedPx / Math.max(14, row.height * 0.82), 0, 1);
            let targetOpacity, targetShiftY;
            if (it.open) {
              const easedVis = smoothstep(0.06, 0.90, vis);
              targetOpacity = easedVis;
              targetShiftY = (1 - easedVis) * maxShift;
            } else {
              const fade = smoothstep(0.04, 0.78, vis);
              targetOpacity = fade;
              targetShiftY = (1 - fade) * -2.2;
            }
            const finalOpacity = row.hasInherited ? lerp(row.startOpacity, targetOpacity, inheritBlend) : targetOpacity;
            const finalShiftY = row.hasInherited ? lerp(row.startShiftY, targetShiftY, inheritBlend) : targetShiftY;
            const opacity = clamp(finalOpacity, 0, 1).toFixed(3);
            const shift = `translate3d(0,${finalShiftY.toFixed(2)}px,0)`;
            if (row.opacityCss !== opacity) row.el.style.opacity = row.opacityCss = opacity;
            if (row.shiftCss !== shift) row.el.style.transform = row.shiftCss = shift;
            row.opacity = finalOpacity;
            row.shiftY = finalShiftY;
          }

          if (it.isPerf) {
            for (const bar of it.bars) {
              let targetProg = 1;
              if (it.open) {
                const rowTop = bar.rowInfo ? bar.rowInfo.top : 0;
                const rowH = bar.rowInfo ? bar.rowInfo.height : 20;
                const trackVis = clamp((h - rowTop) / Math.max(12, rowH * 0.88), 0, 1);
                const barRaw = clamp((trackVis - 0.28) / 0.66, 0, 1) * clamp((localT - 0.08 - bar.index * 0.035) / 0.56, 0, 1);
                targetProg = easeOutQuart(Math.max(barRaw, localT > 0.98 ? 1 : 0));
              }
              const finalProg = bar.hasInherited ? lerp(bar.startProgress, targetProg, inheritBlend) : targetProg;
              const progress = clamp(finalProg, 0, 1).toFixed(4);
              if (bar.progressCss !== progress) {
                bar.el.style.setProperty("--e04-progress", progress);
                bar.progressCss = progress;
              }
              bar.progress = finalProg;
            }
          }
        }
      }

      if (s.anchorEl && s.anchorEl.isConnected) {
        if (!this.arbitrator.canCompensate()) {
          s.userTookOver = true;
        }
        if (!s.userTookOver) {
          const drift = s.anchorEl.getBoundingClientRect().top - s.anchorStartTop;
          if (Math.abs(drift) > 0.25) {
            this.arbitrator.applyCompensation(drift);
          }
        }
      }
    }

    finish() {
      const s = this.active;
      if (!s) return;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.cleanupItems(s.items, true);
      this.clearStateMaps();
      this.active = null;
    }
  }

  let mainScroller = null;
  let mainSession = null;
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
    if (event.matches) mainSession?.finish();
  });

  function ensureSession() {
    const scroller = document.getElementById("appScroll");
    if (!scroller) return null;
    if (scroller !== mainScroller || !mainSession) {
      mainScroller = scroller;
      mainSession = new MotionSession(scroller);
    }
    return mainSession;
  }

  window.GTA_E04_CARD_MOTION = {
    hasActiveMotion: () => Boolean(mainSession?.active),
    resetForNewIntent: () => ensureSession()?.arbitrator.resetForNewIntent(),
    canCompensateMainScroll: () => Boolean(ensureSession()?.arbitrator.canCompensate()),
    pickAnchorElement: () => {
      const s = ensureSession();
      return s ? getAnchorElement(s.scroller) : null;
    },
    applyMainScrollCompensation: (deltaPx) => {
      const s = ensureSession();
      return s ? s.arbitrator.applyCompensation(deltaPx) : 0;
    },
    run: (changes, fallback) => {
      const session = ensureSession();
      if (!session) return fallback(changes);
      session.start(changes);
    }
  };
})();
