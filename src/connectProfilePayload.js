// Only explicitly approved fields may cross the local/cloud boundary.
function makeConnectProfile(profile, uid) {
  if (typeof uid !== 'string' || !uid || uid.includes('/')) {
    throw new Error('Sign in with Google first.');
  }
  const employeeId = String(profile?.id ?? '').trim();
  const rosterName = String(profile?.name ?? '').trim();
  const hospital = String(profile?.hospital ?? '').trim();
  const offsetMinutes = Number(profile?.offset ?? 180);
  if (!employeeId || employeeId.length > 80 || !rosterName || rosterName.length > 160 || hospital.length > 160) {
    throw new Error('Check your roster identity and hospital name in Settings.');
  }
  if (!Number.isInteger(offsetMinutes) || offsetMinutes < -720 || offsetMinutes > 840) {
    throw new Error('Invalid hospital time offset.');
  }
  return {uid, employeeId, rosterName, hospital, offsetMinutes, consentVersion: 1, schemaVersion: 1};
}
module.exports = {makeConnectProfile};
