"use strict";

const FF = self.FormFlow;

const views = {
  onboarding: document.getElementById("view-onboarding"),
  unlock: document.getElementById("view-unlock"),
  manager: document.getElementById("view-manager")
};

let state = { password: null, profiles: [], selectedId: null };
let obPassword = null;

function show(name) {
  Object.keys(views).forEach(function (k) {
    views[k].classList.toggle("hidden", k !== name);
  });
}

function uuid() {
  if (self.crypto && self.crypto.randomUUID) return self.crypto.randomUUID();
  return "p_" + Date.now() + "_" + Math.random().toString(16).slice(2);
}

// ---- shared form helpers -----------------------------------------------

function groupedDefs() {
  const groups = [];
  const index = {};
  FF.FIELD_DEFS.forEach(function (d) {
    if (!(d.module in index)) {
      index[d.module] = groups.length;
      groups.push({ module: d.module, fields: [] });
    }
    groups[index[d.module]].fields.push(d);
  });
  return groups;
}

function renderStandardFields(container, data) {
  data = data || {};
  container.innerHTML = "";
  groupedDefs().forEach(function (g) {
    const wrap = document.createElement("div");
    wrap.className = "ff-module";
    const h = document.createElement("h3");
    h.textContent = g.module;
    wrap.appendChild(h);
    const grid = document.createElement("div");
    grid.className = "ff-grid";
    g.fields.forEach(function (def) {
      const cell = document.createElement("div");
      const lbl = document.createElement("label");
      lbl.className = "ff-label";
      lbl.textContent = def.label;
      const inp = document.createElement("input");
      inp.className = "ff-input";
      inp.type = "text";
      inp.setAttribute("data-fkey", def.key);
      inp.value = data[def.key] || "";
      cell.appendChild(lbl);
      cell.appendChild(inp);
      grid.appendChild(cell);
    });
    wrap.appendChild(grid);
    container.appendChild(wrap);
  });
}

function readStandardFields(container) {
  const out = {};
  container.querySelectorAll("[data-fkey]").forEach(function (inp) {
    const v = inp.value.trim();
    if (v) out[inp.getAttribute("data-fkey")] = v;
  });
  return out;
}

function addCustomRow(listEl, c) {
  c = c || { key: "", label: "", value: "" };
  const row = document.createElement("div");
  row.className = "ff-custom-row";
  row.innerHTML =
    '<input class="ff-input" data-crole="key" placeholder="key (e.g. num_expediente)" />' +
    '<input class="ff-input" data-crole="value" placeholder="value" />' +
    '<button class="ff-icon-btn" title="Remove">&times;</button>';
  row.querySelector('[data-crole="key"]').value = c.key || "";
  row.querySelector('[data-crole="value"]').value = c.value || "";
  row.querySelector(".ff-icon-btn").addEventListener("click", function () { row.remove(); });
  listEl.appendChild(row);
}

function readCustomRows(listEl) {
  const out = [];
  listEl.querySelectorAll(".ff-custom-row").forEach(function (row) {
    const key = row.querySelector('[data-crole="key"]').value.trim();
    const value = row.querySelector('[data-crole="value"]').value;
    if (key) out.push({ key: key, label: key, value: value });
  });
  return out;
}

// ---- onboarding ---------------------------------------------------------

function buildOnboardingForm() {
  const host = document.getElementById("ob-form");
  host.innerHTML =
    '<label class="ff-label">Profile name</label>' +
    '<input id="ob-name" class="ff-input" type="text" value="Personal" />' +
    '<div id="ob-standard"></div>' +
    '<div class="ff-custom">' +
    '  <div class="ff-custom-head"><span>Custom fields (Module C)</span>' +
    '  <button id="ob-add-custom" class="ff-btn ff-btn-ghost ff-btn-sm" type="button">+ Add field</button></div>' +
    '  <div id="ob-custom-list"></div>' +
    "</div>";
  renderStandardFields(document.getElementById("ob-standard"), {});
  document.getElementById("ob-add-custom").addEventListener("click", function () {
    addCustomRow(document.getElementById("ob-custom-list"), null);
  });
}

function setStep(n) {
  document.getElementById("ob-step-1").classList.toggle("hidden", n !== 1);
  document.getElementById("ob-step-2").classList.toggle("hidden", n !== 2);
  document.querySelectorAll(".ff-step").forEach(function (s) {
    s.classList.toggle("active", s.getAttribute("data-step") === String(n));
  });
}

function onboardingNext() {
  const pw = document.getElementById("ob-pw").value;
  const pw2 = document.getElementById("ob-pw2").value;
  const err = document.getElementById("ob-pw-error");
  err.classList.add("hidden");
  if (pw.length < 8) {
    err.textContent = "Password must be at least 8 characters.";
    err.classList.remove("hidden");
    return;
  }
  if (pw !== pw2) {
    err.textContent = "Passwords do not match.";
    err.classList.remove("hidden");
    return;
  }
  obPassword = pw;
  setStep(2);
}

async function onboardingFinish() {
  const profile = {
    id: uuid(),
    name: document.getElementById("ob-name").value.trim() || "Personal",
    data: readStandardFields(document.getElementById("ob-standard")),
    custom: readCustomRows(document.getElementById("ob-custom-list"))
  };
  await FF.storage.initVault(obPassword, profile);
  state.password = obPassword;
  state.profiles = [profile];
  state.selectedId = profile.id;
  obPassword = null;
  history.replaceState(null, "", location.pathname);
  renderList();
  selectProfile(profile.id);
  show("manager");
}

// ---- manager ------------------------------------------------------------

async function unlockManager() {
  const pw = document.getElementById("mgr-pw").value;
  const err = document.getElementById("mgr-pw-error");
  err.classList.add("hidden");
  if (!(await FF.storage.verifyPassword(pw))) {
    err.classList.remove("hidden");
    return;
  }
  state.password = pw;
  state.profiles = await FF.storage.getProfiles(pw);
  const meta = await FF.storage.getMeta();
  state.selectedId = meta.activeProfileId || (state.profiles[0] && state.profiles[0].id);
  renderList();
  if (state.selectedId) selectProfile(state.selectedId);
  show("manager");
}

function renderList() {
  const list = document.getElementById("mgr-list");
  list.innerHTML = "";
  state.profiles.forEach(function (p) {
    const li = document.createElement("li");
    li.textContent = p.name;
    li.classList.toggle("active", p.id === state.selectedId);
    li.addEventListener("click", function () { selectProfile(p.id); });
    list.appendChild(li);
  });
}

function selectProfile(id) {
  state.selectedId = id;
  const p = state.profiles.find(function (x) { return x.id === id; });
  if (!p) return;
  document.getElementById("ed-name").value = p.name || "";
  renderStandardFields(document.getElementById("ed-form"), p.data || {});
  const list = document.getElementById("ed-custom-list");
  list.innerHTML = "";
  (p.custom || []).forEach(function (c) { addCustomRow(list, c); });
  document.getElementById("ed-status").classList.add("hidden");
  renderList();
}

function setEditorStatus(msg, kind) {
  const el = document.getElementById("ed-status");
  el.textContent = msg;
  el.className = "ff-status" + (kind ? " " + kind : "");
  el.classList.remove("hidden");
}

async function saveEditor() {
  const p = state.profiles.find(function (x) { return x.id === state.selectedId; });
  if (!p) return;
  p.name = document.getElementById("ed-name").value.trim() || "Untitled";
  p.data = readStandardFields(document.getElementById("ed-form"));
  p.custom = readCustomRows(document.getElementById("ed-custom-list"));
  await FF.storage.saveProfiles(state.profiles, state.password);
  renderList();
  setEditorStatus("Saved.", "ok");
}

async function addProfile() {
  const p = { id: uuid(), name: "New profile", data: {}, custom: [] };
  state.profiles.push(p);
  await FF.storage.saveProfiles(state.profiles, state.password);
  selectProfile(p.id);
}

async function deleteProfile() {
  if (state.profiles.length <= 1) {
    setEditorStatus("You must keep at least one profile.", "err");
    return;
  }
  state.profiles = state.profiles.filter(function (x) { return x.id !== state.selectedId; });
  await FF.storage.saveProfiles(state.profiles, state.password);
  const meta = await FF.storage.getMeta();
  if (meta.activeProfileId === state.selectedId) {
    await FF.storage.setActiveProfile(state.profiles[0].id);
  }
  selectProfile(state.profiles[0].id);
}

// ---- init ---------------------------------------------------------------

async function init() {
  buildOnboardingForm();

  document.getElementById("ob-next").addEventListener("click", onboardingNext);
  document.getElementById("ob-back").addEventListener("click", function () { setStep(1); });
  document.getElementById("ob-finish").addEventListener("click", onboardingFinish);
  document.getElementById("mgr-unlock").addEventListener("click", unlockManager);
  document.getElementById("mgr-pw").addEventListener("keydown", function (e) {
    if (e.key === "Enter") unlockManager();
  });
  document.getElementById("ed-save").addEventListener("click", saveEditor);
  document.getElementById("ed-add-custom").addEventListener("click", function () {
    addCustomRow(document.getElementById("ed-custom-list"), null);
  });
  document.getElementById("mgr-add").addEventListener("click", addProfile);
  document.getElementById("ed-delete").addEventListener("click", deleteProfile);

  if (!(await FF.storage.isInitialized())) {
    setStep(1);
    show("onboarding");
    document.getElementById("ob-pw").focus();
  } else {
    show("unlock");
    document.getElementById("mgr-pw").focus();
  }
}

init();
