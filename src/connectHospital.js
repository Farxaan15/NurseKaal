// Hospital edits are not employee identity changes. Keep the saved revision.
const fields=['uid','employeeId','rosterName','offsetMinutes','consentVersion','schemaVersion'];
function hospitalOnlyChange(before,after){
  return !!before&&!!after&&typeof before.hospital==='string'&&typeof after.hospital==='string'&&before.hospital!==after.hospital&&fields.every(k=>before[k]===after[k]);
}
function sessionHospitalChange(serialized,identity){
  try{return hospitalOnlyChange(JSON.parse(serialized),identity);}catch{return false;}
}
module.exports={hospitalOnlyChange,sessionHospitalChange};
