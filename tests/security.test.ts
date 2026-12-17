import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Timestamp } from 'firebase-admin/firestore';
import { createApi } from '../src/server/api';
import { aggregateCsv, countsValid, digest, effectiveStatus, parseDemographics, parseVote, publicSurvey } from '../src/server/policy';
import { SurveyService } from '../src/services/backend/surveyService';

// In-memory Firestore double: serializes transactions and interprets the actual SDK field transforms.
// This tests application logic, not Google's real transaction or rules engine.
class FakeDB {
  rows=new Map<string,any>(); serial=0; queue=Promise.resolve();
  collection=(p:string)=>new Collection(this,p);
  batch=()=>{const jobs:(()=>void)[]=[];return {create:(r:Ref,d:any)=>jobs.push(()=>r.create(d)),delete:(r:Ref)=>jobs.push(()=>this.rows.delete(r.path)),commit:async()=>jobs.forEach(f=>f())};};
  runTransaction=async<T>(fn:(t:any)=>Promise<T>):Promise<T>=>{
    const run=this.queue.then(async()=>{const jobs:(()=>void)[]=[];
      const outcome=await fn({get:(r:Ref)=>r.get(),create:(r:Ref,d:any)=>jobs.push(()=>r.create(d)),set:(r:Ref,d:any,o:any)=>jobs.push(()=>r.set(d,o)),update:(r:Ref,d:any)=>jobs.push(()=>r.update(d))});
      jobs.forEach(f=>f());return outcome;
    });this.queue=run.then(()=>{},()=>{});return run;
  };
}
function transform(v:any,old:any):any {
  if(v?.constructor?.name==='NumericIncrementTransform')return (old||0)+v.operand;
  if(v?.constructor?.name==='ServerTimestampTransform')return Timestamp.now();
  if(v&&typeof v==='object'&&!Array.isArray(v)&&!(v instanceof Timestamp)&&!(v instanceof Date))return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,transform(x,old?.[k])]));
  return v;
}
class Ref {
  constructor(public db:FakeDB,public path:string){}
  get id(){return this.path.split('/').at(-1)!;}
  collection=(p:string)=>new Collection(this.db,this.path+'/'+p);
  get=async()=>({exists:this.db.rows.has(this.path),id:this.id,data:()=>this.db.rows.get(this.path),ref:this});
  create=(d:any)=>{if(this.db.rows.has(this.path))throw Error('exists');this.set(d);};
  set=(d:any,o?:any)=>{const old=this.db.rows.get(this.path)||{}; this.db.rows.set(this.path,{...(o?.merge?old:{}),...transform(d,old)});};
  update=(d:any)=>{const old=this.db.rows.get(this.path);for(const [k,v] of Object.entries(d)){const parts=k.split('.');let x=old;for(const part of parts.slice(0,-1))x=x[part]??={};const last=parts.at(-1)!;x[last]=transform(v,x[last]);}};
}
class Collection {
  constructor(public db:FakeDB,public path:string){}
  doc=(id='generated-'+ ++this.db.serial)=>new Ref(this.db,this.path+'/'+id);
  add=async(d:any)=>{const r=this.doc();r.create(d);return r;};
  where=()=>this;orderBy=()=>this;limit=()=>this;
  get=async()=>{const keys=[...this.db.rows.keys()].filter(k=>k.startsWith(this.path+'/')&&k.split('/').length===this.path.split('/').length+1);return {docs:await Promise.all(keys.map(k=>new Ref(this.db,k).get()))};};
}
const survey=(overrides:any={})=>({integrityVersion:2,question:'Service quality?',options:['Good','Poor'],status:'active',activeFrom:Timestamp.fromMillis(Date.now()-60000),activeTo:Timestamp.fromMillis(Date.now()+600000),results:{0:0,1:0},totalVotes:0,demographics:{},...overrides});
test('rejects extra vote fields, invalid options and demographics',()=>{
  for(const value of [{optionIndex:0,uid:'victim'},{optionIndex:0,totalVotes:9},{optionIndex:-1},{optionIndex:1.5},{optionIndex:0,demographics:{state:'arbitrary'}},{optionIndex:0,demographics:{evil:'x'}}])assert.throws(()=>parseVote(value));
  assert.deepEqual(parseDemographics({state:'Abuja (FCT)'}),{state:'FCT'});
});
test('privacy filters legacy, inconsistent, scheduled and small cohort data',()=>{
  assert.equal(publicSurvey('legacy',survey({integrityVersion:1})),null);
  assert.equal(publicSurvey('invalid',survey({totalVotes:1})),null);
  assert.equal(publicSurvey('planned',survey({activeFrom:Timestamp.fromMillis(Date.now()+1000)})),null);
  const input=survey({totalVotes:25,results:{0:15,1:10},demographics:{gender:{Male:24,Female:1},state:{Lagos:12,Kano:13}},userId:'secret',email:'secret@example.test'});
  assert.deepEqual(publicSurvey('live',input)?.demographics,{});
  const closed=publicSurvey('done',{...input,status:'archived'})!;
  assert.equal(closed.demographics.gender,undefined);
  assert.deepEqual(closed.demographics.state,{Lagos:12,Kano:13});
  assert.equal('email' in closed,false);assert.equal('userId' in closed,false);
});
test('CSV neutralizes spreadsheet formulas and quotes',()=>{
  const s=publicSurvey('safe',survey({question:'=1+1',options:['@a','ordinary, "quoted"']}))!;
  const csv=aggregateCsv(s);assert.match(csv,/"'=1\+1","'@a"/);assert.match(csv,/"ordinary, ""quoted"""/);
});
test('transaction accepts one vote, concurrent retry is idempotent, different choice rejected',async()=>{
  const db=new FakeDB();db.rows.set('surveys/live',survey());
  const service=new SurveyService(db as any);
  const result=await Promise.all(Array.from({length:8},()=>service.castVote('live','guest',{optionIndex:0,demographics:{state:'Lagos'}})));
  assert.equal(result.filter(r=>!r.duplicate).length,1);
  const s=db.rows.get('surveys/live');assert.equal(s.totalVotes,1);assert.equal(s.results[0],1);assert.equal(s.demographics.state.Lagos,1);assert.ok(countsValid(s));
  assert.equal(db.rows.get('users/guest').points,10);
  await assert.rejects(service.castVote('live','guest',{optionIndex:1}),{status:409});
  await assert.rejects(service.castVote('live','other',{optionIndex:4}),{status:400});
  assert.equal(await service.getOwnVote('live','other'),null);
});
test('closed, future and legacy surveys are not writable',async()=>{
  const db=new FakeDB();const service=new SurveyService(db as any);
  for(const [id,s] of [['closed',survey({status:'archived'})],['future',survey({activeFrom:Timestamp.fromMillis(Date.now()+60000)})],['legacy',survey({integrityVersion:1})]] as const){
    db.rows.set('surveys/'+id,s);await assert.rejects(service.castVote(id,'guest',{optionIndex:0}),{status:409});assert.equal(s.totalVotes,0);
  }
});
test('HTTP: bearer identity, App Check, admin grant/MFA, key lifecycle, safe public data',async()=>{
  const db=new FakeDB();db.rows.set('surveys/live',survey());db.rows.set('admins/admin',{active:true,role:'admin'});
  db.rows.set('admins/nomfa',{active:true,role:'admin'});db.rows.set('admins/inactive',{active:false,role:'admin'});
  const verifyIdToken=async(token:string,revoked:boolean)=>{
    assert.equal(revoked,true);if(!['ordinary','admin','nomfa','inactive','nogrant','unverified'].includes(token))throw Error('invalid');
    return {uid:token,admin:token!=='ordinary',email_verified:token!=='unverified',firebase:token==='nomfa'?{}:{sign_in_second_factor:'totp'}};
  };
  const app=createApi({db:db as any,auth:{verifyIdToken} as any,appCheck:{verifyToken:async(t:string)=>{if(t==='bad')throw Error('invalid');return {appId:t==='wrong'?'other':'trusted'};}} as any,messaging:{} as any},{production:true,requireAppCheck:true,requireAdminMfa:true,origins:['https://example.test'],trustProxyHops:0,appIds:['trusted']});
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+ (server.address() as any).port;
  const req=(path:string,token?:string,body?:any,method?:string,check:string|null='ok')=>fetch(url+path,{method:method||(body===undefined?'GET':'POST'),headers:{...(token?{Authorization:'Bearer '+token}:{}),...(check?{'X-Firebase-AppCheck':check}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  try{
    assert.equal((await req('/api/admin/init',undefined,{})).status,410);
    assert.equal((await req('/api/v1/commercial/tts',undefined,{})).status,410);
    assert.equal((await req('/api/v1/user/me')).status,401);
    assert.equal((await req('/api/v1/user/me','revoked')).status,401);
    assert.equal((await req('/api/v1/user/me','ordinary',undefined,undefined,null)).status,401);
    assert.equal((await req('/api/v1/user/me','ordinary',undefined,undefined,'bad')).status,401);
    assert.equal((await req('/api/v1/user/me','ordinary',undefined,undefined,'wrong')).status,401);
    assert.equal((await req('/api/v1/user/other','ordinary')).status,403);
    for(const token of ['ordinary','nomfa','inactive','nogrant','unverified'])assert.equal((await req('/api/v1/admin/session',token)).status,403);
    assert.equal((await req('/api/v1/admin/session','admin')).status,200);
    assert.equal((await req('/api/v1/pulse/live/vote',undefined,{optionIndex:0})).status,401);
    assert.equal((await req('/api/v1/pulse/live/vote','ordinary',{optionIndex:0,uid:'other'})).status,400);
    assert.equal((await req('/api/v1/pulse/live/vote','ordinary',{optionIndex:0})).status,201);
    assert.equal((await req('/api/v1/pulse/live/vote','ordinary',{optionIndex:1})).status,409);
    const publicResponse=await req('/api/v1/public/surveys/live');assert.equal(publicResponse.status,200);
    assert.equal((await publicResponse.json()).totalVotes,1);
    assert.ok(publicResponse.headers.get('content-security-policy'));assert.equal(publicResponse.headers.get('cache-control'),'no-store');
    const keyResponse=await req('/api/v1/admin/keys','admin',{});assert.equal(keyResponse.status,201);
    const key=await keyResponse.json();assert.equal(key.keyId,digest(key.key));assert.ok(!JSON.stringify([...db.rows.entries()]).includes(key.key));
    assert.equal((await req('/api/v1/pulse?key='+key.key)).status,401);
    assert.equal((await req('/api/v1/pulse/live/results',key.key)).status,200);
    const keyRef=db.rows.get('api_keys_v2/'+key.keyId);keyRef.scope='wrong';assert.equal((await req('/api/v1/pulse/live/results',key.key)).status,403);keyRef.scope='analytics:read';
    keyRef.expiresAt=Timestamp.fromMillis(Date.now()-1000);assert.equal((await req('/api/v1/pulse/live/results',key.key)).status,403);keyRef.expiresAt=Timestamp.fromMillis(Date.now()+60000);
    assert.equal((await req('/api/v1/admin/keys/'+key.keyId,'admin',undefined,'DELETE')).status,200);
    assert.equal((await req('/api/v1/pulse/live/results',key.key)).status,403);
  }finally{server.close();await once(server,'close');}
});
