const test = require('node:test');
const assert = require('node:assert/strict');
const {hasRosterIdentity, identityConflictsWithSchedule} = require('../src/rosterIdentityPolicy');
const shifts = {'2026-12-01': {code: 'D', area: 'Ward A', confirmed: true}};
const nurse = {id: '123', name: 'Example Nurse', hospital: ''};

test('document identity needs a nonblank ID and name; hospital stays optional', () => {
  assert.equal(hasRosterIdentity({}), false);
  assert.equal(hasRosterIdentity({id: '123', name: ' '}), false);
  assert.equal(hasRosterIdentity({id: ' ', name: 'Example Nurse'}), false);
  assert.equal(hasRosterIdentity(nurse), true);
});
test('first identity can be attached to an existing personal calendar', () => {
  assert.equal(identityConflictsWithSchedule({id: '', name: ''}, nurse, shifts), false);
  assert.equal(identityConflictsWithSchedule({id: '123', name: ''}, nurse, shifts), false);
  assert.equal(identityConflictsWithSchedule({id: '456', name: ''}, nurse, shifts), true);
});
test('an established identity cannot take over another nurse’s saved shifts', () => {
  assert.equal(identityConflictsWithSchedule(nurse, {...nurse, id: '456'}, shifts), true);
  assert.equal(identityConflictsWithSchedule(nurse, {...nurse, name: 'Other Nurse'}, shifts), true);
  assert.equal(identityConflictsWithSchedule(nurse, {...nurse, hospital: 'Hospital B'}, shifts), false);
  assert.equal(identityConflictsWithSchedule(nurse, {...nurse, id: '456'}, {}), false);
});

const {ACCOUNT_ONLY, teamProfileFor} = require('../src/teamIdentityPolicy');
const {createManualMonth, manualChanges} = require('../src/manualMonth');
test('manual entry needs no ID, name or hospital', () => {
  const draft = createManualMonth(2026, 12, {}, {});
  draft.records[0] = {...draft.records[0], code:'D', manuallyEdited:true};
  assert.equal(manualChanges(draft).length, 1);
});
test('Connect uses Google name, no employee ID or personal hospital', () => {
  const account = {uid:'account-a', name:'Google Nurse'};
  const result = teamProfileFor(account, {...nurse,hospital:'Private hospital'}, null);
  assert.equal(result.id, ACCOUNT_ONLY);
  assert.equal(result.name, 'Google Nurse');
  assert.equal(result.hospital, '');
  assert.equal(teamProfileFor(account, {...nurse,id:'different'}, null).id, ACCOUNT_ONLY);
});
test('existing Connect display name retained without leaking legacy identifiers', () => {
  const account = {uid:'account-a', name:'Changed Google Name'};
  const legacy = {employeeId:'123', rosterName:'Original Name', hospital:'Hospital A'};
  const actual = teamProfileFor(account, nurse, legacy);
  assert.equal(actual.id, ACCOUNT_ONLY);
  assert.equal(actual.name, legacy.rosterName);
  assert.equal(actual.hospital, '');
  assert.equal(teamProfileFor(account,nurse,undefined).id,'');
});

test('actual cloud profile serializer receives only account marker and blank hospital', () => {
  const {makeConnectProfile} = require('../src/connectProfilePayload');
  const account = {uid:'account-a', name:'Google Nurse'};
  const payload = makeConnectProfile(teamProfileFor(account,{id:'PRIVATE123',name:'Private Roster',hospital:'Private Hospital'},null),account.uid);
  assert.equal(payload.employeeId, ACCOUNT_ONLY);
  assert.equal(payload.hospital, '');
  assert.equal(payload.rosterName, account.name);
  assert.ok(!JSON.stringify(payload).includes('Private'));
  assert.ok(!JSON.stringify(payload).includes('PRIVATE123'));
});
