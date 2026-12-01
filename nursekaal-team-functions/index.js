const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp,getApps}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {getMessaging}=require('firebase-admin/messaging');
const {createHash,randomInt}=require('node:crypto');
const {id,kind,dateOK,monthOK,slot,swapPlan,eligible}=require('./logic');
if(!getApps().length)initializeApp();
const db=getFirestore();
// Public, read-only release metadata. No login, roster or team information required.
exports.nursekaalVersionPolicy=onCall({region:'us-central1',maxInstances:5},async()=>{
 const snapshot=await db.collection('nursekaalReleasePolicy').doc('android').get();
 if(!snapshot.exists)return {minimumVersionCode:0};
 const minimumVersionCode=snapshot.data()?.minimumVersionCode;
 if(!Number.isSafeInteger(minimumVersionCode)||minimumVersionCode<0||minimumVersionCode>2100000000){
  throw new HttpsError('failed-precondition','Release policy is invalid.');
 }
 return {minimumVersionCode};
});
const member=u=>db.collection('nursekaalTeamMembers').doc(u);
const profile=u=>db.collection('nursekaalConnectProfiles').doc(u);
const calendar=u=>db.collection('nursekaalConnectCalendars').doc(u);
const invite=c=>db.collection('nursekaalTeamInvites').doc(c);
const group=g=>db.collection('nursekaalTeamGroups').doc(g);
const swap=s=>db.collection('nursekaalTeamSwaps').doc(s);
const tokenRef=token=>db.collection('nursekaalTeamAlertTokens').doc(createHash('sha256').update(token).digest('hex'));
const fail=(m='Action unavailable.')=>{throw new HttpsError('failed-precondition',m);};
const requireIt=(v,m)=>{if(!v)fail(m);};
const text=(v,n)=>typeof v==='string'?Array.from(v.trim()).slice(0,n).join(''):'';
const hasControlCharacters=value=>Array.from(value).some(ch=>{const n=ch.charCodeAt(0);return n<=31||n===127;});
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const key=v=>{requireIt(safeId(v),'Invalid selection.');return v;};
const arr=(v)=>Array.isArray(v)?v:[];
const stamp=()=>FieldValue.serverTimestamp();
const card=(u,p)=>({uid:u,name:p.rosterName});
const fingerprint=p=>p.createdAt?.toMillis?.()||0;
const valid=(m,p)=>!!(m&&p&&m.active&&m.generation===fingerprint(p));
function cap(a,n=40){requireIt(a.length<n,'Limit reached. Remove an old item first.');}
async function read(t,r){const s=await t.get(r);return s.exists?s.data():null;}
// Short codes are lookup handles, never direct group-access credentials.
const INVITE_MS=30*60*1000, REQUEST_MS=24*60*60*1000;
const isShortCode=c=>typeof c==='string'&&/^\d{6}$/.test(c);
const inviteInput=c=>{const value=typeof c==='string'?c.trim():'';requireIt(isShortCode(value),'Enter the six-digit invitation code.');return value;};
const freshInvite=(row)=>!!row&&Number.isFinite(row.expiresAt)&&row.expiresAt>Date.now();
async function allocateInvite(t,exclude){
 for(let attempt=0;attempt<24;attempt+=1){const value=String(randomInt(1000000)).padStart(6,'0');if(value===exclude)continue;const existing=await read(t,invite(value));if(!existing||(Number.isFinite(existing.expiresAt)&&existing.expiresAt<=Date.now()))return value;}
 fail('Could not generate a code. Try again.');
}
// Commit failed-guess counters independently of the main action transaction.
async function limitInvitationAttempts(u){
 const ref=invite('rate_'+createHash('sha256').update(u).digest('hex'));
 await db.runTransaction(async t=>{const now=Date.now(),old=await read(t,ref);const within=old&&now-old.startedAt<15*60*1000;const count=within?old.count:0;requireIt(count<8,'Too many invitation attempts. Try again in 15 minutes.');t.set(ref,{startedAt:within?old.startedAt:now,count:count+1});});
}
const liveRequests=x=>Object.fromEntries(Object.entries(x.joinRequests||{}).filter(([,r])=>r.expiresAt>Date.now()));
const personCache=new WeakMap();
async function person(t,u){let cache=personCache.get(t);if(!cache){cache=new Map();personCache.set(t,cache);}if(!cache.has(u))cache.set(u,Promise.all([read(t,profile(u)),read(t,member(u))]).then(([p,m])=>({p,m,ok:valid(m,p)})));return cache.get(u);}
async function active(t,u){const v=await person(t,u);requireIt(v.ok,'Activate your team profile first.');return v;}
function edge(m,u){return m.contacts?.[u]||null;}
function blocked(a,b,u,v){return edge(a,v)?.status==='blocked'||edge(b,u)?.status==='blocked';}
function connected(a,b,u,v){return edge(a,v)?.status==='accepted'&&edge(b,u)?.status==='accepted'&&edge(a,v)?.generation===b.generation&&edge(b,u)?.generation===a.generation;}
function putEdge(t,u,m,v,e){t.update(member(u),{contacts:{...m.contacts,[v]:e}});}
async function readMonth(t,u,m){const c=await read(t,calendar(u));if(!c?.active)return null;const s=await read(t,calendar(u).collection('months').doc(m));return s?{codes:s.codes,revision:c.revision}:null;}
async function allMonths(t,u){const c=await read(t,calendar(u));requireIt(c?.active,'Both calendars must be synchronized.');const q=await t.get(calendar(u).collection('months'));requireIt(q.size<=12,'Calendar limit exceeded.');const months={};q.forEach(s=>{months[s.id]=s.data().codes;});return {revision:c.revision,months};}
async function relationship(t,u,v,a,b,g){if(blocked(a.m,b.m,u,v))return false;if(g){const x=await read(t,group(g));return !!(x?.members?.[u]?.generation===a.m.generation&&x.members[v]?.generation===b.m.generation&&x.members[v]?.share);}return connected(a.m,b.m,u,v)&&edge(b.m,u).share===true;}
const ACCOUNT_ONLY='__NK_GOOGLE_ACCOUNT_V1__';
const sameZone=(a,b)=>Number.isInteger(a.offsetMinutes)&&a.offsetMinutes===b.offsetMinutes;
const groupType=x=>x.type==='social'?'social':'hospital';
async function visiblePosts(t,x,u,a){
 const authors=new Map(),posts=[];
 for(const post of arr(x.posts)){
  if(!x.members?.[post.uid])continue;
  if(!authors.has(post.uid))authors.set(post.uid,post.uid===u?{m:a,ok:true}:await person(t,post.uid));
  const b=authors.get(post.uid);if(b.ok&&x.members[post.uid].generation===b.m.generation&&!blocked(a,b.m,u,post.uid))posts.push(post);
 }return posts;
}
function seenPost(e,p){return arr(e?.seenPosts).includes(p.id);}
// Exchange authorization follows current invitation membership, never a typed hospital name.
async function swapGroup(t,u,v,self,b,g){
 const a=self.m;if(blocked(a,b.m,u,v)||!sameZone(self.p,b.p))return null;
 for(const candidate of g?[g]:arr(a.groups)){
  const x=await read(t,group(candidate));if(!x||groupType(x)!=='hospital')continue;
  const aa=x.members?.[u],bb=x.members?.[v];
  if(aa?.generation===a.generation&&bb?.generation===b.m.generation&&aa.share===true&&bb.share===true)return candidate;
 }
 return null;
}
function recordEvent(t,u,m,msg){const events=[{id:id(),message:msg,at:Date.now()},...arr(m.events)].slice(0,40);t.update(member(u),{events});}
function duty(m,c){return arr(m.definitions).find(x=>x.code===c)?.kind||kind(c);}
function matchSchedule(a,b,ma,mb){return a.map((c,i)=>{const x=duty(ma,c),y=duty(mb,b[i]);return !c||!b[i]?'missing':x==='off'&&y==='off'?'off':x===y&&['day','night'].includes(x)?'same':x==='unknown'||y==='unknown'?'unknown':'different';});}
exports.nursekaalTeam=onCall({region:'us-central1',timeoutSeconds:60,maxInstances:5},async req=>{
 const u=req.auth?.uid; if(!u)throw new HttpsError('unauthenticated','Sign in to continue.');
 const d=req.data||{}, op=typeof d.op==='string'?d.op:'';
 try{if(op==='connect'||op==='groupJoin')await limitInvitationAttempts(u);let notifications=[];const result=await db.runTransaction(async t=>{
  notifications=[];personCache.delete(t);
  const event=(tx,who,m,msg)=>{recordEvent(tx,who,m,msg);notifications.push(who);};
  const self=await person(t,u),a=self.m;
  if(op==='clearLegacyIdentity'){
   const p=self.p;requireIt(p,'Create your Connect profile first.');
   const legacyGroups=[];
   if(self.ok)for(const g of arr(a.groups)){const x=await read(t,group(g));if(x?.members?.[u]?.generation===a.generation&&Object.prototype.hasOwnProperty.call(x,'hospitalKey'))legacyGroups.push(g);}
   t.update(profile(u),{employeeId:ACCOUNT_ONLY,hospital:''});
   for(const g of legacyGroups)t.update(group(g),{hospitalKey:FieldValue.delete()});return {};
  }
  if(op==='activate'){
   requireIt(self.p,'Create your private profile first.');if(self.ok)return {code:a.code};
   const c=await allocateInvite(t,a?.code),expiresAt=Date.now()+INVITE_MS;const old=a?.code?await read(t,invite(a.code)):null;
   if(old?.uid===u)t.delete(invite(a.code));t.set(member(u),{active:true,generation:fingerprint(self.p),code:c,codeExpiresAt:expiresAt,contacts:{},groups:[],swaps:[],events:[]});t.set(invite(c),{uid:u,generation:fingerprint(self.p),expiresAt});return {code:c};
  }
  if(op==='status'&&!self.ok)return {active:false};
  requireIt(self.ok,'Activate your team profile first.');
  if(op==='personalRotate'){const c=await allocateInvite(t,a.code),expiresAt=Date.now()+INVITE_MS;const old=a.code?await read(t,invite(a.code)):null;if(old?.uid===u)t.delete(invite(a.code));t.set(invite(c),{uid:u,generation:a.generation,expiresAt});t.update(member(u),{code:c,codeExpiresAt:expiresAt});return {}; }
  if(op==='status'){
   const [contacts,groups,swaps]=await Promise.all([
    Promise.all(Object.entries(a.contacts||{}).map(async ([v,e])=>{const b=await person(t,v);return b.ok&&e.generation===b.m.generation&&edge(b.m,u)?.generation===a.generation?{...card(v,b.p),name:e.status==='sent'?'Pending colleague':b.p.rosterName,sameHospital:!!await swapGroup(t,u,v,self,b,null),status:e.status,share:e.share===true,sharedWithMe:edge(b.m,u)?.share===true,canUnblock:e.blockedBy===u}:null;})).then(xs=>xs.filter(Boolean)),
    Promise.all(arr(a.groups).map(async g=>{const x=await read(t,group(g));if(x?.members?.[u]?.generation!==a.generation)return null;const posts=await visiblePosts(t,x,u,a),latest=posts[0];return {id:g,name:x.name,type:groupType(x),count:Object.keys(x.members).length,owner:x.owner===u,joinPending:x.owner===u?Object.keys(liveRequests(x)).length:0,unread:posts.filter(p=>p.uid!==u&&!seenPost(x.members[u],p)).length,lastAt:latest?.at||0,createdAt:x.createdAt||0,lastPost:latest?.body||''};})).then(xs=>xs.filter(Boolean)),
    Promise.all(arr(a.swaps).slice(0,40).map(async sid=>{const x=await read(t,swap(sid));if(!x||(x.a!==u&&x.b!==u))return null;const v=x.a===u?x.b:x.a,b=await person(t,v);return b.ok&&x.generations?.[u]===a.generation&&x.generations?.[v]===b.m.generation?{id:sid,a:x.a,b:x.b,dateA:x.dateA,dateB:x.dateB,codeA:x.codeA,codeB:x.codeB,changes:x.changes||null,exchangeVersion:x.exchangeVersion||1,status:x.status,approval:x.approval,other:b.p.rosterName}:null;})).then(xs=>xs.filter(Boolean)),
   ]);
   groups.sort((left,right)=>right.lastAt-left.lastAt||right.createdAt-left.createdAt||left.name.localeCompare(right.name));return {active:true,code:a.code,codeExpiresAt:a.codeExpiresAt||0,contacts,groups,swaps,events:arr(a.events),definitions:arr(a.definitions),standard:a.standard===true,push:!!a.token};
  }
  if(op==='setCode'){
   const c=text(d.code,24).toUpperCase(),label=text(d.label,32);requireIt(c&&label&&!hasControlCharacters(c+label)&&['day','night','off','leave','training','unknown'].includes(d.kind),'Enter a code, label and duty type.');requireIt(kind(c)==='unknown'||kind(c)===d.kind,'Built-in duty types cannot be changed here.');const defs=arr(a.definitions).filter(z=>z.code!==c);cap(defs,40);t.update(member(u),{definitions:[...defs,{code:c,label,kind:d.kind}]});return {};
  }
  if(op==='removeCode'){t.update(member(u),{definitions:arr(a.definitions).filter(z=>z.code!==d.code)});return {};}
  if(op==='standard'){t.update(member(u),{standard:d.enabled===true});return {};}
  if(op==='push'){const token=text(d.token,512);requireIt(token.length>=20,'Notifications unavailable.');const prior=a.token&&a.token!==token?await read(t,tokenRef(a.token)):null;if(prior?.uid===u)t.delete(tokenRef(a.token));t.set(tokenRef(token),{uid:u,generation:a.generation});t.update(member(u),{token});return {};}
  if(op==='pushOff'){const prior=a.token?await read(t,tokenRef(a.token)):null;if(prior?.uid===u)t.delete(tokenRef(a.token));t.update(member(u),{token:FieldValue.delete()});return {};}

  if(op==='connect'){
   const c=inviteInput(d.code);const i=await read(t,invite(c));requireIt(freshInvite(i)&&i.uid&&i.uid!==u,'Invitation unavailable or expired.');const v=key(i.uid),b=await active(t,v);requireIt(i.generation===b.m.generation&&b.m.code===c,'Invitation expired.');requireIt(!(edge(a,v)?.generation===b.m.generation||edge(b.m,u)?.generation===a.generation),'A connection or invitation already exists.');cap(Object.keys(a.contacts||{}));cap(Object.keys(b.m.contacts||{}));putEdge(t,u,a,v,{status:'sent',share:false,generation:b.m.generation});putEdge(t,v,b.m,u,{status:'received',share:false,generation:a.generation});event(t,v,b.m,'New colleague invitation');return {};
  }
  if(['accept','remove','block','unblock','share'].includes(op)){
   const v=key(d.uid),b=await active(t,v),e=edge(a,v),other=edge(b.m,u);requireIt(e&&other&&e.generation===b.m.generation&&other.generation===a.generation,'Connection unavailable.');
   if(op==='accept'){requireIt(e.status==='received'&&other.status==='sent','Invitation no longer pending.');putEdge(t,u,a,v,{...e,status:'accepted'});putEdge(t,v,b.m,u,{...other,status:'accepted'});event(t,v,b.m,'Colleague invitation accepted');}
   if(op==='share'){requireIt(connected(a,b.m,u,v),'Accept the connection first.');putEdge(t,u,a,v,{...e,share:d.enabled===true});}
   if(op==='remove'||op==='unblock'){requireIt(op==='unblock'?e.blockedBy===u:!blocked(a,b.m,u,v),'Only the person who blocked can unblock.');const ac={...a.contacts},bc={...b.m.contacts};delete ac[v];delete bc[u];t.update(member(u),{contacts:ac});t.update(member(v),{contacts:bc});}
   if(op==='block'){putEdge(t,u,a,v,{...e,status:'blocked',share:false,blockedBy:u});putEdge(t,v,b.m,u,{...other,status:'blocked',share:false,blockedBy:u});}
   return {};
  }
  if(op==='myStats'){
   requireIt(monthOK(d.month),'Invalid month.');const own=await readMonth(t,u,d.month);const totals={day:0,night:0,off:0,leave:0,training:0,unknown:0};for(const c of own?.codes||[])if(c)totals[duty(a,c)]++;return {totals,confirmed:Object.values(totals).reduce((x,y)=>x+y,0)};
  }
  if(op==='exchangeOptions'){
   const v=key(d.uid),g=d.group?key(d.group):null;
   requireIt(v!==u&&monthOK(d.ownMonth)&&monthOK(d.otherMonth),'Choose valid months.');
   const b=await active(t,v);
   requireIt(await swapGroup(t,u,v,self,b,g),'Both nurses must share calendars in the same Hospital team and time zone.');
   requireIt(a.standard===true,'Confirm your standard duties in Team preferences.');
   requireIt(b.m.standard===true,'Ask your colleague to confirm standard duties in Team preferences.');
   const [aa,bb]=await Promise.all([allMonths(t,u),allMonths(t,v)]);
   const now=Date.now(), future=d1=>dateOK(d1)&&Date.parse(d1+'T00:00:00Z')>=now+86400000;
   const dates=(m,month)=>Array.from({length:31},(_,i)=>month+'-'+String(i+1).padStart(2,'0')).filter(dt=>future(dt)&&eligible(slot(m,dt)));
   const own=dates(aa.months,d.ownMonth),other=dates(bb.months,d.otherMonth);
   if(d.fixedDate)requireIt(dateOK(d.fixedDate)&&d.fixedDate.slice(0,7)===d.otherMonth,'Choose a valid offered date.');
   const pairs=[],reasons={oppositeOff:0,adjacent:0,other:0};
   for(const dateA of own){const choices=[];for(const dateB of other){if(d.fixedDate&&dateB!==d.fixedDate)continue;
    try{const plan=swapPlan(aa.months,bb.months,dateA,dateB,now);choices.push({date:dateB,code:plan.y,changes:plan.changes});}
    catch(e){const msg=String(e.message||'');if(msg.startsWith('Both'))reasons.oppositeOff++;else if(msg.startsWith('Adjacent'))reasons.adjacent++;else reasons.other++;}
   }if(choices.length)pairs.push({date:dateA,code:slot(aa.months,dateA),choices});}
   return {pairs,ownCount:own.length,otherCount:other.length,reasons,revisionA:aa.revision,revisionB:bb.revision};
  }
  if(op==='findSwap'){
   requireIt(dateOK(d.date)&&monthOK(d.month),'Choose a duty date and a month.');requireIt(a.standard===true,'Confirm your standard duties first.');const own=await allMonths(t,u);requireIt(eligible(slot(own.months,d.date)),'Choose a confirmed duty or OFF day.');const results=[];
   const candidatesByMember=new Map();
   for(const g of arr(a.groups)){
    const x=await read(t,group(g));if(!x||groupType(x)!=='hospital'||x.members?.[u]?.generation!==a.generation||x.members[u].share!==true)continue;
    for(const v of Object.keys(x.members)){if(v!==u&&!candidatesByMember.has(v))candidatesByMember.set(v,[]);if(v!==u)candidatesByMember.get(v).push(g);}
   }
   for(const [v,groupIds] of candidatesByMember){
    const b=await person(t,v);if(!b.ok||!b.m.standard)continue;let eligibleGroup=null;
    for(const g of groupIds){eligibleGroup=await swapGroup(t,u,v,self,b,g);if(eligibleGroup)break;}
    if(!eligibleGroup)continue;
    const root=await read(t,calendar(v));if(!root?.active)continue;const other=await allMonths(t,v);const candidates=[];
    for(let i=1;i<=31;i++){const date=d.month+'-'+String(i).padStart(2,'0');try{swapPlan(own.months,other.months,d.date,date);candidates.push({date,code:slot(other.months,date)});}catch{}}
    if(candidates.length)results.push({...card(v,b.p),group:eligibleGroup,dates:candidates.slice(0,15)});
   }
   return {results};
  }
  if(op==='compare'){
   const v=key(d.uid),m=d.month;requireIt(monthOK(m),'Invalid month.');const b=await active(t,v);requireIt(await relationship(t,u,v,self,b,d.group?key(d.group):null),'This schedule is not shared with you.');const own=await readMonth(t,u,m),other=await readMonth(t,v,m);requireIt(other,'No shared schedule for this month.');return {name:b.p.rosterName,mine:own?.codes||Array(31).fill(''),theirs:other.codes,definitions:arr(b.m.definitions),comparison:matchSchedule(own?.codes||Array(31).fill(''),other.codes,a,b.m)};
  }
  if(op==='groupCreate'){
   const name=text(d.name,60),type=d.type===undefined?'hospital':d.type;requireIt(name.length>=2,'Enter a group name.');requireIt(['hospital','social'].includes(type),'Choose a group type.');cap(arr(a.groups),15);const g=id(),c=await allocateInvite(t),expiresAt=Date.now()+INVITE_MS;t.create(group(g),{name,type,createdAt:Date.now(),owner:u,code:c,codeExpiresAt:expiresAt,joinRequests:{},members:{[u]:{share:false,generation:a.generation,seenPosts:[]}},posts:[],offers:[]});t.set(invite(c),{group:g,expiresAt});t.update(member(u),{groups:[...arr(a.groups),g]});return {};
  }
  if(op==='groupJoin'){
   const c=inviteInput(d.code);const i=await read(t,invite(c));requireIt(freshInvite(i)&&i.group,'Invitation unavailable or expired.');const g=key(i.group),x=await read(t,group(g));requireIt(x?.code===c&&!x.members[u],'Group unavailable or already joined.');const owner=await active(t,x.owner);requireIt(x.members?.[x.owner]?.generation===owner.m.generation&&!blocked(a,owner.m,u,x.owner),'Invitation unavailable.');cap(arr(a.groups),15);cap(Object.keys(x.members),20);const requests=liveRequests(x);if(requests[u]?.generation===a.generation)return {pending:true};cap(Object.keys(requests),20);t.update(group(g),{joinRequests:{...requests,[u]:{generation:a.generation,expiresAt:Date.now()+REQUEST_MS}}});event(t,x.owner,owner.m,'New group join request');return {pending:true};
  }
  if(op.startsWith('group')||op==='offerPost'||op==='offerClose'){
   const g=key(d.group),x=await read(t,group(g));requireIt(x?.members?.[u]?.generation===a.generation,'You are not a member.');const own=x.owner===u;
   if(op==='groupView'){
    requireIt(monthOK(d.month),'Invalid month.');const people=(await Promise.all(Object.entries(x.members).map(async ([v,e])=>{const b=await person(t,v);if(!b.ok||e.generation!==b.m.generation||blocked(a,b.m,u,v))return null;const m=(v===u||e.share)?await readMonth(t,v,d.month):null;return {...card(v,b.p),sameHospital:groupType(x)==='hospital'&&sameZone(self.p,b.p),share:e.share,codes:m?.codes||null,definitions:m?arr(b.m.definitions):[],offsetMinutes:b.p.offsetMinutes};}))).filter(Boolean);const requests=own?(await Promise.all(Object.entries(liveRequests(x)).map(async ([v,r])=>{const b=await person(t,v);return b.ok&&b.m.generation===r.generation&&!blocked(a,b.m,u,v)?card(v,b.p):null;}))).filter(Boolean):[];const hospital=groupType(x)==='hospital';const posts=arr(x.posts).filter(p=>people.some(v=>v.uid===p.uid)).map(p=>{const recipients=people.filter(v=>v.uid!==p.uid);return {...p,seen:p.uid===u||seenPost(x.members[u],p),seenCount:recipients.filter(v=>seenPost(x.members[v.uid],p)).length,recipientCount:recipients.length};});return {id:g,name:x.name,type:groupType(x),memberCount:Object.keys(x.members).length,canSwap:hospital,owner:own,code:own?x.code:null,codeExpiresAt:own?x.codeExpiresAt||0:0,joinRequests:requests,members:people,sharing:x.members[u].share,posts,offers:hospital?arr(x.offers).filter(p=>people.some(v=>v.uid===p.uid&&v.share&&v.sameHospital)&&Date.parse(p.date)>Date.now()):[]};
   }
   if(op==='groupRead'){
    requireIt(Array.isArray(d.ids)&&d.ids.length<=20&&d.ids.every(safeId),'Invalid announcements.');const posts=await visiblePosts(t,x,u,a),wanted=new Set(d.ids),old=new Set(arr(x.members[u].seenPosts));const seenPosts=posts.filter(p=>p.uid!==u&&(wanted.has(p.id)||old.has(p.id))).map(p=>p.id);t.update(group(g),{members:{...x.members,[u]:{...x.members[u],seenPosts}}});return {};
   }
   if(op==='groupSocial'){requireIt(own,'Only the owner can edit this group.');requireIt(groupType(x)==='hospital','Already a catch-up circle.');t.update(group(g),{type:'social',hospitalKey:FieldValue.delete(),offers:[]});return {};}
   if(op==='groupRename'){requireIt(own,'Only the owner can edit this group.');const name=text(d.name,60);requireIt(name.length>=2,'Enter a group name.');t.update(group(g),{name});return {};}
   if(op==='groupRotate'){requireIt(own,'Only the owner can renew invitations.');const c=await allocateInvite(t,x.code),expiresAt=Date.now()+INVITE_MS;const old=x.code?await read(t,invite(x.code)):null;if(old?.group===g)t.delete(invite(x.code));t.set(invite(c),{group:g,expiresAt});t.update(group(g),{code:c,codeExpiresAt:expiresAt});return {};}
   if(op==='groupApproveJoin'||op==='groupDeclineJoin'){requireIt(own,'Only the owner can review join requests.');const v=key(d.uid),requests=liveRequests(x),r=requests[v];requireIt(r,'Join request expired or unavailable.');delete requests[v];if(op==='groupDeclineJoin'){t.update(group(g),{joinRequests:requests});return {};}const b=await active(t,v);requireIt(r.generation===b.m.generation&&!blocked(a,b.m,u,v)&&!x.members[v],'Join request unavailable.');cap(arr(b.m.groups),15);cap(Object.keys(x.members),20);t.update(group(g),{joinRequests:requests,members:{...x.members,[v]:{share:false,generation:b.m.generation,seenPosts:[]}}});t.update(member(v),{groups:[...arr(b.m.groups),g]});event(t,v,b.m,'Group invitation approved');return {};}
   if(op==='groupShare'){t.update(group(g),{members:{...x.members,[u]:{...x.members[u],share:d.enabled===true}}});return {};}
   if(op==='groupLeave'||op==='groupRemove'){
    const v=op==='groupLeave'?u:key(d.uid);requireIt(v===u||own,'Only the owner can remove members.');requireIt(x.members[v],'Member unavailable.');requireIt(v!==x.owner||Object.keys(x.members).length===1,'Remove other members before closing your group.');const b=v===u?self:await person(t,v);const old=x.code?await read(t,invite(x.code)):null;const members={...x.members};delete members[v];if(b.m)t.update(member(v),{groups:arr(b.m.groups).filter(z=>z!==g)});if(old?.group===g)t.delete(invite(x.code));if(!Object.keys(members).length)t.delete(group(g));else t.update(group(g),{code:null,codeExpiresAt:0,joinRequests:{},members,posts:arr(x.posts).filter(z=>z.uid!==v),offers:arr(x.offers).filter(z=>z.uid!==v)});return {};
   }
   if(op==='groupPost'){requireIt(own,'Only the group owner can post announcements.');const body=text(d.body,300);requireIt(body.length>0,'Enter an announcement.');const recipients=[];for(const [v,e] of Object.entries(x.members)){if(v===u)continue;const b=await person(t,v);if(b.ok&&e.generation===b.m.generation&&!blocked(a,b.m,u,v))recipients.push([v,b.m]);}t.update(group(g),{posts:[{id:id(),uid:u,body,at:Date.now()},...arr(x.posts)].slice(0,20)});for(const [v,m] of recipients)event(t,v,m,'New group announcement');return {};}
   if(op==='offerPost'){requireIt(groupType(x)==='hospital','Only Hospital team members can offer duties.');requireIt(dateOK(d.date)&&Date.parse(d.date+'T00:00:00Z')>=Date.now()+86400000,'Choose a date at least 24 hours away.');requireIt(x.members[u].share,'Share your calendar with this group first.');requireIt(a.standard===true,'Confirm your standard duties in Team preferences.');const m=await readMonth(t,u,d.date.slice(0,7)),c=m?.codes[Number(d.date.slice(8))-1];requireIt(eligible(c),'Choose a confirmed duty or OFF day.');cap(arr(x.offers),30);requireIt(!x.offers.some(z=>z.uid===u&&z.date===d.date),'Offer already posted.');t.update(group(g),{offers:[{id:id(),uid:u,date:d.date,code:c},...arr(x.offers)]});return {};}
   if(op==='offerClose'){t.update(group(g),{offers:arr(x.offers).filter(z=>!(z.id===d.id&&(z.uid===u||own)))});return {};}
   fail();
  }
  if(op==='swapRequest'){
   const v=key(d.uid);requireIt(v!==u,'Choose a colleague.');const b=await active(t,v);const g=await swapGroup(t,u,v,self,b,d.group?key(d.group):null);requireIt(g,'Both nurses must share calendars in the same Hospital team and time zone.');requireIt(a.standard===true&&b.m.standard===true,'Both nurses must confirm the standard 12-hour duty pattern in Team preferences.');
   const aa=await allMonths(t,u),bb=await allMonths(t,v);const plan=swapPlan(aa.months,bb.months,d.dateA,d.dateB);requireIt(plan.legacy||d.exchangeVersion===2,'Update NurseKaal to use flexible exchanges.');if(d.exchangeVersion===2)requireIt(d.revisionA===aa.revision&&d.revisionB===bb.revision,'A calendar changed. Refresh eligible dates and review again.');cap(arr(a.swaps),40);cap(arr(b.m.swaps),40);const h1=await t.get(db.collection('nursekaalTeamSwaps').where('a','==',u).limit(80));const h2=await t.get(db.collection('nursekaalTeamSwaps').where('b','==',u).limit(80));const h3=await t.get(db.collection('nursekaalTeamSwaps').where('a','==',v).limit(80));const h4=await t.get(db.collection('nursekaalTeamSwaps').where('b','==',v).limit(80));requireIt(h1.size+h2.size<80&&h3.size+h4.size<80,'Exchange history limit reached.');const s=id();t.create(swap(s),{a:u,b:v,group:g,dateA:d.dateA,dateB:d.dateB,codeA:plan.x,codeB:plan.y,offA:plan.p,offB:plan.q,changes:plan.changes,exchangeVersion:plan.legacy?1:2,revisionA:aa.revision,revisionB:bb.revision,status:'pending',approval:{},generations:{[u]:a.generation,[v]:b.m.generation},at:Date.now()});t.update(member(u),{swaps:[s,...arr(a.swaps)]});t.update(member(v),{swaps:[s,...arr(b.m.swaps)]});event(t,v,b.m,'New shift exchange request');return {};
  }
  if(['swapAccept','swapDecline','swapCancel','swapApprove','swapArchive'].includes(op)){
   const s=key(d.id),x=await read(t,swap(s));requireIt(x&&(x.a===u||x.b===u)&&x.generations[u]===a.generation,'Exchange unavailable.');const v=x.a===u?x.b:x.a,b=await active(t,v);requireIt(x.generations[v]===b.m.generation,'Exchange expired.');
   if(op==='swapArchive'){requireIt(['completed','declined','cancelled'].includes(x.status),'Only closed requests can be archived.');t.update(member(u),{swaps:arr(a.swaps).filter(z=>z!==s)});return {};}
   requireIt(['pending','accepted'].includes(x.status),'Exchange already closed.');
   if(op==='swapDecline'||op==='swapCancel'){requireIt(op==='swapCancel'||x.b===u,'Only the recipient can decline.');t.update(swap(s),{status:op==='swapCancel'?'cancelled':'declined'});event(t,v,b.m,'Shift exchange closed');return {};}
   requireIt(x.group&&await swapGroup(t,u,v,self,b,x.group),'Both nurses must still belong to the original Hospital team and share calendars. Cancel older requests without a team and create a new one.');
   if(['swapAccept','swapApprove'].includes(op)&&x.exchangeVersion===2)requireIt(d.exchangeVersion===2,'Update NurseKaal to review this flexible exchange.');
   if(op==='swapAccept'){requireIt(x.b===u&&x.status==='pending','Request is not awaiting your acceptance.');t.update(swap(s),{status:'accepted'});event(t,v,b.m,'Shift exchange accepted — approval needed');return {};}
   requireIt(a.standard===true&&b.m.standard===true,'Both nurses must still confirm the standard duty pattern.');requireIt(x.status==='accepted'&&d.confirmed===true,'Confirm external hospital approval first.');const approval={...x.approval,[u]:true};
   if(!approval[x.a]||!approval[x.b]){t.update(swap(s),{approval});event(t,v,b.m,'Approval confirmation requested');return {};}
   const aa=await allMonths(t,x.a),bb=await allMonths(t,x.b);requireIt(aa.revision===x.revisionA&&bb.revision===x.revisionB,'A schedule changed. Cancel and create a new exchange.');const plan=swapPlan(aa.months,bb.months,x.dateA,x.dateB);requireIt(plan.x===x.codeA&&plan.y===x.codeB&&plan.p===x.offA&&plan.q===x.offB,'Duties changed.');
   for(const [who,old,next] of [[x.a,aa,plan.a],[x.b,bb,plan.b]]){const revision=old.revision+1;t.set(calendar(who),{revision,active:true,updatedAt:stamp()});for(const m of new Set([x.dateA.slice(0,7),x.dateB.slice(0,7)]))t.set(calendar(who).collection('months').doc(m),{month:m,codes:next[m],revision,updatedAt:stamp()});}
   t.update(swap(s),{approval,status:'completed',completedAt:stamp()});event(t,u,a,'Exchange completed — review your calendar');event(t,v,b.m,'Exchange completed — review your calendar');return {};
  }
  if(op==='deactivate'){
   // Read everything first, then remove references and invalidate invitation codes atomically.
   const others=new Map(), groupRows=[], swapRows=[];const tokenOwner=a.token?await read(t,tokenRef(a.token)):null;const oldPersonal=a.code?await read(t,invite(a.code)):null;
   async function other(v){if(v===u)return null;if(!others.has(v)){const m=await read(t,member(v));others.set(v,m?{contacts:{...m.contacts},swaps:arr(m.swaps),generation:m.generation}:null);}return others.get(v);}
   for(const [v,e] of Object.entries(a.contacts||{})){const b=await other(v);if(b&&e.generation===b.generation&&b.contacts[u]?.generation===a.generation)delete b.contacts[u];}
   for(const g of arr(a.groups)){const x=await read(t,group(g));if(x?.members?.[u]?.generation!==a.generation)continue;const members={...x.members};delete members[u];const old=x.code?await read(t,invite(x.code)):null;groupRows.push({g,x,members,old});}
   // Archived exchanges are retained by both participants until either leaves Connect.
   const history=await t.get(db.collection('nursekaalTeamSwaps').where('a','==',u));const history2=await t.get(db.collection('nursekaalTeamSwaps').where('b','==',u));
   for(const doc of [...history.docs,...history2.docs]){const x=doc.data();if(x.generations?.[u]!==a.generation)continue;const v=x.a===u?x.b:x.a,b=await other(v);if(b&&b.generation===x.generations[v])b.swaps=b.swaps.filter(z=>z!==doc.id);swapRows.push(doc.ref);}
   requireIt(swapRows.length<200,'Contact support to remove your exchange history.');
   for(const [v,b] of others)if(b)t.update(member(v),{contacts:b.contacts,swaps:b.swaps});
   for(const {g,x,members,old} of groupRows){if(old?.group===g)t.delete(invite(x.code));if(!Object.keys(members).length)t.delete(group(g));else t.update(group(g),{code:null,codeExpiresAt:0,joinRequests:{},owner:x.owner===u?Object.keys(members)[0]:x.owner,type:groupType(x),hospitalKey:FieldValue.delete(),members,posts:arr(x.posts).filter(z=>z.uid!==u),offers:arr(x.offers).filter(z=>z.uid!==u)});}
   for(const ref of swapRows)t.delete(ref);if(tokenOwner?.uid===u)t.delete(tokenRef(a.token));if(oldPersonal?.uid===u)t.delete(invite(a.code));t.delete(member(u));return {};
  }
  fail();
 });
 // A failed notification must never roll back an already committed exchange.
 await Promise.all([...new Set(notifications)].map(async who=>{
  try{const m=(await member(who).get()).data(),p=(await profile(who).get()).data();if(valid(m,p)&&m.token&&(await tokenRef(m.token).get()).data()?.uid===who)await getMessaging().send({token:m.token,notification:{title:'NurseKaal',body:'You have a new team update.'},android:{priority:'normal',notification:{tag:'nursekaal-team-update',visibility:'private'}}});}
  catch(e){console.warn('Team alert not delivered',e.code||'unknown');}
 }));return result;
 }catch(e){if(e instanceof HttpsError)throw e; if(e.message&&/^(Choose|Both|Adjacent)/.test(e.message))throw new HttpsError('failed-precondition',e.message);console.error('Team operation failed',op,e.code||'unknown');throw new HttpsError('internal','Could not complete this action. Try again.');}
});
