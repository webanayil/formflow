# FormFlow Engine

A personal, local-first **form autofill** extension for Chrome (Manifest V3). It
stores your data encrypted on-device and fills forms **only when you click the
button** — like a password manager, but for arbitrary form fields.

## What it does

- **Encrypted local profiles** — AES-256-GCM, key derived from your master
  password via PBKDF2 (250k iterations). The password and key are never stored
  or transmitted; only salt/IV/ciphertext live in `chrome.storage.local`.
- **Onboarding wizard** — set a master password and create your first profile
  (Identification / Contact / free custom key-value fields).
- **Multiple profiles** — switch the active identity instantly from the popup.
- **Algorithmic field detection** — `content/tracker.js` scans `input`,
  `select`, and `textarea` elements and scores matches against `name`, `id`,
  `placeholder`, `aria-label`, `autocomplete`, and adjacent `<label>` text using
  deterministic regex rules.
- **Manual visual mapping** — if auto-detection misses a field, click fields on
  the page to bind them; the mapping is saved per-domain (selectors only, no
  personal data).
- **Precision injection** — `content/engine.js` sets the value via the native
  property setter and dispatches `input` / `change` / `blur` so React / Vue /
  Angular pick up the change.

## What it deliberately does NOT do

This project was scoped to a personal autofill helper. It intentionally omits
the automation described in the original PRD's background orchestrator:

- **No autonomous polling / retry loop** and no automatic page reloading.
- **No anti-bot / protection bypass.** Fields are only filled on explicit user
  action in the active tab.
- **No form submission** — you always review and submit yourself.
- **No email/SMTP alerting** and no background acquisition of scarce resources.

These were removed because automatically acquiring limited resources
(appointments, tickets, …) and circumventing sites' anti-automation controls is
abusive and, for tickets/appointments, illegal in many jurisdictions.

## Project structure

```
formflow-engine/
├── manifest.json
├── background/service_worker.js   # opens onboarding on install; no autonomous loop
├── content/
│   ├── tracker.js                 # DOM scanner + matcher + manual mapping UI
│   └── engine.js                  # value injector + message router
├── ui/
│   ├── popup/                     # unlock, profile switch, "Autofill this page"
│   └── dashboard/                 # onboarding wizard + profile management
├── utils/
│   ├── fields.js                  # field definitions + matching rules
│   ├── crypto.js                  # AES-256-GCM + PBKDF2
│   └── storage.js                 # chrome.storage.local wrapper
└── icons/
```

## Install (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. The onboarding wizard opens automatically. Set a master password and create a
   profile.
5. On any form page, open the popup and click **Autofill this page**. If a field
   isn't detected, click **Map fields on this page** and bind it manually.

## Security notes

- Data at rest is encrypted; the master password is required to decrypt.
- Content scripts run in Chrome's isolated world, so page scripts can't read the
  extension's in-memory profile data.
- Domain templates store CSS selectors only, never personal data.
- Optional "keep unlocked this browser session" caches decrypted profiles in
  `chrome.storage.session` (in-memory, cleared when the browser closes).

## Development

```
npm run validate   # syntax-checks all JS and manifest.json
```

There is a demo form at `test/sample-form.html` for local verification.
