'use strict';
const {rosterTrace} = require('./rosterTrace');

// Offline recovery only. Results are drafts; never write schedules or alarms here.
const pad = n => String(n).padStart(2, '0');
const key = (y,m,d) => `${y}-${pad(m)}-${pad(d)}`;
const cx = t => (t.left+t.right)/2;
const cy = t => (t.top+t.bottom)/2;
const h = t => t.bottom-t.top;
const w = t => t.right-t.left;
const median = a => {const b=[...a].sort((x,y)=>x-y);return b.length ? (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2 : 0;};
const cleanCode = v => {
  const s=String(v??'').trim().replace(/[／⁄∕]/g,'/').toUpperCase();
  return /^[?？]+$/.test(s) ? '' : s;
};
const valid = t => t && typeof t.text==='string' && [t.left,t.top,t.right,t.bottom].every(Number.isFinite) && h(t)>0 && w(t)>0;
const elements = p => (Array.isArray(p?.elements)?p.elements:[]).filter(valid);
const exactId = (t,id) => t.text.trim()===id;
const numericId = (t,id) => /^\d+$/.test(id) && (t.text.match(/\d+/g)||[]).includes(id);
// A numeric ID followed by short attached OCR letters is eligible only with
// unique native and geometric evidence. Never interpret its suffix as a shift.
const attachedSuffix = (t,id) => t.text.trim().startsWith(id) && /^[A-Za-z]{1,3}$/.test(t.text.trim().slice(id.length));
const dateNumber = t => /^\d{1,2}$/.test(t.text.trim()) && +t.text.trim()>=1 && +t.text.trim()<=31 ? +t.text.trim() : 0;
const allowed = profile => new Set(['D','N','DC','NC','OFF','/','AL','R','DA','ACLS','BLS',...Object.keys(profile.codes||{})].map(cleanCode));

function draft(year,month,records=[],meta={}) {
  const count=new Date(year,month,0).getDate();
  const byDate=new Map(), duplicates=new Set();
  for(const r of records){if(!r||typeof r.date!=='string')continue;if(byDate.has(r.date))duplicates.add(r.date);byDate.set(r.date,r);}
  const full=Array.from({length:count},(_,i)=>{
    const date=key(year,month,i+1);
    const source=duplicates.has(date)?null:byDate.get(date);
    const code=cleanCode(source?.code);
    return {date,code,area:'',uncertain:true, evidence:code?String(source?.evidence||'Verify against the source.'): 'Enter from your original roster.'};
  });
  return {...meta,type:'monthly',records:full};
}

// Find a header hypothesis from directly recognized numeric cells. A model is
// used to validate alignment, not to fill unobserved header dates.
function findHeaders(tokens,employee,expected,attached=false){
  const anchors=tokens.filter(t=>dateNumber(t)&&cx(t)>employee.right&&cy(t)<cy(employee)-h(employee)*0.5)
    .map(t=>({t,day:dateNumber(t),x:cx(t),y:cy(t)}));
  // Bound pathological OCR inputs; never pick an arbitrary subset.
  rosterTrace('partial-header-input',{numericTokens:anchors.length,uniqueDays:[...new Set(anchors.map(v=>v.day))].sort((x,y)=>x-y),employeeHeight:h(employee)});
  if(anchors.length<10||anchors.length>400)return [];
  const candidates=new Map();
  const rejects={shortSpan:0,pitch:0,slope:0,origin:0,coverage:0,order:0};
  for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++){
    const p=anchors[i],q=anchors[j],delta=q.day-p.day;
    if(Math.abs(delta)<10){rejects.shortSpan++;continue;}
    const pitch=(q.x-p.x)/delta;
    if(pitch<Math.max(1,median([h(p.t),h(q.t)])*.65)){rejects.pitch++;continue;}
    const slope=(q.y-p.y)/(q.x-p.x);
    if(Math.abs(slope)>.15){rejects.slope++;continue;}
    const x0=p.x-(p.day-1)*pitch, y0=p.y-slope*p.x;
    // The ID+suffix box may intrude into day 1, but cannot be treated
    // as the ID cell boundary. Keep all actual read cells beyond that box.
    const overlap=employee.right-x0;
    if(x0<=employee.right&&(!attached||x0<=cx(employee)||overlap>pitch*.5)){rejects.origin++;continue;}
    const matches=new Map(), ambiguous=new Set();
    for(const v of anchors){
      const dx=Math.abs(v.x-(x0+(v.day-1)*pitch));
      const dy=Math.abs(v.y-(y0+slope*v.x));
      if(dx>pitch*(attached ? .22 : .36)||dy>Math.max(1,h(v.t)*.65))continue;
      const old=matches.get(v.day);
      if(old && (Math.abs(old.x-v.x)>pitch*.12||Math.abs(old.y-v.y)>h(v.t)*.5))ambiguous.add(v.day);
      if(!old||dx<old.error)matches.set(v.day,{...v,error:dx});
    }
    for(const d of ambiguous)matches.delete(d);
    const points=[...matches.values()].sort((u,v)=>u.day-v.day);
    if(points.length<Math.max(attached?19:10,Math.ceil(expected*(attached ? .65 : .40)))||points[points.length-1].day-points[0].day<expected*(attached ? .72 : .50)){rejects.coverage++;continue;}
    // Require a broadly regular ordered sequence; do not use an unrelated numeric row.
    if(points.some((v,k)=>k>0&&(v.x-points[k-1].x)/(v.day-points[k-1].day)<pitch*.55)){rejects.order++;continue;}
    const score=points.length*10-points.reduce((sum,v)=>sum+v.error/pitch,0);
    const signature=points.map(v=>`${v.day}:${v.x.toFixed(2)}:${v.y.toFixed(2)}`).join('|');
    const old=candidates.get(signature);
    if(!old||old.score<score)candidates.set(signature,{points,pitch,slope,score,origin:x0,attached,monthMismatch:points.some(v=>v.day>expected)});
  }
  const ranked=[...candidates.values()].sort((u,v)=>v.score-u.score).slice(0,12);
  rosterTrace('partial-header-fit',{candidates:candidates.size,rejects,best:ranked.slice(0,3).map(v=>({days:v.points.map(t=>t.day),pitch:v.pitch,slope:v.slope,origin:v.origin,originGap:v.origin-employee.right,score:v.score,monthMismatch:v.monthMismatch}))});
  return ranked;
}

function readCells(tokens,employee,header,profile,traceGeometry=false){
  const codes=allowed(profile), out=new Map();
  const {pitch,slope,points}=header;
  const skipped={empty:[],multiple:[],unknown:[],bounds:[],neighbor:[]};
  const geometry=[];
  for(const anchor of points){
    // Only date cells with a directly observed header are eligible here.
    const center=anchor.x;
    const left=center-pitch*.38,right=center+pitch*.38;
    const rowY=x=>cy(employee)+slope*(x-cx(employee));
    const tolerance=Math.max(.5,Math.min(h(employee)*.42,pitch*.19));
    if(header.attached){
      // Even a correctly positioned header cannot authorize a token overlapping the ID box.
      if(left<employee.right){skipped.bounds.push(anchor.day);continue;}
      if(traceGeometry){
      const nearby=tokens.filter(t=>t!==employee&&Math.abs(cx(t)-center)<=pitch*.5&&Math.abs(cy(t)-rowY(cx(t)))<=pitch*1.2)
        .sort((u,v)=>Math.abs(cy(u)-rowY(cx(u)))-Math.abs(cy(v)-rowY(cx(v)))).slice(0,4);
      geometry.push({day:anchor.day,tolerance,nearby:nearby.map(t=>({dx:Math.round(cx(t)-center),dy:Math.round(cy(t)-rowY(cx(t))),width:w(t),height:h(t),knownCode:codes.has(cleanCode(t.text))}))});
      }
    }
    const row=tokens.filter(t=>t!==employee&&cx(t)>employee.right&&cx(t)>=left&&cx(t)<=right&&Math.abs(cy(t)-rowY(cx(t)))<=tolerance);
    // Multiple or spanning OCR tokens are not safe to concatenate or split.
    if(row.length!==1){skipped[row.length?'multiple':'empty'].push(anchor.day);continue;}
    const t=row[0], code=cleanCode(t.text);
    if(!codes.has(code)||!code){skipped.unknown.push(anchor.day);continue;}
    if(t.left<center-pitch*.49||t.right>center+pitch*.49||h(t)>h(employee)*1.6){skipped.bounds.push(anchor.day);continue;}
    // A nearby competing token overlapping the same row corridor is ambiguous.
    if(tokens.some(u=>u!==t&&u!==employee&&cx(u)>employee.right&&u.right>left&&u.left<right&&u.top<rowY(cx(u))+tolerance&&u.bottom>rowY(cx(u))-tolerance&&Math.abs(cy(u)-rowY(cx(u)))>tolerance)){skipped.neighbor.push(anchor.day);continue;}
    out.set(anchor.day,code);
  }
  if(header.attached&&traceGeometry){
    for(let i=0;i<geometry.length;i+=5)rosterTrace('attached-row-geometry',{cells:geometry.slice(i,i+5)});
  }
  rosterTrace('partial-cell-fit',{readable:out.size,recoveredDays:[...out.keys()],skipped});
  return out;
}

function partial(pages,profile,year,month){
  const expected=new Date(year,month,0).getDate(), id=String(profile.id||'').trim();
  const nativeCount=pages.reduce((n,p)=>n+(Number(p?.grid?.idMatches)||0),0);
  const found=[], numeric=[];
  for(const page of pages){const tokens=elements(page);for(const employee of tokens){
    if(exactId(employee,id))found.push({page,tokens,employee});
    if(numericId(employee,id))numeric.push({page,tokens,employee});
  }}
  rosterTrace('partial-identity',{nativeMatches:nativeCount,exactMatches:found.length,pages:pages.map((p,i)=>({page:i+1,elements:elements(p).length,nativeMatches:Number(p.grid?.idMatches)||0,exactMatches:elements(p).filter(t=>exactId(t,id)).length,numericBoundaryMatches:elements(p).filter(t=>id&&(t.text.match(/\d+/g)||[]).includes(id)).length,mergedDateTokens:elements(p).filter(t=>/^\d{1,2}(?:\s+\d{1,2})+$/.test(t.text.trim())).length,gridStatus:p.grid?.status||'unavailable',verticalLines:Number(p.grid?.verticalLines)||0,headerAnchors:Number(p.grid?.headerAnchors)||0}))});
  let selected=found.length===1?found[0]:null, attached=false;
  if(!selected&&found.length===0&&numeric.length===1&&nativeCount===1){
    const candidate=numeric[0];
    const {page,tokens,employee}=candidate;
    const headerHeights=tokens.filter(t=>dateNumber(t)&&cx(t)>employee.right&&cy(t)<cy(employee)).map(h);
    const typical=median(headerHeights);
    const checks={suffix:attachedSuffix(employee,id),native:Number(page.grid?.idMatches)===1,
      physicalLines:Number(page.grid?.verticalLines)>=expected+1,
      height:headerHeights.length>=19&&h(employee)<=typical*2.4};
    if(Object.values(checks).every(Boolean)){selected=candidate;attached=true;}
    rosterTrace('attached-id-check',{checks,accepted:attached});
  }
  if(nativeCount>1||found.length>1||numeric.length>1||!selected)return {records:[],identity:'manual',reason:found.length>1||nativeCount>1||numeric.length>1?'More than one employee match.':'Employee row could not be verified.'};
  const {page,tokens,employee}=selected;
  if(page.grid?.detectedId && String(page.grid.detectedId).trim()!==id)return {records:[],identity:'manual',reason:'Employee identity could not be verified.'};
  const headers=findHeaders(tokens,employee,expected,attached);
  if(!headers.length)return {records:[],identity:'id_only',reason:'Date alignment could not be verified.'};
  const best=headers[0];
  if(best.monthMismatch)return {records:[],identity:'id_only',reason:'Check the selected roster month.'};
  const peers=headers.filter(v=>v.score>=best.score-12);
  if(attached)rosterTrace('attached-grid-selected',{days:best.points.map(v=>v.day),origin:best.origin,pitch:best.pitch,originGap:best.origin-employee.right,peerCount:peers.length});
  if(peers.some(v=>v.monthMismatch))return {records:[],identity:'id_only',reason:'Check the selected roster month.'};
  const maps=peers.map((v,i)=>readCells(tokens,employee,v,profile,i===0));
  const records=[];
  for(const [day,code] of maps[0]){
    if(!maps.every(m=>m.get(day)===code))continue;
    records.push({date:key(year,month,day),code,evidence:'Employee row and date header aligned. Verify against the source.'});
  }
  rosterTrace('partial-consensus',{candidateCount:peers.length,firstCount:maps[0].size,agreedCount:records.length});
  return {records,identity:'id_only',reason:records.length?'Some shifts recovered.':'No individual shifts could be verified.'};
}

async function reviewMonthly(strictMonthly,pages,profile,year,month,failedFiles=0){
  if(!Number.isInteger(year)||year<1900||year>2200||!Number.isInteger(month)||month<1||month>12||!String(profile?.id||'').trim()||!String(profile?.name||'').trim())throw Error('Check your employee profile and roster month.');
  pages=Array.isArray(pages)?pages.filter(p=>p&&typeof p==='object'):[];
  const failedWarning=failedFiles?['Some selected files could not be read. Check the original roster.']:[];
  rosterTrace('begin',{version:'11.6',year,month,expected:new Date(year,month,0).getDate(),pages:pages.length,failedFiles});
  for (let i=0;i<pages.length;i++) {
    const d=pages[i].grid?.cellRecovery;
    if (d?.version==='11.5' || d?.version==='11.6') {
      rosterTrace('native-cell-grid',{page:i+1,reason:d.reason,previousStatus:d.previousStatus,anchorTokens:d.anchorTokens,anchors:d.anchors,pitch:d.pitch,projection:d.projection,physicalLines:d.physicalLines,borders:d.borders,idRow:d.idRow,isolatedIdVerified:d.isolatedIdVerified});
      rosterTrace('native-cell-result',{page:i+1,recoveredDays:d.recoveredDays||[],missing:d.missing||[],rows:d.rows||[]});
    }
  }
  // Independent ID crop contradicted the requested identity. Do not let
  // the less reliable whole-page path override that evidence.
  if (pages.some(p=>p.grid?.cellRecovery?.reason==='isolated-id-conflict')) {
    rosterTrace('final',{identity:'manual',recovered:0,reason:'Independent identity check disagreed.'});
    return draft(year,month,[],{identity:'manual',detectedId:'',detectedName:'',recoveryMode:'manual',warnings:['Employee identity could not be verified. Check the source before entering shifts.',...failedWarning]});
  }
  try{
    const result=await strictMonthly(pages,profile,year,month);
    if(result&&Array.isArray(result.records)&&String(result.detectedId||'').trim()===String(profile.id).trim()){
      // NN is a likely duplicate OCR glyph, but only suggest N for an
      // independently read physical cell and never override a defined NN code.
      const customNN=Object.keys(profile.codes||{}).some(c=>cleanCode(c)==='NN');
      const nativePages=pages.filter(p=>p.grid?.status==='success' && String(p.grid.detectedId).trim()===String(profile.id).trim());
      const nativeSlots=nativePages.length===1 && Array.isArray(nativePages[0].grid.slots)?nativePages[0].grid.slots:[];
      const corrected=[];
      const records=result.records.map(record=>{
        if(customNN || cleanCode(record?.code)!=='NN')return record;
        const slot=nativeSlots.find(v=>key(year,month,v.day)===record.date && cleanCode(v.code)==='NN');
        if(!slot)return record;
        corrected.push(slot.day);
        return {...record,code:'N',uncertain:true,evidence:'Possible duplicate OCR character (NN → N). Confirm with the original roster.'};
      });
      if(corrected.length)rosterTrace('duplicate-night-suggestion',{days:corrected});
      const full=draft(year,month,records,{...result,warnings:[...(result.warnings||[]),...(corrected.length?['Check suggested N corrections against your roster.']:[]),...failedWarning]});
      rosterTrace('strict-result',{recovered:full.records.filter(r=>r.code).length,total:full.records.length});
      if(full.records.some(r=>r.code))return full;
    }
  }catch(error){
    // Match fixed error categories only; raw error text can contain filenames.
    const message=String(error?.message||'');
    const reason=/multiple/i.test(message)?'multiple-matches':/alignment/i.test(message)?'alignment-failed':/not detected/i.test(message)?'id-not-detected':/identity/i.test(message)?'identity-mismatch':/no readable/i.test(message)?'empty-cells':/grid/i.test(message)?'invalid-grid':'other';
    rosterTrace('strict-rejected',{reason});
  }
  let recovered;
  try{recovered=partial(pages,profile,year,month);}catch(_error){rosterTrace('partial-exception',{});recovered={records:[],identity:'manual',reason:'Date alignment could not be verified.'};}
  rosterTrace('final',{identity:recovered.identity,recovered:recovered.records.length,reason:recovered.reason});
  return draft(year,month,recovered.records,{
    identity:recovered.identity, detectedId:recovered.identity==='id_only'?String(profile.id).trim():'',detectedName:'',
    recoveryMode:recovered.records.length?'partial':'manual',
    warnings:[recovered.reason,'Verify employee, month and every shift using the original roster.',...failedWarning],
  });
}
module.exports={reviewMonthly,partial,cleanCode};
