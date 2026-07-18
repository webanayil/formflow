// Unified persistence wrapper over chrome.storage.local.
//
// Storage layout:
//   ff_meta      -> { verifier, activeProfileId }  (verifier = encrypted token
//                    used to validate the master password without storing it)
//   ff_profiles  -> encrypted payload of { profiles: [ {id, name, data{}} ] }
//   ff_templates -> { "<hostname>": { "<fieldKey>": "<selector>" } }  (plain;
//                    contains only CSS selectors, never personal data)

(function (root) {
  "use strict";

  const KEY_META = "ff_meta";
  const KEY_PROFILES = "ff_profiles";
  const KEY_TEMPLATES = "ff_templates";
  const VERIFIER_TOKEN = "formflow-verifier-v1";

  function area() {
    return (root.chrome || globalThis.chrome).storage.local;
  }

  function getRaw(keys) {
    return new Promise(function (resolve) {
      area().get(keys, function (res) { resolve(res || {}); });
    });
  }

  function setRaw(obj) {
    return new Promise(function (resolve) {
      area().set(obj, function () { resolve(); });
    });
  }

  async function isInitialized() {
    const res = await getRaw(KEY_META);
    return !!(res[KEY_META] && res[KEY_META].verifier);
  }

  // Create the vault: derive verifier + store the first profile, all encrypted.
  async function initVault(password, firstProfile) {
    const cryptoApi = root.FormFlow.crypto;
    const verifier = await cryptoApi.encrypt({ token: VERIFIER_TOKEN }, password);
    const profiles = [firstProfile];
    const enc = await cryptoApi.encrypt({ profiles: profiles }, password);
    await setRaw({
      [KEY_META]: { verifier: verifier, activeProfileId: firstProfile.id },
      [KEY_PROFILES]: enc
    });
  }

  // Returns true if the password decrypts the verifier token.
  async function verifyPassword(password) {
    const res = await getRaw(KEY_META);
    const meta = res[KEY_META];
    if (!meta || !meta.verifier) return false;
    try {
      const out = await root.FormFlow.crypto.decrypt(meta.verifier, password);
      return out && out.token === VERIFIER_TOKEN;
    } catch (e) {
      return false;
    }
  }

  async function getProfiles(password) {
    const res = await getRaw(KEY_PROFILES);
    if (!res[KEY_PROFILES]) return [];
    const out = await root.FormFlow.crypto.decrypt(res[KEY_PROFILES], password);
    return (out && out.profiles) || [];
  }

  async function saveProfiles(profiles, password) {
    const enc = await root.FormFlow.crypto.encrypt({ profiles: profiles }, password);
    await setRaw({ [KEY_PROFILES]: enc });
  }

  async function getMeta() {
    const res = await getRaw(KEY_META);
    return res[KEY_META] || {};
  }

  async function setActiveProfile(id) {
    const meta = await getMeta();
    meta.activeProfileId = id;
    await setRaw({ [KEY_META]: meta });
  }

  async function getTemplates() {
    const res = await getRaw(KEY_TEMPLATES);
    return res[KEY_TEMPLATES] || {};
  }

  async function getTemplate(hostname) {
    const all = await getTemplates();
    return all[hostname] || {};
  }

  async function saveTemplateEntry(hostname, fieldKey, selector) {
    const all = await getTemplates();
    if (!all[hostname]) all[hostname] = {};
    all[hostname][fieldKey] = selector;
    await setRaw({ [KEY_TEMPLATES]: all });
  }

  async function saveTemplate(hostname, mapping) {
    const all = await getTemplates();
    all[hostname] = mapping;
    await setRaw({ [KEY_TEMPLATES]: all });
  }

  const FormFlow = root.FormFlow || {};
  FormFlow.storage = {
    isInitialized: isInitialized,
    initVault: initVault,
    verifyPassword: verifyPassword,
    getProfiles: getProfiles,
    saveProfiles: saveProfiles,
    getMeta: getMeta,
    setActiveProfile: setActiveProfile,
    getTemplates: getTemplates,
    getTemplate: getTemplate,
    saveTemplateEntry: saveTemplateEntry,
    saveTemplate: saveTemplate
  };
  root.FormFlow = FormFlow;
})(typeof self !== "undefined" ? self : this);
