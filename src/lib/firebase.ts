import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, linkWithPopup, signInAnonymously, signInWithEmailAndPassword as firebaseEmailSignIn,
  createUserWithEmailAndPassword, onAuthStateChanged, User, signOut, connectAuthEmulator, EmailAuthProvider, linkWithCredential, getMultiFactorResolver, TotpMultiFactorGenerator, type MultiFactorError, type UserCredential } from 'firebase/auth';
import { getMessaging, type Messaging } from 'firebase/messaging';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';
import { Timestamp } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
const env = (import.meta as any).env || {};
const settings = {
  ...firebaseConfig,
  projectId: env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
  apiKey: env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey,
  appId: env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
};
const app = initializeApp(settings);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
if (env.DEV && env.VITE_AUTH_EMULATOR_URL) connectAuthEmulator(auth,env.VITE_AUTH_EMULATOR_URL,{disableWarnings:true});
export let appCheck: AppCheck | null = null;
if(env.VITE_FIREBASE_APPCHECK_SITE_KEY) appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(env.VITE_FIREBASE_APPCHECK_SITE_KEY),isTokenAutoRefreshEnabled:true});
let messagingInstance:Messaging|null=null;
try { messagingInstance=getMessaging(app); } catch { /* unavailable on this browser */ }
export const messaging=messagingInstance;
export { Timestamp, signInWithEmailAndPassword as firebaseEmailSignIn, onAuthStateChanged, signOut };
export type { User };

let guestPromise:Promise<User>|null=null;
export async function ensureIdentity():Promise<User>{
  await auth.authStateReady();
  if(auth.currentUser)return auth.currentUser;
  if(!guestPromise)guestPromise=signInAnonymously(auth).then(x=>x.user).finally(()=>{guestPromise=null;});
  return guestPromise;
}
async function withTotp(operation:()=>Promise<UserCredential>):Promise<UserCredential>{
  try{return await operation();}catch(err){
    if((err as MultiFactorError)?.code!=='auth/multi-factor-auth-required')throw err;
    const resolver=getMultiFactorResolver(auth,err as MultiFactorError);
    const hint=resolver.hints.find(h=>h.factorId===TotpMultiFactorGenerator.FACTOR_ID);
    if(!hint)throw new Error('A supported authenticator factor is required.');
    const code=window.prompt('Enter the six-digit code from your authenticator app.');
    if(!code||!/^\d{6}$/.test(code))throw new Error('Authenticator code required.');
    return resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid,code));
  }
}
export async function signInWithEmailAndPassword(_auth:typeof auth,email:string,password:string){
  return withTotp(()=>firebaseEmailSignIn(auth,email,password));
}
export async function loginAsAdminWithGoogle(){
  return (await withTotp(()=>signInWithPopup(auth,googleProvider))).user;
}
export async function loginWithGoogle(){
  const active=auth.currentUser;
  // Linking a guest preserves its existing participation identity.
  return (await withTotp(()=>active?.isAnonymous?linkWithPopup(active,googleProvider):signInWithPopup(auth,googleProvider))).user;
}
export async function createUserAccount(email:string,password:string){
  const active=auth.currentUser;
  return active?.isAnonymous?linkWithCredential(active,EmailAuthProvider.credential(email,password)):createUserWithEmailAndPassword(auth,email,password);
}
