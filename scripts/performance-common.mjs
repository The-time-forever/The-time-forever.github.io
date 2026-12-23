import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

export const config = JSON.parse(readFileSync(new URL('./performance.json', import.meta.url)));
export const kib = bytes => Math.round(bytes / 102.4) / 10;

export function checkSize(label, bytes, limit) {
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(bytes)) throw Error('Invalid budget for ' + label);
  return bytes > limit * 1024 ? [label + ' ' + bytes + ' B > ' + limit + ' KiB'] : [];
}

export function report(name, data, lines, failures, warnings = []) {
  const dir = '.astro/performance';
  mkdirSync(dir, { recursive: true });
  const result = {
    time: new Date().toISOString(), revision: process.env.PERF_REVISION || process.env.GITHUB_SHA,
    ...data, failures, warnings,
  };
  writeFileSync(dir + '/' + name + '.json', JSON.stringify(result, null, 2));
  const text = ['## ' + name, '', ...lines, '',
    ...warnings.map(x => '- Warning · ' + x), ...failures.map(x => '- FAIL · ' + x), '',
  ].join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  if (failures.length) process.exitCode = 1;
}

export function cacheFailures(journey) {
  const failures = [];
  for (const [index, row] of journey.entries()) {
    if (index === 0) continue;
    const patterns = ['/_astro/fonts-site-', '/assets/css/editorial.css', '/assets/js/theme-toggle.js'];
    if (index >= 3) patterns.push('/_astro/fonts-reading-', '/assets/css/post.css');
    if (index === 4) patterns.push('/_astro/fonts-page-');
    for (const prefix of patterns) {
      const resource = row.resources.find(r => r.url.startsWith(prefix));
      const previous = journey.slice(0, index).some(r => r.requests.includes(resource?.url));
      if (!resource?.bytes || !previous || resource.transfer !== 0 || row.requests.includes(resource.url)) {
        failures.push('Cache miss or absent resource on ' + row.key + ' ' + prefix);
      }
    }
  }
  return failures;
}
