const crypto=require('node:crypto');
const id=()=>crypto.randomBytes(16).toString('hex');
const code=()=>crypto.randomBytes(8).toString('hex').toUpperCase();
const kinds={D:'day',DC:'day',N:'night',NC:'night','/':'off',OFF:'off',AL:'leave',ACLS:'training',BLS:'training',ASLS:'training'};
const kind=c=>Object.prototype.hasOwnProperty.call(kinds,c)?kinds[c]:'unknown';
const dateOK=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const monthOK=m=>typeof m==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const slot=(months,d)=>months[d.slice(0,7)]?.[Number(d.slice(8))-1]||'';
const shift=(months,d,c)=>{const m=d.slice(0,7);if(!months[m]) months[m]=Array(31).fill('');months[m][Number(d.slice(8))-1]=c;};
const eligible=c=>['day','night','off'].includes(kind(c));
const equivalent=(a,b)=>a===b||(kind(a)==='off'&&kind(b)==='off');
function swapPlan(a,b,d1,d2,now=Date.now()){
 if(!dateOK(d1)||!dateOK(d2)||[d1,d2].some(d=>Date.parse(d+'T00:00:00Z')<now+86400000)) throw Error('Choose future dates at least 24 hours away.');
 const x=slot(a,d1),y=slot(b,d2),p=slot(a,d2),q=slot(b,d1);
 if(![x,y,p,q].every(eligible))throw Error('Both calendars need confirmed standard duties or OFF on every selected date.');
 if(kind(x)==='off'&&kind(y)==='off')throw Error('Choose at least one working duty. Two OFF selections cannot be exchanged.');
 const dates=[...new Set([d1,d2])];
 const changes=dates.map(date=>({date,aBefore:slot(a,date),bBefore:slot(b,date),aAfter:slot(b,date),bAfter:slot(a,date)}));
 if(changes.some(c=>equivalent(c.aBefore,c.bBefore)))throw Error('Choose dates with a meaningful change on each date. Choose the same date for a single duty transfer.');
 // Exchange assignments on each actual date, preserving the hospital's daily duty coverage.
 const aa=JSON.parse(JSON.stringify(a)),bb=JSON.parse(JSON.stringify(b));
 for(const c of changes){shift(aa,c.date,c.aAfter);shift(bb,c.date,c.bAfter);}
 // Preserve the previous adjacency safeguard. With standard 07:00/19:00 12-hour duties,
 // consecutive standard duties cannot overlap; unknown neighboring hours cannot be inferred.
 for(const m of [aa,bb])for(const d of dates){
   if(!['day','night'].includes(kind(slot(m,d))))continue;
   for(const delta of [-1,1]){const adj=new Date(Date.parse(d+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);if(!eligible(slot(m,adj)))throw Error('Adjacent duties must be confirmed day, night or off before exchanging.');}
 }
 const legacy=d1!==d2&&['day','night'].includes(kind(x))&&['day','night'].includes(kind(y))&&kind(p)==='off'&&kind(q)==='off';
 return {a:aa,b:bb,x,y,p,q,changes,legacy};
}
module.exports={id,code,kind,dateOK,monthOK,slot,swapPlan,eligible};
