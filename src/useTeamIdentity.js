import {useCallback, useEffect, useMemo, useState} from 'react';
import {readConnectProfile} from './connectProfiles';
const {teamProfileFor} = require('./teamIdentityPolicy');
export function useTeamIdentity(account, profile) {
  const uid = account?.uid;
  const [result, setResult] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    let alive = true;
    if (uid) {
      setResult(null);
      readConnectProfile(uid).then(saved => {
        if (alive) setResult({uid, saved});
      }).catch(() => {
        if (alive) setResult({uid, error: true});
      });
    }
    return () => {alive = false;};
  }, [uid, retryCount]);
  const onProfileLoaded = useCallback((id, saved) => {
    if (id === uid) setResult({uid: id, saved});
  }, [uid]);
  const retry = useCallback(() => setRetryCount(value => value + 1), []);
  const current = result?.uid === uid ? result : null;
  const ready = !uid || Boolean(current && !current.error);
  const saved = current?.saved;
  const teamProfile = useMemo(() => teamProfileFor(account, profile, saved), [account, profile, saved]);
  return {ready, error: Boolean(current?.error), profile: teamProfile, onProfileLoaded, retry};
}
