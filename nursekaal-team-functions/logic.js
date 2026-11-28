const crypto=require('node:crypto');
const id=()=>crypto.randomBytes(16).toString('hex');
const code=()=>crypto.randomBytes(8).toString('hex').toUpperCase();
const kinds={D:'day',DC:'day',N:'night',NC:'night','/':'off',OFF:'off',AL:'leave',ACLS:'training',BLS:'training',ASLS:'training'};
const kind=c=>Object.prototype.hasOwnProperty.call(kinds,c)?kinds[c]:'unknown';
const dateOK=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const monthOK=m=>typeof m==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const slot=(months,d)=>months[d.slice(0,7)]?.[Number(d.slice(8))-1]||'';
const shift=(months,d,c)=>{const m=d.slice(0,7);if(!months[m]) months[m]=Array(31).fill('');months[m][Number(d.slice(8))-1]=c;};
function swapPlan(a,b,d1,d2,now=Date.now()){
 if(!dateOK(d1)||!dateOK(d2)||d1===d2||[d1,d2].some(d=>Date.parse(d+'T00:00:00Z')<now+86400000)) throw Error('Choose two different future dates at least 24 hours away.');
 const x=slot(a,d1),y=slot(b,d2),p=slot(a,d2),q=slot(b,d1);
 if(!['day','night'].includes(kind(x))||!['day','night'].includes(kind(y))||kind(p)!=='off'||kind(q)!=='off') throw Error('Both nurses need a confirmed working duty and a confirmed day off on the opposite date.');
 // Restrict to built-in 12h day/night patterns; unknown adjacent duties are not safe to infer.
 const aa=JSON.parse(JSON.stringify(a)),bb=JSON.parse(JSON.stringify(b));
 shift(aa,d1,q);shift(aa,d2,y);shift(bb,d1,x);shift(bb,d2,p);
 for(const [m,d] of [[aa,d1],[aa,d2],[bb,d1],[bb,d2]]){
   const k=kind(slot(m,d));if(!['day','night'].includes(k))continue;
   for(const delta of [-1,1]){const adj=new Date(Date.parse(d+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);const v=slot(m,adj);if(!v||!['day','night','off'].includes(kind(v)))throw Error('Adjacent duties must be confirmed day, night or off before exchanging.');}
 }
 return {a:aa,b:bb,x,y,p,q};
}
module.exports={id,code,kind,dateOK,monthOK,slot,swapPlan};
