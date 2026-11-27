function setVehicleSkin(value) {
  const skin = value === "ios" ? "ios" : "sunset";
  document.documentElement.dataset.skin = skin;
  document.documentElement.dataset.theme = skin === "ios" ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = skin === "ios" ? "#dbe5d3" : "#593a67";
  document.getElementById("sunsetStyle").media = skin === "sunset" ? "all" : "not all";
}
// Temporarily freeze skin switching and default to Sunset (Vice City) during Motion 2.1.
const SKIN_SWITCH_ENABLED = false;

let savedSkin;
try { savedSkin = localStorage.getItem("vehicle-ui-skin"); } catch {}
setVehicleSkin(SKIN_SWITCH_ENABLED ? savedSkin : "sunset");

document.addEventListener("DOMContentLoaded", () => {
  const picker = document.getElementById("skinPicker");
  if (!picker) return;
  picker.hidden = !SKIN_SWITCH_ENABLED;
  picker.disabled = !SKIN_SWITCH_ENABLED;
  if (!SKIN_SWITCH_ENABLED) return;
  picker.querySelector('input[value="' + document.documentElement.dataset.skin + '"]').checked = true;
  let transition;
  let latestChoice = 0;
  picker.addEventListener("change", event => {
    const skin = event.target.value;
    const choice = ++latestChoice;
    const dir = skin === "ios" ? "to-ios" : "to-sunset";
    const clearDir = () => {
      if (choice === latestChoice) delete document.documentElement.dataset.skinDir;
    };
    const apply = () => {
      if (choice !== latestChoice) return;
      setVehicleSkin(skin);
      try { localStorage.setItem("vehicle-ui-skin", skin); } catch {}
    };
    if (transition) {
      transition.skipTransition();
      delete document.documentElement.dataset.skinDir;
    }
    if (document.startViewTransition && matchMedia("(min-width: 1100px)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        document.documentElement.dataset.skinDir = dir;
        transition = document.startViewTransition(apply);
        transition.ready.catch(clearDir);
        transition.updateCallbackDone.catch(apply);
        transition.finished.then(clearDir, clearDir);
        return;
      } catch {
        clearDir();
      }
    }
    clearDir();
    apply();
  });
  picker.querySelectorAll("label").forEach(label => window.GTA_MOTION.bindPointerGlow(label));
});
