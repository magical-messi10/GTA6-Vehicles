(() => {
  const panel = document.getElementById("lookupPalette");
  const controls = [
    [panel.querySelector("[name=selection]"), "--lookup-selection-mix", "%"],
    [panel.querySelector("[name=warmth]"), "--lookup-paper-warmth", ""],
    [panel.querySelector("[name=lightness]"), "--lookup-paper-lightness", "%"]
  ];
  const storageKey = "vice-index:lookup-palette-v2";
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // The preview still works when storage is unavailable.
  }

  function updatePreview() {
    for (const [input, property, unit] of controls) {
      document.body.style.setProperty(property, input.value + unit);
      input.parentElement.querySelector("output").value = input.value + "%";
    }
  }

  for (const [input] of controls) {
    if (Number.isFinite(saved?.[input.name])) input.value = saved[input.name];
  }
  updatePreview();
  panel.addEventListener("input", updatePreview);
  panel.addEventListener("change", () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(
        controls.map(([input]) => [input.name, input.valueAsNumber])
      )));
    } catch {
      // Keep the current preview in this tab.
    }
  });
  document.getElementById("resetLookupPalette").addEventListener("click", () => {
    for (const [input] of controls) input.value = input.defaultValue;
    updatePreview();
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // The sliders have already been reset.
    }
  });
})();
