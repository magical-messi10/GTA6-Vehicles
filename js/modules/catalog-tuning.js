"use strict";

(function () {
  const M = window.GTA_APP.modules;
  M.bindCatalogTuning = function (ctx) {
    const app = document.getElementById("appMain");
    const garage = document.getElementById("garageView");
    const panel = document.getElementById("catalogTuning");
    const trigger = document.getElementById("btnCatalogTuning");
    const menu = document.getElementById("personalDrawer");
    const grid = document.getElementById("catalogTuningFields");
    const form = panel.querySelector("form");
    const narrow = matchMedia("(max-width: 720px)");
    const key = "vice-index.catalog-tuning.v1";
    const fields = [
      // id, label, min, max, step, desktop default, phone default, unit
      ["width", "卡片宽度", 68, 120, 1, 107, 72, "%"],
      ["ratio", "图区宽高比", 140, 285, 5, 205, 190, "ratio"],
      ["car", "车身大小", 65, 130, 1, 120, 130, "%"],
      ["title", "车名字号", 12, 22, 1, 15, 14, "px"],
      ["meta", "副文字号", 10, 17, 1, 12, 12, "px"],
      ["caption", "车图到文字", 2, 38, 1, 11, 13, "px"],
      ["textgap", "文字行间距", 0, 14, 1, 4, 2, "px"],
      ["col", "列间距", 10, 72, 2, 10, 10, "px"],
      ["row", "行间距", 10, 76, 2, 50, 50, "px"]
    ];
    const controls = new Map();
    const profile = () => narrow.matches ? "phone" : "desktop";
    // The catalogue and poster grid share user overrides, but have separate defaults.
    const lookupDefaults = {
      phone: { width: 88, ratio: 215, car: 115, caption: 11, title: 15, row: 36 },
      desktop: { width: 112, title: 16, meta: 13, row: 42 }
    };
    const garageDefault = field => field[narrow.matches ? 6 : 5];
    const defaultsFor = field => lookupDefaults[profile()][field[0]] ?? garageDefault(field);
    const maximum = field => narrow.matches && field[0] === "width" ? 100 : field[3];
    const css = (n, unit) => unit === "px" ? n + "px" : String(n / 100);
    const labelValue = (n, unit) => unit === "ratio" ? (n / 100).toFixed(2) + "∶1" : n + unit;
    let saved = { phone: {}, desktop: {} };
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "{}");
      for (const name of ["phone", "desktop"]) for (const [id,,min,max] of fields) {
        const n = parsed?.[name]?.[id];
        if (Number.isFinite(n) && n >= min && n <= max) saved[name][id] = n;
      }
      for (const name of ["phone", "desktop"]) {
        const align = parsed?.[name]?.align;
        if (align === "left" || align === "center") saved[name].align = align;
      }
    } catch {}
    function save() {
      try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
    }

    function apply() {
      const chosen = saved[profile()];
      for (const field of fields) {
        const [id,,,,,,,unit] = field;
        const value = Math.min(chosen[id] ?? defaultsFor(field), maximum(field));
        app.style.setProperty("--tune-" + id, css(value, unit));
        garage.style.setProperty("--tune-" + id, css(chosen[id] == null ? garageDefault(field) : value, unit));
        const { input, output } = controls.get(id);
        input.max = maximum(field);
        input.value = value;
        output.value = labelValue(value, unit);
        input.setAttribute("aria-valuetext", output.value);
      }
      const centered = chosen.align !== "left";
      app.toggleAttribute("data-tune-center-caption", centered);
      garage.toggleAttribute("data-tune-center-caption", centered);
      form.elements.catalogCaptionAlign.value = centered ? "center" : "left";
      app.toggleAttribute("data-tune-image", app.style.getPropertyValue("--tune-car") !== "" || app.style.getPropertyValue("--tune-ratio") !== "");
      garage.toggleAttribute("data-tune-image", app.style.getPropertyValue("--tune-car") !== "" || app.style.getPropertyValue("--tune-ratio") !== "");
      app.toggleAttribute("data-tune-width", app.style.getPropertyValue("--tune-width") !== "");
      garage.toggleAttribute("data-tune-width", app.style.getPropertyValue("--tune-width") !== "");
      document.getElementById("catalogTuningProfile").textContent = (narrow.matches ? "手机布局" : "桌面布局") + " · 仅保存在此浏览器";
      form.querySelector("[data-tune-reset]").disabled = !Object.keys(chosen).length;
    }

    for (const field of fields) {
      const [id, name, min,,step] = field;
      const row = document.createElement("label");
      row.className = "catalog-tuning-field";
      const title = document.createElement("span");
      title.id = "tuning-label-" + id;
      title.textContent = name;
      const output = document.createElement("output");
      output.setAttribute("for", "tuning-" + id);
      const input = document.createElement("input");
      input.type = "range";
      input.id = "tuning-" + id;
      input.min = min;
      input.step = step;
      input.dataset.tune = id;
      input.setAttribute("aria-labelledby", title.id);
      row.append(title, output, input);
      grid.append(row);
      controls.set(id, { input, output });
    }

    grid.addEventListener("input", event => {
      const id = event.target.dataset.tune;
      if (!id || !controls.has(id) || !Number.isFinite(event.target.valueAsNumber)) return;
      const field = fields.find(entry => entry[0] === id);
      const chosen = saved[profile()];
      const value = event.target.valueAsNumber;
      if (value === defaultsFor(field)) delete chosen[id];
      else chosen[id] = value;
      apply();
    });
    grid.addEventListener("change", save);
    form.addEventListener("change", event => {
      if (event.target.name !== "catalogCaptionAlign") return;
      if (event.target.value === "left") saved[profile()].align = "left";
      else delete saved[profile()].align;
      apply();
      save();
    });
    form.addEventListener("submit", event => { event.preventDefault(); panel.close(); });
    form.querySelector("[data-tune-reset]").addEventListener("click", () => {
      saved[profile()] = {};
      apply();
      save();
    });
    panel.addEventListener("close", () => {
      save();
      if (ctx.home.isLookupActive() && !menu.open && !ctx.overlays.getOpenLayer()) {
        document.getElementById("siteMenuTrigger").focus({ preventScroll: true });
      }
    });
    panel.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        panel.close();
      }
    });
    narrow.addEventListener("change", apply);
    trigger.addEventListener("click", async () => {
      if (menu.open) menu.close();
      if (!ctx.home.isLookupActive()) await ctx.home.transitionToLookup();
      if (ctx.state.view !== "cards") document.querySelector('#viewSwitch [data-view="cards"]')?.click();
      if (!panel.open) panel.show();
      apply();
      requestAnimationFrame(() => {
        if (!panel.open) return;
        const card = app.querySelector(".lookup-card");
        if (card && mobileObscured(card)) card.scrollIntoView({ block: "start", inline: "nearest" });
      });
    });
    const mobileObscured = card => narrow.matches && card.getBoundingClientRect().top > panel.getBoundingClientRect().top - 75;
    apply();
  };
})();
