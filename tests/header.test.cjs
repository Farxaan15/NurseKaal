const assert=require('node:assert/strict');const {monthly}=require('../src/localExtraction');
const t=(text,x,y,w=8)=>({text,left:x,right:x+w,top:y,bottom:y+10});
const profile={id:'00123',name:'Example Nurse'};
const elements=[t('Example Nurse',0,40,100),t('00123',150,40,12)];
for(let i=1;i<=31;i++){if(i!==12)elements.push(t(String(i).padStart(2,'0'),170+i*20,10+(i%2)*2));elements.push(t(i===12?'N':'D',170+i*20,40));}
const m=monthly([{page:1,elements}],profile,2026,12);assert.equal(m.records.length,31);assert.equal(m.records[11].code,'N');assert(m.records.every(r=>r.uncertain));
assert.throws(()=>monthly([{page:1,elements}],profile,2026,11),/ID found/);
assert.throws(()=>monthly([{page:1,elements}],{...profile,id:'555'},2026,12),/ID not detected/);
console.log('Missing header, staggered header, and diagnostic tests passed.');
