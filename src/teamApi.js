import {getFunctions, httpsCallable} from '@react-native-firebase/functions';
import {getAuth} from '@react-native-firebase/auth';
import {getMessaging, getToken, deleteToken} from '@react-native-firebase/messaging';
import {PermissionsAndroid, Platform} from 'react-native';
export async function teamCall(uid, op, data = {}) {
  if (!uid || getAuth().currentUser?.uid !== uid) throw Error('Sign in again.');
  const result = await httpsCallable(getFunctions(), 'nursekaalTeam')({ ...data, op });
  if (getAuth().currentUser?.uid !== uid) throw Error('Account changed.');
  return result.data;
}
export async function teamPush(uid, enabled) {
  if (enabled) {
    if (Platform.OS === 'android' && Platform.Version >= 33 &&
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) !== PermissionsAndroid.RESULTS.GRANTED) throw Error('Notification permission is required.');
    const token = await getToken(getMessaging());
    return teamCall(uid, 'push', {token});
  }
  await teamCall(uid, 'pushOff');
  await deleteToken(getMessaging());
}

// Best effort only: signing out must remain possible without a network.
export async function clearTeamAlertsOnLogout(uid) {
  let timer;
  try {
    const clear = Promise.allSettled([teamCall(uid, 'pushOff'), Promise.resolve().then(() => deleteToken(getMessaging()))]);
    await Promise.race([clear, new Promise(resolve => {timer = setTimeout(resolve, 3500);})]);
  } catch { /* Local sign-out is still allowed. */ }
  finally {if (timer) clearTimeout(timer);}
}
