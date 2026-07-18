#!/usr/bin/env node
"use strict";

// Lightweight validation: JSON parses + every .js passes a syntax check.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
let failed = false;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) checkJs(full);
    else if (entry.name.endsWith(".json")) checkJson(full);
  }
}

function checkJs(file) {
  const src = fs.readFileSync(file, "utf8");
  try {
    new vm.Script(src, { filename: file });
    console.log("OK   " + path.relative(root, file));
  } catch (e) {
    failed = true;
    console.error("FAIL " + path.relative(root, file) + " :: " + e.message);
  }
}

function checkJson(file) {
  try {
    JSON.parse(fs.readFileSync(file, "utf8"));
    console.log("OK   " + path.relative(root, file));
  } catch (e) {
    failed = true;
    console.error("FAIL " + path.relative(root, file) + " :: " + e.message);
  }
}

walk(root);
if (failed) {
  console.error("\nValidation failed.");
  process.exit(1);
}
console.log("\nAll files valid.");
