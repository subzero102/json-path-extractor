import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);

test('index.html has unique element ids', () => {
  const seen = new Set();
  const duplicates = [];
  for (const id of ids) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, []);
});

test('required compare, home and router ids exist in index.html', () => {
  const required = [
    'main-content',
    'view-home',
    'view-compare',
    'themeToggle',
    'jsonInput',
    'compareLeftInput',
    'compareRightInput',
    'compareLeftError',
    'compareRightError',
    'diffSummary',
    'diffView',
    'diffPlaceholder',
    'sortArraysToggle',
    'showAllToggle',
    'diffTabSide',
    'diffTabNormalized',
    'copyDiffBtn',
    'compareSwapBtn',
    'compareSampleBtn',
  ];
  for (const id of required) assert.ok(ids.includes(id), `missing #${id}`);
});

test('primary navigation has both entries', () => {
  assert.match(html, /data-nav="home"/);
  assert.match(html, /data-nav="compare"/);
  assert.match(html, /href="#\/compare"/);
});
