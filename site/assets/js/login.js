/* Vishakha Foundation — log in / sign up with a mobile number and a one-time code.
   Steps: phone → code → (new numbers only) profile → back to ?next= or My Account. */
(function () {
  "use strict";
  var A = window.VFAuth, card = document.querySelector("[data-auth-card]");
  if (!A || !card) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var steps = {};
  $$(".auth-step", card).forEach(function (f) { steps[f.getAttribute("data-step")] = f; });
  var phone = null, timer = null, busy = false;
  var next = (function () {
    var n = new URLSearchParams(location.search).get("next") || "";
    return /^\/(?!\/)/.test(n) ? n : "/account";
  })();

  function show(name) {
    Object.keys(steps).forEach(function (k) { steps[k].hidden = k !== name; });
    error(name, "");
    var first = $(".otp-box, input:not([type=hidden]):not([type=checkbox]), select", steps[name]);
    /* Only if they haven't already clicked into this step, so typing never jumps to another box. */
    if (first) setTimeout(function () { if (!steps[name].contains(document.activeElement)) first.focus(); }, 40);
  }
  function error(name, msg) { var e = $("[data-error]", steps[name]); if (e) e.textContent = msg; }
  function wait(form, on) { busy = on; var b = $("button[type=submit]", form); if (b) b.disabled = on; }

  /* 1. Mobile number */
  var phoneInput = $("#auth-phone");
  phoneInput.addEventListener("input", function () { error("phone", ""); });
  steps.phone.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var d = phoneInput.value.replace(/\D/g, "");
    if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === "0") d = d.slice(1);
    if (!/^[6-9]\d{9}$/.test(d)) { error("phone", "Please enter a valid 10-digit Indian mobile number."); phoneInput.focus(); return; }
    phone = d;
    wait(steps.phone, true);
    A.requestOtp(phone).then(function (r) {
      wait(steps.phone, false);
      $("[data-phone-label]").textContent = A.formatPhone(phone);
      showPreviewCode(r);
      clearBoxes();
      show("otp");
      startTimer();
    }).catch(function (err) { wait(steps.phone, false); error("phone", err.message || "We couldn't send the code. Please try again."); });
  });

  function showPreviewCode(r) {
    var box = $("[data-preview-code]");
    if (r && r.previewCode) { box.innerHTML = "Preview code: <strong>" + r.previewCode + "</strong>"; box.hidden = false; }
    else box.hidden = true;
  }

  /* 2. Six-digit code: one box per digit, typing moves along, pasting or autofill fills them all. */
  var boxes = $$(".otp-box", steps.otp);
  function code() { return boxes.map(function (b) { return b.value; }).join(""); }
  function clearBoxes() { boxes.forEach(function (b) { b.value = ""; }); }
  function fill(digits, from) {
    digits.slice(0, boxes.length - from).split("").forEach(function (ch, k) { boxes[from + k].value = ch; });
    boxes[Math.min(from + digits.length, boxes.length - 1)].focus();
    if (code().length === boxes.length) verify();
  }
  boxes.forEach(function (b, i) {
    b.addEventListener("input", function () {
      var v = b.value.replace(/\D/g, "");
      error("otp", "");
      if (v.length > 1) { b.value = ""; fill(v, i); return; }
      b.value = v;
      if (v && i < boxes.length - 1) boxes[i + 1].focus();
      if (code().length === boxes.length) verify();
    });
    b.addEventListener("keydown", function (e) {
      if (e.key === "Backspace" && !b.value && i > 0) { e.preventDefault(); boxes[i - 1].value = ""; boxes[i - 1].focus(); }
      else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); boxes[i - 1].focus(); }
      else if (e.key === "ArrowRight" && i < boxes.length - 1) { e.preventDefault(); boxes[i + 1].focus(); }
    });
    b.addEventListener("focus", function () { b.select(); });
    b.addEventListener("paste", function (e) {
      var t = ((e.clipboardData || window.clipboardData).getData("text") || "").replace(/\D/g, "");
      if (t) { e.preventDefault(); fill(t, 0); }
    });
  });
  steps.otp.addEventListener("submit", function (e) { e.preventDefault(); verify(); });
  function verify() {
    if (busy) return;
    var c = code();
    if (c.length !== boxes.length) { error("otp", "Please enter all 6 digits."); return; }
    wait(steps.otp, true);
    A.verifyOtp(phone, c).then(function (r) {
      wait(steps.otp, false);
      stopTimer();
      if (r.isNew) show("profile"); else location.replace(next);
    }).catch(function (err) {
      wait(steps.otp, false);
      error("otp", err.message);
      clearBoxes();
      boxes[0].focus();
    });
  }
  $("[data-change]").addEventListener("click", function () { stopTimer(); show("phone"); phoneInput.select(); });

  /* Resend after 30 seconds. */
  var timerEl = $("[data-timer]"), resend = $("[data-resend]");
  function startTimer() {
    var left = 30;
    stopTimer();
    resend.hidden = true; timerEl.hidden = false;
    (function tick() {
      timerEl.textContent = "Resend code in 0:" + (left < 10 ? "0" : "") + left;
      if (left-- <= 0) { timerEl.hidden = true; resend.hidden = false; return; }
      timer = setTimeout(tick, 1000);
    })();
  }
  function stopTimer() { if (timer) clearTimeout(timer); timer = null; }
  resend.addEventListener("click", function () {
    A.requestOtp(phone).then(function (r) { showPreviewCode(r); clearBoxes(); boxes[0].focus(); startTimer(); });
  });

  /* 3. New numbers: a short profile, then on to the page they came for. */
  var f = steps.profile.elements, minor = $("[data-minor]");
  steps.profile.addEventListener("input", function () { error("profile", ""); });
  f.age.addEventListener("input", function () { var v = +f.age.value; minor.hidden = !(v > 0 && v < 18); });
  steps.profile.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    if (!steps.profile.checkValidity()) {
      error("profile", !f.consent.checked && f.name.value && f.age.value ? "Please agree to the Terms of Service and Privacy Policy to continue."
                                                                         : "Please add your name and age.");
      steps.profile.reportValidity();
      return;
    }
    wait(steps.profile, true);
    A.saveProfile({ name: f.name.value.trim(), email: f.email.value.trim(), age: f.age.value, gender: f.gender.value,
                    occupation: f.occupation.value.trim(), consentAt: new Date().toISOString() })
      .then(function () { location.replace(next); })
      .catch(function (err) { wait(steps.profile, false); error("profile", err.message); });
  });

  show("phone");
})();
