const test = require('node:test');
const assert = require('node:assert/strict');
const {makeConnectProfile} = require('../src/connectProfilePayload');
test('whitelist excludes local data',()=>{
  const actual=makeConnectProfile({id:' 123 ',name:' Nurse Test ',hospital:' Test Hospital ',offset:180,area:'secret',aliases:'secret',shifts:{a:'N'},source:'raw',pdf:'uri'},'test-uid');
  assert.deepEqual(actual,{uid:'test-uid',employeeId:'123',rosterName:'Nurse Test',hospital:'Test Hospital',offsetMinutes:180,consentVersion:1,schemaVersion:1});
});
test('invalid identity rejected',()=>{
  for(const p of [{id:'',name:'Test'},{id:'1',name:''},{id:'1',name:'X'.repeat(161)},{id:'1',name:'Test',offset:9999},{id:'1',name:'Test',offset:180.5}]) assert.throws(()=>makeConnectProfile(p,'u'));
  assert.throws(()=>makeConnectProfile({id:'1',name:'Test'},''));
});
test('hospital optional and fixed offset default',()=>assert.deepEqual(makeConnectProfile({id:'1',name:'Test'},'u'),{uid:'u',employeeId:'1',rosterName:'Test',hospital:'',offsetMinutes:180,consentVersion:1,schemaVersion:1}));
