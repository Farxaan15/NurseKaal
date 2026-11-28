
import {GoogleSignin} from '@react-native-google-signin/google-signin';

import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';

// Firebase OAuth Web Client ID
export const WEB_CLIENT_ID =
  '370745452813-5ls0hj6e734jh9ehhhum4k4j1bmokp8p.apps.googleusercontent.com';

// Configure Google Sign-In once.
GoogleSignin.configure({
  webClientId: WEB_CLIENT_ID,
});

// --------------------------------------------------
// GOOGLE SIGN-IN
// --------------------------------------------------

export async function login() {
  if (!WEB_CLIENT_ID.trim()) {
    throw new Error(
      'Configure WEB_CLIENT_ID in src/auth.js first.',
    );
  }

  await GoogleSignin.hasPlayServices({
    showPlayServicesUpdateDialog: true,
  });

  const result = await GoogleSignin.signIn();

  if (result.type === 'cancelled') {
    return null;
  }

  const idToken =
    result.data?.idToken || result.idToken;

  if (!idToken) {
    throw new Error(
      'Google Sign-In did not return an ID token.',
    );
  }

  const credential =
    GoogleAuthProvider.credential(idToken);

  return signInWithCredential(
    getAuth(),
    credential,
  );
}

// --------------------------------------------------
// GOOGLE SIGN-OUT
// --------------------------------------------------

export async function logout() {
  await signOut(getAuth());
  await GoogleSignin.signOut();
}
