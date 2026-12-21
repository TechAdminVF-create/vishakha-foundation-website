/* Vishakha Foundation: Expert log in (/expert-login).
   Email and password; "Forgot password?" emails a reset link; the link brings the expert back here to choose a new
   password. Only logins linked to an approved, active expert (public.my_expert() in the database) get in. */
(function () {
  "use strict";
  var DB = window.VFDB;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var card = $("[data-expert-card]");
  if (!DB || !card) return;

  var PORTAL = "/expert/";
  var NOT_EXPERT = "This login isn't linked to an expert profile. Please contact the admin.";
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var params = new URLSearchParams(location.search);
  var next = params.get("next") || "";
  if (!/^\/(expert|session)\//.test(next)) next = PORTAL;   /* only ever send people on to the portal or a session */

  function show(step) {
    $$(".auth-step", card).forEach(function (el) { el.hidden = el.getAttribute("data-step") !== step; });
    $$("[data-error]", card).forEach(function (el) { el.textContent = ""; });
    var first = $('[data-step="' + step + '"] input:not([type=hidden])', card);
    if (first && document.activeElement && document.activeElement !== document.body) first.focus();
  }
  function note(text, kind) {
    var n = $("[data-note]", card);
    n.textContent = text || "";
    n.hidden = !text;
    n.className = "form-note" + (kind ? " is-" + kind : "");
  }
  function fail(form, text) { $("[data-error]", form).textContent = text || ""; }
  function busy(form, on) {
    var b = $("button[type=submit]", form);
    b.disabled = on;
    b.classList.toggle("is-busy", on);
  }

  /* The logged-in person's expert record. Anyone else is logged straight back out. */
  function expertOrOut() {
    return DB.rpc("my_expert").then(function (rows) {
      if (rows && rows.length) return rows[0];
      return DB.signOut().then(function () { throw new Error(NOT_EXPERT); });
    });
  }

  function passwordProblem(pw, again) {
    if (pw.length < 8) return "Please use at least 8 characters.";
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Please mix letters and numbers.";
    if (pw !== again) return "The two passwords don't match.";
    return "";
  }

  /* Show / hide password */
  card.addEventListener("click", function (e) {
    var t = e.target.closest("[data-pw-toggle]");
    if (!t) return;
    var input = t.parentNode.querySelector("input");
    var showing = input.type === "text";
    input.type = showing ? "password" : "text";
    t.setAttribute("aria-pressed", String(!showing));
    t.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    input.focus();
  });

  /* Moving between steps */
  card.addEventListener("click", function (e) {
    var g = e.target.closest("[data-go]");
    if (!g) return;
    var to = g.getAttribute("data-go");
    if (to === "forgot") $("#ex-reset").value = $("#ex-email").value.trim();
    note("");
    show(to);
  });

  /* Log in */
  $('[data-step="login"]', card).addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    if (!EMAIL.test(email)) { fail(f, "Please enter your registered email address."); f.email.focus(); return; }
    if (!pw) { fail(f, "Please enter your password."); f.password.focus(); return; }
    fail(f, "");
    note("");
    busy(f, true);
    DB.signIn(email, pw).then(expertOrOut).then(function () { location.replace(next); }).catch(function (x) {
      busy(f, false);
      fail(f, x.message);
      f.password.value = "";
      f.password.focus();
    });
  });

  /* Forgot password */
  $('[data-step="forgot"]', card).addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, email = f.email.value.trim().toLowerCase();
    if (!EMAIL.test(email)) { fail(f, "Please enter your registered email address."); f.email.focus(); return; }
    fail(f, "");
    busy(f, true);
    DB.recover(email, location.origin + "/expert-login/").then(function () {
      busy(f, false);
      $("[data-sent-to]", card).textContent = email;
      show("sent");
    }).catch(function (x) { busy(f, false); fail(f, x.message); });
  });

  /* New password, after following a reset link */
  $('[data-step="newpw"]', card).addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, problem = passwordProblem(f.password.value, f.confirm.value);
    if (problem) { fail(f, problem); return; }
    fail(f, "");
    busy(f, true);
    DB.updateUser({ password: f.password.value, data: { password_changed: true } })
      .then(expertOrOut).then(function () { location.replace(PORTAL); })
      .catch(function (x) { busy(f, false); fail(f, x.message); });
  });

  /* Start: a reset link, an existing session, or the log-in form. */
  DB.fromLink().then(function (link) {
    if (link && link.error) { show("login"); note(link.error, "warn"); return; }
    if (link && (link.type === "recovery" || link.type === "invite")) {
      $("[data-email-label]", card).textContent = (link.user && link.user.email) || "your account";
      if (link.type === "invite") {   /* first visit from the invite email: same step, a welcome instead of "new" */
        $('[data-step="newpw"] h2', card).textContent = "Welcome! Choose your password";
        $('[data-step="newpw"] button[type=submit]', card).textContent = "Set password and continue";
      }
      show("newpw");
      return;
    }
    if (params.get("e") === "not-expert") note(NOT_EXPERT, "warn");
    else if (params.has("signed_out")) note("You've been logged out.", "ok");
    return DB.session().then(function (s) {
      if (!s) return;
      return expertOrOut().then(function () { location.replace(next); }, function () { /* stay on the form */ });
    });
  }).catch(function (x) { show("login"); note(x.message, "warn"); });
})();
