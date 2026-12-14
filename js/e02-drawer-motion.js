/* GTA 6 Vehicle Index · E02 V3.4 + Route B+ Drawer Motion Engine
   Exact Artistic Baseline: E02 V3.4 (M1 physics, V3.2 5-layer choreography,
   V3.4 bidirectional continuous differential performance bars, D1 10% stage dim,
   0.968 + 10px zero-blur background spatial retreat, continuous body-scroll-to-sheet
   single-swipe handoff, interruptible mid-flight takeover).
   Technical Architecture: Route B+ pre-baked M1+V3.2 trajectory -> Native WAAPI
   compositor keyframes WITH exact physics sample timestamps (`offset`), plus
   rAF-coalesced zero-reflow touch/pointer pipeline and native `pan-y` body scroll
   with same-gesture scroll->sheet handoff (V3.4 art baseline, Route B iOS plumbing). */
(() => {
  "use strict";

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const gate = (x, a, b) => smoothstep(a, b, x);
  const rubberband = (over, dim, c = 0.18) => (over * dim * c) / (dim + c * Math.abs(over));

  // Locked E02 V3.4 / V3.2 Constants
  const DIM_OPACITY = 0.10; // D1 10% full-stage dim (#241c2f)
  const BG_SCALE_DROP = 0.032; // 1 -> 0.968
  const BG_SINK_PX = 10; // 0 -> +10px

  const LAYER_SPECS = [
    { id: "heading", offset: 3,  start: 0.02, end: 0.38, alpha: 0.92, w: 38.0, vGain: 0.10, scale0: 1.000 },
    { id: "photo",   offset: 16, start: 0.06, end: 0.70, alpha: 0.82, w: 30.0, vGain: 0.36, scale0: 0.986 },
    { id: "proto",   offset: 22, start: 0.14, end: 0.82, alpha: 0.74, w: 28.0, vGain: 0.48, scale0: 1.000 },
    { id: "perf",    offset: 25, start: 0.20, end: 0.90, alpha: 0.70, w: 26.5, vGain: 0.54, scale0: 1.000 },
    { id: "facts",   offset: 27, start: 0.26, end: 0.95, alpha: 0.66, w: 25.5, vGain: 0.56, scale0: 1.000 }
  ];

  // Pure M1 Subject Physics step (dt seconds, sub-stepped at 1/240s)
  function stepM1(sim, dt, tgt) {
    const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    const hdt = dt / sub;
    const w0 = tgt ? 15.6 : 19.8;
    const kEnd = tgt ? 1.65 : 1.45;
    const tauA = tgt ? 0.019 : 0.012;
    const alpha = 1 - Math.exp(-hdt / tauA);
    for (let s = 0; s < sub; s++) {
      const dist = Math.abs(tgt - sim.p);
      const endBoost = 1 - smoothstep(0, 0.34, dist);
      const w = w0 * (1 + kEnd * endBoost);
      const zeta = 0.945 + 0.055 * endBoost;
      const aCmd = (w * w) * (tgt - sim.p) - (2 * zeta * w) * sim.v;
      sim.a += (aCmd - sim.a) * alpha;
      sim.v += sim.a * hdt;
      sim.p += sim.v * hdt;
      if (tgt === 0 && sim.p <= 0) {
        sim.p = 0;
        if (sim.v < 0) { sim.v = 0; sim.a = 0; }
      }
      if (tgt === 1 && sim.p >= 1.0005) {
        sim.p = 1.0005;
        if (sim.v > 0) { sim.v = 0; sim.a = Math.min(0, sim.a); }
      }
    }
  }

  function createEngine({
    sheet,
    backdrop = null,
    scrollEl = null,
    handleSelector = null,
    getBgTargets = () => [],
    backgroundMotion = {},
    getLayerMap = null,
    getBarFills = null,
    getBarTracks = null,
    getStageHeight = () => window.innerHeight || document.documentElement.clientHeight || 667,
    isEnabled = () => true,
    isOpen = () => true,
    isReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false,
    onDismissRequest = null,
    onReopen = null,
    onSettled = null,
    onPaint = null
  }) {
    const events = new AbortController();
    const { scaleDrop = BG_SCALE_DROP, sink = BG_SINK_PX, dim = DIM_OPACITY, originOffset = () => 0 } = backgroundMotion;

    // Simulation state
    let p = 0;
    let v = 0;
    let a = 0;
    let target = 0;
    let speedMultiplier = 1.0;
    let activeFlight = null;
    let drag = null;
    let dragRaf = 0;
    let lastDragTick = 0;
    let inertiaRaf = 0;
    let suppressClickUntil = 0;
    const slop = 6;
    const hasSecondary = Boolean(getLayerMap || getBarFills || getBarTracks);

    // Geometry cache (updated on measure(), ZERO layout reads during touchmove/drag)
    let geom = {
      h: 1,
      stageH: 1,
      drawerY: 24,
      rowBottom: [0, 0, 0, 0, 0],
      maxScroll: 0
    };

    const layerStates = LAYER_SPECS.map(sp => ({
      y: sp.offset,
      vy: 0,
      alpha: sp.alpha,
      scale: sp.scale0
    }));
    const barStates = Array.from({ length: 5 }, () => ({ val: 0, vel: 0 }));

    function isInteractiveControl(node) {
      return Boolean(node?.closest?.("button, a, input, label, textarea, select, [contenteditable], [data-no-drag]"));
    }

    function computeOffsetTopInStage(el) {
      const root = sheet.offsetParent || null;
      let y = 0;
      let cur = el;
      while (cur && cur !== root && cur !== document.body && cur !== document.documentElement) {
        y += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return y;
    }

    function measure() {
      const sh = Math.max(1, getStageHeight());
      const drawerTop = Math.max(0, sheet.offsetTop || 0);
      const bottom = parseFloat(getComputedStyle(sheet).bottom);
      const height = sheet.offsetHeight;
      const buffer = Math.max(0, -(bottom || 0));
      const visibleDrawerH = Math.max(1, height ? height - buffer : sh - drawerTop);
      const tracks = typeof getBarTracks === "function" ? Array.from(getBarTracks() || []) : [];
      const rowBottom = [];
      for (let i = 0; i < 5; i++) {
        const t = tracks[i];
        rowBottom.push(t ? (computeOffsetTopInStage(t) + t.offsetHeight) : 0);
      }
      const maxScroll = scrollEl ? Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight) : 0;
      geom = {
        h: visibleDrawerH + 2,
        closedExtra: Math.max(0, height + 4 - (visibleDrawerH + 2)),
        stageH: sh,
        drawerY: drawerTop,
        rowBottom,
        maxScroll
      };
      return geom.h;
    }

    function travel() {
      return geom.h > 1 ? geom.h : measure();
    }

    function sheetPose(progress) {
      const h = travel();
      const vp = clamp(progress, 0, 1);
      const y = (1 - progress) * h + (geom.closedExtra || 0) * (1 - smoothstep(0, 0.035, vp));
      return {
        y,
        transform: `translate3d(0,${y.toFixed(3)}px,0) scale(${(1 - 0.025 * (1 - vp)).toFixed(5)})`,
        opacity: clamp(vp / 0.15, 0, 1)
      };
    }

    function barVisibleStart(i, perfOffset, scroll) {
      const bottom = (geom.rowBottom[i] ?? 0) - scroll;
      const available = geom.stageH - bottom - perfOffset - 9;
      return clamp(1 - available / travel(), 0, 0.96);
    }

    function barRange(i, perfY, scroll) {
      const vis = barVisibleStart(i, Math.max(0, perfY), scroll);
      const start = Math.max(0.46 + i * 0.032, vis);
      const end = Math.min(0.995, Math.max(start + 0.08, 0.94 + i * 0.011));
      return [start, end];
    }

    function v3MeterCurve(i, vp, perfY, scroll) {
      if (vp <= 0.01) return 0;
      const [start, end] = barRange(i, perfY, scroll);
      const u = clamp((vp - start) / Math.max(0.04, end - start), 0, 1);
      return u * 0.35 + (u * u * (3 - 2 * u)) * 0.65;
    }

    function syncSecondaryImmediate(x, scrollVal = scrollEl?.scrollTop || 0) {
      const vp = clamp(x, 0, 1);
      for (let i = 0; i < LAYER_SPECS.length; i++) {
        const sp = LAYER_SPECS[i];
        const t = gate(vp, sp.start, sp.end);
        layerStates[i].y = (1 - t) * sp.offset;
        layerStates[i].vy = 0;
        layerStates[i].alpha = sp.alpha + (1 - sp.alpha) * t;
        layerStates[i].scale = sp.scale0 + (1 - sp.scale0) * t;
      }
      const perfY = layerStates[3].y;
      for (let i = 0; i < barStates.length; i++) {
        barStates[i].val = v3MeterCurve(i, vp, perfY, scrollVal);
        barStates[i].vel = 0;
      }
    }

    function updateBarsOnDragMove(prevP, nextP, scrollVal) {
      const vpPrev = clamp(prevP, 0, 1);
      const vp = clamp(nextP, 0, 1);
      const perfY = layerStates[3].y;
      const deltaP = vp - vpPrev;
      if (Math.abs(deltaP) < 1e-6) return;

      const MAX_RATE_PER_P = 5.4;
      for (let i = 0; i < barStates.length; i++) {
        const bs = barStates[i];
        const [start] = barRange(i, perfY, scrollVal);
        const curvePrev = v3MeterCurve(i, vpPrev, perfY, scrollVal);
        const curve = v3MeterCurve(i, vp, perfY, scrollVal);

        if (deltaP < 0) {
          const downDelta = vpPrev - vp;
          const prevSafe = Math.max(0.05, vpPrev);
          const targetDown = Math.min(curve, bs.val * clamp(vp / prevSafe, 0, 1));
          const neededDrop = Math.max(0, bs.val - targetDown);
          const remDown = Math.max(0.06, vpPrev - start * 0.85);
          const slopeDrop = bs.val * clamp(downDelta / remDown, 0, 1);
          const curveDrop = Math.max(0, curvePrev - curve);
          const maxDrop = Math.min(MAX_RATE_PER_P * downDelta, Math.max(slopeDrop * 1.15, curveDrop));
          const nextVal = bs.val - Math.min(neededDrop, maxDrop);
          bs.val = (vp <= 0.015 || (vp <= start && nextVal < 0.004)) ? 0 : clamp(nextVal, 0, 1);
          bs.vel = 0;
        } else {
          const gapToCurve = Math.max(0, curve - bs.val);
          if (gapToCurve > 0) {
            const remUp = Math.max(0.06, 1.0 - vpPrev);
            const frac = clamp(deltaP / remUp, 0, 1);
            const slopeStep = (1.0 - bs.val) * frac;
            const curveStep = Math.max(0, curve - curvePrev);
            const maxAllowed = Math.min(MAX_RATE_PER_P * deltaP, Math.max(slopeStep * 1.15, curveStep));
            bs.val = clamp(bs.val + Math.min(gapToCurve, maxAllowed), 0, 1);
          }
          bs.vel = 0;
        }
      }
    }

    function stepSecondaryOnState(stObj, dt, tgt, isDragging, fingerPaused, scrollVal) {
      if (!hasSecondary) return;
      const vp = clamp(stObj.p, 0, 1);
      const vClamped = clamp(stObj.v, -6.0, 6.0);
      const env = Math.sin(Math.PI * vp);
      const stiffMult = isDragging ? (fingerPaused ? 3.6 : 2.4) : 1.0;

      for (let i = 0; i < LAYER_SPECS.length; i++) {
        const sp = LAYER_SPECS[i];
        const st = stObj.layers[i];
        const t = gate(vp, sp.start, sp.end);
        const inertiaOffset = (isDragging && fingerPaused)
          ? 0
          : clamp(vClamped * sp.vGain * 1.6 * env, -3.15, 4.5);
        const targetY = (1 - t) * sp.offset + inertiaOffset;
        const w = sp.w * stiffMult;
        const xErr = st.y - targetY;
        const b = st.vy + w * xErr;
        const e = Math.exp(-w * dt);
        st.y = targetY + (xErr + b * dt) * e;
        st.vy = (st.vy - w * b * dt) * e;
        if (Math.abs(st.y - targetY) < 0.05 && Math.abs(st.vy) < 0.6) {
          st.y = targetY;
          st.vy = 0;
        }
        st.alpha = sp.alpha + (1 - sp.alpha) * t;
        st.scale = sp.scale0 + (1 - sp.scale0) * t;
      }

      if (isDragging) {
        if (fingerPaused) {
          for (let i = 0; i < stObj.bars.length; i++) stObj.bars[i].vel = 0;
        }
        return;
      }

      const perfY = stObj.layers[3].y;
      for (let i = 0; i < stObj.bars.length; i++) {
        const bs = stObj.bars[i];
        let bTarget = v3MeterCurve(i, vp, perfY, scrollVal);
        if (tgt === 1 && vp >= 0.992) bTarget = 1;
        if (tgt === 0) bTarget = Math.min(bs.val, bTarget);
        const wBar = tgt === 0 ? 28.0 : (28.5 - i * 0.85);
        const xErr = bs.val - bTarget;
        const b = bs.vel + wBar * xErr;
        const e = Math.exp(-wBar * dt);
        let nextVal = clamp(bTarget + (xErr + b * dt) * e, 0, 1);
        if (tgt === 0) nextVal = Math.min(bs.val, nextVal);
        bs.val = nextVal;
        bs.vel = (bs.vel - wBar * b * dt) * e;
        if (Math.abs(bs.val - bTarget) < 0.0025 && Math.abs(bs.vel) < 0.025) {
          bs.val = bTarget;
          bs.vel = 0;
        }
      }
    }

    function isSecondarySettled(stObj, tgt) {
      if (!hasSecondary) return true;
      if (tgt === 1) {
        for (let i = 0; i < stObj.layers.length; i++) {
          if (Math.abs(stObj.layers[i].y) > 0.15 || Math.abs(stObj.layers[i].vy) > 1.8) return false;
        }
      }
      const exp = tgt === 1 ? 1 : 0;
      for (let i = 0; i < stObj.bars.length; i++) {
        if (Math.abs(stObj.bars[i].val - exp) > 0.004 || Math.abs(stObj.bars[i].vel) > 0.03) return false;
      }
      return true;
    }

    function bakeTrajectory(tgt) {
      const scroll = scrollEl?.scrollTop || 0;
      const h = travel();
      const sim = {
        p, v, a,
        layers: layerStates.map(s => ({ ...s })),
        bars: barStates.map(b => ({ ...b }))
      };
      const dt = 1 / 120;
      const table = [{
        t: 0,
        p: sim.p, v: sim.v, a: sim.a,
        layers: sim.layers.map(s => ({ ...s })),
        bars: sim.bars.map(b => ({ ...b }))
      }];
      let simT = 0;
      let subjDone = false;
      for (let step = 1; step <= 180; step++) {
        simT += dt;
        if (!subjDone) {
          stepM1(sim, dt, tgt);
          if (Math.abs(sim.p - tgt) * h < 0.5 && Math.abs(sim.v) * h < 12 && simT >= 0.02) {
            sim.p = tgt; sim.v = 0; sim.a = 0; subjDone = true;
          }
        }
        stepSecondaryOnState(sim, dt, tgt, false, false, scroll);
        table.push({
          t: simT * 1000,
          p: sim.p, v: sim.v, a: sim.a,
          layers: sim.layers.map(s => ({ ...s })),
          bars: sim.bars.map(b => ({ ...b }))
        });
        if (subjDone && isSecondarySettled(sim, tgt)) break;
      }
      // Guarantee exact settled terminal state
      const last = table[table.length - 1];
      last.p = tgt; last.v = 0; last.a = 0;
      const tVal = tgt === 1 ? 1 : 0;
      for (let i = 0; i < LAYER_SPECS.length; i++) {
        const sp = LAYER_SPECS[i];
        last.layers[i] = {
          y: (1 - tVal) * sp.offset,
          vy: 0,
          alpha: sp.alpha + (1 - sp.alpha) * tVal,
          scale: sp.scale0 + (1 - sp.scale0) * tVal
        };
      }
      for (let i = 0; i < 5; i++) last.bars[i] = { val: tgt, vel: 0 };
      return table;
    }

    function sampleTableAt(table, elapsedMs) {
      if (!table || !table.length) return null;
      if (elapsedMs <= 0) return table[0];
      const last = table[table.length - 1];
      if (elapsedMs >= last.t) return last;
      let lo = 0;
      let hi = table.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (table[mid].t <= elapsedMs) lo = mid;
        else hi = mid;
      }
      const A = table[lo];
      const B = table[hi];
      const u = (elapsedMs - A.t) / Math.max(0.001, B.t - A.t);
      return {
        p: A.p + (B.p - A.p) * u,
        v: A.v + (B.v - A.v) * u,
        a: A.a + (B.a - A.a) * u,
        layers: A.layers.map((la, i) => ({
          y: la.y + (B.layers[i].y - la.y) * u,
          vy: la.vy + (B.layers[i].vy - la.vy) * u,
          alpha: la.alpha + (B.layers[i].alpha - la.alpha) * u,
          scale: la.scale + (B.layers[i].scale - la.scale) * u
        })),
        bars: A.bars.map((ba, i) => ({
          val: ba.val + (B.bars[i].val - ba.val) * u,
          vel: ba.vel + (B.bars[i].vel - ba.vel) * u
        }))
      };
    }

    function resolveTargets() {
      const layerMap = typeof getLayerMap === "function" ? getLayerMap() : null;
      const resolvedLayers = LAYER_SPECS.map(sp => {
        const raw = layerMap?.[sp.id];
        if (!raw) return [];
        return Array.isArray(raw) ? raw.filter(Boolean) : [raw];
      });
      const fills = typeof getBarFills === "function" ? Array.from(getBarFills() || []) : [];
      const bgTargets = (typeof getBgTargets === "function" ? getBgTargets() : []).filter(Boolean);
      return { resolvedLayers, fills, bgTargets };
    }

    function setBgOrigin(el) {
      const originY = Math.max(1, getStageHeight()) * 0.08 + originOffset(el);
      el.style.transformOrigin = `50% ${originY.toFixed(2)}px`;
    }

    function backgroundPose(progress) {
      const bgT = gate(clamp(progress, 0, 1), 0, 1);
      const movement = isReducedMotion() || bgT <= 0.0002 ? 0 : bgT;
      const bgScale = 1 - scaleDrop * movement;
      const bgTy = sink * movement;
      const transform = movement ? `translate3d(0,${bgTy.toFixed(2)}px,0) scale(${bgScale.toFixed(4)})` : "none";
      return { bgT, bgScale, bgTy, shadeOp: dim * bgT, transform };
    }

    function setManagedClasses(active) {
      sheet.classList.toggle("spring-moving", active);
      sheet.classList.toggle("e02-sheet-active", active);
      if (backdrop) backdrop.classList.toggle("e02-managed", active);
      const { resolvedLayers, fills, bgTargets } = resolveTargets();
      for (let i = 0; i < bgTargets.length; i++) {
        bgTargets[i].classList.toggle("e02-bg-active", active || p > 0.001);
        bgTargets[i].classList.toggle("e02-bg-moving", active);
      }
      for (let i = 0; i < resolvedLayers.length; i++) {
        const els = resolvedLayers[i];
        for (let j = 0; j < els.length; j++) els[j].classList.toggle("e02-layer-managed", active);
      }
      for (let i = 0; i < fills.length; i++) {
        fills[i].classList.toggle("e02-bar-managed", active);
      }
    }

    function clearInlineTransforms() {
      sheet.classList.remove("spring-moving", "e02-sheet-active");
      sheet.style.removeProperty("transform");
      sheet.style.removeProperty("opacity");
      sheet.style.removeProperty("transform-origin");
      sheet.style.removeProperty("transition");
      if (backdrop) {
        // Pin to 0 while the transition-disabling class is still present: dropping the
        // inline opacity afterwards would let the base CSS transition replay 0.1 -> 0.
        backdrop.style.opacity = "0";
        backdrop.classList.remove("e02-managed");
        backdrop.style.removeProperty("transition");
      }
      const { resolvedLayers, fills, bgTargets } = resolveTargets();
      for (let i = 0; i < bgTargets.length; i++) {
        bgTargets[i].classList.remove("e02-bg-active", "e02-bg-moving");
        bgTargets[i].style.removeProperty("transform");
        bgTargets[i].style.removeProperty("transform-origin");
        bgTargets[i].style.removeProperty("will-change");
      }
      for (let i = 0; i < resolvedLayers.length; i++) {
        const els = resolvedLayers[i];
        for (let j = 0; j < els.length; j++) {
          els[j].classList.remove("e02-layer-managed");
          els[j].style.removeProperty("transform");
          els[j].style.removeProperty("opacity");
          els[j].style.removeProperty("will-change");
        }
      }
      for (let i = 0; i < fills.length; i++) {
        fills[i].classList.remove("e02-bar-managed");
        fills[i].style.removeProperty("transform");
        fills[i].style.removeProperty("transform-origin");
      }
    }

    function paintInline(x) {
      p = clamp(x, 0, 1.05);
      const vp = clamp(p, 0, 1);
      const { resolvedLayers, fills, bgTargets } = resolveTargets();

      sheet.classList.add("spring-moving", "e02-sheet-active");
      const pose = sheetPose(p);
      sheet.style.transformOrigin = "50% 25%";
      sheet.style.transform = pose.transform;
      sheet.style.opacity = String(pose.opacity);

      const { bgT, bgScale, bgTy, shadeOp, transform: bgTf } = backgroundPose(p);
      for (let i = 0; i < bgTargets.length; i++) {
        const el = bgTargets[i];
        el.classList.toggle("e02-bg-active", bgT > 0.0002);
        el.classList.add("e02-bg-moving");
        setBgOrigin(el);
        el.style.transform = bgTf;
      }

      if (backdrop) {
        backdrop.classList.add("e02-managed");
        backdrop.style.opacity = shadeOp.toFixed(3);
      }

      for (let i = 0; i < LAYER_SPECS.length; i++) {
        const sp = LAYER_SPECS[i];
        const st = layerStates[i];
        const tf = sp.scale0 !== 1
          ? `translate3d(0,${st.y.toFixed(2)}px,0) scale(${st.scale.toFixed(4)})`
          : `translate3d(0,${st.y.toFixed(2)}px,0)`;
        const op = String(st.alpha.toFixed(3));
        const els = resolvedLayers[i];
        for (let j = 0; j < els.length; j++) {
          els[j].classList.add("e02-layer-managed");
          els[j].style.transform = tf;
          els[j].style.opacity = op;
        }
      }

      for (let i = 0; i < fills.length; i++) {
        const val = barStates[i] ? barStates[i].val : vp;
        fills[i].classList.add("e02-bar-managed");
        fills[i].style.transformOrigin = "left center";
        fills[i].style.transform = `scaleX(${val.toFixed(4)})`;
      }

      onPaint?.({ p, vp, v, a, bgT, bgScale, bgTy, shadeOp, layers: layerStates, bars: barStates });
    }

    function cancelActiveFlight() {
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
      if (!activeFlight) return false;
      const fl = activeFlight;
      activeFlight = null;

      let animTimeMs = null;
      if (fl.anims && fl.anims[0]) {
        const rawTime = fl.anims[0].currentTime;
        if (typeof rawTime === "number" && Number.isFinite(rawTime)) {
          animTimeMs = rawTime;
        }
      }
      const wallElapsedMs = performance.now() - fl.startTime;
      const scaledElapsedMs = (animTimeMs !== null ? animTimeMs : wallElapsedMs) * (fl.speed || 1);
      const st = sampleTableAt(fl.table, scaledElapsedMs);

      for (let i = 0; i < fl.anims.length; i++) {
        try { fl.anims[i].cancel(); } catch {}
      }

      if (st) {
        p = st.p;
        v = st.v;
        a = st.a;
        for (let i = 0; i < layerStates.length; i++) {
          layerStates[i].y = st.layers[i].y;
          layerStates[i].vy = st.layers[i].vy;
          layerStates[i].alpha = st.layers[i].alpha;
          layerStates[i].scale = st.layers[i].scale;
        }
        for (let i = 0; i < barStates.length; i++) {
          barStates[i].val = st.bars[i].val;
          barStates[i].vel = st.bars[i].vel;
        }
      }
      paintInline(p);
      return true;
    }

    function stopDragLoop() {
      cancelAnimationFrame(dragRaf);
      dragRaf = 0;
    }

    function finish(to) {
      if (activeFlight) {
        for (let i = 0; i < activeFlight.anims.length; i++) {
          try { activeFlight.anims[i].cancel(); } catch {}
        }
        activeFlight = null;
      }
      stopDragLoop();
      target = to;
      p = to;
      v = 0;
      a = 0;
      syncSecondaryImmediate(to, scrollEl?.scrollTop || 0);

      if (to === 0) {
        clearInlineTransforms();
        onPaint?.({ p: 0, vp: 0, v: 0, a: 0, bgT: 0, bgScale: 1, bgTy: 0, shadeOp: 0, layers: layerStates, bars: barStates });
      } else {
        // Settled open: keep crisp resting bg-plane scale/offset + D1 dim, release temporary layer/bar transforms
        sheet.classList.remove("spring-moving", "e02-sheet-active");
        sheet.style.removeProperty("transform");
        sheet.style.removeProperty("opacity");
        sheet.style.removeProperty("transform-origin");
        const { resolvedLayers, fills, bgTargets } = resolveTargets();
        const { bgT, bgScale, bgTy, shadeOp, transform: bgTf } = backgroundPose(1);
        for (let i = 0; i < bgTargets.length; i++) {
          bgTargets[i].classList.add("e02-bg-active");
          bgTargets[i].classList.remove("e02-bg-moving");
          setBgOrigin(bgTargets[i]);
          bgTargets[i].style.transform = bgTf;
        }
        if (backdrop) {
          backdrop.classList.add("e02-managed");
          backdrop.style.opacity = String(shadeOp);
        }
        for (let i = 0; i < resolvedLayers.length; i++) {
          const els = resolvedLayers[i];
          for (let j = 0; j < els.length; j++) {
            els[j].classList.remove("e02-layer-managed");
            els[j].style.removeProperty("transform");
            els[j].style.removeProperty("opacity");
          }
        }
        for (let i = 0; i < fills.length; i++) {
          fills[i].classList.remove("e02-bar-managed");
          fills[i].style.removeProperty("transform");
          fills[i].style.removeProperty("transform-origin");
        }
        onPaint?.({ p: 1, vp: 1, v: 0, a: 0, bgT, bgScale, bgTy, shadeOp, layers: layerStates, bars: barStates });
      }

      onSettled?.({ closed: to === 0 });
    }

    function launchFlight(to, velocityNorm = null) {
      cancelActiveFlight();
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
      stopDragLoop();
      target = to;
      if (typeof velocityNorm === "number" && Number.isFinite(velocityNorm)) {
        v = velocityNorm;
      } else if (!Number.isFinite(v)) {
        v = 0;
      }

      if (!isEnabled() || isReducedMotion() || typeof sheet.animate !== "function") {
        finish(to);
        return null;
      }

      measure();
      if (Math.abs(p - to) < 1e-5 && Math.abs(v) < 0.001 && isSecondarySettled({ layers: layerStates, bars: barStates }, to)) {
        finish(to);
        return null;
      }

      const table = bakeTrajectory(to);
      const rawDur = Math.max(16, table[table.length - 1].t);
      const spd = Math.max(0.05, speedMultiplier);
      const dur = rawDur / spd;
      // Sample up to 64 frames with EXACT normalized physics timestamps as WAAPI `offset` (Fixes Route B timing drift!)
      const sampleIdx = [];
      const maxFrames = 64;
      if (table.length <= maxFrames) {
        for (let k = 0; k < table.length; k++) sampleIdx.push(k);
      } else {
        for (let k = 0; k < maxFrames; k++) {
          sampleIdx.push(Math.round((k * (table.length - 1)) / (maxFrames - 1)));
        }
      }
      const offsets = sampleIdx.map((idx, pos) => {
        if (pos === 0) return 0;
        if (pos === sampleIdx.length - 1) return 1;
        return clamp(table[idx].t / rawDur, 0, 1);
      });

      const { resolvedLayers, fills, bgTargets } = resolveTargets();
      bgTargets.forEach(setBgOrigin);
      setManagedClasses(true);

      const anims = [];
      const opts = { duration: dur, easing: "linear", fill: "forwards" };

      // The CSS closed pose sits further down than travel() so the sheet shadow clears the
      // viewport; blend that extra reach into the off-screen extremes so the hand-off to CSS
      // (and the shadow-to-none rule) never pops at the bottom edge.
      sheet.style.transformOrigin = "50% 25%";
      const sheetAnim = sheet.animate(
        sampleIdx.map((k, pos) => {
          const { transform, opacity } = sheetPose(table[k].p);
          return { offset: offsets[pos], transform, opacity };
        }),
        opts
      );
      // Drop the drag-time inline transform underneath the flight; leaving it would let the
      // base CSS transform transition replay it (drawer pops back) when the flight finishes.
      sheet.style.removeProperty("transform");
      sheet.style.removeProperty("opacity");
      anims.push(sheetAnim);

      const bgPoses = sampleIdx.map(k => backgroundPose(table[k].p));
      const bgKeyframes = bgPoses.map(({ transform }, pos) => ({ offset: offsets[pos], transform }));
      for (let i = 0; i < bgTargets.length; i++) {
        anims.push(bgTargets[i].animate(bgKeyframes, opts));
      }

      if (backdrop) {
        anims.push(
          backdrop.animate(
            sampleIdx.map((k, pos) => ({
              offset: offsets[pos],
              opacity: bgPoses[pos].shadeOp.toFixed(3)
            })),
            opts
          )
        );
      }

      for (let i = 0; i < LAYER_SPECS.length; i++) {
        const sp = LAYER_SPECS[i];
        const els = resolvedLayers[i];
        if (!els.length) continue;
        const frames = sampleIdx.map((k, pos) => {
          const l = table[k].layers[i];
          return {
            offset: offsets[pos],
            transform: sp.scale0 !== 1
              ? `translate3d(0,${l.y.toFixed(2)}px,0) scale(${l.scale.toFixed(4)})`
              : `translate3d(0,${l.y.toFixed(2)}px,0)`,
            opacity: l.alpha.toFixed(3)
          };
        });
        for (let j = 0; j < els.length; j++) {
          anims.push(els[j].animate(frames, opts));
        }
      }

      for (let i = 0; i < fills.length; i++) {
        fills[i].style.transformOrigin = "left center";
        const frames = sampleIdx.map((k, pos) => ({
          offset: offsets[pos],
          transform: `scaleX(${table[k].bars[i].val.toFixed(4)})`
        }));
        anims.push(fills[i].animate(frames, opts));
      }

      const fl = { anims, table, startTime: performance.now(), durationMs: dur, target: to, speed: spd };
      activeFlight = fl;
      sheetAnim.onfinish = () => {
        if (activeFlight === fl) finish(to);
      };
      return fl;
    }

    // ===== UNIFIED GESTURE + CONTINUOUS SCROLL-TO-SHEET HANDOFF PIPELINE =====
    function startDragLoop() {
      if (dragRaf) return;
      lastDragTick = performance.now();
      // Flush DOM transforms + secondary springs once per vsync
      function tick(now) {
        if (!drag) {
          dragRaf = 0;
          return;
        }
        const dt = Math.min(0.04, Math.max(0.001, (now - lastDragTick) / 1000));
        lastDragTick = now;

        if (scrollEl && drag.scrollDirty) {
          scrollEl.scrollTop = drag.scrollPos;
          drag.scrollDirty = false;
        }

        // While only the body scrolls, keep its compositing tree stable.
        // Promote the sheet and its layers only after crossing the top edge.
        if (drag.bodyOnly && !drag.sheet) {
          dragRaf = 0;
          return;
        }
        const paused = (now - drag.time) > 32;
        if (paused) v = 0;
        stepSecondaryOnState({ p, v, layers: layerStates, bars: barStates }, dt, target, true, paused, drag.scrollPos);
        paintInline(p);
        dragRaf = requestAnimationFrame(tick);
      }
      dragRaf = requestAnimationFrame(tick);
    }

    function applyDragDelta(dy, dt, now) {
      if (!drag) return;
      const h = travel();
      const startP = p;
      let rem = dy;
      let scrollMove = 0;

      // Step 1: When pulling downward and body still has scrollTop, drain scrollPos -> 0 first
      if (!drag.head && rem > 0 && drag.scrollPos > 0 && scrollEl) {
        const used = Math.min(drag.scrollPos, rem);
        drag.scrollPos -= used;
        drag.scrollDirty = true;
        rem -= used;
        scrollMove -= used;
      }

      // Step 2: Upward drag: lift sheet back to p=1 first, then scroll body down (or rubberband on header)
      if (rem < 0) {
        if (p < 1) {
          const used = Math.min((1 - p) * h, -rem);
          const before = p;
          p = clamp(p + used / h, 0, 1.05);
          if (p !== before) drag.sheet = true;
          rem += used;
        }
        if (rem < 0 && !drag.head && scrollEl && drag.maxScroll > 0) {
          const old = drag.scrollPos;
          const next = clamp(old - rem, 0, drag.maxScroll);
          drag.scrollPos = next;
          if (next !== old) drag.scrollDirty = true;
          scrollMove += next - old;
          rem = 0;
        } else if (rem < 0 && (drag.head || !scrollEl || drag.scrollPos >= drag.maxScroll - 0.5)) {
          if (drag.head) {
            drag.overDragPx += -rem;
            p = 1 + rubberband(drag.overDragPx, h, 0.18) / h;
            drag.sheet = true;
          }
          rem = 0;
        }
      }

      // Step 3: Excess downward pixels pull sheet directly down from p = 1 in the SAME gesture!
      if (rem > 0) {
        if (drag.overDragPx > 0) {
          const eat = Math.min(drag.overDragPx, rem);
          drag.overDragPx -= eat;
          rem -= eat;
          p = drag.overDragPx > 0 ? 1 + rubberband(drag.overDragPx, h, 0.18) / h : 1;
          drag.sheet = true;
        }
        if (rem > 0) {
          const prev = p;
          p = clamp(p - rem / h, 0, 1.05);
          if (p !== prev) drag.sheet = true;
        }
      }

      if (hasSecondary && drag.sheet && p !== startP) {
        updateBarsOnDragMove(startP, p, drag.scrollPos);
      }

      const speed = ((p - startP) / dt) * 1000;
      drag.vel = 0.35 * drag.vel + 0.65 * clamp(speed, -8, 8);
      v = drag.vel;
      drag.samples.push({ t: now, p });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 70) drag.samples.shift();

      // A short correction or reversal isn't a fling. Discard momentum from
      // the previous direction, including when we hit a scroll boundary.
      if (!scrollMove || scrollMove * drag.scrollVel < 0 || dt > 100) {
        drag.scrollVel = 0;
        drag.scrollSteps = 0;
      }
      if (scrollMove) {
        drag.scrollSteps++;
        drag.scrollVel = 0.35 * drag.scrollVel + 0.65 * ((scrollMove / dt) * 1000);
      }
      drag.moved = true;
    }

    function beginDrag(sourceType, id, clientX, clientY, targetNode, fromContent = false) {
      if (!isEnabled() || (!fromContent && isInteractiveControl(targetNode))) return false;
      const hadFlight = cancelActiveFlight();
      if (p <= 0 && !hadFlight && !isOpen()) return false;

      measure();
      const now = performance.now();
      for (let i = 0; i < barStates.length; i++) barStates[i].vel = 0;

      drag = {
        sourceType,
        id,
        startX: clientX,
        startY: clientY,
        x: clientX,
        y: clientY,
        time: now,
        vel: 0,
        scrollVel: 0,
        scrollSteps: 0,
        scrollPos: scrollEl ? clamp(scrollEl.scrollTop, 0, geom.maxScroll) : 0,
        scrollDirty: false,
        maxScroll: geom.maxScroll,
        samples: [{ t: now, p }],
        bodyOnly: fromContent && detailBody && !hadFlight && p === 1,
        head: isHeadTarget(targetNode),
        moved: false,
        sheet: p < 0.999,
        locked: false,
        overDragPx: 0
      };
      v = 0;
      a = 0;
      if ((hadFlight || p > 0) && !isOpen()) onReopen?.();
      if (!drag.bodyOnly) {
        paintInline(p);
        startDragLoop();
      }
      return true;
    }

    function moveDrag(clientX, clientY, evt) {
      if (!drag) return;
      const now = performance.now();
      const dy = clientY - drag.y;
      const dt = Math.max(8, now - drag.time);
      if (!drag.locked) {
        const totalX = Math.abs(clientX - drag.startX);
        const totalY = Math.abs(clientY - drag.startY);
        if (totalX < slop && totalY < slop) return;
        if (totalX > totalY * 1.25) {
          endDrag(false);
          return;
        }
        drag.locked = true;
        if (drag.sheet && !isOpen()) onReopen?.();
      }

      if (evt?.cancelable) evt.preventDefault();
      drag.x = clientX;
      drag.y = clientY;
      drag.time = now;
      applyDragDelta(dy, dt, now);
      if (drag.bodyOnly) startDragLoop();
    }

    function computeReleaseVelocity(d) {
      const now = performance.now();
      if (now - d.time > 95) return 0;
      if (d.samples.length >= 2) {
        const first = d.samples[0];
        const last = d.samples[d.samples.length - 1];
        const span = (last.t - first.t) / 1000;
        if (span >= 0.012) return clamp((last.p - first.p) / span, -9, 9);
      }
      return d.vel;
    }

    function endDrag(isCommit) {
      if (!drag) return;
      const d = drag;
      if (d.locked) suppressClickUntil = performance.now() + 450;
      drag = null;
      stopDragLoop();
      if (scrollEl && d.scrollDirty) scrollEl.scrollTop = d.scrollPos;
      const now = performance.now();

      // Rebuild accurate velocity if samples approximated scroll
      const vel = computeReleaseVelocity({ ...d, samples: d.samples.length ? d.samples : [{ t: now, p }] });
      const h = travel();
      const dist = (1 - Math.min(1, p)) * h;
      const recent = (now - d.time) < 100;

      let shouldClose = false;
      if (isCommit && d.sheet && dist >= 16) {
        const flickDown = vel < -1.35;
        const upwardCancel = vel > 0.25 || (recent && d.vel > 0.25);
        shouldClose = !upwardCancel && (flickDown || dist >= Math.max(44, Math.min(120, h * 0.22)));
      }

      if (d.sheet || p < 1 || p > 1) {
        const pxVelDown = -vel * h;
        if (shouldClose) {
          if (typeof onDismissRequest === "function") onDismissRequest(pxVelDown);
          else launchFlight(0, vel);
        } else {
          if (!isOpen()) onReopen?.();
          launchFlight(1, vel);
        }
        return;
      }

      // Sheet stayed open at p = 1; apply smooth momentum glide to body scroll if swiped
      if (!d.bodyOnly) finish(1);
      if (isCommit && !d.head && scrollEl && recent && d.scrollSteps >= 2 && Math.abs(d.scrollVel) > 80 && !isReducedMotion()) {
        let scrollSpeed = clamp(d.scrollVel, -2400, 2400);
        let lastTs = performance.now();
        function glide(ts) {
          const dt = Math.min(0.04, (ts - lastTs) / 1000);
          lastTs = ts;
          const before = scrollEl.scrollTop;
          scrollEl.scrollTop += scrollSpeed * dt;
          scrollSpeed *= Math.exp(-7.5 * dt);
          if (Math.abs(scrollSpeed) > 20 && Math.abs(scrollEl.scrollTop - before) > 0.1) {
            inertiaRaf = requestAnimationFrame(glide);
          } else {
            inertiaRaf = 0;
          }
        }
        inertiaRaf = requestAnimationFrame(glide);
      }
    }

    // ===== NATIVE-SCROLL TOUCH PIPELINE (Route B) =====
    // The drawer body keeps its native compositor scroll (CSS touch-action: pan-y -> 120Hz on
    // iOS). The sheet only grabs the gesture on a pull-down at the body's top edge (same-gesture
    // scroll->sheet handoff), or immediately when grabbed by its header/grabber/pager, when it is
    // already partially open, or when a flight is in progress (mid-flight takeover).
    let touchTrack = null;
    const detailBody = scrollEl?.id === "drawerBody";
    const guardBottom = detailBody && !CSS.supports("overscroll-behavior-y", "none");

    function findTouch(list, id) {
      for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
      return null;
    }

    function isHeadTarget(node) {
      return Boolean(node?.closest?.(handleSelector || ".sheet-grabber, .drawer-header, #vehiclePager") ||
        node?.closest?.("#vehiclePager"));
    }

    sheet.addEventListener("click", e => {
      if (!isEnabled()) return;
      if (isOpen() && (e.detail === 0 || performance.now() >= suppressClickUntil)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, signal: events.signal });

    sheet.addEventListener("touchstart", e => {
      if (e.touches.length !== 1 || !isEnabled()) return;
      // Stop synthetic momentum even if this touch stays native.
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
      suppressClickUntil = 0;
      const t = e.touches[0];
      const immediate = isHeadTarget(e.target) || Boolean(activeFlight) || p < 0.999;
      if (immediate) {
        if (beginDrag("touch", t.identifier, t.clientX, t.clientY, e.target)) {
          touchTrack = { id: t.identifier, handedOff: true, x: t.clientX, y: t.clientY };
        }
      } else {
        // Keep native 120Hz compositor scrolling whenever the body is scrolled away from the top edge.
        if (detailBody && scrollEl && scrollEl.scrollTop > 0 &&
            (!guardBottom || scrollEl.scrollTop < geom.maxScroll - 0.5)) {
          touchTrack = null;
          return;
        }
        touchTrack = { id: t.identifier, handedOff: false, started: performance.now(), x: t.clientX, y: t.clientY };
      }
    }, { passive: true, signal: events.signal });

    sheet.addEventListener("touchmove", e => {
      if (!touchTrack || !isEnabled()) return;
      const t = findTouch(e.touches, touchTrack.id);
      if (!t) return;
      if (touchTrack.handedOff) {
        if (!drag || drag.sourceType !== "touch" || drag.id !== touchTrack.id) { touchTrack = null; return; }
        moveDrag(t.clientX, t.clientY, e);
        return;
      }
      const dy = t.clientY - touchTrack.y;
      const dx = t.clientX - touchTrack.x;
      // Older engines without CSS overscroll control: only claim an upward
      // push already at the limit. Let native scrolling reach it normally.
      const atBottom = guardBottom && dy <= -slop && Math.abs(dx) < -dy &&
        scrollEl.scrollTop >= geom.maxScroll - 0.5;
      if (detailBody && scrollEl && !atBottom && (dy < -2 || scrollEl.scrollTop > 0)) {
        touchTrack = null;
        return;
      }
      if (Math.abs(dy) < slop && Math.abs(dx) < slop) return;
      if ((dy < slop && !atBottom) || Math.abs(dx) > Math.abs(dy) * 1.25 || !e.cancelable) {
        touchTrack = null;
        return;
      }
      if (beginDrag("touch", touchTrack.id, touchTrack.x, touchTrack.y, e.target, true)) {
        // The first delta includes all travel since touchstart. beginDrag
        // runs on touchmove here, so its own timestamp would give an 8ms dt.
        drag.time = touchTrack.started;
        drag.samples[0].t = touchTrack.started;
        touchTrack.handedOff = true;
        moveDrag(t.clientX, t.clientY, e);
      } else {
        touchTrack = null;
      }
    }, { passive: false, signal: events.signal });

    sheet.addEventListener("touchend", e => {
      if (!touchTrack) return;
      if (!findTouch(e.changedTouches, touchTrack.id)) return;
      if (touchTrack.handedOff && drag && drag.sourceType === "touch" && drag.id === touchTrack.id) {
        if (drag.locked && e.cancelable) e.preventDefault();
        endDrag(true);
      }
      touchTrack = null;
    }, { passive: false, signal: events.signal });

    sheet.addEventListener("touchcancel", () => {
      if (!touchTrack) return;
      if (touchTrack.handedOff && drag && drag.sourceType === "touch") endDrag(false);
      touchTrack = null;
    }, { signal: events.signal });

    // Non-touch pointer fallback (desktop DevTools mouse-drag testing on < 1100px)
    sheet.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch" || e.button !== 0 || !e.isPrimary || !isEnabled()) return;
      suppressClickUntil = 0;
      if (!isHeadTarget(e.target) && (scrollEl?.scrollTop || 0) > 1) return;
      if (beginDrag("pointer", e.pointerId, e.clientX, e.clientY, e.target)) {
        try { sheet.setPointerCapture?.(e.pointerId); } catch {}
      }
    }, { signal: events.signal });

    sheet.addEventListener("pointermove", e => {
      if (!drag || drag.sourceType !== "pointer" || e.pointerId !== drag.id) return;
      moveDrag(e.clientX, e.clientY, e);
    }, { signal: events.signal });

    const onPointerStop = e => {
      if (!drag || drag.sourceType !== "pointer" || e.pointerId !== drag.id) return;
      if (sheet.hasPointerCapture?.(e.pointerId)) {
        try { sheet.releasePointerCapture(e.pointerId); } catch {}
      }
      endDrag(e.type === "pointerup");
    };
    sheet.addEventListener("pointerup", onPointerStop, { signal: events.signal });
    sheet.addEventListener("pointercancel", onPointerStop, { signal: events.signal });
    sheet.addEventListener("lostpointercapture", onPointerStop, { signal: events.signal });

    window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
      if (!event.matches) return;
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
      if (activeFlight) finish(activeFlight.target);
    }, { signal: events.signal });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        if (drag) return;
        measure();
      });
      ro.observe(sheet);
      if (scrollEl) ro.observe(scrollEl);
      events.signal.addEventListener("abort", () => ro.disconnect(), { once: true });
    }

    return {
      get velocity() {
        if (activeFlight) {
          const anim = activeFlight.anims[0];
          const rawTime = typeof anim?.currentTime === "number" ? anim.currentTime : (performance.now() - activeFlight.startTime);
          const st = sampleTableAt(activeFlight.table, rawTime * (activeFlight.speed || 1));
          if (st) return -st.v * travel();
        }
        return -v * travel();
      },
      get p() { return p; },
      get v() { return v; },
      get a() { return a; },
      readY: () => {
        if (activeFlight && typeof DOMMatrixReadOnly === "function") {
          const transform = getComputedStyle(sheet).transform;
          if (transform && transform !== "none") return new DOMMatrixReadOnly(transform).m42;
        }
        return sheetPose(p).y;
      },
      open: (startY = null) => {
        measure();
        if (typeof startY === "number" && Number.isFinite(startY) && startY >= 0 && !activeFlight && p === 0 && startY > 0) {
          p = clamp(1 - startY / travel(), 0, 1);
          syncSecondaryImmediate(p, scrollEl?.scrollTop || 0);
        } else if (!activeFlight && !drag) {
          p = 0; v = 0; a = 0;
          syncSecondaryImmediate(0, 0);
          paintInline(0);
        }
        return launchFlight(1, null);
      },
      close: (startY = 0, flingVelocityPxPerSec = null) => {
        measure();
        const h = travel();
        if (!activeFlight && !drag && typeof startY === "number" && Number.isFinite(startY)) {
          const startP = clamp(1 - startY / h, 0, 1.05);
          if (Math.abs(startY - sheetPose(p).y) > 2) {
            p = startP;
            syncSecondaryImmediate(p, scrollEl?.scrollTop || 0);
          }
        }
        const velNorm = typeof flingVelocityPxPerSec === "number" && Number.isFinite(flingVelocityPxPerSec)
          ? (-flingVelocityPxPerSec / h)
          : null;
        return launchFlight(0, velNorm);
      },
      setProgress: (prog, { syncBars = true } = {}) => {
        cancelActiveFlight();
        drag = null;
        stopDragLoop();
        measure();
        p = clamp(prog, 0, 1.05);
        v = 0; a = 0;
        if (syncBars) syncSecondaryImmediate(p, scrollEl?.scrollTop || 0);
        paintInline(p);
      },
      setSpeed: s => { speedMultiplier = clamp(Number(s) || 1, 0.05, 4); },
      bakeTrajectory,
      sampleTableAt,
      refreshMeasure: measure,
      getState: () => {
        const { bgScale, bgTy, shadeOp } = backgroundPose(p);
        return {
          p, v, a, target, bgScale, bgTy, shadeOp,
          layers: layerStates.map(s => ({ ...s })),
          bars: barStates.map(b => ({ ...b })),
          activeFlight
        };
      },
      reset: () => {
        cancelActiveFlight();
        cancelAnimationFrame(inertiaRaf);
        inertiaRaf = 0;
        drag = null;
        stopDragLoop();
        p = 0; v = 0; a = 0; target = 0;
        syncSecondaryImmediate(0, 0);
        clearInlineTransforms();
        if (!isOpen()) onSettled?.({ closed: true });
      },
      destroy: () => {
        events.abort();
        cancelActiveFlight();
        cancelAnimationFrame(inertiaRaf);
        drag = null;
        stopDragLoop();
        clearInlineTransforms();
      }
    };
  }

  window.E02DrawerMotion = {
    DIM_OPACITY,
    BG_SCALE_DROP,
    BG_SINK_PX,
    LAYER_SPECS,
    stepM1,
    createEngine
  };
})();
