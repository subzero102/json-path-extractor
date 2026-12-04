import test from 'node:test';
import assert from 'node:assert/strict';
import { positionToLineCol, parseJSONError } from '../src/jsonParse.js';

test('positionToLineCol maps an offset to a 1-based line and column', () => {
  const text = '{\n  "a": 1\n}';
  assert.deepEqual(positionToLineCol(text, 0), { line: 1, col: 1 });
  assert.deepEqual(positionToLineCol(text, 4), { line: 2, col: 3 });
});

test('parseJSONError prefers explicit line/column from the message', () => {
  const message = "Expected ',' or '}' after property value in JSON at position 12 (line 2 column 4)";
  const info = parseJSONError(new Error(message), '{\n  "a": }');
  assert.equal(info.line, 2);
  assert.equal(info.col, 4);
});

test('parseJSONError falls back to a byte position', () => {
  const info = parseJSONError(new Error('Unexpected token } in JSON at position 4'), '{\n  }');
  assert.equal(info.line, 2);
  assert.equal(info.col, 3);
});

test('parseJSONError returns plain messages when no location is present', () => {
  const info = parseJSONError(new Error('Unexpected token }'), '{}');
  assert.deepEqual(info, { line: null, col: null, message: 'Unexpected token }' });
});
