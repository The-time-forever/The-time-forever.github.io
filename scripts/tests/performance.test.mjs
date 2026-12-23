import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cacheFailures, checkSize, config } from '../performance-common.mjs';
import { subsetPaths } from '../mathjax.mjs';

test('SVG subsetting preserves blank paths, substitutions and stretchy delimiters', () => {
  const normal = '(0,n.AddPaths)(o.normal,{32:"",65:"1 2",66:"3 4"},{67:"AB"})';
  const delimiter = '(0,n.AddPaths)(o.texSize4,{40:"5 6"},{})';
  const bundle = subsetPaths(normal + ';' + delimiter, new Set(['M1 2Z']));
  assert.equal(bundle.removed, 1);
  assert.equal(bundle.source, normal.replace(',66:"3 4"', '') + ';' + delimiter);
  assert.throws(() => subsetPaths('unknown()', new Set()), /No MathJax/);
  assert.throws(() => subsetPaths('(0,n.AddPaths)(o.normal,{65:expr()},{})', new Set()), /Unexpected/);
});

test('compare exact bytes before rounding the report', () => {
  assert.deepEqual(checkSize('page', 1024, 1), []);
  assert.equal(checkSize('page', 1025, 1).length, 1);
  assert.throws(() => checkSize('page', 1024, undefined));
});

test('static gate exits nonzero for a one-byte HTML overrun and still saves evidence', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'perf-fixture-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const { path } of Object.values(config.pages)) {
    const file = join(cwd, 'dist', path, path.endsWith('/') ? 'index.html' : '');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '<p>Sample</p>');
  }
  const script = fileURLToPath(new URL('../check-assets.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [script], {
    cwd, encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
  });
  assert.equal(run().status, 0);
  writeFileSync(join(cwd, 'dist/index.html'), 'x'.repeat(config.assetsKiB.html * 1024 + 1));
  const failure = run();
  assert.equal(failure.status, 1);
  const result = JSON.parse(readFileSync(join(cwd, '.astro/performance/asset-budget.json')));
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /^\/ html /);
});

test('a cache hit requires prior fetch, actual bytes, zero transfer and no repeat request', () => {
  const urls = ['/_astro/fonts-site-hash.css', '/assets/css/editorial.css?v=1', '/assets/js/theme-toggle.js?v=1'];
  const cold = { requests: [...urls] };
  const warm = { key: 'archive', requests: [], resources: urls.map(url => ({ url, bytes: 42, transfer: 0 })) };
  assert.deepEqual(cacheFailures([cold, warm]), []);
  for (const change of [
    row => row.requests.push(urls[0]),
    row => row.resources[0].transfer = 42,
    row => row.resources[0].bytes = 0,
    row => row.resources[0].url += '?v=2',
    row => row.resources.shift(),
  ]) {
    const row = structuredClone(warm);
    change(row);
    assert.equal(cacheFailures([cold, row]).length, 1);
  }
});
