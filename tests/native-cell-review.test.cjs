const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewMonthly}=require('../src/monthlyRecovery');
const p={id:'12345',name:'Test Nurse',codes:{}};
test('native partial success keeps all independently read dates and full month',async()=>{
 const result=await reviewMonthly(()=>({detectedId:'12345',identity:'id_only',records:[{date:'2026-12-01',code:'Nc'},{date:'2026-12-21',code:'D'},{date:'2026-12-31',code:'R'}]}),[{grid:{cellRecovery:{version:'11.5',reason:'success',recoveredDays:[1,21,31]}}}],p,2026,12);
 assert.equal(result.records.length,31);
 assert.deepEqual(result.records.filter(x=>x.code).map(x=>x.code),['NC','D','R']);
 assert.equal(result.records[1].code,'');
 assert.ok(result.records.every(x=>x.uncertain));
});
test('conflicting isolated ID cannot be overridden by weaker whole-page extraction',async()=>{
 let called=false;
 const r=await reviewMonthly(()=>{called=true;return {detectedId:'12345',records:[{date:'2026-12-01',code:'D'}]}},[{grid:{cellRecovery:{version:'11.5',reason:'isolated-id-conflict'}}}],p,2026,12);
 assert.equal(called,false);assert.equal(r.identity,'manual');assert.equal(r.records.length,31);assert.ok(r.records.every(x=>!x.code));
});
