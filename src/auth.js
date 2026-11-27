import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {getAuth,GoogleAuthProvider,signInWithCredential,signOut} from '@react-native-firebase/auth';
// Set the OAuth Web client ID from Firebase, not the Android client ID.

GoogleSignin.configure({
  webClientId:
    '370745452813-5ls0hj6e734jh9ehhhum4k4j1bmokp8p.apps.googleusercontent.com',
});


export const WEB_CLIENT_ID='';
export async function login(){if(!WEB_CLIENT_ID)throw Error('Configure WEB_CLIENT_ID in src/auth.js first');GoogleSignin.configure({webClientId:WEB_CLIENT_ID});await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog:true});const result=await GoogleSignin.signIn();const token=result.data?.idToken||result.idToken;if(!token)throw Error('Google sign-in cancelled or no ID token');return signInWithCredential(getAuth(),GoogleAuthProvider.credential(token));}
export async function logout(){await signOut(getAuth());await GoogleSignin.signOut();}
