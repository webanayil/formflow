// Local symmetric encryption for profile data.
// Uses AES-256-GCM (authenticated encryption) with a PBKDF2-derived key.
// The master password and derived key are never persisted; only the
// salt / IV / ciphertext are stored in chrome.storage.local.

(function (root) {
  "use strict";

  const subtle = (root.crypto || globalThis.crypto).subtle;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const PBKDF2_ITERATIONS = 250000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;

  function toBase64(bytes) {
    let bin = "";
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  async function deriveKey(password, salt) {
    const baseKey = await subtle.importKey(
      "raw",
      enc.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  // Encrypt an arbitrary JSON-serialisable object with the master password.
  // Returns a self-describing payload safe to store.
  async function encrypt(obj, password) {
    const salt = root.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = root.crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(password, salt);
    const plaintext = enc.encode(JSON.stringify(obj));
    const ciphertext = await subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plaintext);
    return {
      v: 1,
      alg: "AES-256-GCM",
      kdf: "PBKDF2-SHA256",
      iterations: PBKDF2_ITERATIONS,
      salt: toBase64(salt),
      iv: toBase64(iv),
      data: toBase64(ciphertext)
    };
  }

  // Decrypt a payload produced by encrypt(). Throws on wrong password
  // (GCM authentication failure) or malformed input.
  async function decrypt(payload, password) {
    if (!payload || !payload.salt || !payload.iv || !payload.data) {
      throw new Error("Malformed encrypted payload");
    }
    const salt = fromBase64(payload.salt);
    const iv = fromBase64(payload.iv);
    const key = await deriveKey(password, salt);
    const plaintext = await subtle.decrypt(
      { name: "AES-GCM", iv: iv },
      key,
      fromBase64(payload.data)
    );
    return JSON.parse(dec.decode(plaintext));
  }

  const FormFlow = root.FormFlow || {};
  FormFlow.crypto = { encrypt: encrypt, decrypt: decrypt };
  root.FormFlow = FormFlow;
})(typeof self !== "undefined" ? self : this);
