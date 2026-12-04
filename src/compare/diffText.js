export function summarizeChanges(rows, options = {}) {
  const { leftName = 'left', rightName = 'right' } = options;
  const stats = { same: 0, added: 0, removed: 0, changed: 0 };
  const changes = [];

  for (const row of rows) {
    if (row.kind === 'open' || row.kind === 'close') continue;
    stats[row.status] += 1;
    if (row.status !== 'same') changes.push(row);
  }

  const lines = [
    '# JSON comparison',
    `# left: ${leftName}    right: ${rightName}`,
    `# ${stats.added} added, ${stats.removed} removed, ${stats.changed} changed, ${stats.same} unchanged`,
  ];

  if (changes.length === 0) {
    lines.push('# no differences');
    return lines.join('\n');
  }

  lines.push('');
  for (const row of changes) {
    const marker = row.status === 'added' ? '+' : row.status === 'removed' ? '-' : '~';
    lines.push(`${marker} ${row.path}`);
    if (row.status !== 'added' && row.leftText !== '') lines.push(`    - ${row.leftText}`);
    if (row.status !== 'removed' && row.rightText !== '') lines.push(`    + ${row.rightText}`);
  }
  return lines.join('\n');
}
