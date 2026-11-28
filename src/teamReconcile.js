const {makeMonths,canonical,restoreShifts,validateMonths}=require('./connectCalendarPayload');
function reconcileChanges(local,baseline,remote){
  validateMonths(baseline);validateMonths(remote);
  if(canonical(makeMonths(local))!==canonical(baseline))throw Error('Local changes must be resolved before applying the online calendar.');
  const from=restoreShifts(baseline),to=restoreShifts(remote),result={...local},changes=[];
  for(const date of [...new Set([...Object.keys(from),...Object.keys(to)])].sort()){
    const before=from[date]?.code||'',after=to[date]?.code||'';
    if(before===after)continue;
    if(local[date]&&local[date].confirmed!==true)throw Error('An unconfirmed local duty needs review.');
    changes.push({date,before,after});
    if(after)result[date]={code:after,area:'',displayLabel:'',confirmed:true,source:'cloud',updatedAt:new Date().toISOString()};else delete result[date];
  }
  return {shifts:result,changes};
}
module.exports={reconcileChanges};
