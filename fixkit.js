// Tools for fixing: patch one exact piece of code, and run one user report in a fresh Node.js (so the fix is really loaded).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = __dirname;

function patch(file, oldText, newText) {   // replace the buggy code with the fix in one file. Safe to run twice.
  const p = path.join(ROOT, file); const s = fs.readFileSync(p, 'utf8');
  if (s.includes(newText)) return 'already fixed';
  if (!s.includes(oldText)) return 'the code was changed by hand: fix it yourself, then run the report';
  fs.writeFileSync(p, s.replace(oldText, () => newText));
  return 'fixed';
}

function reportOk(id) {                      // true when user report id behaves right now
  return spawnSync(process.execPath, [path.join(ROOT, 'reports.js'), id], { cwd: ROOT, encoding: 'utf8' }).status === 0;
}

module.exports = { patch, reportOk };
