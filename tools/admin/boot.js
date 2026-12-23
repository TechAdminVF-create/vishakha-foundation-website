/* Runs before anything is drawn: the page's settings, and dark mode (shared with the rest of the website). */
(function () {
  var d = JSON.parse(document.getElementById("data").textContent);
  window.VF_SB = d.db;
  try { if (localStorage.getItem("vf_theme") === "dark") document.documentElement.setAttribute("data-theme", "dark"); } catch (e) { /* blocked */ }
})();
