function setVehicleSkin(value) {
  const skin = value === "ios" ? "ios" : "sunset";
  document.documentElement.dataset.skin = skin;
  document.documentElement.dataset.theme = skin === "ios" ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]').content = skin === "ios" ? "#dbe5d3" : "#3d2e44";
  document.getElementById("sunsetStyle").media = skin === "sunset" ? "all" : "not all";
}
let savedSkin;
try { savedSkin = localStorage.getItem("vehicle-ui-skin"); } catch {}
setVehicleSkin(savedSkin);

document.addEventListener("DOMContentLoaded", () => {
  const picker = document.getElementById("skinPicker");
  picker.querySelector('input[value="' + document.documentElement.dataset.skin + '"]').checked = true;
  let transition;
  let latestChoice = 0;
  picker.addEventListener("change", event => {
    const skin = event.target.value;
    const choice = ++latestChoice;
    const apply = () => {
      if (choice !== latestChoice) return;
      setVehicleSkin(skin);
      try { localStorage.setItem("vehicle-ui-skin", skin); } catch {}
    };
    transition?.skipTransition();
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        transition = document.startViewTransition(apply);
        transition.ready.catch(() => {});
        transition.updateCallbackDone.catch(apply);
        return;
      } catch {}
    }
    apply();
  });
  picker.querySelectorAll("label").forEach(label => window.GTA_MOTION.bindPointerGlow(label));
});
