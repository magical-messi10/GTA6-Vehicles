"use strict";
(() => {
  const panel = document.getElementById("topbarGlassTuning");
  const trigger = document.getElementById("btnTopbarGlassTuning");
  const menu = document.getElementById("personalDrawer");
  const bar = document.getElementById("appTopbar");
  const scroll = document.getElementById("appScroll");
  const hero = document.getElementById("vaHeroSearch");
  if (!panel || !trigger || !menu || !bar || !scroll || !hero) return;
  const mobile = matchMedia("(max-width: 1099px)");
  const status = panel.querySelector("[role=status]");
  const copyBox = panel.querySelector("textarea");
  const key = "vice-index.topbar-glass.v1";
  const defaults = {glassBlur: 18, glassSaturation: 115, glassTint: 44, glassOpacity: 100};
  const units = {glassBlur: " px", glassSaturation: "%", glassTint: "%", glassOpacity: "%"};
  const inputs = [...panel.querySelectorAll('input[type="range"]')];
  let state = {...defaults}, restoreScroll, previewScroll, returnFocus = false;
  function clamp(input, n) {
    if (!Number.isFinite(n)) return defaults[input.id];
    const step = Number(input.step);
    return Math.min(Number(input.max), Math.max(Number(input.min), Math.round(n / step) * step));
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}") || {};
    for (const input of inputs) state[input.id] = clamp(input, saved[input.id]);
  } catch {}
  const filter = () => "blur(" + state.glassBlur + "px)" + (state.glassSaturation === 100 ? "" : " saturate(" + state.glassSaturation + "%)");
  const tint = () => state.glassTint ? "rgba(247, 248, 250, " + state.glassTint / 100 + ")" : "transparent";
  const active = () => mobile.matches && !document.body.matches(".is-portal-view, .is-garage-view, .search-overlay-open");
  function apply() {
    if (state.glassBlur === 18 && state.glassSaturation === 100) bar.style.removeProperty("--e01-glass-filter");
    else bar.style.setProperty("--e01-glass-filter", filter());
    if (state.glassTint) bar.style.setProperty("--e01-glass-tint", tint());
    else bar.style.removeProperty("--e01-glass-tint");
    if (state.glassOpacity === 100) bar.style.removeProperty("--e01-glass-opacity");
    else bar.style.setProperty("--e01-glass-opacity", String(state.glassOpacity / 100));
    for (const item of inputs) {
      item.value = String(state[item.id]);
      const value = state[item.id] + units[item.id];
      item.parentElement.querySelector("output").value = value;
      item.setAttribute("aria-valuetext", value);
    }
  }
  function save() {try { localStorage.setItem(key, JSON.stringify(state)); } catch {}}
  function finish(withFocus) {
    if (!panel.open) return;
    returnFocus = withFocus;
    panel.close();
  }
  function open() {
    if (!active() || panel.open) return;
    if (menu.open) menu.close();
    restoreScroll = previewScroll = undefined;
    if (!document.body.classList.contains("s1-docked")) {
      const previous = scroll.scrollTop;
      const next = Math.ceil(previous + hero.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom + 30);
      if (next > previous) {
        restoreScroll = previous;
        scroll.scrollTop = next;
        previewScroll = scroll.scrollTop;
      }
    }
    returnFocus = false;
    copyBox.hidden = true;
    status.textContent = "";
    apply();
    panel.show(); // non-modal: the real scroll surface and frost stay visible
    trigger.setAttribute("aria-expanded", "true");
  }
  trigger.addEventListener("click", open);
  for (const input of inputs) input.addEventListener("input", () => {
    state[input.id] = clamp(input, input.valueAsNumber);
    copyBox.hidden = true;
    status.textContent = "";
    apply();
  });
  panel.addEventListener("change", save);
  panel.querySelector("[data-glass-done]").addEventListener("click", () => finish(true));
  panel.querySelector("[data-glass-reset]").addEventListener("click", () => {
    state = {...defaults}; apply(); save();
    copyBox.hidden = true;
    status.textContent = "已恢复：18px 模糊，无叠色";
  });
  panel.querySelector("[data-glass-copy]").addEventListener("click", async () => {
    const value = "backdrop-filter: " + filter() + ";\nbackground-color: " + tint() + ";\nopacity: " + state.glassOpacity / 100 + ";";
    try { await navigator.clipboard.writeText(value); status.textContent = "已复制"; }
    catch { copyBox.value = value; copyBox.hidden = false; copyBox.focus(); copyBox.select(); status.textContent = "参数已选中，可手动复制"; }
  });
  panel.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") {e.preventDefault(); finish(true);}
  });
  panel.addEventListener("close", () => {
    trigger.setAttribute("aria-expanded", "false");
    save();
    if (returnFocus && active() && !menu.open) {
      if (restoreScroll !== undefined && Math.abs(scroll.scrollTop - previewScroll) <= 2) scroll.scrollTop = restoreScroll;
      document.getElementById("siteMenuTrigger")?.focus({preventScroll:true});
    }
  });
  const guard = () => {if (panel.open && (!active() || menu.open)) finish(false);};
  mobile.addEventListener("change", guard);
  new MutationObserver(guard).observe(document.body, {attributes:true, attributeFilter:["class"]});
  new MutationObserver(guard).observe(menu, {attributes:true, attributeFilter:["open"]});
  apply();
})();
