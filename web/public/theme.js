// Runs before the app: applies the theme saved in this browser ("light", "dark"; unset = like the system).
try {
  var theme = localStorage.getItem("oam-theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch (e) {
  // storage unavailable: follow the system
}
