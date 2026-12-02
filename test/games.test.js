// games.js descriptors: one version per game as before, and several (`versions`). npm test
const assert = require('assert');
const path = require('path');
const dir = path.resolve(__dirname, '..');
process.env.ACCESS_KEY = 'k1';
process.env.ACCESS_KEY_OTHER = 'k2';

function load(games) {
  delete require.cache[require.resolve(path.join(dir, 'games.js'))];
  process.env.GAMES_JSON = JSON.stringify(games);
  const g = require(path.join(dir, 'games.js'));
  return { g, cat: g.loadGames({ version: 'v0', game: 'x' }) };
}
function throwsLoad(games, re) {
  assert.throws(() => load(games), re);
}
let n = 0;
function ok(name) { n++; console.log('ok', name); }

// 1. Single-version descriptors are unchanged.
{
  const { g, cat } = load({ biplane: { version: 'v0.1.8', bin: './bp' }, raifuwars: { version: 'v1.15.0', default: true } });
  assert.strictEqual(cat.defaultId, 'raifuwars');
  const rw = g.resolveGame(cat, undefined);
  assert.strictEqual(rw.id, 'raifuwars');
  assert.strictEqual(rw.version, 'v1.15.0');
  assert.strictEqual(g.resolveVersion(rw, undefined), rw);
  assert.strictEqual(g.resolveVersion(rw, 'v1.15.0'), rw);
  assert.strictEqual(g.resolveVersion(rw, 'v1.16.0'), null);
  assert.strictEqual(g.resolveVersion(rw, ['v1.15.0']), null);
  const bp = g.resolveGame(cat, 'biplane');
  assert.strictEqual(bp.bin, './bp');
  assert.strictEqual(bp.default, false);
  assert.strictEqual(g.resolveGame(cat, 'nope'), null);
  assert.strictEqual(g.resolveGame(cat, 'constructor'), null);
  assert.strictEqual(g.resolveVersion(rw, 'constructor'), null);
  ok('single-version descriptors behave as before');
}

// 2. Several versions.
{
  const { g, cat } = load({
    raifuwars: {
      default: true, quickplay: true, accessKeyEnv: 'ACCESS_KEY_OTHER', env: { A: '1', B: '1' },
      legacyVersion: 'v1.15.0',
      versions: {
        'v1.16.0': { serverDir: '/srv/rw@v1.16.0', bin: './server', args: [], env: { B: '2' } },
        'v1.15.0': { serverDir: '/srv/rw@v1.15.0', bin: './server', args: [] },
      },
    },
    pixxucube: { version: 'v0.2.0' },
  });
  const rw = g.resolveGame(cat, 'raifuwars');
  assert.strictEqual(rw.version, 'v1.15.0', 'legacy is the game entry');
  assert.strictEqual(g.resolveGame(cat, undefined), rw);
  const v16 = g.resolveVersion(rw, 'v1.16.0');
  const v15 = g.resolveVersion(rw, 'v1.15.0');
  assert.strictEqual(v15, rw);
  assert.notStrictEqual(v16, v15);
  assert.strictEqual(v16.id, 'raifuwars');
  assert.strictEqual(v16.serverDir, path.resolve('/srv/rw@v1.16.0'));
  assert.deepStrictEqual(v16.env, { A: '1', B: '2' });
  assert.deepStrictEqual(v15.env, { A: '1', B: '1' });
  assert.strictEqual(v16.accessKeyEnv, 'ACCESS_KEY_OTHER');
  assert.strictEqual(g.accessKeyFor(v16), 'k2');
  assert.deepStrictEqual(v16.quickplay, { seats: 4 });
  assert.strictEqual(v16.default, true);
  assert.strictEqual(v15.default, true);
  assert.strictEqual(g.resolveVersion(rw, undefined), v15);
  assert.strictEqual(g.resolveVersion(rw, ''), v15);
  assert.strictEqual(g.resolveVersion(rw, 'v1.14.0'), null);
  assert.strictEqual(g.resolveVersion(v16, 'v1.15.0'), v15, 'any version descriptor reaches its siblings');
  ok('several versions resolve, inherit and merge env');
}

// 3. legacyVersion defaults to the first listed.
{
  const { g, cat } = load({ rw: { versions: { 'v2': {}, 'v1': {} } } });
  assert.strictEqual(g.resolveGame(cat, 'rw').version, 'v2');
  ok('legacyVersion defaults to the first listed');
}

// 4. Bad configs refuse to load.
throwsLoad({ rw: { version: 'v1', versions: { v2: {} } } }, /not both/);
throwsLoad({ rw: { versions: {} } }, /empty/);
throwsLoad({ rw: { versions: ['v1'] } }, /keyed by version/);
throwsLoad({ rw: { versions: { v1: { quickplay: true } } } }, /is the game's/);
throwsLoad({ rw: { versions: { v1: {} }, legacyVersion: 'v9' } }, /not one of its versions/);
throwsLoad({ rw: { versions: { 'v 1': {} } } }, /letters, digits/);
throwsLoad({ rw: {} }, /version \(or versions\) is required/);
ok('bad configs refuse to load');

// 5. No games.json: the legacy one-game form.
{
  delete process.env.GAMES_JSON;
  delete require.cache[require.resolve(path.join(dir, 'games.js'))];
  const g = require(path.join(dir, 'games.js'));
  const fs = require('fs');
  if (!fs.existsSync(path.join(dir, 'games.json'))) {
    const cat = g.loadGames({ version: 'v1.14.0', game: 'raifuwars' });
    const rw = g.resolveGame(cat, undefined);
    assert.strictEqual(rw.version, 'v1.14.0');
    assert.strictEqual(g.resolveVersion(rw, 'v1.14.0'), rw);
    ok('config.json one-game form');
  }
}
console.log(`ALL ${n} OK`);
