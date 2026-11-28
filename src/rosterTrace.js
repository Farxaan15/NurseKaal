'use strict';
// Development only: log counts, header days and geometry, not identities or raw OCR text.
function rosterTrace(stage, details) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log('[NK_ROSTER] ' + JSON.stringify({stage, ...details}));
  }
}
module.exports = {rosterTrace};
