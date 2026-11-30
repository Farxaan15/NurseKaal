const test = require('node:test');
const assert = require('node:assert/strict');
const {revealOffset} = require('../src/ui/keyboardScroll');
const {cancelRosterIdentitySetup} = require('../src/rosterIdentityPolicy');

test('keyboard viewport shrink reveals a lower input with space below', () => {
  assert.equal(revealOffset(600, 50, 300, 0), 366);
});
test('input above viewport scrolls back into view', () => {
  assert.equal(revealOffset(100, 50, 300, 366), 84);
});
test('visible input is not moved and invalid layout is ignored', () => {
  assert.equal(revealOffset(110, 50, 300, 0), null);
  assert.equal(revealOffset(100, 50, 0, 0), null);
  assert.equal(revealOffset(NaN, 50, 300, 0), null);
});
test('oversize field anchors its top rather than oscillating', () => {
  assert.equal(revealOffset(200, 400, 300, 0), 184);
  assert.equal(revealOffset(200, 400, 300, 184), null);
});
test('cancel import identity discards queued documents before closing', () => {
  const events = [];
  cancelRosterIdentitySetup(true, {close: () => events.push('close'), discard: () => events.push('discard')});
  assert.deepEqual(events, ['discard', 'close']);
});
test('cancel settings edit does not discard unrelated import', () => {
  const events = [];
  cancelRosterIdentitySetup(false, {close: () => events.push('close'), discard: () => events.push('discard')});
  assert.deepEqual(events, ['close']);
});
