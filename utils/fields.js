// Shared field definitions and matching rules.
// Loaded both as a content script (isolated world) and in extension pages.
// Everything is namespaced under globalThis.FormFlow to avoid collisions.

(function (root) {
  "use strict";

  // Canonical profile fields grouped by module (see PRD 3.1).
  // `key` is the stable identifier stored in profiles and domain templates.
  // `patterns` are matched (case-insensitive) against an element's
  // name / id / placeholder / aria-label / adjacent <label> text.
  const FIELD_DEFS = [
    // Modulo A - Identificacion
    { key: "nombre", label: "Nombre", module: "Identificación", patterns: ["nombre", "first[_-]?name", "firstname", "given[_-]?name", "\\bfname\\b"] },
    { key: "apellidos", label: "Apellidos", module: "Identificación", patterns: ["apellidos?", "last[_-]?name", "lastname", "surname", "family[_-]?name", "\\blname\\b"] },
    { key: "tipo_documento", label: "Tipo de documento", module: "Identificación", patterns: ["tipo[_-]?doc", "doc[_-]?type", "id[_-]?type"] },
    { key: "documento_identidad", label: "Número de documento", module: "Identificación", patterns: ["dni", "nie", "nif", "documento", "num[_-]?doc", "id[_-]?number", "identity", "passport", "pasaporte"] },

    // Modulo B - Contacto
    { key: "email", label: "Email", module: "Contacto", patterns: ["e[-_]?mail", "correo"] },
    { key: "telefono", label: "Teléfono", module: "Contacto", patterns: ["tel[eé]fono", "\\btel\\b", "phone", "mobile", "m[oó]vil", "celular"] },
    { key: "direccion", label: "Dirección", module: "Contacto", patterns: ["direcci[oó]n", "address", "\\bcalle\\b", "street", "domicilio"] },
    { key: "codigo_postal", label: "Código postal", module: "Contacto", patterns: ["c[oó]digo[_-]?postal", "\\bcp\\b", "zip", "postal[_-]?code", "postcode"] }
  ];

  const FIELD_MAP = FIELD_DEFS.reduce(function (acc, def) {
    acc[def.key] = def;
    return acc;
  }, {});

  // Precompile regexes once.
  const COMPILED = FIELD_DEFS.map(function (def) {
    return {
      key: def.key,
      regexes: def.patterns.map(function (p) { return new RegExp(p, "i"); })
    };
  });

  function humanizeKey(key) {
    if (FIELD_MAP[key]) return FIELD_MAP[key].label;
    return key;
  }

  const FormFlow = root.FormFlow || {};
  FormFlow.FIELD_DEFS = FIELD_DEFS;
  FormFlow.FIELD_MAP = FIELD_MAP;
  FormFlow.COMPILED_RULES = COMPILED;
  FormFlow.humanizeKey = humanizeKey;
  root.FormFlow = FormFlow;
})(typeof self !== "undefined" ? self : this);
