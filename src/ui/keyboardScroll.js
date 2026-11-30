// All coordinates are relative to the scroll content, in logical pixels.
function revealOffset(top, height, viewport, current, margin = 16) {
  if (![top, height, viewport, current, margin].every(Number.isFinite) || viewport <= 0 || height < 0 || margin < 0) return null;
  const start = Math.max(0, current);
  const upper = top - margin;
  const lower = top + height + margin - viewport;
  if (height + 2 * margin > viewport) return Math.abs(start - Math.max(0, upper)) > 1 ? Math.max(0, upper) : null;
  if (lower > start + 1) return lower;
  if (upper < start - 1) return Math.max(0, upper);
  return null;
}

module.exports = {revealOffset};
