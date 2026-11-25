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
  const trigger = picker.querySelector("summary");
  picker.querySelector(`input[value="${document.documentElement.dataset.skin}"]`).checked = true;

  function closePicker() {
    picker.open = false;
    trigger.focus({preventScroll:true});
  }

  picker.addEventListener("change", event => {
    const skin = event.target.value;
    const apply = () => {
      setVehicleSkin(skin);
      try { localStorage.setItem("vehicle-ui-skin", skin); } catch {}
      closePicker();
    };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  });
  picker.addEventListener("click", event => {
    if (event.target.matches("input") && event.target.value === document.documentElement.dataset.skin) closePicker();
  });
  document.addEventListener("click", event => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !picker.open) return;
    event.preventDefault();
    event.stopPropagation();
    closePicker();
  });
});
