import { parseJSONError } from '../jsonParse.js';
import { canonicalStringify } from './canonicalize.js';
import { diffJSON, rowToCellText } from './jsonDiff.js';
import { summarizeChanges } from './diffText.js';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 50000;
const CONTEXT_ROWS = 3;

const SAMPLE_LEFT = `{
  "order": { "id": "A-1001", "status": "pending", "total": 42.5 },
  "customer": { "name": "Ada", "email": "ada@example.com" },
  "items": [
    { "sku": "TS-1", "qty": 2, "price": 10 },
    { "sku": "HD-2", "qty": 1, "price": 22.5 }
  ],
  "tags": ["new", "priority"]
}`;

const SAMPLE_RIGHT = `{
  "tags": ["new", "priority"],
  "items": [
    { "sku": "TS-1", "qty": 3, "price": 10 },
    { "sku": "HD-2", "qty": 1, "price": 22.5 },
    { "sku": "CB-3", "qty": 1, "price": 8 }
  ],
  "customer": { "name": "Ada", "email": "ada@example.com", "phone": "+1 555 0100" },
  "order": { "id": "A-1001", "status": "shipped", "total": 51.5 }
}`;

let els = null;
const state = {
  tab: 'side',
  sortArrays: false,
  showAll: false,
  expanded: new Set(),
  rows: null,
  stats: null,
  leftValue: null,
  rightValue: null,
};

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function cellEl(className, text) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

async function copyText(text, button) {
  const original = button?.textContent;
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      button.textContent = 'Copied!';
      button.classList.add('copied');
      setTimeout(() => {
        button.textContent = original;
        button.classList.remove('copied');
      }, 1200);
    }
  } catch {
    if (button) {
      button.textContent = 'Copy failed';
      setTimeout(() => {
        button.textContent = original;
      }, 1200);
    }
  }
}

function setPaneError(el, info) {
  if (!el) return;
  if (!info) {
    el.textContent = '';
    return;
  }
  el.textContent = info.line
    ? `Line ${info.line}, Col ${info.col} — ${info.message}`
    : info.message;
}

function parseSide(text, errorEl) {
  const trimmed = text.trim();
  if (!trimmed) {
    setPaneError(errorEl, null);
    return { empty: true, value: null, error: null };
  }
  try {
    const value = JSON.parse(trimmed);
    setPaneError(errorEl, null);
    return { empty: false, value, error: null };
  } catch (error) {
    const info = parseJSONError(error, text);
    setPaneError(errorEl, info);
    return { empty: false, value: null, error: info };
  }
}

function showMessage(text) {
  els.diffView.hidden = true;
  els.diffView.innerHTML = '';
  els.placeholder.hidden = false;
  els.placeholder.textContent = text;
  els.summary.className = 'diff-summary';
  els.summary.textContent = '';
}

function renderSummary(stats) {
  const total = stats.added + stats.removed + stats.changed;
  els.summary.className = 'diff-summary';
  els.summary.textContent = '';
  if (total === 0) {
    els.summary.classList.add('clean');
    els.summary.textContent = 'No differences';
    return;
  }
  const parts = [
    ['sum-added', `+${stats.added} added`],
    ['sum-removed', `−${stats.removed} removed`],
    ['sum-changed', `~${stats.changed} changed`],
    ['sum-same', `${stats.same} unchanged`],
  ];
  for (const [className, text] of parts) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    els.summary.appendChild(span);
  }
}

function buildItems(rows, showAll) {
  if (showAll) return rows.map((row, index) => ({ type: 'row', row, index }));
  const keep = new Set();
  rows.forEach((row, index) => {
    if (row.status === 'same' && row.kind !== 'open' && row.kind !== 'close') return;
    for (let i = index - CONTEXT_ROWS; i <= index + CONTEXT_ROWS; i += 1) {
      if (i >= 0 && i < rows.length) keep.add(i);
    }
  });
  const items = [];
  let i = 0;
  while (i < rows.length) {
    if (keep.has(i)) {
      items.push({ type: 'row', row: rows[i], index: i });
      i += 1;
      continue;
    }
    let end = i;
    while (end < rows.length && !keep.has(end)) end += 1;
    if (end - i < 3) {
      for (let k = i; k < end; k += 1) items.push({ type: 'row', row: rows[k], index: k });
      i = end;
      continue;
    }
    const key = `gap-${i}`;
    if (state.expanded.has(key)) {
      for (let k = i; k < end; k += 1) items.push({ type: 'row', row: rows[k], index: k });
    } else {
      items.push({ type: 'gap', count: end - i, key });
    }
    i = end;
  }
  return items;
}

function renderSideBySide() {
  const { rows, stats } = state;
  els.diffView.className = 'diff-view';
  els.diffView.hidden = false;
  els.diffView.innerHTML = '';
  els.placeholder.hidden = true;

  const totalChanges = stats.added + stats.removed + stats.changed;
  const items = buildItems(rows, state.showAll || totalChanges === 0);

  const leftNumbers = [];
  const rightNumbers = [];
  let leftNo = 0;
  let rightNo = 0;
  for (const row of rows) {
    if (row.leftPresent) leftNo += 1;
    if (row.rightPresent) rightNo += 1;
    leftNumbers.push(row.leftPresent ? leftNo : '');
    rightNumbers.push(row.rightPresent ? rightNo : '');
  }

  const frag = document.createDocumentFragment();
  for (const item of items) {
    if (item.type === 'gap') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'diff-gap';
      button.textContent = `⋯ ${item.count} unchanged line${item.count === 1 ? '' : 's'} — show`;
      button.addEventListener('click', () => {
        state.expanded.add(item.key);
        renderSideBySide();
      });
      frag.appendChild(button);
      continue;
    }
    const { row, index } = item;
    const el = document.createElement('div');
    el.className = `diff-row status-${row.status}`;
    el.dataset.path = row.path;
    el.title = row.path;
    const cells = rowToCellText(row);
    el.appendChild(cellEl('diff-ln', String(leftNumbers[index])));
    el.appendChild(cellEl('diff-cell left', cells.left));
    el.appendChild(cellEl('diff-ln', String(rightNumbers[index])));
    el.appendChild(cellEl('diff-cell right', cells.right));
    frag.appendChild(el);
  }
  els.diffView.appendChild(frag);
}

function renderNormalized() {
  els.diffView.className = 'diff-view normalized';
  els.diffView.hidden = false;
  els.diffView.innerHTML = '';
  els.placeholder.hidden = true;

  const grid = document.createElement('div');
  grid.className = 'normalized-grid';
  const columns = [
    ['Original', state.leftValue],
    ['Modified', state.rightValue],
  ];
  for (const [label, value] of columns) {
    const col = document.createElement('section');
    col.className = 'normalized-col';
    const head = document.createElement('div');
    head.className = 'normalized-head';
    const name = document.createElement('span');
    name.textContent = label;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn-copy-output';
    copy.textContent = 'Copy';
    copy.addEventListener('click', () =>
      copyText(canonicalStringify(value, { sortArrays: state.sortArrays }), copy)
    );
    head.append(name, copy);
    const pre = document.createElement('pre');
    pre.className = 'normalized-json';
    pre.textContent = canonicalStringify(value, { sortArrays: state.sortArrays });
    col.append(head, pre);
    grid.appendChild(col);
  }
  els.diffView.appendChild(grid);
}

function redraw() {
  if (!state.rows) return;
  if (state.tab === 'normalized') {
    renderNormalized();
    return;
  }
  renderSideBySide();
}

function update() {
  if (!els) return;
  const left = parseSide(els.leftInput.value, els.leftError);
  const right = parseSide(els.rightInput.value, els.rightError);
  state.expanded.clear();

  if (left.empty && right.empty) {
    state.rows = null;
    showMessage('Paste, drop, or upload JSON into both panes to see a live comparison.');
    return;
  }
  if (left.error || right.error) {
    state.rows = null;
    showMessage('Fix the JSON errors above to see the comparison.');
    return;
  }
  if (left.empty || right.empty) {
    state.rows = null;
    showMessage('Add JSON to both panes to start comparing.');
    return;
  }

  state.leftValue = left.value;
  state.rightValue = right.value;
  const { rows, stats } = diffJSON(left.value, right.value, { sortArrays: state.sortArrays });
  if (rows.length > MAX_ROWS) {
    state.rows = null;
    showMessage(
      `This comparison needs ${rows.length.toLocaleString()} rows, which is too large to render in the browser. Try smaller documents.`
    );
    return;
  }
  state.rows = rows;
  state.stats = stats;
  renderSummary(stats);
  redraw();
}

const scheduleUpdate = debounce(update, 200);

function loadFile(file, input, errorEl) {
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    setPaneError(errorEl, {
      message: `${file.name} is ${(file.size / 1048576).toFixed(1)} MB; the limit is 8 MB.`,
    });
    return;
  }
  file
    .text()
    .then((text) => {
      input.value = text;
      scheduleUpdate();
    })
    .catch(() => setPaneError(errorEl, { message: `Could not read ${file.name}.` }));
}

function wirePane(input, errorEl) {
  const zone = input.closest('.drop-zone');
  const fileInput = document.querySelector(`[data-file-input="${input.id}"]`);

  const onDrag = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'dragover' || event.type === 'dragenter') {
      zone?.classList.add('dragging');
    } else {
      zone?.classList.remove('dragging');
    }
  };

  for (const target of [zone, input]) {
    if (!target) continue;
    target.addEventListener('dragenter', onDrag);
    target.addEventListener('dragover', onDrag);
    target.addEventListener('dragleave', onDrag);
    target.addEventListener('drop', (event) => {
      onDrag(event);
      loadFile(event.dataTransfer?.files?.[0], input, errorEl);
    });
  }

  input.addEventListener('input', scheduleUpdate);

  document
    .querySelector(`[data-file-for="${input.id}"]`)
    ?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', () => {
    loadFile(fileInput.files?.[0], input, errorEl);
    fileInput.value = '';
  });
  document.querySelector(`[data-clear-for="${input.id}"]`)?.addEventListener('click', () => {
    input.value = '';
    setPaneError(errorEl, null);
    scheduleUpdate();
    input.focus();
  });
}

export function initCompareView() {
  if (els) return;
  els = {
    leftInput: document.getElementById('compareLeftInput'),
    rightInput: document.getElementById('compareRightInput'),
    leftError: document.getElementById('compareLeftError'),
    rightError: document.getElementById('compareRightError'),
    summary: document.getElementById('diffSummary'),
    diffView: document.getElementById('diffView'),
    placeholder: document.getElementById('diffPlaceholder'),
    sortArraysToggle: document.getElementById('sortArraysToggle'),
    showAllToggle: document.getElementById('showAllToggle'),
    sideTab: document.getElementById('diffTabSide'),
    normTab: document.getElementById('diffTabNormalized'),
    copyDiffBtn: document.getElementById('copyDiffBtn'),
    swapBtn: document.getElementById('compareSwapBtn'),
    sampleBtn: document.getElementById('compareSampleBtn'),
  };
  if (!els.leftInput || !els.rightInput) return;

  wirePane(els.leftInput, els.leftError);
  wirePane(els.rightInput, els.rightError);

  els.sortArraysToggle?.addEventListener('change', () => {
    state.sortArrays = els.sortArraysToggle.checked;
    update();
  });
  els.showAllToggle?.addEventListener('change', () => {
    state.showAll = els.showAllToggle.checked;
    state.expanded.clear();
    redraw();
  });
  els.sideTab?.addEventListener('click', () => {
    state.tab = 'side';
    els.sideTab.classList.add('active');
    els.sideTab.setAttribute('aria-selected', 'true');
    els.normTab.classList.remove('active');
    els.normTab.setAttribute('aria-selected', 'false');
    redraw();
  });
  els.normTab?.addEventListener('click', () => {
    state.tab = 'normalized';
    els.normTab.classList.add('active');
    els.normTab.setAttribute('aria-selected', 'true');
    els.sideTab.classList.remove('active');
    els.sideTab.setAttribute('aria-selected', 'false');
    redraw();
  });
  els.swapBtn?.addEventListener('click', () => {
    const left = els.leftInput.value;
    els.leftInput.value = els.rightInput.value;
    els.rightInput.value = left;
    update();
  });
  els.sampleBtn?.addEventListener('click', () => {
    els.leftInput.value = SAMPLE_LEFT;
    els.rightInput.value = SAMPLE_RIGHT;
    update();
  });
  els.copyDiffBtn?.addEventListener('click', () => {
    if (!state.rows) return;
    copyText(
      summarizeChanges(state.rows, { leftName: 'original.json', rightName: 'modified.json' }),
      els.copyDiffBtn
    );
  });

  update();
}
