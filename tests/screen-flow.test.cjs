const test = require('node:test');
const assert = require('node:assert/strict');
const {anchorOffset, applyDateColor, createAndActivate} = require('../src/ui/screenFlow');
const {makeMonths} = require('../src/connectCalendarPayload');

test('panel scroll targets its header with margin and rejects invalid positions', () => {
  assert.equal(anchorOffset(1200), 1188);
  assert.equal(anchorOffset(4), 0);
  assert.equal(anchorOffset(NaN), null);
  assert.equal(anchorOffset(-1), null);
});
test('per-date color overrides existing color without changing duty kind or source visual', () => {
  const visual = {kind: 'day', bg: '#087E89', fg: '#FFFFFF', border: '#087E89', label: 'Day duty'};
  const custom = applyDateColor(visual, '#facc15');
  assert.deepEqual(custom, {...visual, bg: '#FACC15', border: '#FACC15', fg: '#000000'});
  assert.equal(visual.bg, '#087E89');
  assert.equal(applyDateColor(visual, '#bad'), visual);
  assert.equal(applyDateColor(visual, ''), visual);
  const missing = {...visual, kind: 'missing'};
  assert.equal(applyDateColor(missing, '#FFFFFF'), missing);
});
test('personal date color stays outside shared calendar payload', () => {
  const date = '2026-12-01';
  const row = {confirmed: true, code: 'D'};
  assert.deepEqual(makeMonths({[date]: {...row, personalColor: '#FACC15'}}), makeMonths({[date]: row}));
});
test('one consent flow creates the profile before activation', async () => {
  const steps = [];
  const result = await createAndActivate(async () => {steps.push('create');}, async () => {steps.push('activate');return 'active';});
  assert.deepEqual(steps, ['create', 'activate']);
  assert.equal(result, 'active');
});
test('failed creation never activates, and activation failure remains visible', async () => {
  let activated = false;
  await assert.rejects(createAndActivate(async () => {throw Error('create failed');}, async () => {activated = true;}), /create failed/);
  assert.equal(activated, false);
  await assert.rejects(createAndActivate(async () => {}, async () => {throw Error('activation failed');}), /activation failed/);
});
