// Precision injector + content-script message router.
//
// Fills form fields only when the user explicitly triggers a fill from the
// popup. There is no autonomous loop, no page reloading, no submission, and no
// alerting. One fill = one user action.

(function (root) {
  "use strict";

  const FormFlow = root.FormFlow || {};

  // Assign a value natively (bypassing React/Vue value shadowing) and dispatch
  // the standard lifecycle events so frameworks pick up the change. This is the
  // same technique password managers use for autofill.
  function injectValue(el, value) {
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    const proto =
      tag === "textarea" ? root.HTMLTextAreaElement.prototype :
      tag === "select" ? root.HTMLSelectElement.prototype :
      root.HTMLInputElement.prototype;

    el.focus();
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }

    ["input", "change"].forEach(function (name) {
      el.dispatchEvent(new Event(name, { bubbles: true, cancelable: true }));
    });
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    return true;
  }

  // mapping: [{ selector, value }]. Returns per-field fill status.
  function fill(mapping) {
    const results = [];
    (mapping || []).forEach(function (entry) {
      let el = null;
      try {
        el = document.querySelector(entry.selector);
      } catch (e) {
        el = null;
      }
      const ok = el ? injectValue(el, entry.value) : false;
      results.push({ selector: entry.selector, filled: ok });
    });
    return results;
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return false;

    switch (msg.type) {
      case "FF_PING":
        sendResponse({ ok: true, hostname: location.hostname });
        return false;

      case "FF_SCAN":
        sendResponse({ ok: true, detected: FormFlow.tracker.scan(), hostname: location.hostname });
        return false;

      case "FF_FILL":
        sendResponse({ ok: true, results: fill(msg.mapping) });
        return false;

      case "FF_START_MAPPING":
        FormFlow.tracker.startManualMapping(msg.fields || []);
        sendResponse({ ok: true });
        return false;

      case "FF_STOP_MAPPING":
        FormFlow.tracker.stopManualMapping();
        sendResponse({ ok: true });
        return false;

      default:
        return false;
    }
  });

  FormFlow.engine = { injectValue: injectValue, fill: fill };
  root.FormFlow = FormFlow;
})(typeof self !== "undefined" ? self : this);
