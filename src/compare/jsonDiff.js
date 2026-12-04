import { ID_CANDIDATES, isKeyUsable, isPlainObject, sortKeysDeep } from './canonicalize.js';

const SAFE_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const MAX_VALUE_LENGTH = 120;

export function typeOf(value) {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

export function quoteKey(key) {
  return `'${String(key).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function formatPath(base, key) {
  if (typeof key === 'number') return `${base}[${key}]`;
  if (SAFE_KEY.test(key)) return `${base}.${key}`;
  return `${base}[${quoteKey(key)}]`;
}

export function formatValue(value, maxLength = MAX_VALUE_LENGTH) {
  if (value === undefined) return '';
  if (typeof value === 'string') {
    const text = value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
    return JSON.stringify(text);
  }
  const text = JSON.stringify(value);
  if (text === undefined) return String(value);
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function arrayKeyFor(left, right) {
  for (const key of ID_CANDIDATES) {
    if (isKeyUsable(left, key) && isKeyUsable(right, key)) return key;
  }
  return null;
}

export function diffJSON(left, right, options = {}) {
  const { sortArrays = false } = options;
  const rows = [];
  const stats = { same: 0, added: 0, removed: 0, changed: 0 };

  function pairArrays(leftItems, rightItems, parentPath) {
    const key = sortArrays ? arrayKeyFor(leftItems, rightItems) : null;
    if (key) {
      const leftMap = new Map(leftItems.map((item) => [String(item[key]), item]));
      const rightMap = new Map(rightItems.map((item) => [String(item[key]), item]));
      const labels = new Map();
      for (const item of [...leftItems, ...rightItems]) {
        labels.set(String(item[key]), JSON.stringify(item[key]));
      }
      const ids = [...new Set([...leftMap.keys(), ...rightMap.keys()])].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
      return ids.map((id) => ({
        path: `${parentPath}[${key}=${labels.get(id)}]`,
        label: `[${key}=${labels.get(id)}]`,
        labelKind: 'index',
        left: leftMap.get(id),
        right: rightMap.get(id),
      }));
    }
    const count = Math.max(leftItems.length, rightItems.length);
    const pairs = [];
    for (let index = 0; index < count; index += 1) {
      pairs.push({
        path: formatPath(parentPath, index),
        label: index,
        labelKind: 'index',
        left: leftItems[index],
        right: rightItems[index],
      });
    }
    return pairs;
  }

  function emitNode(path, label, labelKind, depth, value, status) {
    const valueType = typeOf(value);
    if (valueType === 'object' || valueType === 'array') {
      const isArray = valueType === 'array';
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'open',
        status,
        openChar: isArray ? '[' : '{',
        leftPresent: status !== 'added',
        rightPresent: status !== 'removed',
      });
      const entries = isArray
        ? value.map((item, index) => [index, item])
        : Object.keys(value).sort().map((key) => [key, value[key]]);
      for (const [childKey, childValue] of entries) {
        emitNode(
          formatPath(path, childKey),
          childKey,
          typeof childKey === 'number' ? 'index' : 'key',
          depth + 1,
          childValue,
          status
        );
      }
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'close',
        status,
        closeChar: isArray ? ']' : '}',
        leftPresent: status !== 'added',
        rightPresent: status !== 'removed',
      });
      return;
    }
    stats[status] += 1;
    rows.push({
      path,
      label,
      labelKind,
      depth,
      kind: labelKind === 'root' ? 'root' : 'leaf',
      status,
      leftPresent: status !== 'added',
      rightPresent: status !== 'removed',
      leftText: status === 'added' ? '' : formatValue(value),
      rightText: status === 'removed' ? '' : formatValue(value),
      leftValue: status === 'added' ? undefined : value,
      rightValue: status === 'removed' ? undefined : value,
    });
  }

  function walk(path, label, labelKind, depth, leftValue, rightValue) {
    const leftType = typeOf(leftValue);
    const rightType = typeOf(rightValue);

    if (leftType === 'missing' && rightType === 'missing') return;
    if (leftType === 'missing') return emitNode(path, label, labelKind, depth, rightValue, 'added');
    if (rightType === 'missing') return emitNode(path, label, labelKind, depth, leftValue, 'removed');

    if (leftType === 'object' && rightType === 'object') {
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'open',
        status: 'same',
        openChar: '{',
        leftPresent: true,
        rightPresent: true,
      });
      const keys = [...new Set([...Object.keys(leftValue), ...Object.keys(rightValue)])].sort();
      for (const key of keys) {
        walk(
          formatPath(path, key),
          key,
          'key',
          depth + 1,
          hasOwn(leftValue, key) ? leftValue[key] : undefined,
          hasOwn(rightValue, key) ? rightValue[key] : undefined
        );
      }
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'close',
        status: 'same',
        closeChar: '}',
        leftPresent: true,
        rightPresent: true,
      });
      return;
    }

    if (leftType === 'array' && rightType === 'array') {
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'open',
        status: 'same',
        openChar: '[',
        leftPresent: true,
        rightPresent: true,
      });
      for (const pair of pairArrays(leftValue, rightValue, path)) {
        walk(pair.path, pair.label, pair.labelKind, depth + 1, pair.left, pair.right);
      }
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: 'close',
        status: 'same',
        closeChar: ']',
        leftPresent: true,
        rightPresent: true,
      });
      return;
    }

    if (leftType === rightType) {
      const status = leftValue === rightValue ? 'same' : 'changed';
      stats[status] += 1;
      rows.push({
        path,
        label,
        labelKind,
        depth,
        kind: labelKind === 'root' ? 'root' : 'leaf',
        status,
        leftPresent: true,
        rightPresent: true,
        leftText: formatValue(leftValue),
        rightText: formatValue(rightValue),
        leftValue,
        rightValue,
      });
      return;
    }

    stats.changed += 1;
    rows.push({
      path,
      label,
      labelKind,
      depth,
      kind: 'leaf',
      status: 'changed',
      leftPresent: true,
      rightPresent: true,
      leftText: formatValue(leftValue),
      rightText: formatValue(rightValue),
      leftValue,
      rightValue,
    });
  }

  walk('$', '$', 'root', 0, left, right);
  return { rows, stats };
}

export function rowToCellText(row) {
  const indent = '  '.repeat(Math.max(0, row.depth));
  const prefix = row.labelKind === 'key' ? `${JSON.stringify(row.label)}: ` : '';
  if (row.kind === 'open') {
    const text = `${indent}${prefix}${row.openChar}`;
    return { left: row.leftPresent ? text : '', right: row.rightPresent ? text : '' };
  }
  if (row.kind === 'close') {
    const text = `${indent}${row.closeChar}`;
    return { left: row.leftPresent ? text : '', right: row.rightPresent ? text : '' };
  }
  return {
    left: row.leftPresent ? `${indent}${prefix}${row.leftText}` : '',
    right: row.rightPresent ? `${indent}${prefix}${row.rightText}` : '',
  };
}
