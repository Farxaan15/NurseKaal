const clean = value => String(value || '').trim();

function hasRosterIdentity(profile = {}) {
  return Boolean(clean(profile.id) && clean(profile.name));
}

// A local calendar can exist before the nurse supplies an identity.
// Once a field has been set, do not let a different identity take over saved shifts.
function identityConflictsWithSchedule(current = {}, next = {}, shifts = {}) {
  if (!Object.keys(shifts).length) return false;
  return ['id', 'name'].some(key =>
    Boolean(clean(current[key])) && clean(current[key]) !== clean(next[key]),
  );
}

// A document-triggered setup owns its pending import; Settings edits do not.
function cancelRosterIdentitySetup(forImport, {close, discard}) {
  if (forImport) discard();
  close();
}

module.exports = {hasRosterIdentity, identityConflictsWithSchedule, cancelRosterIdentitySetup};
