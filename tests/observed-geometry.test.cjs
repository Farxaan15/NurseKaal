const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewMonthly}=require('../src/monthlyRecovery');
// Header coordinates and ID box from the reported trace. Shift tokens are
// synthetic: the trace did not provide the actual employee-row OCR tokens.
const observed=[[2,1164.5,699,28],[3,1232.5,699,28],[6,1434.5,699,28],[7,1499.5,699,28],[8,1564.5,699,28],[9,1632.5,699,28],[12,1828.5,699,28],[13,1899.5,699,28],[14,1967.5,699,28],[15,2032.5,699,28],[16,2097.5,699,28],[17,2164.5,699,28],[18,2231.5,699,28],[19,2294.5,699,28],[20,2369.5,699,28],[21,2434.5,699,28],[22,2498.5,700,18],[23,2567,700,18],[24,2633,698,16],[25,2709,696.5,23],[25,2775,696.5,23],[27,2838,698,18],[28,2904,698,18],[29,2971,696,16],[30,3037.5,697,18],[31,3102,697,18]];
const profile={id:'12345',name:'TEST NURSE',codes:{NOT:{kind:'other'}}};
const fail=()=>{throw Error('Employee ID found, but table alignment failed.');};
const token=(text,x,y,width=24,height=20)=>({text,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
function sample(){
 const elements=[{text:'12345Nc',left:932,top:2348,right:1112,bottom:2387}];
 for(const [d,x,y,h] of observed){elements.push(token(String(d),x,y,26,h));elements.push(token(d%2?'D':'N',x,2367.5-.001*(x-1022)));}
 // Noise in another row: it must not become a shift in the target row.
 for(const [,x] of observed)elements.push(token('AL',x,2314));
 return {page:2,grid:{status:'grid-not-verified',idMatches:1,verticalLines:34,headerAnchors:0},elements};
}
const run=p=>reviewMonthly(fail,[p],profile,2026,12);
const count=r=>r.records.filter(v=>v.code).length;
test('reported overlapping ID box and duplicate 25: 24 consensus synthetic shifts retained',async()=>{
 const r=await run(sample());assert.equal(count(r),24);assert.equal(r.records.length,31);
 for(let d=1;d<=31;d++)assert.equal(r.records[d-1].code,[1,4,5,10,11,25,26].includes(d)?'':d%2?'D':'N');
});
test('attached letters are never used as day 1 shift',async()=>{const r=await run(sample());assert.equal(r.records[0].code,'');});
test('duplicate day header not silently reassigned to day 26',async()=>{const r=await run(sample());assert.equal(r.records[24].code,'');assert.equal(r.records[25].code,'');});
test('attached ID requires native and physical-line evidence',async()=>{const p=sample();p.grid.verticalLines=0;assert.equal(count(await run(p)),0);p.grid.verticalLines=34;p.grid.idMatches=0;assert.equal(count(await run(p)),0);});
test('longer numeric ID and multiple occurrences rejected',async()=>{const p=sample();p.elements[0].text='912345Nc';assert.equal(count(await run(p)),0);p.elements[0].text='12345Nc';p.elements.push(token('12345',900,2000));assert.equal(count(await run(p)),0);});
test('missing target row shift stays blank even with neighboring row tokens',async()=>{const p=sample();p.elements=p.elements.filter(t=>!(t.text==='N'&&t.left===1164.5-12&&t.top>2300));const r=await run(p);assert.equal(r.records[1].code,'');assert.equal(count(r),23);});
test('only a single short attached suffix is eligible',async()=>{const p=sample();p.elements[0].text='12345 OTHER';assert.equal(count(await run(p)),0);p.elements[0].text='12345NC2';assert.equal(count(await run(p)),0);});
