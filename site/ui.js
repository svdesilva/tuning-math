// Shared page chrome for the music-math sites: theme toggle and the soft spotlight on cards.
export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initTheme(button) {
  const meta = document.querySelector('meta[name="theme-color"]');
  const paint = () => {
    const dark = document.documentElement.dataset.theme !== "light";
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    if (meta) meta.content = dark ? "#13110e" : "#f6f1e8";
  };
  button.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("music-math-theme", next);
    } catch {}
    paint();
    document.dispatchEvent(new CustomEvent("themechange"));
  });
  paint();
}

export function initSpotlight() {
  if (reduceMotion()) return;
  for (const el of document.querySelectorAll(".spot")) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  }
}

/** True when a key event comes from a text field, so page shortcuts stay out of the way. */
export const typing = (e) => {
  const t = e.target;
  return e.metaKey || e.ctrlKey || e.altKey || (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
};
