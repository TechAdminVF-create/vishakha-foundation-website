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
  var country = $("#auth-country"), INDIA = "IN";
  var KEEP_ZERO = ["225", "242", "39", "378"];   // here a leading 0 is part of the number, not a prefix for local calls
  function showCountry() {
    var o = country.options[country.selectedIndex];
    $("[data-cc]", steps.phone).textContent = "+" + o.getAttribute("data-cc");
    phoneInput.placeholder = o.value === INDIA ? "98765 43210" : "Mobile number";
  }
  country.addEventListener("change", function () { error("phone", ""); showCountry(); phoneInput.focus(); });
  showCountry();   // a browser may restore an earlier choice

  /* What was typed → { phone } (10 digits for India, "+44 7700900123" for others) or { error }.
     A number typed or pasted with + or 00 in front picks its own country. */
  function readNumber(text) {
    text = text.trim();
    var d = text.replace(/\D/g, ""), full = /^\(?\+/.test(text) || /^00/.test(d);
    if (/^00/.test(d)) d = d.slice(2);
    if (full) {
      var best = null, now = country.options[country.selectedIndex];
      [now].concat($$("option", country).sort(function (a, b) { return main(b) - main(a); })).forEach(function (o) {
        var cc = o.getAttribute("data-cc");
        if (d.indexOf(cc) === 0 && (!best || cc.length > best.getAttribute("data-cc").length)) best = o;
      });
      if (!best) return { error: "We can't send codes to that country code. Please check the number." };
      best.selected = true;
      showCountry();
      d = d.slice(best.getAttribute("data-cc").length);
    }
    var o = country.options[country.selectedIndex], cc = o.getAttribute("data-cc");
    var min = +o.getAttribute("data-min"), max = +o.getAttribute("data-max");
    function local(n) { return KEEP_ZERO.indexOf(cc) < 0 ? n.replace(/^0+/, "") : n; }
    d = local(d);
    if (d.length > max && d.indexOf(cc) === 0) d = local(d.slice(cc.length));
    if (o.value === INDIA) return /^[6-9]\d{9}$/.test(d) ? { phone: d } : { error: "Please enter a valid 10-digit Indian mobile number." };
    if (d.length < min || d.length > max || (cc + d).length > 15) {
      return { error: "Please check the number. It doesn't look right for " + o.text.replace(/ \(\+\d+\)$/, "") + "." };
    }
    return { phone: "+" + cc + " " + d };
  }
  function main(o) { return ["US", "GB", "RU"].indexOf(o.value) < 0 ? 0 : 1; }   // several places share +1, +44 and +7
  steps.phone.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var typed = readNumber(phoneInput.value);
    if (typed.error) { error("phone", typed.error); phoneInput.focus(); return; }
    phone = typed.phone;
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
