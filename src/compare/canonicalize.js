export const ID_CANDIDATES = ['id', '_id', 'key', 'uuid', 'code', 'slug', 'name', 'sku'];

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isKeyUsable(items, key) {
  if (items.length === 0) return false;
  const seen = new Set();
  for (const item of items) {
    if (!isPlainObject(item)) return false;
    const value = item[key];
    if (typeof value !== 'string' && typeof value !== 'number') return false;
    const id = String(value);
    if (seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

export function detectArrayKey(items) {
  if (items.length < 2) return null;
  for (const key of ID_CANDIDATES) {
    if (isKeyUsable(items, key)) return key;
  }
  return null;
}

export function sortByKey(items, key) {
  return [...items].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (typeof left === 'number' && typeof right === 'number') return left - right;
    return String(left).localeCompare(String(right), undefined, { numeric: true });
  });
}

export function sortKeysDeep(value, options = {}) {
  const { sortArrays = false } = options;
  if (Array.isArray(value)) {
    const items = value.map((item) => sortKeysDeep(item, options));
    if (!sortArrays) return items;
    const key = detectArrayKey(items);
    return key ? sortByKey(items, key) : items;
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const key of Object.keys(value).sort(compareStrings)) {
      out[key] = sortKeysDeep(value[key], options);
    }
    return out;
  }
  return value;
}

export function canonicalStringify(value, options = {}) {
  return JSON.stringify(sortKeysDeep(value, options), null, 2);
}
