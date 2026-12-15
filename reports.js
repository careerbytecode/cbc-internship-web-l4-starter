// The 10 reports users sent about the Level 3 app. Each check returns true when the app behaves right.
// Run all: node reports.js   One: node reports.js B3   (exit code 0 = behaves right).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
process.chdir(ROOT);
const { RateLimit, makeKey } = require('./app/auth.js');
const { validate } = require('./app/check.js');
const { call } = require('./app/client.js');
const core = require('./app/core.js');
const { SET } = require('./app/my_set.js');
const { Metrics } = require('./app/obs.js');
const { Store } = require('./app/store.js');
const { FIELDS, sample } = core;

const fresh = (f) => { fs.mkdirSync('data', { recursive: true }); fs.rmSync(f, { force: true }); return f; };
const webApp = (opts) => require('./app/web.js').makeApp(opts);

const CHECKS = {
  B1: () => { const x = sample(SET, 0); return validate(Object.assign({}, x, { name: [1, 2] }), FIELDS)[1].length > 0; },
  B2: () => {
    const app = webApp({ dbPath: fresh('data/rep.jsonl'), keys: [makeKey()] });
    return !call(app, 'POST', '/', Object.assign({}, sample(SET, 1), { '<b>x</b>': '1' }), {}, true)[2].includes('<b>x</b>');
  },
  B3: () => {
    const old = process.env.APP_KEY; process.env.APP_KEY = '';
    try { return call(webApp({ dbPath: fresh('data/rep.jsonl') }), 'POST', '/api/predict', sample(SET, 2))[0] === 401; } finally {
      if (old === undefined) delete process.env.APP_KEY; else process.env.APP_KEY = old;
    }
  },
  B4: () => {
    let t = 0; const rl = new RateLimit(3, () => t); const first = [0, 1, 2, 3].map(() => rl.allow('k'));
    t = 61; return first.join() === 'true,true,true,false' && rl.allow('k');
  },
  B5: () => {
    const f = fresh('data/rep.jsonl'); const st = new Store(f); const x = sample(SET, 3);
    st.save(x, { label: 'a', score: 0 }); st.save(x, { label: 'b', score: 0 });
    const again = new Store(f); return again.count() === 2 && again.save(x, { label: 'c', score: 0 }) === 3;
  },
  B6: () => {
    const st = new Store(fresh('data/rep.jsonl')); const x = sample(SET, 4);
    for (let k = 0; k < 3; k++) st.save(x, { label: String(k), score: 0 });
    return st.recent(1)[0].id === 3;
  },
  B7: () => { const m = new Metrics(); m.record('GET', '/nope', 404, 1); m.record('POST', '/api/predict', 400, 1); return m.asDict().errors === 0; },
  B8: () => {
    const key = makeKey(); const real = core.predict; const web = require.resolve('./app/web.js');
    core.predict = () => { throw new Error('db password hunter2 at /srv/app/data'); };
    delete require.cache[web];
    let r;
    try { r = call(webApp({ dbPath: fresh('data/rep.jsonl'), keys: [key] }), 'POST', '/api/predict', sample(SET, 5), { 'X-API-Key': key }); } finally {
      core.predict = real; delete require.cache[web];
    }
    return r[0] === 500 && !r[2].includes('hunter2') && !r[2].includes('Error');
  },
  N1: () => {
    const key = makeKey(); const app = webApp({ dbPath: fresh('data/rep.jsonl'), keys: [key] }); const x = sample(SET, 6); const got = [];
    for (let i = 0; i < 31; i++) got.push(call(app, 'POST', '/api/predict', x, { 'X-API-Key': key })[0]);
    return got[29] === 200 && got[30] === 429;
  },
  N2: () => { const key = makeKey(); return call(webApp({ dbPath: fresh('data/rep.jsonl'), keys: [key] }), 'POST', '/api/predict', 'x'.repeat(20000), { 'X-API-Key': key })[0] === 413; },
};
const REPORTS = [   // [id, what the user wrote, is it a real bug?]
  ['B1', 'I sent a list (or true) as a field and it was accepted', true],
  ['B2', 'A field named <b>x</b> showed bold text on the page', true],
  ['B3', 'Our test server had no APP_KEY and a call without a key got 200', true],
  ['B4', 'After 30 calls my key stayed blocked, even an hour later', true],
  ['B5', 'After a restart Last answers was empty and the ids started again at 1', true],
  ['B6', 'Last answers shows the oldest answers, not the newest', true],
  ['B7', '/metrics says server errors but the server never failed', true],
  ['B8', 'A crash showed an error with a password in it', true],
  ['N1', 'My 31st call in one minute got 429', false],
  ['N2', 'I sent 20,000 bytes and got 413', false],
];

function run(id) {
  if (!CHECKS[id]) throw new Error(`no report ${id}`);
  try { return Boolean(CHECKS[id]()); } catch (e) { return false; }
}

if (require.main === module) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : REPORTS.map((r) => r[0]);
  const res = ids.map((i) => [i, run(i)]);
  for (const [i, ok] of res) console.log((ok ? 'OK   ' : 'BUG  ') + i);
  process.exit(res.every((r) => r[1]) ? 0 : 1);
}

module.exports = { REPORTS, run };
