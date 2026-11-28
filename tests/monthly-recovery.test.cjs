const test=require('node:test');const assert=require('node:assert/strict');
const {reviewMonthly,cleanCode}=require('../src/monthlyRecovery');
const profile={id:'12345',name:'TEST NURSE',codes:{CUSTOM:{kind:'day'},'😴 OFF':{kind:'off'}}};
const fail=()=>{throw Error('Employee ID found, but table alignment failed.');};
const token=(text,x,y,width=8,height=8)=>({text,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
function sample({missing=[4,8,13,19,24,28],count=31,working=[1,2,3,5,9,10,16,22,25,31],slope=0}={}){
 const id=token('12345',50,100,30,10),elements=[id];
 for(let d=1;d<=count;d++){const x=100+(d-1)*20;if(!missing.includes(d))elements.push(token(String(d),x,20+slope*(x-50)));if(working.includes(d))elements.push(token(d%2?'D':'/',x,100+slope*(x-50)));}
 return {page:2,method:'local-ocr',grid:{status:'grid-not-verified',idMatches:1,verticalLines:34,headerAnchors:0},elements};
}
const get=(r,d)=>r.records[d-1].code;
test('25 anchors and sparse readable shifts recover whole month',async()=>{const r=await reviewMonthly(fail,[sample()],profile,2026,12);assert.equal(r.recoveryMode,'partial');assert.equal(r.records.length,31);assert.equal(get(r,1),'D');assert.equal(get(r,2),'/');assert.equal(get(r,4),'');assert.equal(get(r,6),'');assert.equal(get(r,31),'D');assert.equal(r.records.filter(x=>x.code).length,10);});
test('missing header never guessed',async()=>{const r=await reviewMonthly(fail,[sample({working:[4,5]})],profile,2026,12);assert.equal(get(r,4),'');assert.equal(get(r,5),'D');});
test('unknown row never populated',async()=>{const p=sample();p.elements=p.elements.filter(t=>t.text!==profile.id);p.grid.idMatches=0;const r=await reviewMonthly(fail,[p],profile,2026,12);assert.equal(r.identity,'manual');assert.equal(r.records.length,31);assert.ok(r.records.every(x=>!x.code));});
test('duplicate identity refuses partial extraction',async()=>{const r=await reviewMonthly(fail,[sample(),sample()],profile,2026,12);assert.equal(r.recoveryMode,'manual');assert.ok(r.records.every(x=>!x.code));});
test('neighboring row not copied',async()=>{const p=sample({working:[5]});p.elements.push(token('N',100,111),token('N',120,88));const r=await reviewMonthly(fail,[p],profile,2026,12);assert.equal(get(r,1),'');assert.equal(get(r,2),'');assert.equal(get(r,5),'D');});
test('multiple and spanning cell tokens remain missing',async()=>{const p=sample({working:[5]});p.elements.push(token('D',99,100),token('N',101,100),token('N',120,100,25));const r=await reviewMonthly(fail,[p],profile,2026,12);assert.equal(get(r,1),'');assert.equal(get(r,2),'');});
test('sloped header and parallel employee row',async()=>{const r=await reviewMonthly(fail,[sample({slope:.05})],profile,2026,12);assert.equal(get(r,31),'D');assert.equal(get(r,2),'/');});
test('month mismatch never maps 31-day source into 30-day month',async()=>{const r=await reviewMonthly(fail,[sample()],profile,2026,11);assert.equal(r.records.length,30);assert.ok(r.records.every(x=>!x.code));});
test('empty OCR and unreadable file still yields editable leap month',async()=>{const r=await reviewMonthly(fail,[],profile,2028,2,1);assert.equal(r.records.length,29);assert.ok(r.records.every(x=>!x.code&&!x.unavailable));assert.match(r.warnings.join(' '),/could not be read/);});
test('successful extractor output preserved, absent dates and placeholders filled',async()=>{const strict=()=>({identity:'id_and_name',detectedId:profile.id,records:[{date:'2026-12-01',code:'N'},{date:'2026-12-02',code:'？'},{date:'2026-12-03',code:'😴 OFF'}]});const r=await reviewMonthly(strict,[],profile,2026,12);assert.equal(get(r,1),'N');assert.equal(get(r,2),'');assert.equal(get(r,3),'😴 OFF');assert.equal(get(r,31),'');});
test('duplicate strict dates are blank, not silently chosen',async()=>{const strict=()=>({detectedId:profile.id,records:[{date:'2026-12-01',code:'D'},{date:'2026-12-01',code:'N'},{date:'2026-12-02',code:'/'}]});const r=await reviewMonthly(strict,[],profile,2026,12);assert.equal(get(r,1),'');assert.equal(get(r,2),'/');});
test('unconfigured OCR text never promoted to partial shift',async()=>{const p=sample({working:[5]});p.elements.push(token('NAME',100,100),token('CUSTOM',120,100,12));const r=await reviewMonthly(fail,[p],profile,2026,12);assert.equal(get(r,1),'');assert.equal(get(r,2),'CUSTOM');});
test('placeholders never become shift codes',async()=>{assert.equal(cleanCode('??'),'');assert.equal(cleanCode('？'),'');assert.equal(cleanCode('／'),'/');});

test('async native adapter success is preserved',async()=>{const strict=async()=>({detectedId:profile.id,records:[{date:'2026-12-01',code:'N'}]});const r=await reviewMonthly(strict,[],profile,2026,12);assert.equal(get(r,1),'N');});
