// Apply the saved theme before first paint (dark unless the visitor chose light).
try {
  const t = localStorage.getItem("music-math-theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch {}
