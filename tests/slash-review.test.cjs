const test=require('node:test');const assert=require('node:assert/strict');
const {reviewMonthly}=require('../src/monthlyRecovery');
const p={id:'12345',name:'Test',codes:{}};
const page={grid:{status:'success',detectedId:p.id,slots:[{day:5,code:'NN'},{day:3,code:'/'}]}};
const strict=()=>({detectedId:p.id,identity:'id_only',records:[{date:'2026-12-05',code:'NN'},{date:'2026-12-03',code:'/'},{date:'2026-12-07',code:''}]});
test('native NN is a reviewable N suggestion; slash preserved; blank not inferred',async()=>{const r=await reviewMonthly(strict,[page],p,2026,12);assert.equal(r.records[4].code,'N');assert.match(r.records[4].evidence,/NN/);assert.equal(r.records[2].code,'/');assert.equal(r.records[6].code,'');assert.ok(r.records[4].uncertain);});
test('configured custom NN remains intact',async()=>{const r=await reviewMonthly(strict,[page],{...p,codes:{NN:{kind:'night'}}},2026,12);assert.equal(r.records[4].code,'NN');});
test('non-native NN is unchanged',async()=>{const r=await reviewMonthly(strict,[],p,2026,12);assert.equal(r.records[4].code,'NN');});
