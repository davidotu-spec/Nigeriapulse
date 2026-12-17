import { Firestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { countsValid, effectiveStatus, fail, id, parseSurvey, parseVote, publicSurvey } from '../../server/policy';

export class SurveyService {
  constructor(private db: Firestore) {}
  async createSurvey(actor: string, payload: unknown) {
    const data = parseSurvey(payload);
    const ref = this.db.collection('surveys').doc();
    const batch = this.db.batch();
    batch.create(ref,{...data,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
    batch.create(this.db.collection('security_audit').doc(),{action:'survey.create',actor,surveyId:ref.id,at:FieldValue.serverTimestamp()});
    await batch.commit();
    return ref.id;
  }
  async archiveSurvey(actor:string,surveyId:string) {
    const ref=this.db.collection('surveys').doc(id(surveyId));
    await this.db.runTransaction(async t=>{
      const snap=await t.get(ref);
      if(!snap.exists) fail(404,'Survey not found.');
      t.update(ref,{status:'archived',updatedAt:FieldValue.serverTimestamp()});
      t.create(this.db.collection('security_audit').doc(),{action:'survey.archive',actor,surveyId,at:FieldValue.serverTimestamp()});
    });
  }
  async castVote(surveyId:string,uid:string,payload:unknown) {
    const {optionIndex,comment,demographics}=parseVote(payload);
    const ref=this.db.collection('surveys').doc(id(surveyId));
    const receipt=ref.collection('votes').doc(uid);
    const profile=this.db.collection('users').doc(uid);
    const history=profile.collection('participation').doc(surveyId);
    return this.db.runTransaction(async t=>{
      const [survey,existing,user]=await Promise.all([t.get(ref),t.get(receipt),t.get(profile)]);
      if(!survey.exists) fail(404,'Survey not found.');
      const s=survey.data()!;
      if(!countsValid(s)) fail(409,'Survey is unavailable pending integrity review.');
      if(optionIndex>=s.options.length) fail(400,'Invalid voting option.');
      if(existing.exists) {
        if(existing.data()?.optionIndex!==optionIndex) fail(409,'You have already voted.');
        return {success:true,duplicate:true,optionIndex};
      }
      if(effectiveStatus(s)!=='active') fail(409,'Voting is closed.');
      if(s.totalVotes>=Number.MAX_SAFE_INTEGER) fail(409,'Survey unavailable.');
      const updates:Record<string,any>={totalVotes:FieldValue.increment(1),[`results.${optionIndex}`]:FieldValue.increment(1),updatedAt:FieldValue.serverTimestamp()};
      for(const [k,v] of Object.entries(demographics)) {
        // FieldPath-safe allowlisted categories, none contain dots.
        updates[`demographics.${k}.${v}`]=FieldValue.increment(1);
      }
      t.create(receipt,{surveyId,optionIndex,timestamp:FieldValue.serverTimestamp()});
      t.update(ref,updates);
      t.create(history,{surveyId,optionIndex,question:s.question,votedAt:FieldValue.serverTimestamp()});
      const old=user.data() || {};
      const now=Date.now(), last=old.lastParticipationAt?.toMillis?.()??0;
      const elapsed=Math.floor(now/86400000)-Math.floor(last/86400000);
      // Never trust pre-hardening points/streaks; reset reward baseline for the new protocol.
      const oldPoints=old.rewardVersion===2 && Number.isSafeInteger(old.points) && old.points>=0?old.points:0;
      const oldStreak=old.rewardVersion===2&&Number.isSafeInteger(old.streak)&&old.streak>=0?old.streak:0;
      const streak=oldStreak===0?1:elapsed===0?oldStreak:elapsed<=8?oldStreak+1:1;
      t.set(profile,{points:oldPoints+10,streak,rewardVersion:2,lastParticipationAt:FieldValue.serverTimestamp()},{merge:true});
      if(comment) {
        t.create(this.db.collection('moderation_queue').doc(),{surveyId,parentId:null,comment,status:'pending',timestamp:FieldValue.serverTimestamp()});
      }
      return {success:true,duplicate:false,optionIndex};
    });
  }
  async getOwnVote(surveyId:string,uid:string) {
    const ref=this.db.collection('surveys').doc(id(surveyId));
    const survey=await ref.get();
    if(!survey.exists || !countsValid(survey.data())) return null;
    const snap=await ref.collection('votes').doc(uid).get();
    const v=snap.data();
    return v?{surveyId,optionIndex:v.optionIndex,timestamp:v.timestamp?.toDate?.()?.toISOString()||null}:null;
  }
  async getPublicSurvey(surveyId:string) {
    const snap=await this.db.collection('surveys').doc(id(surveyId)).get();
    return snap.exists?publicSurvey(snap.id,snap.data()):null;
  }
  async listPublicSurveys() {
    const snap=await this.db.collection('surveys').where('activeFrom','<=',Timestamp.now()).orderBy('activeFrom','desc').limit(100).get();
    return snap.docs.map(d=>publicSurvey(d.id,d.data())).filter((s):s is NonNullable<typeof s>=>s!==null);
  }
  async listAdminSurveys() {
    const snap=await this.db.collection('surveys').orderBy('activeFrom','desc').limit(100).get();
    return snap.docs.map(d=>{
      const s=d.data();
      return {id:d.id,question:s.question,options:s.options,weekLabel:s.weekLabel,totalVotes:s.totalVotes,results:s.results,status:effectiveStatus(s),
        integrityVersion:s.integrityVersion||1,activeFrom:s.activeFrom?.toDate?.()?.toISOString()||null,activeTo:s.activeTo?.toDate?.()?.toISOString()||null};
    });
  }
}
