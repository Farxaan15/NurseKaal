const normal=v=>String(v||'').trim().toUpperCase().replace(/[／⁄∕]/g,'/').replace(/^[?？]+$/,'');
function createManualMonth(year,month,profile,shifts={}){
 if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(month)||month<1||month>12)throw Error('Select a valid roster month.');
 const prefix=`${year}-${String(month).padStart(2,'0')}-`;
 return {type:'monthly',manualEntry:true,identity:'manual',detectedId:profile.id,detectedName:profile.name,profileId:profile.id,profileName:profile.name,files:[],year,month,warnings:[],records:Array.from({length:new Date(year,month,0).getDate()},(_,i)=>{const date=prefix+String(i+1).padStart(2,'0'),old=shifts[date];return {date,code:old?.confirmed===true?normal(old.code):'',area:old?.area||'',uncertain:true,manuallyEdited:false,evidence:'Manual schedule entry'};})};
}
function manualChanges(pending){return pending.records.filter(r=>r.manuallyEdited===true&&normal(r.code)).map(r=>({...r,code:normal(r.code),evidence:'Manual schedule entry'}));}
module.exports={createManualMonth,manualChanges};
