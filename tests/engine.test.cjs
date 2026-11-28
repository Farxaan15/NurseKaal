const assert=require('node:assert/strict');const {classify,timing,upcoming,extractMonthly,daysInMonth}=require('../src/engine');
assert.equal(classify('???').kind,'unknown');assert.equal(classify('/').kind,'off');
assert.equal(timing('2026-12-01',classify('/')),null);assert.equal(classify('AL').kind,'leave');assert.equal(daysInMonth(2028,2),29);
assert.equal(new Date(timing('2026-12-01',classify('D')).alarm).toISOString(),'2026-12-01T02:30:00.000Z');
assert.equal(new Date(timing('2026-12-01',classify('N')).alarm).toISOString(),'2026-12-01T14:30:00.000Z');
assert.equal(timing('2026-12-01',classify('OFF')),null);
assert.equal(upcoming({'2026-12-01':{code:'D',confirmed:false}},{},0),null);
const token=(text,x,y)=>({text,left:x,right:x+8,top:y,bottom:y+10});const elements=[token('EXAMPLE NURSE',0,40),token('12345',150,40)];for(let i=1;i<=31;i++){elements.push(token(String(i),170+i*20,10),token(i===2?'N':'D',170+i*20,40));}const out=extractMonthly([{page:1,elements}],'12345','Example Nurse');assert.equal(out.length,1);assert.equal(out[0].verified,true);assert.equal(out[0].slots[1].code,'N');assert.equal(extractMonthly([{page:1,elements}],'99999','Example Nurse').length,0);console.log('Engine assertions passed (synthetic OCR coordinates).');
