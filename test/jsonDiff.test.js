import test from 'node:test';
import assert from 'node:assert/strict';
import { diffJSON, formatPath, rowToCellText } from '../src/compare/jsonDiff.js';

function changes(rows) {
  return rows.filter((row) => row.status !== 'same' && row.kind !== 'open' && row.kind !== 'close');
}

test('identical documents produce no changes', () => {
  const doc = { store: { book: [{ id: 1, title: 'A' }] } };
  const { stats, rows } = diffJSON(doc, doc);
  assert.equal(stats.added, 0);
  assert.equal(stats.removed, 0);
  assert.equal(stats.changed, 0);
  assert.deepEqual(changes(rows), []);
});

test('key order differences alone produce no changes', () => {
  const left = { b: 1, a: { d: 4, c: 3 } };
  const right = { a: { c: 3, d: 4 }, b: 1 };
  const { stats } = diffJSON(left, right);
  assert.deepEqual(stats, { same: 3, added: 0, removed: 0, changed: 0 });
});

test('changed leaf value is reported with path and both values', () => {
  const { rows, stats } = diffJSON(
    { store: { book: [{ id: 1, price: 8.95 }] } },
    { store: { book: [{ id: 1, price: 9.99 }] } }
  );
  const found = changes(rows);
  assert.equal(found.length, 1);
  assert.equal(found[0].path, '$.store.book[0].price');
  assert.equal(found[0].status, 'changed');
  assert.equal(found[0].leftText, '8.95');
  assert.equal(found[0].rightText, '9.99');
  assert.equal(stats.changed, 1);
});

test('added and removed keys are reported in sorted key order', () => {
  const { rows, stats } = diffJSON({ a: 1, b: 2 }, { a: 1, c: 3 });
  const found = changes(rows);
  assert.deepEqual(
    found.map((row) => [row.status, row.path]),
    [
      ['removed', '$.b'],
      ['added', '$.c'],
    ]
  );
  assert.equal(stats.added, 1);
  assert.equal(stats.removed, 1);
});

test('keys with spaces or dots use bracket notation', () => {
  assert.equal(formatPath('$', 'first name'), "$['first name']");
  assert.equal(formatPath('$', 'a.b'), "$['a.b']");
  assert.equal(formatPath('$', 'ok_key'), '$.ok_key');
  assert.equal(formatPath('$.list', 3), '$.list[3]');
});

test('nested type mismatch is reported as one changed row', () => {
  const { rows, stats } = diffJSON({ a: { x: 1 } }, { a: [1] });
  const found = changes(rows);
  assert.equal(found.length, 1);
  assert.equal(found[0].path, '$.a');
  assert.equal(found[0].leftText, '{"x":1}');
  assert.equal(found[0].rightText, '[1]');
  assert.equal(stats.changed, 1);
});

test('array reordering is a change in index mode', () => {
  const { stats } = diffJSON({ list: [{ id: 1 }, { id: 2 }] }, { list: [{ id: 2 }, { id: 1 }] });
  assert.equal(stats.changed, 2);
});

test('array reordering by key is not a change when sortArrays is on', () => {
  const { stats, rows } = diffJSON(
    { list: [{ id: 1, v: 'a' }, { id: 2, v: 'b' }] },
    { list: [{ id: 2, v: 'b' }, { id: 1, v: 'a' }] },
    { sortArrays: true }
  );
  assert.deepEqual(stats, { same: 4, added: 0, removed: 0, changed: 0 });
  const ids = rows.filter((row) => row.kind === 'leaf' && row.label === 'id').map((row) => row.leftText);
  assert.deepEqual(ids, ['1', '2']);
});

test('array item added under sortArrays is reported once', () => {
  const { stats, rows } = diffJSON(
    { list: [{ id: 1 }] },
    { list: [{ id: 1 }, { id: 2 }] },
    { sortArrays: true }
  );
  assert.equal(stats.added, 1);
  const added = changes(rows);
  assert.equal(added[0].path, '$.list[id=2].id');
  assert.equal(added[0].rightText, '2');
});

test('array of arrays stays index aligned', () => {
  const { stats } = diffJSON({ m: [[1, 2], [3]] }, { m: [[1, 2], [4]] });
  assert.equal(stats.changed, 1);
});

test('rowToCellText indents and labels keys on both sides', () => {
  const { rows } = diffJSON({ a: { b: 1 } }, { a: { b: 2 } });
  const open = rows.find((row) => row.kind === 'open' && row.label === 'a');
  const leaf = rows.find((row) => row.kind === 'leaf' && row.label === 'b');
  assert.deepEqual(rowToCellText(open), { left: '  "a": {', right: '  "a": {' });
  assert.deepEqual(rowToCellText(leaf), { left: '    "b": 1', right: '    "b": 2' });
});

test('removed row has an empty right cell', () => {
  const { rows } = diffJSON({ gone: 1 }, {});
  const leaf = rows.find((row) => row.kind === 'leaf');
  assert.equal(rowToCellText(leaf).left, '  "gone": 1');
  assert.equal(rowToCellText(leaf).right, '');
});
