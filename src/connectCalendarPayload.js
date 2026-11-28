// Fixed calendar slots. No raw documents, OCR, area, or alarm preferences.
const MAX_MONTHS = 12;
const validMonth = m => typeof m === 'string' && /^(19\d\d|20\d\d|21\d\d|2200)-(0[1-9]|1[0-2])$/.test(m);
// Use code points rather than Unicode-property regexes for Hermes compatibility.
function validCode(code) {
  if (typeof code !== 'string') return false;
  const points = Array.from(code);
  return points.length <= 24 && points.every(ch => {
    const n = ch.codePointAt(0);
    return n >= 32 && !(n >= 127 && n <= 159) &&
      n !== 0x061c && n !== 0x200b && !(n >= 0x200e && n <= 0x200f) &&
      !(n >= 0x2028 && n <= 0x202e) && !(n >= 0x2060 && n <= 0x206f) &&
      !(n >= 0xd800 && n <= 0xdfff) && n !== 0xfeff;
  });
}
function daysIn(m) {const [y,n] = m.split('-').map(Number); return new Date(Date.UTC(y,n,0)).getUTCDate();}
function validateMonths(months) {
  if (!months || typeof months !== 'object' || Array.isArray(months) || Object.keys(months).length > MAX_MONTHS) throw Error('Calendar sync supports up to 12 populated months in this beta.');
  for (const [m,codes] of Object.entries(months)) {
    if (!validMonth(m) || !Array.isArray(codes) || codes.length !== 31 || !codes.every(validCode) || !codes.some(Boolean) || codes.slice(daysIn(m)).some(Boolean)) throw Error('Invalid cloud month: '+m);
  }
  return months;
}
function makeMonths(shifts) {
  const months = {};
  for (const [date,row] of Object.entries(shifts || {})) {
    if (row?.confirmed !== true) continue;
    const m=date.slice(0,7), day=Number(date.slice(8));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !validMonth(m) || day < 1 || day > daysIn(m)) throw Error('Invalid confirmed date: '+date);
    const code=String(row.code ?? '').trim().toUpperCase().replace(/[／⁄∕]/g,'/');
    if (!code || !validCode(code)) throw Error('Unsupported shift code on '+date+'. Review it locally.');
    if (!months[m]) months[m]=Array(31).fill('');
    months[m][day-1]=code;
  }
  return validateMonths(months);
}
function canonical(months) {return JSON.stringify(Object.keys(months).sort().map(m=>[m,months[m]]));}
function diffMonths(oldMonths,newMonths) {return [...new Set([...Object.keys(oldMonths),...Object.keys(newMonths)])].sort().filter(m=>JSON.stringify(oldMonths[m])!==JSON.stringify(newMonths[m]));}
function countDays(months) {return Object.values(months).reduce((n,c)=>n+c.filter(Boolean).length,0);}
function restoreShifts(months) {validateMonths(months); const shifts={}; for(const [m,codes] of Object.entries(months)) codes.forEach((code,i)=>{if(code) shifts[`${m}-${String(i+1).padStart(2,'0')}`]={code,area:'',confirmed:true,source:'cloud'};}); return shifts;}
function decideSync(remote, baseline, local) {
  if (!remote.active) throw Error('Cloud synchronization was disabled or deleted. Enable it again explicitly.');
  if (canonical(remote.months)===canonical(local)) return 'same';
  if (!baseline || remote.revision!==baseline.revision || canonical(remote.months)!==canonical(baseline.months)) throw Error('Cloud calendar differs from this device. Sync stopped to prevent overwriting another device.');
  return 'write';
}
module.exports={MAX_MONTHS,makeMonths,validateMonths,canonical,diffMonths,countDays,restoreShifts,decideSync};
