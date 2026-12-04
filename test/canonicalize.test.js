import test from 'node:test';
import assert from 'node:assert/strict';
import { sortKeysDeep, detectArrayKey, canonicalStringify } from '../src/compare/canonicalize.js';

test('sortKeysDeep sorts top-level object keys', () => {
  const out = sortKeysDeep({ zebra: 1, alpha: 2, mike: 3 });
  assert.deepEqual(Object.keys(out), ['alpha', 'mike', 'zebra']);
});

test('sortKeysDeep sorts nested blocks recursively', () => {
  const out = sortKeysDeep({ z: { beta: 1, alpha: 2 }, a: [{ delta: 4, charlie: 3 }] });
  assert.deepEqual(Object.keys(out), ['a', 'z']);
  assert.deepEqual(Object.keys(out.z), ['alpha', 'beta']);
  assert.deepEqual(Object.keys(out.a[0]), ['charlie', 'delta']);
});

test('sortKeysDeep leaves arrays in input order by default', () => {
  const out = sortKeysDeep({ list: [{ id: 2 }, { id: 1 }] });
  assert.deepEqual(out.list.map((item) => item.id), [2, 1]);
});

test('sortKeysDeep with sortArrays orders array of objects by id (numeric aware)', () => {
  const out = sortKeysDeep(
    { list: [{ id: 10 }, { id: 2 }, { id: 1 }] },
    { sortArrays: true }
  );
  assert.deepEqual(out.list.map((item) => item.id), [1, 2, 10]);
});

test('sortKeysDeep leaves arrays without a unique key untouched when sortArrays is on', () => {
  const out = sortKeysDeep({ list: [{ label: 'b' }, { label: 'a' }] }, { sortArrays: true });
  assert.deepEqual(out.list.map((item) => item.label), ['b', 'a']);
});

test('detectArrayKey returns the first usable key', () => {
  assert.equal(detectArrayKey([{ name: 'a' }, { name: 'b' }]), 'name');
  assert.equal(detectArrayKey([{ x: 1 }, { x: 2 }]), null);
  assert.equal(detectArrayKey([]), null);
});

test('canonicalStringify is stable regardless of input key order', () => {
  const a = canonicalStringify({ b: 1, a: { d: 4, c: 3 } });
  const b = canonicalStringify({ a: { c: 3, d: 4 }, b: 1 });
  assert.equal(a, b);
});
