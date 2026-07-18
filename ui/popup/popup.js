"use strict";

const FF = self.FormFlow;
const SESSION_KEY = "ff_session";

const views = {
  setup: document.getElementById("view-setup"),
  unlock: document.getElementById("view-unlock"),
  main: document.getElementById("view-main")
};

// In-popup unlocked state.
let state = { password: null, profiles: [], activeId: null };

function show(name) {
  Object.keys(views).forEach(function (k) {
    views[k].classList.toggle("hidden", k !== name);
  });
}

function setStatus(msg, kind) {
  const el = document.getElementById("status");
  el.textContent = msg;
  el.className = "ff-status" + (kind ? " " + kind : "");
  el.classList.remove("hidden");
}

// ---- chrome API promise helpers ----------------------------------------

function activeTab() {
  return new Promise(function (resolve) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      resolve(tabs && tabs[0]);
    });
  });
}

function sendToTab(tabId, msg) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.sendMessage(tabId, msg, function (resp) {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(resp);
      }
    });
  });
}

function sessionGet() {
  return new Promise(function (resolve) {
    if (!chrome.storage.session) return resolve(null);
    chrome.storage.session.get(SESSION_KEY, function (res) {
      resolve((res && res[SESSION_KEY]) || null);
    });
  });
}

function sessionSet(payload) {
  return new Promise(function (resolve) {
    if (!chrome.storage.session) return resolve();
    chrome.storage.session.set({ [SESSION_KEY]: payload }, resolve);
  });
}

function sessionClear() {
  return new Promise(function (resolve) {
    if (!chrome.storage.session) return resolve();
    chrome.storage.session.remove(SESSION_KEY, resolve);
  });
}

// ---- profile helpers ----------------------------------------------------

function activeProfile() {
  return state.profiles.find(function (p) { return p.id === state.activeId; }) || state.profiles[0];
}

// Flatten a profile's standard + custom fields into { key: value }.
function valueMap(profile) {
  const out = Object.assign({}, profile.data || {});
  (profile.custom || []).forEach(function (c) {
    if (c && c.key) out[c.key] = c.value;
  });
  return out;
}

// Field list for the manual-mapping menu: standard defs + this profile's custom keys.
function mappingFields(profile) {
  const fields = FF.FIELD_DEFS.map(function (d) { return { key: d.key, label: d.label }; });
  (profile.custom || []).forEach(function (c) {
    if (c && c.key) fields.push({ key: c.key, label: c.label || c.key });
  });
  return fields;
}

function renderProfiles() {
  const sel = document.getElementById("profile-select");
  sel.innerHTML = "";
  state.profiles.forEach(function (p) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    sel.appendChild(opt);
  });
  sel.value = state.activeId;
}

// ---- unlock flow --------------------------------------------------------

async function enterMain() {
  const meta = await FF.storage.getMeta();
  state.activeId = meta.activeProfileId || (state.profiles[0] && state.profiles[0].id);
  renderProfiles();
  show("main");
}

async function init() {
  if (!(await FF.storage.isInitialized())) {
    show("setup");
    return;
  }
  const cached = await sessionGet();
  if (cached && cached.profiles) {
    state.password = cached.password;
    state.profiles = cached.profiles;
    await enterMain();
    return;
  }
  show("unlock");
  document.getElementById("unlock-pw").focus();
}

async function unlock() {
  const pw = document.getElementById("unlock-pw").value;
  const err = document.getElementById("unlock-error");
  err.classList.add("hidden");
  if (!(await FF.storage.verifyPassword(pw))) {
    err.classList.remove("hidden");
    return;
  }
  state.password = pw;
  state.profiles = await FF.storage.getProfiles(pw);
  if (document.getElementById("unlock-remember").checked) {
    await sessionSet({ password: pw, profiles: state.profiles });
  }
  await enterMain();
}

// ---- actions ------------------------------------------------------------

async function doFill() {
  setStatus("Scanning page…");
  const tab = await activeTab();
  if (!tab || !/^https?:/i.test(tab.url || "")) {
    setStatus("FormFlow can't run on this page.", "err");
    return;
  }
  const profile = activeProfile();
  const values = valueMap(profile);
  let hostname = "";
  try { hostname = new URL(tab.url).hostname; } catch (e) {}

  let detected = {};
  try {
    const resp = await sendToTab(tab.id, { type: "FF_SCAN" });
    detected = (resp && resp.detected) || {};
  } catch (e) {
    setStatus("Can't reach this page. Try reloading it.", "err");
    return;
  }

  const template = await FF.storage.getTemplate(hostname);
  const mapping = [];
  Object.keys(values).forEach(function (key) {
    const value = values[key];
    if (value === undefined || value === null || value === "") return;
    const selector = (template && template[key]) || (detected[key] && detected[key].selector);
    if (selector) mapping.push({ selector: selector, value: String(value) });
  });

  if (mapping.length === 0) {
    setStatus("No matching fields found. Use “Map fields” to link them.", "warn");
    return;
  }

  try {
    const resp = await sendToTab(tab.id, { type: "FF_FILL", mapping: mapping });
    const filled = (resp.results || []).filter(function (r) { return r.filled; }).length;
    setStatus("Filled " + filled + " of " + mapping.length + " fields.", filled ? "ok" : "warn");
  } catch (e) {
    setStatus("Fill failed: " + e.message, "err");
  }
}

async function doMap() {
  const tab = await activeTab();
  if (!tab || !/^https?:/i.test(tab.url || "")) {
    setStatus("FormFlow can't run on this page.", "err");
    return;
  }
  try {
    await sendToTab(tab.id, { type: "FF_START_MAPPING", fields: mappingFields(activeProfile()) });
    setStatus("Mapping mode on. Click fields on the page.", "ok");
    self.close();
  } catch (e) {
    setStatus("Can't reach this page. Try reloading it.", "err");
  }
}

// ---- wiring -------------------------------------------------------------

document.getElementById("btn-open-onboarding").addEventListener("click", function () {
  chrome.tabs.create({ url: chrome.runtime.getURL("ui/dashboard/dashboard.html#onboarding") });
});
document.getElementById("btn-unlock").addEventListener("click", unlock);
document.getElementById("unlock-pw").addEventListener("keydown", function (e) {
  if (e.key === "Enter") unlock();
});
document.getElementById("profile-select").addEventListener("change", async function (e) {
  state.activeId = e.target.value;
  await FF.storage.setActiveProfile(state.activeId);
  const cached = await sessionGet();
  if (cached) { cached.profiles = state.profiles; await sessionSet(cached); }
});
document.getElementById("btn-fill").addEventListener("click", doFill);
document.getElementById("btn-map").addEventListener("click", doMap);
document.getElementById("btn-dashboard").addEventListener("click", function () {
  chrome.runtime.openOptionsPage();
});
document.getElementById("btn-lock").addEventListener("click", async function () {
  await sessionClear();
  state = { password: null, profiles: [], activeId: null };
  document.getElementById("unlock-pw").value = "";
  show("unlock");
});

init();
