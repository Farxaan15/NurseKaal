const {test} = require('node:test');
const assert = require('node:assert/strict');
const {validMinimum, parseCachedMinimum, updateRequired, nextMinimum} = require('../src/versionPolicy');

test('only an installed Android build below the minimum is blocked', () => {
  assert.equal(updateRequired(10, 11), true);
  assert.equal(updateRequired(11, 11), false);
  assert.equal(updateRequired(12, 11), false);
  assert.equal(updateRequired(10, 0), false);
});
test('missing policy and unreadable installed version do not lock the app', () => {
  for (const value of [null, undefined, -1, '11', NaN, 1.5, Infinity]) {
    assert.equal(validMinimum(value), false);
    assert.equal(updateRequired(10, value), false);
    assert.equal(updateRequired(value, 11), false);
  }
});
test('cached numeric minimum remains enforceable offline', () => {
  assert.equal(parseCachedMinimum('11'), 11);
  assert.equal(updateRequired(10, parseCachedMinimum('11')), true);
  for (const value of [null, '', ' 11', '11.0', '1e2', '-1', '01', '2100000001']) assert.equal(parseCachedMinimum(value), null);
});
test('malformed or unavailable remote response retains prior minimum; explicit zero disables it', () => {
  assert.equal(nextMinimum(11, undefined), 11);
  assert.equal(nextMinimum(11, {minimumVersionCode: '0'}), 11);
  assert.equal(nextMinimum(11, {minimumVersionCode: 0}), 0);
  assert.equal(nextMinimum(11, {minimumVersionCode: 12}), 12);
});

// Evaluate the actual callable with a minimal, read-only simulated Firebase environment.
function serverPolicy(record) {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '../nursekaal-team-functions/index.js'), 'utf8');
  class HttpsError extends Error {
    constructor(code, message) {super(message); this.code = code;}
  }
  const modules = {
    'firebase-functions/v2/https': {onCall: (_, handler) => handler, HttpsError},
    'firebase-admin/app': {getApps: () => [], initializeApp: () => {}},
    'firebase-admin/firestore': {FieldValue: {}, getFirestore: () => ({
      collection: name => {
        assert.equal(name, 'nursekaalReleasePolicy');
        return {doc: id => {
          assert.equal(id, 'android');
          return {get: async () => ({exists: record !== null, data: () => record})};
        }};
      },
    })},
    'firebase-admin/messaging': {getMessaging: () => ({})},
    'node:crypto': require('node:crypto'),
    './logic': {},
  };
  const output = {};
  new Function('require', 'exports', source)(name => {
    assert.ok(Object.hasOwn(modules, name), name);
    return modules[name];
  }, output);
  return output.nursekaalVersionPolicy({auth: null, data: {minimumVersionCode: 999}});
}
test('public callable returns only admin-controlled numeric policy, including disabled default', async () => {
  assert.deepEqual(await serverPolicy(null), {minimumVersionCode: 0});
  assert.deepEqual(await serverPolicy({minimumVersionCode: 12, privateData: 'do not return'}), {minimumVersionCode: 12});
  assert.deepEqual(await serverPolicy({minimumVersionCode: 0}), {minimumVersionCode: 0});
});
test('public callable rejects malformed settings rather than silently clearing a cached restriction', async () => {
  for (const record of [{}, {minimumVersionCode: '12'}, {minimumVersionCode: -1}, {minimumVersionCode: 2100000001}]) {
    await assert.rejects(serverPolicy(record), {code: 'failed-precondition'});
  }
});
