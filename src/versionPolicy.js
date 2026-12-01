// Android versionCode, not the user-facing versionName, controls the gate.
const MAX_VERSION = 2100000000;
function validMinimum(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_VERSION;
}
function parseCachedMinimum(value) {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) return null;
  const number = Number(value);
  return validMinimum(number) ? number : null;
}
function updateRequired(installed, minimum) {
  return validMinimum(installed) && installed > 0 && validMinimum(minimum) && installed < minimum;
}
function nextMinimum(previous, response) {
  return validMinimum(response?.minimumVersionCode) ? response.minimumVersionCode : previous;
}
module.exports = {validMinimum, parseCachedMinimum, updateRequired, nextMinimum};
