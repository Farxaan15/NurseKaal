const assert=require('node:assert/strict');const {monthly,daily}=require('../src/localExtraction');
const t=(text,x,y)=>({text,left:x,right:x+8,top:y,bottom:y+10});const elements=[t('Example Nurse',0,40),t('00123',150,40)];for(let i=1;i<=31;i++)elements.push(t(String(i),170+i*20,10),t(i===2?'N':i===3?'?':'D',170+i*20,40));const pages=[{page:1,elements}],profile={id:'00123',name:'Example Nurse'};const m=monthly(pages,profile,2026,12);assert.equal(m.records.length,31);assert.equal(m.records[1].code,'N');assert.equal(m.records[2].uncertain,true);assert.throws(()=>monthly(pages,profile,2026,11));assert.throws(()=>monthly(pages,{...profile,id:'123'},2026,12));assert.throws(()=>monthly([...pages,...pages],profile,2026,12));assert.throws(
  ()=>daily(pages,profile,'2026-12-01','D'),
  /No matching employee found in a recognized clinical assignment row/i
);assert.throws(()=>daily(pages,profile,'2026-02-30','D'));console.log('Local extraction synthetic tests passed.');
