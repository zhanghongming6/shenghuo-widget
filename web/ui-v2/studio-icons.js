/* Presentation only. fallbackHtml must be a trusted literal or escaped markup. */
(() => {
  "use strict";
  window.studioIcon = (name, fallbackHtml = "") =>
    `<svg class="studio-glyph" style="display:none" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="ui-v2/studio-icons.svg?v=1#${name}"/></svg><span class="studio-original">${fallbackHtml}</span>`;
})();
