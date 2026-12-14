#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

for tool in git node; do
  if ! command -v "$tool" >/dev/null; then
    printf 'PlumePilot richiede %s nel PATH.\n' "$tool" >&2
    exit 1
  fi
done

git rev-parse --is-inside-work-tree >/dev/null
node <<'NODE'
const { readFileSync } = require('node:fs');

if (process.versions.node.split('.')[0] !== '24') {
  console.error(`PlumePilot richiede Node.js 24.x. Versione trovata: ${process.version}.`);
  process.exit(1);
}

const { version } = JSON.parse(readFileSync('manifest.json', 'utf8'));
const JSZip = require('./vendor/jszip.js');
console.log(`PlumePilot ${version}, Node.js ${process.version}, JSZip ${JSZip.version}.`);
NODE
