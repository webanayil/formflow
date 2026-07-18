// Algorithmic DOM scanner + pattern matcher + interactive manual mapping.
// Passive: it only runs when invoked via messages from the popup/dashboard.

(function (root) {
  "use strict";

  const FormFlow = root.FormFlow || {};
  const RULES = FormFlow.COMPILED_RULES || [];

  const FIELD_TAGS = ["input", "select", "textarea"];
  // input types that never hold profile-style values.
  const SKIP_INPUT_TYPES = ["hidden", "submit", "button", "reset", "image", "file", "password"];

  // Weight per source attribute; name/id are the strongest signals.
  const WEIGHTS = { name: 5, id: 5, placeholder: 3, ariaLabel: 3, label: 2, autocomplete: 4 };

  function labelTextFor(el) {
    let text = "";
    if (el.id) {
      const lbl = document.querySelector('label[for="' + cssEscape(el.id) + '"]');
      if (lbl) text += " " + lbl.textContent;
    }
    const wrap = el.closest("label");
    if (wrap) text += " " + wrap.textContent;
    return text.trim();
  }

  function cssEscape(value) {
    if (root.CSS && typeof root.CSS.escape === "function") return root.CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  }

  function collectSignals(el) {
    return {
      name: el.getAttribute("name") || "",
      id: el.id || "",
      placeholder: el.getAttribute("placeholder") || "",
      ariaLabel: el.getAttribute("aria-label") || "",
      autocomplete: el.getAttribute("autocomplete") || "",
      label: labelTextFor(el)
    };
  }

  function isEligible(el) {
    const tag = el.tagName.toLowerCase();
    if (FIELD_TAGS.indexOf(tag) === -1) return false;
    if (tag === "input") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (SKIP_INPUT_TYPES.indexOf(type) !== -1) return false;
    }
    if (el.disabled || el.readOnly) return false;
    const style = root.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return true;
  }

  // Best field key + confidence score for a single element.
  function scoreElement(signals) {
    let best = null;
    let bestScore = 0;
    for (const rule of RULES) {
      let score = 0;
      for (const src in WEIGHTS) {
        const val = signals[src];
        if (!val) continue;
        for (const rx of rule.regexes) {
          if (rx.test(val)) { score += WEIGHTS[src]; break; }
        }
      }
      if (score > bestScore) { bestScore = score; best = rule.key; }
    }
    return { key: best, score: bestScore };
  }

  function buildSelector(el) {
    if (el.id && document.querySelectorAll("#" + cssEscape(el.id)).length === 1) {
      return "#" + cssEscape(el.id);
    }
    const name = el.getAttribute("name");
    if (name) {
      const sel = el.tagName.toLowerCase() + '[name="' + name + '"]';
      if (document.querySelectorAll(sel).length === 1) return sel;
    }
    // Fallback: nth-of-type path from nearest id-bearing ancestor.
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      let part = node.tagName.toLowerCase();
      if (node.id) { parts.unshift("#" + cssEscape(node.id)); break; }
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.prototype.filter.call(parent.children, function (c) {
          return c.tagName === node.tagName;
        });
        if (sameTag.length > 1) {
          part += ":nth-of-type(" + (sameTag.indexOf(node) + 1) + ")";
        }
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(" > ");
  }

  // Auto-detect: returns { fieldKey: {selector, score} } keeping the top match.
  function scan() {
    const nodes = Array.prototype.slice.call(document.querySelectorAll(FIELD_TAGS.join(",")));
    const result = {};
    for (const el of nodes) {
      if (!isEligible(el)) continue;
      const signals = collectSignals(el);
      const { key, score } = scoreElement(signals);
      if (!key || score <= 0) continue;
      if (!result[key] || score > result[key].score) {
        result[key] = { selector: buildSelector(el), score: score };
      }
    }
    return result;
  }

  // ---- Interactive manual mapping ----------------------------------------

  let mappingState = null;

  function stopManualMapping() {
    if (!mappingState) return;
    document.removeEventListener("mouseover", mappingState.onOver, true);
    document.removeEventListener("mouseout", mappingState.onOut, true);
    document.removeEventListener("click", mappingState.onClick, true);
    if (mappingState.banner) mappingState.banner.remove();
    if (mappingState.menu) mappingState.menu.remove();
    if (mappingState.lastHi) mappingState.lastHi.style.outline = mappingState.lastOutline;
    mappingState = null;
  }

  function makeBanner(text) {
    const b = document.createElement("div");
    b.textContent = text;
    b.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#0f172a;color:#fff;" +
      "font:14px/1.4 system-ui,sans-serif;padding:10px 14px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3)";
    document.documentElement.appendChild(b);
    return b;
  }

  function showFieldMenu(x, y, fields, onPick) {
    const menu = document.createElement("div");
    menu.style.cssText =
      "position:fixed;z-index:2147483647;background:#fff;color:#0f172a;border:1px solid #cbd5e1;" +
      "border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.2);font:13px system-ui,sans-serif;" +
      "max-height:280px;overflow:auto;min-width:200px";
    menu.style.left = Math.min(x, root.innerWidth - 220) + "px";
    menu.style.top = Math.min(y, root.innerHeight - 300) + "px";
    fields.forEach(function (f) {
      const item = document.createElement("div");
      item.textContent = f.label + "  (" + f.key + ")";
      item.style.cssText = "padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f5f9";
      item.addEventListener("mouseenter", function () { item.style.background = "#eff6ff"; });
      item.addEventListener("mouseleave", function () { item.style.background = "#fff"; });
      item.addEventListener("click", function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        onPick(f.key);
      }, true);
      menu.appendChild(item);
    });
    document.documentElement.appendChild(menu);
    return menu;
  }

  // fields: [{key,label}]. Persists picks into the domain template.
  // Reports each saved mapping back to the popup via runtime message.
  function startManualMapping(fields) {
    stopManualMapping();
    const banner = makeBanner("FormFlow: click a form field to map it. Press Esc to finish.");

    function clearMenu() {
      if (mappingState && mappingState.menu) {
        mappingState.menu.remove();
        mappingState.menu = null;
      }
    }

    function onOver(e) {
      const el = e.target;
      if (!(el instanceof Element)) return;
      if (mappingState.lastHi) mappingState.lastHi.style.outline = mappingState.lastOutline;
      if (FIELD_TAGS.indexOf(el.tagName.toLowerCase()) !== -1) {
        mappingState.lastHi = el;
        mappingState.lastOutline = el.style.outline;
        el.style.outline = "2px solid #2563eb";
      }
    }
    function onOut() {}

    function onClick(e) {
      const el = e.target;
      if (mappingState.menu && mappingState.menu.contains(el)) return;
      if (!(el instanceof Element) || FIELD_TAGS.indexOf(el.tagName.toLowerCase()) === -1) return;
      e.preventDefault();
      e.stopPropagation();
      clearMenu();
      const selector = buildSelector(el);
      mappingState.menu = showFieldMenu(e.clientX, e.clientY, fields, function (fieldKey) {
        FormFlow.storage.saveTemplateEntry(location.hostname, fieldKey, selector).then(function () {
          clearMenu();
          try {
            chrome.runtime.sendMessage({ type: "FF_MAPPING_SAVED", fieldKey: fieldKey, selector: selector });
          } catch (err) { /* popup may be closed */ }
        });
      });
    }

    function onKey(e) {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", onKey, true);
        stopManualMapping();
      }
    }

    mappingState = { onOver: onOver, onOut: onOut, onClick: onClick, banner: banner, menu: null, lastHi: null, lastOutline: "" };
    document.addEventListener("mouseover", onOver, true);
    document.addEventListener("mouseout", onOut, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
  }

  FormFlow.tracker = {
    scan: scan,
    buildSelector: buildSelector,
    startManualMapping: startManualMapping,
    stopManualMapping: stopManualMapping
  };
  root.FormFlow = FormFlow;
})(typeof self !== "undefined" ? self : this);
