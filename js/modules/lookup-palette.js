(() => {
  const panel = document.getElementById("lookupPalette");
  const controls = [
    [panel.querySelector("[name=tone]"), "--lookup-selection-base", ""],
    [panel.querySelector("[name=selection]"), "--lookup-selection-lightness", ""],
    [panel.querySelector("[name=warmth]"), "--lookup-paper-warmth", "%"],
    [panel.querySelector("[name=lightness]"), "--lookup-paper-lightness", "%"]
  ];
  const defaults = controls.map(([input]) => input.value);
  const storageKey = "vice-index:lookup-palette-v4";
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The preview still works when storage is unavailable.
  }

  function updatePreview() {
    for (const [input, property, unit] of controls) {
      document.body.style.setProperty(property, input.value + unit);
      const output = input.parentElement.querySelector("output");
      if (output) output.value = input.value + "%";
    }
  }

  for (const [input] of controls) {
    const value = saved?.[input.name];
    const isValid = input instanceof HTMLSelectElement
      ? Array.from(input.options).some(option => option.value === value)
      : Number.isFinite(value);
    if (isValid) input.value = value;
  }
  updatePreview();
  panel.addEventListener("input", updatePreview);
  panel.addEventListener("change", () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(
        controls.map(([input]) => [input.name, input instanceof HTMLSelectElement ? input.value : input.valueAsNumber])
      )));
    } catch {
      // Keep the current preview in this tab.
    }
  });
  document.getElementById("resetLookupPalette").addEventListener("click", () => {
    controls.forEach(([input], index) => { input.value = defaults[index]; });
    updatePreview();
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // The sliders have already been reset.
    }
  });
})();
