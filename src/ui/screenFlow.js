const {validColor, contrast} = require('../calendarColors');

function anchorOffset(y, margin = 12) {
  return Number.isFinite(y) && y >= 0 ? Math.max(0, y - margin) : null;
}

// Per-date color takes priority over category and code colors, but not missing dates.
function applyDateColor(visual, color) {
  if (!visual || visual.kind === 'missing' || !validColor(color)) return visual;
  const bg = color.toUpperCase();
  return {...visual, bg, border: bg, fg: contrast(bg)};
}

// Activation follows successful creation and never silently enables calendar sharing.
async function createAndActivate(create, activate) {
  await create();
  return activate();
}

module.exports = {anchorOffset, applyDateColor, createAndActivate};
