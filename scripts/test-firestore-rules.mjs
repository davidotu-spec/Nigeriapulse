// Local emulator only. Do not run against a real project or remotely hosted emulator.
import assert from 'node:assert/strict';
const project='demo-nigeria-pulse';
const db=process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080';
const auth=process.env.FIREBASE_AUTH_EMULATOR_HOST||'127.0.0.1:9099';
for(const host of [db,auth])assert.match(host,/^(?:127\.0\.0\.1|localhost):\d+$/);
const base='http://'+db+'/v1/projects/'+project+'/databases/(default)/documents';
const signup=await fetch('http://'+auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
assert.equal(signup.status,200);
const {idToken}=await signup.json();assert.ok(idToken);
const fields={fields:{totalVotes:{integerValue:'1'}}};
for(const path of ['surveys/test','surveys/test/votes/test','users/test','admins/test','api_keys_v2/test','moderation_queue/test','security_audit/test']){
  const seed=await fetch(base+'/'+path,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify(fields)});
  assert.equal(seed.status,200,'Emulator fixture could not be created');
  for(const token of [null,idToken]){
    for(const method of ['GET','PATCH','DELETE']){
      const response=await fetch(base+'/'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(method==='PATCH'?{body:JSON.stringify(fields)}:{})});
      assert.equal(response.status,403,method+' '+path+' should be denied');
    }
  }
}
for(const token of [null,idToken]){
  for(const path of ['surveys','surveys/test/votes','users','admins']){
    const response=await fetch(base+'/'+path,{headers:token?{Authorization:'Bearer '+token}:{}});
    assert.equal(response.status,403,'List '+path+' should be denied');
  }
}
console.log('Direct Firestore emulator access denied for anonymous and authenticated clients.');
