// Run only from an operator-controlled workstation with project-scoped ADC.
// No production access is needed to install or test the application.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
const [action,uid,confirmProject]=process.argv.slice(2);
const projectId=process.env.FIREBASE_PROJECT_ID, databaseId=process.env.FIRESTORE_DATABASE_ID;
if(!['grant','revoke'].includes(action)||!uid||!projectId||!databaseId||confirmProject!==projectId||!/^[-\w]{1,128}$/.test(uid)){
  console.error('Usage: FIREBASE_PROJECT_ID=... FIRESTORE_DATABASE_ID=... node --import tsx scripts/provision-admin.ts grant|revoke UID EXACT_PROJECT_ID');
  process.exit(1);
}
const app=initializeApp({projectId}),auth=getAuth(app),db=getFirestore(app,databaseId);
const user=await auth.getUser(uid);
const grant=db.collection('admins').doc(uid);
if(action==='grant'){
  if(!user.emailVerified||!user.multiFactor?.enrolledFactors?.some(x=>x.factorId==='totp'))throw new Error('A verified email and enrolled TOTP authenticator are required.');
  // Write inactive first, activate last: interrupted provisioning fails closed.
  await grant.set({active:false,role:'admin',updatedAt:FieldValue.serverTimestamp()});
  await auth.setCustomUserClaims(uid,{...user.customClaims,admin:true});
  await auth.revokeRefreshTokens(uid);
  const batch=db.batch();batch.update(grant,{active:true,updatedAt:FieldValue.serverTimestamp()});
  batch.create(db.collection('security_audit').doc(),{action:'admin.grant.offline',target:uid,at:FieldValue.serverTimestamp()});await batch.commit();
}else{
  // Disable first; no route depends solely on claims.
  const batch=db.batch();batch.set(grant,{active:false,updatedAt:FieldValue.serverTimestamp()},{merge:true});
  batch.create(db.collection('security_audit').doc(),{action:'admin.revoke.offline',target:uid,at:FieldValue.serverTimestamp()});await batch.commit();
  const claims={...user.customClaims};delete claims.admin;
  await auth.setCustomUserClaims(uid,claims);await auth.revokeRefreshTokens(uid);
}
console.log('Administrator grant state updated. Sign in again to refresh claims.');
