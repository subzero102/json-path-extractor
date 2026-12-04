import test from 'node:test';
import assert from 'node:assert/strict';
import { diffJSON } from '../src/compare/jsonDiff.js';
import { summarizeChanges } from '../src/compare/diffText.js';

test('summarizeChanges renders a header and changes', () => {
  const { rows } = diffJSON({ a: 1, b: 2 }, { a: 9, c: 3 });
  const text = summarizeChanges(rows);
  assert.match(text, /^# JSON comparison/m);
  assert.match(text, /^# 1 added, 1 removed, 1 changed, 0 unchanged$/m);
  assert.match(text, /^~ \$\.a$/m);
  assert.match(text, /^ {4}- 1$/m);
  assert.match(text, /^ {4}\+ 9$/m);
  assert.match(text, /^\+ \$\.c$/m);
  assert.match(text, /^- \$\.b$/m);
});

test('summarizeChanges reports no differences for identical documents', () => {
  const { rows } = diffJSON({ a: 1 }, { a: 1 });
  const text = summarizeChanges(rows, { leftName: 'a.json', rightName: 'b.json' });
  assert.match(text, /# no differences/);
  assert.match(text, /# left: a\.json {4}right: b\.json/);
});

test('summarizeChanges uses custom names', () => {
  const { rows } = diffJSON({ a: 1 }, { a: 1 });
  assert.match(summarizeChanges(rows, { leftName: 'v1', rightName: 'v2' }), /left: v1/);
});
