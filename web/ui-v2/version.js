(() => {
  const key = "life_hub_ui_version_v1";
  const root = document.documentElement;
  const sheet = document.getElementById("ui-v2-css");
  function apply(value) {
    root.dataset.uiVersion = value === "classic" || !sheet?.sheet || !sheet.sheet.cssRules.length ? "classic" : "modern";
  }
  try {
    apply(localStorage.getItem(key));
  } catch {
    apply("classic");
  }
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-ui-choice]");
    if (!button) return;
    const value = button.dataset.uiChoice;
    apply(value);
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage disabled: keep the choice for this window.
    }
  });
})();
