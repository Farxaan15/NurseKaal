// Legacy schema compatibility only: this constant is not an employee identifier.
const ACCOUNT_ONLY = '__NK_GOOGLE_ACCOUNT_V1__';
const clean = value => String(value ?? '').trim();
function teamProfileFor(account, local, saved) {
  if (!account?.uid || saved === undefined) return {...local, id: '', name: '', hospital: ''};
  // Cloud display name is independent of local extraction identity.
  return {...local, id: ACCOUNT_ONLY,
    name: saved?.rosterName || Array.from(clean(account.name) || 'Nurse').slice(0, 160).join(''),
    hospital: ''};
}
module.exports = {ACCOUNT_ONLY, teamProfileFor};
