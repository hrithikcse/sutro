// Runs before first paint so the page never flashes the wrong theme
try {
  var saved = localStorage.getItem("theme");
  document.documentElement.dataset.theme = saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
} catch (e) {
  document.documentElement.dataset.theme = "light";
}
