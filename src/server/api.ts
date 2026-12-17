import express, { type Request, type Response, type NextFunction, type RequestHandler, type Express } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Auth, DecodedIdToken } from 'firebase-admin/auth';
import type { AppCheck } from 'firebase-admin/app-check';
import type { Messaging } from 'firebase-admin/messaging';
import { SurveyService } from '../services/backend/surveyService';
import { NotificationService } from '../services/backend/notificationService';
import { aggregateCsv, dateMs, digest, effectiveStatus, fail, HttpError, id, newApiKey, object, text } from './policy';

type AuthRequest = Request & { identity?:DecodedIdToken; keyId?:string };
type Dependencies={db:Firestore;auth:Pick<Auth,'verifyIdToken'>;appCheck:Pick<AppCheck,'verifyToken'>;messaging:Messaging};
type Options={production:boolean;requireAppCheck:boolean;requireAdminMfa:boolean;origins:string[];trustProxyHops:number;firebaseAuthDomain?:string;appIds?:string[]};
const asyncRoute = (fn:(req:AuthRequest,res:Response,next:NextFunction)=>Promise<unknown>):RequestHandler =>
  (req,res,next)=>{ Promise.resolve(fn(req,res,next)).catch(next); };
const bearer=(req:Request)=>{const m=/^Bearer ([^\s]+)$/.exec(req.get('authorization')||'');return m?.[1]||'';};
const actor=(req:AuthRequest)=>req.identity!.uid;
const noStore=(res:Response)=>res.set('Cache-Control','no-store');
function limit(max:number,windowMs=60_000,byIdentity=false) {
  return rateLimit({windowMs,limit:max,standardHeaders:'draft-8',legacyHeaders:false,
    ...(byIdentity?{keyGenerator:(req:AuthRequest)=>req.identity!.uid}:{}),
    message:{error:'Too many requests. Please try again later.'}});
}
export function createApi(deps:Dependencies,config:Options):Express {
  const {db,auth,appCheck,messaging}=deps;
  const app=express();
  app.disable('x-powered-by');
  if(config.trustProxyHops>0) app.set('trust proxy',config.trustProxyHops);
  const authFrame=config.firebaseAuthDomain ? 'https://'+config.firebaseAuthDomain : undefined;
  app.use(helmet({
    contentSecurityPolicy:{directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'",'https://www.gstatic.com','https://apis.google.com','https://www.google.com','https://www.recaptcha.net',...(config.production?[]:["'unsafe-inline'"])],
      styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],
      fontSrc:["'self'",'https://fonts.gstatic.com'],
      imgSrc:["'self'",'data:','blob:','https://www.google.com','https://*.googleusercontent.com'],
      connectSrc:["'self'",'https://*.googleapis.com','https://*.firebaseapp.com','https://*.firebaseio.com','wss://*.firebaseio.com','https://www.google.com','https://www.recaptcha.net',...(!config.production?['ws://localhost:*','ws://127.0.0.1:*','http://localhost:*','http://127.0.0.1:*']:[])],
      frameSrc:["'self'",'https://www.google.com','https://www.recaptcha.net',...(authFrame?[authFrame]:[])],
      workerSrc:["'self'",'blob:'],objectSrc:["'none'"],baseUri:["'self'"],formAction:["'self'"],frameAncestors:["'none'"],
      ...(config.production?{}:{upgradeInsecureRequests:null})
    }},
    crossOriginOpenerPolicy:{policy:'same-origin-allow-popups'},
    strictTransportSecurity:config.production?{maxAge:31536000,includeSubDomains:false}:false,
    referrerPolicy:{policy:'no-referrer'},
  }));
  app.use((req,res,next)=>{
    const origin=req.get('origin');
    res.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    if(origin && config.origins.includes(origin)){
      res.set('Access-Control-Allow-Origin',origin);res.vary('Origin');
      res.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-Firebase-AppCheck');
      res.set('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS');
      if(req.method==='OPTIONS') return res.sendStatus(204);
    } else if(origin && req.method==='OPTIONS') return res.sendStatus(403);
    next();
  });
  app.use('/api', (req,res,next)=>{noStore(res);next();}, limit(120));
  app.use('/api',express.json({limit:'16kb',strict:true}));

  const requireAuth=asyncRoute(async(req,_res,next)=>{
    const token=bearer(req);
    if(!token || token.length>8192) fail(401,'Authentication required.');
    try{req.identity=await auth.verifyIdToken(token,true);}catch{fail(401,'Invalid or expired session.');}
    if(!req.identity?.uid) fail(401,'Authentication required.');
    if(config.requireAppCheck) {
      const tok=req.get('X-Firebase-AppCheck');
      if(!tok||tok.length>8192) fail(401,'App verification required.');
      try{const checked=await appCheck.verifyToken(tok);if(config.appIds?.length&&!config.appIds.includes(checked.appId))fail(401,'Invalid app verification.');}catch{fail(401,'Invalid app verification.');}
    }
    next();
  });
  const requireAdmin=asyncRoute(async(req,_res,next)=>{
    const identity=req.identity!;
    if(identity.admin!==true||identity.email_verified!==true ||
      (config.requireAdminMfa&&!identity.firebase?.sign_in_second_factor)) fail(403,'Administrator privileges required.');
    const grant=await db.collection('admins').doc(identity.uid).get();
    if(!grant.exists||grant.data()?.active!==true||!['admin','superadmin'].includes(grant.data()?.role)) fail(403,'Administrator privileges required.');
    next();
  });
  const admin=[requireAuth,requireAdmin,limit(30,60_000,true)];
  const authenticated=[requireAuth,limit(30,60_000,true)];
  const audit=async(action:string,uid:string,target?:string)=>db.collection('security_audit').add({action,actor:uid,...(target?{target}:{}),at:FieldValue.serverTimestamp()});
  const service=new SurveyService(db), notifications=new NotificationService(db,messaging);
  const broadcastBudget=async(uid:string)=>{
    const hour=Math.floor(Date.now()/3600000);
    const ref=db.collection('security_rate_limits').doc(digest('broadcast:'+uid+':'+hour));
    await db.runTransaction(async t=>{
      const snap=await t.get(ref),count=snap.data()?.count||0;
      if(!Number.isSafeInteger(count)||count>=2)fail(429,'Broadcast limit reached.');
      t.set(ref,{count:count+1,expiresAt:Timestamp.fromMillis((hour+24)*3600000)});
    });
  };

  // Public endpoints return only explicitly published, privacy-filtered aggregates.
  app.get('/api/v1/public/surveys', asyncRoute(async(_req,res)=>{res.json({surveys:await service.listPublicSurveys()});}));
  app.get('/api/v1/public/surveys/:surveyId', asyncRoute(async(req,res)=>{
    const s=await service.getPublicSurvey(req.params.surveyId);if(!s)fail(404,'Survey unavailable.');res.json(s);
  }));
  app.get('/api/v1/pulse/:surveyId/ai-summary', asyncRoute(async(req,res)=>{
    // Deterministic summaries replace unrestricted billable AI and avoid comment prompt injection.
    const s=await service.getPublicSurvey(req.params.surveyId);if(!s)fail(404,'Survey unavailable.');
    const outcomes=s.options.map((option,i)=>({option,count:s.results[i]}));
    const max=Math.max(...outcomes.map(x=>x.count)), leaders=outcomes.filter(x=>x.count===max);
    const summary=s.totalVotes===0?'No responses have been recorded yet.':
      `${s.totalVotes} responses were recorded. ${leaders.length===1?`"${leaders[0].option}" received the most responses (${Math.round(max/s.totalVotes*100)}%).`:'The leading options are tied.'} These are self-selected platform responses, not a nationally representative poll.`;
    res.json({summary,vibe:'Recorded responses',source:'deterministic-aggregate',language:'en'});
  }));
  // No arbitrary text-to-speech or public administrator bootstrap.
  app.post('/api/v1/commercial/tts',(_req,res)=>res.status(410).json({error:'Use the device voiceover instead.'}));
  app.post('/api/admin/init',(_req,res)=>res.status(410).json({error:'Administrator provisioning is offline only.'}));

  app.post('/api/v1/pulse/:surveyId/vote', ...authenticated,limit(12,60_000,true),asyncRoute(async(req,res)=>{
    const result=await service.castVote(req.params.surveyId,actor(req),req.body);res.status(result.duplicate?200:201).json(result);
  }));
  app.get('/api/v1/pulse/:surveyId/my-vote',...authenticated,asyncRoute(async(req,res)=>{
    res.json({vote:await service.getOwnVote(req.params.surveyId,actor(req))});
  }));
  app.get('/api/v1/user/me',...authenticated,asyncRoute(async(req,res)=>{
    const snap=await db.collection('users').doc(actor(req)).get();
    const v=snap.data()||{};
    res.json({points:v.rewardVersion===2&&Number.isSafeInteger(v.points)?v.points:0,streak:v.rewardVersion===2&&Number.isSafeInteger(v.streak)?v.streak:0});
  }));
  // Do not expose arbitrary user IDs via the old route.
  app.get('/api/v1/user/:userId',requireAuth,asyncRoute(async(_req,res)=>{res.status(403).json({error:'Use your current-account endpoint.'});}));
  app.get('/api/v1/user/me/participation',...authenticated,asyncRoute(async(req,res)=>{
    const snap=await db.collection('users').doc(actor(req)).collection('participation').orderBy('votedAt','desc').limit(50).get();
    res.json({participation:snap.docs.map(d=>{const v=d.data();return {surveyId:d.id,question:v.question||'Survey',optionIndex:v.optionIndex,votedAt:v.votedAt?.toDate?.()?.toISOString()||null};})});
  }));
  app.post('/api/v1/notifications/register',...authenticated,limit(6,60_000,true),asyncRoute(async(req,res)=>{
    const payload=object(req.body,['token']);
    const token=text(payload.token,4096);if(token.length<16||/\s/.test(token)) fail(400,'Invalid registration token.');
    await notifications.registerToken(actor(req),token);res.json({success:true});
  }));
  app.post('/api/v1/ratings',...authenticated,asyncRoute(async(req,res)=>{
    const data=object(req.body,['surveyId','rating','comment']);
    const surveyId=data.surveyId==null?'platform':id(data.surveyId);
    if(surveyId!=='platform'&&!await service.getPublicSurvey(surveyId)) fail(404,'Survey unavailable.');
    if(!Number.isInteger(data.rating)||Number(data.rating)<1||Number(data.rating)>5) fail(400,'Invalid rating.');
    const comment=data.comment==null?'':text(data.comment,500,false);
    const ref=db.collection('ratings_v2').doc(digest(actor(req)+':'+surveyId));
    await db.runTransaction(async t=>{const existing=await t.get(ref);if(existing.exists)fail(409,'Feedback already submitted.');t.create(ref,{surveyId,rating:data.rating,comment,timestamp:FieldValue.serverTimestamp()});});
    res.status(201).json({success:true});
  }));

  // Moderation queue is private. Public API reads only separate approved and sanitized records.
  app.get('/api/v1/public/surveys/:surveyId/comments',asyncRoute(async(req,res)=>{
    const surveyId=id(req.params.surveyId);if(!await service.getPublicSurvey(surveyId))fail(404,'Survey unavailable.');
    const snap=await db.collection('surveys').doc(surveyId).collection('public_comments_v2').orderBy('publishedAt','desc').limit(60).get();
    const comments=snap.docs.map(d=>{const v=d.data();return {id:d.id,comment:String(v.comment||'').slice(0,1000),parentId:typeof v.parentId==='string'?v.parentId:null};});
    res.json({comments});
  }));
  app.post('/api/v1/pulse/:surveyId/comments',...authenticated,limit(5,60_000,true),asyncRoute(async(req,res)=>{
    const surveyId=id(req.params.surveyId),payload=object(req.body,['comment','parentId']),s=await service.getPublicSurvey(surveyId);
    if(!s||s.status!=='active')fail(409,'Discussion is closed.');
    const comment=text(payload.comment,1000),parentId=payload.parentId==null?null:id(payload.parentId);
    if(parentId) {
      const parent=await db.collection('surveys').doc(surveyId).collection('public_comments_v2').doc(parentId).get();
      if(!parent.exists||parent.data()?.parentId)fail(404,'Comment not found.');
    }
    await db.collection('moderation_queue').add({surveyId,parentId,comment,status:'pending',timestamp:FieldValue.serverTimestamp()});
    res.status(202).json({success:true,status:'pending'});
  }));

  app.get('/api/v1/admin/session',...admin,(_req,res)=>{res.json({admin:true});});
  app.get('/api/v1/admin/surveys',...admin,asyncRoute(async(_req,res)=>{res.json({surveys:await service.listAdminSurveys()});}));
  app.post('/api/v1/admin/surveys',...admin,asyncRoute(async(req,res)=>{res.status(201).json({id:await service.createSurvey(actor(req),req.body)});}));
  app.post('/api/v1/admin/surveys/:surveyId/archive',...admin,asyncRoute(async(req,res)=>{object(req.body||{},[]);await service.archiveSurvey(actor(req),req.params.surveyId);res.json({success:true});}));
  app.get('/api/v1/admin/moderation',...admin,asyncRoute(async(_req,res)=>{
    const snap=await db.collection('moderation_queue').where('status','==','pending').limit(100).get();
    res.json({items:snap.docs.map(d=>{const v=d.data();return {id:d.id,surveyId:v.surveyId,parentId:v.parentId,comment:v.comment};})});
  }));
  app.post('/api/v1/admin/moderation/:itemId',...admin,asyncRoute(async(req,res)=>{
    const itemId=id(req.params.itemId),payload=object(req.body,['decision']);
    if(!['approve','reject'].includes(String(payload.decision)))fail(400,'Invalid moderation decision.');
    const ref=db.collection('moderation_queue').doc(itemId);
    await db.runTransaction(async t=>{
      const snap=await t.get(ref);const v=snap.data();if(!v||v.status!=='pending')fail(409,'Item not pending.');
      const surveyId=id(v.surveyId),surveyRef=db.collection('surveys').doc(surveyId);
      const survey=await t.get(surveyRef);
      if(!survey.exists||survey.data()?.integrityVersion!==2)fail(409,'Survey unavailable.');
      if(v.parentId) {
        const parent=await t.get(surveyRef.collection('public_comments_v2').doc(id(v.parentId)));
        if(!parent.exists)fail(409,'Parent is unavailable.');
      }
      if(payload.decision==='approve') {
        const comment=text(v.comment,1000);
        // Obvious email/URL-like contact information must be rejected, plus human moderation.
        if(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|https?:\/\/|(?:\+?\d[\s().-]*){9,}/i.test(comment))fail(400,'Reject comments containing personal contact information or links.');
        t.create(surveyRef.collection('public_comments_v2').doc(itemId),{comment,parentId:v.parentId||null,publishedAt:FieldValue.serverTimestamp()});
      }
      t.update(ref,{status:payload.decision==='approve'?'approved':'rejected',reviewedAt:FieldValue.serverTimestamp()});
      t.create(db.collection('security_audit').doc(),{action:'moderation.'+payload.decision,actor:actor(req),target:itemId,at:FieldValue.serverTimestamp()});
    });
    res.json({success:true});
  }));
  app.post('/api/v1/admin/broadcast',...admin,limit(2,60*60_000,true),asyncRoute(async(req,res)=>{
    const payload=object(req.body,['title','body']);
    const title=text(payload.title,100),body=text(payload.body,300);
    await broadcastBudget(actor(req));await audit('broadcast.requested',actor(req));
    res.json(await notifications.broadcast(title,body));
  }));
  app.post('/api/v1/admin/broadcast-survey',...admin,limit(2,60*60_000,true),asyncRoute(async(req,res)=>{
    const payload=object(req.body,['surveyId']),s=await service.getPublicSurvey(id(payload.surveyId));
    if(!s||s.status!=='active')fail(409,'Survey is not live.');
    await broadcastBudget(actor(req));await audit('broadcast.survey.requested',actor(req),s.id);
    res.json(await notifications.broadcast('New Pulse: Voice Your Opinion!',s.question.slice(0,300),{surveyId:s.id,type:'survey_invite'}));
  }));
  app.post('/api/v1/admin/keys',...admin,limit(5,60*60_000,true),asyncRoute(async(req,res)=>{
    object(req.body||{},[]);const key=newApiKey(),keyId=digest(key),expiresAt=Timestamp.fromMillis(Date.now()+30*86400000);
    const batch=db.batch();
    batch.create(db.collection('api_keys_v2').doc(keyId),{ownerUid:actor(req),scope:'analytics:read',status:'active',createdAt:FieldValue.serverTimestamp(),expiresAt});
    batch.create(db.collection('security_audit').doc(),{action:'api_key.create',actor:actor(req),target:keyId,at:FieldValue.serverTimestamp()});
    await batch.commit();res.status(201).json({success:true,key,keyId,expiresAt:expiresAt.toDate().toISOString()});
  }));
  app.get('/api/v1/admin/keys',...admin,asyncRoute(async(req,res)=>{
    const snap=await db.collection('api_keys_v2').where('ownerUid','==',actor(req)).limit(100).get();
    res.json({keys:snap.docs.map(d=>({keyId:d.id,status:d.data().status,expiresAt:d.data().expiresAt?.toDate?.()?.toISOString()||null,scope:d.data().scope}))});
  }));
  app.delete('/api/v1/admin/keys/:keyId',...admin,asyncRoute(async(req,res)=>{
    const keyId=id(req.params.keyId);if(!/^[a-f0-9]{64}$/.test(keyId))fail(400,'Invalid key.');
    const ref=db.collection('api_keys_v2').doc(keyId);
    await db.runTransaction(async t=>{
      const snap=await t.get(ref);if(!snap.exists||snap.data()?.ownerUid!==actor(req))fail(404,'Key not found.');
      t.update(ref,{status:'revoked',revokedAt:FieldValue.serverTimestamp()});
      t.create(db.collection('security_audit').doc(),{action:'api_key.revoke',actor:actor(req),target:keyId,at:FieldValue.serverTimestamp()});
    });res.json({success:true});
  }));
  const apiKeyAuth=asyncRoute(async(req,_res,next)=>{
    const key=bearer(req);if(!/^np_[A-Za-z0-9_-]{43}$/.test(key))fail(401,'API credential required.');
    const hash=digest(key),snap=await db.collection('api_keys_v2').doc(hash).get(),v=snap.data();
    if(!v||v.status!=='active'||v.scope!=='analytics:read'||!Number.isFinite(dateMs(v.expiresAt))||dateMs(v.expiresAt)<=Date.now())fail(403,'Invalid API credential.');
    req.keyId=hash;next();
  });
  app.get('/api/v1/pulse',apiKeyAuth,asyncRoute(async(_req,res)=>{res.json({surveys:await service.listPublicSurveys()});}));
  app.get(['/api/v1/pulse/:surveyId/analytics','/api/v1/pulse/:surveyId/results'],apiKeyAuth,asyncRoute(async(req,res)=>{
    const s=await service.getPublicSurvey(req.params.surveyId);if(!s)fail(404,'Survey unavailable.');res.json(s);
  }));
  app.get('/api/v1/admin/export/:surveyId',...admin,asyncRoute(async(req,res)=>{
    const s=await service.getPublicSurvey(req.params.surveyId);if(!s)fail(404,'Survey unavailable.');
    await audit('aggregate.export',actor(req),s.id);
    res.set('Content-Disposition',`attachment; filename="pulse_aggregate_${s.id}.csv"`).type('text/csv').send(aggregateCsv(s));
  }));
  app.use('/api',(_req,res)=>{res.status(404).json({error:'Not found.'});});
  app.use((err:any,req:Request,res:Response,_next:NextFunction)=>{
    if(res.headersSent)return;
    const status=err instanceof HttpError?err.status:err?.type==='entity.too.large'?413:err?.type==='entity.parse.failed'?400:500;
    // Never log request bodies, credentials, PII or raw upstream errors.
    if(status===500) console.error(JSON.stringify({event:'api_error',method:req.method,code:'internal_error'}));
    res.status(status).json({error:err instanceof HttpError?err.message:status===413?'Request too large.':status===400?'Invalid JSON.':'Request failed.'});
  });
  return app;
}
