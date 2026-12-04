export function positionToLineCol(text, pos) {
  const safe = Math.max(0, Math.min(pos, text.length));
  let line = 1;
  let col = 1;
  for (let i = 0; i < safe; i += 1) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
  }
  return { line, col };
}

export function parseJSONError(error, text) {
  const message = error?.message || String(error);
  const lineColumn = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColumn) {
    return {
      line: Number.parseInt(lineColumn[1], 10),
      col: Number.parseInt(lineColumn[2], 10),
      message,
    };
  }
  const positionMatch = message.match(/position\s+(\d+)/i);
  if (!positionMatch) return { line: null, col: null, message };
  const position = Number.parseInt(positionMatch[1], 10);
  const { line, col } = positionToLineCol(text, position);
  return { line, col, position, message };
}
