
/**
 * Remove nursing position prefixes from detected names.
 * Preserve the actual roster name and suffix.
 */
function cleanRosterName(value) {
  let name = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  const positionPrefix =
    /^(?:ER\s+SUP\.?|RN\s*III|RN\s*II|RN\s*I|RN|AHN|HN|PCT)(?=\s|$)\s*/i;

  while (positionPrefix.test(name)) {
    name = name.replace(positionPrefix, '').trim();
  }

  return name;
}

/**
 * Normalize names for identity comparison.
 */
function normalizeRosterName(value) {
  return cleanRosterName(value)
    .normalize('NFKC')
    .toUpperCase()
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compare the cleaned roster names.
 */
function sameRosterName(first, second) {
  const a = normalizeRosterName(first);
  const b = normalizeRosterName(second);

  return Boolean(a && b && a === b);
}

module.exports = {
  cleanRosterName,
  normalizeRosterName,
  sameRosterName,
};
