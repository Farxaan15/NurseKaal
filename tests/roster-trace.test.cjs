const test=require('node:test');const assert=require('node:assert/strict');
const {reviewMonthly}=require('../src/monthlyRecovery');
const {rosterTrace}=require('../src/rosterTrace');
test('development logs omit raw identity, source path and OCR values',async()=>{
 const output=[], original=console.log;global.__DEV__=true;console.log=(line)=>output.push(line);
 try{
 const p={page:'PRIVATE_ROSTER.pdf',grid:{status:'grid-not-verified',idMatches:1,verticalLines:34},elements:[{text:'PRIVATE_NAME 1234567',left:0,right:100,top:100,bottom:110}]};
 const r=await reviewMonthly(()=>{throw Error('Employee ID found, but table alignment failed: PRIVATE_ROSTER.pdf');},[p],{id:'1234567',name:'PRIVATE_NAME'},2026,12);
 assert.equal(r.records.length,31);assert.ok(output.some(x=>x.includes('numericBoundaryMatches":1')));assert.ok(output.some(x=>x.includes('strict-rejected')));assert.ok(output.some(x=>x.includes('"stage":"final"')));assert.ok(!output.join('\n').match(/PRIVATE_NAME|PRIVATE_ROSTER|1234567/));
 }finally{console.log=original;delete global.__DEV__;}
});
test('production logging is disabled',()=>{const original=console.log;let count=0;global.__DEV__=false;console.log=()=>count++;try{rosterTrace('test',{n:1});assert.equal(count,0);}finally{console.log=original;delete global.__DEV__;}});
