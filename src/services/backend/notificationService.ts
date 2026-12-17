import { Firestore, FieldValue } from 'firebase-admin/firestore';
import { Messaging } from 'firebase-admin/messaging';
import { digest, text } from '../../server/policy';

export class NotificationService {
  constructor(private db:Firestore,private messaging:Messaging) {}
  async registerToken(uid:string,input:unknown) {
    const token=text(input,4096);
    if(token.length<16 || /\s/.test(token)) throw new Error('Invalid registration token.');
    await this.db.collection('fcm_installations_v2').doc(digest(token)).set({uid,token,updatedAt:FieldValue.serverTimestamp()});
  }
  async broadcast(title:string,body:string,data?:Record<string,string>) {
    // Only newly authenticated registrations; legacy tokens may have been spoofed.
    let cursor:any;let count=0,failed=0;
    do {
      let q=this.db.collection('fcm_installations_v2').orderBy('__name__').limit(500);
      if(cursor) q=q.startAfter(cursor);
      const snap=await q.get();
      if(snap.empty) break;
      const valid=snap.docs.filter(d=>typeof d.data().token==='string');
      if(valid.length) {
        const result=await this.messaging.sendEachForMulticast({notification:{title,body},data,tokens:valid.map(d=>d.data().token)});
        count+=result.successCount;failed+=result.failureCount;
        const batch=this.db.batch();let deleted=0;
        result.responses.forEach((r,i)=>{
          if(!r.success && ['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(r.error?.code||'')){batch.delete(valid[i].ref);deleted++;}
        });
        if(deleted) await batch.commit();
      }
      cursor=snap.docs.at(-1);
      if(snap.size<500) break;
      // Bound synchronous broadcasts; for larger lists use an authorised worker/queue.
      if(count+failed>=5000) return {success:true,count,failed,truncated:true};
    } while(cursor);
    return {success:true,count,failed,truncated:false};
  }
}
