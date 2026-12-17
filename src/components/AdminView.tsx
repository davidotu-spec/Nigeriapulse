import React,{useCallback,useEffect,useState} from 'react';
import {auth,loginAsAdminWithGoogle,onAuthStateChanged,signOut} from '../lib/firebase';
import {api,apiResponse,post} from '../lib/api';
import {Shield,Calendar,Bell,Key,Archive,Download,MessageSquare} from 'lucide-react';

type SurveyRow={id:string;question:string;status:string;totalVotes:number;integrityVersion:number;weekLabel:string;activeFrom:string;activeTo:string;};
type ModItem={id:string;surveyId:string;comment:string;parentId:string|null};
type KeyRow={keyId:string;status:string;expiresAt:string;scope:string};
const dateValue=(offset=0)=>{const d=new Date(Date.now()+offset);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const blank=()=>({question:'',options:['',''],translations:{pidgin:'',hausa:'',yoruba:'',igbo:''},activeFrom:dateValue(),activeTo:dateValue(7*86400000),weekLabel:'Weekly Pulse'});
export function AdminView(){
  const [session,setSession]=useState<'loading'|'signed-out'|'denied'|'admin'>('loading');
  const [form,setForm]=useState(blank),[surveys,setSurveys]=useState<SurveyRow[]>([]),[items,setItems]=useState<ModItem[]>([]),[keys,setKeys]=useState<KeyRow[]>([]);
  const [oneTimeKey,setOneTimeKey]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [tab,setTab]=useState<'surveys'|'moderation'|'keys'>('surveys');
  const refresh=useCallback(async()=>{
    const [a,b,c]=await Promise.all([api<{surveys:SurveyRow[]}>('/api/v1/admin/surveys',{},'required'),api<{items:ModItem[]}>('/api/v1/admin/moderation',{},'required'),api<{keys:KeyRow[]}>('/api/v1/admin/keys',{},'required')]);
    setSurveys(a.surveys);setItems(b.items);setKeys(c.keys);
  },[]);
  useEffect(()=>{
    let alive=true;
    const unsub=onAuthStateChanged(auth,async u=>{
      setSurveys([]);setItems([]);setKeys([]);setOneTimeKey('');
      if(!u||u.isAnonymous){setSession('signed-out');return;}
      setSession('loading');
      try{await api('/api/v1/admin/session',{},'required');if(alive&&auth.currentUser?.uid===u.uid){setSession('admin');await refresh();}}
      catch{if(alive&&auth.currentUser?.uid===u.uid)setSession('denied');}
    });
    return()=>{alive=false;unsub();};
  },[refresh]);
  const run=async(action:()=>Promise<void>,success:string)=>{
    if(busy)return;setBusy(true);setNotice('');
    try{await action();setNotice(success);await refresh();}catch(e){setNotice(e instanceof Error?e.message:'Action failed.');}finally{setBusy(false);}
  };
  const create=async(e:React.FormEvent)=>{e.preventDefault();await run(async()=>{
    await post('/api/v1/admin/surveys',{...form,activeFrom:new Date(form.activeFrom).toISOString(),activeTo:new Date(form.activeTo).toISOString()});
    setForm(blank());
  },'Survey scheduled.');};
  const archive=(id:string)=>{if(confirm('Archive this survey? Existing evidence will be retained.'))void run(async()=>{await post('/api/v1/admin/surveys/'+encodeURIComponent(id)+'/archive',{});},'Survey archived.');};
  const broadcast=(id:string)=>{if(confirm('Send a notification to registered installations?'))void run(async()=>{const r=await post('/api/v1/admin/broadcast-survey',{surveyId:id});if(r.truncated)throw new Error('Broadcast limited to 5,000 recipients; review audit logs before continuing.');},'Broadcast requested.');};
  const exportCsv=(id:string)=>void run(async()=>{
    const response=await apiResponse('/api/v1/admin/export/'+encodeURIComponent(id),{},'required');
    const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
    a.href=url;a.download='pulse_aggregate_'+id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },'Aggregate CSV downloaded.');
  if(session!=='admin')return <div className="rounded-3xl bg-white border border-slate-200 text-center p-12 space-y-4">
    <Shield className="mx-auto text-emerald-700" size={42}/><h2 className="text-2xl font-black">Administrator access</h2>
    <p className="text-slate-500">{session==='loading'?'Verifying session…':session==='denied'?'Access denied. A verified administrator grant and MFA are required. Ask the operator to provision access offline.':'Sign in with your authorized account.'}</p>
    {session!=='loading'&&<button onClick={()=>loginAsAdminWithGoogle().catch(()=>setNotice('Sign-in failed.'))} className="bg-slate-900 rounded-xl px-6 py-3 text-white font-bold">Sign in with Google</button>}
    {auth.currentUser&&<button onClick={()=>void signOut(auth)} className="block mx-auto underline">Sign out</button>}{notice&&<p role="status">{notice}</p>}
  </div>;
  return <section className="rounded-3xl bg-white border border-slate-200 p-6 md:p-10 space-y-6">
    <div className="flex items-center gap-3"><Shield className="text-emerald-700"/><h2 className="text-2xl md:text-3xl font-black">Pulse Control Center</h2></div>
    <nav className="flex gap-2 flex-wrap">{(['surveys','moderation','keys'] as const).map(t=><button key={t} onClick={()=>{setTab(t);setOneTimeKey('');}} className={'rounded-xl px-4 py-2 font-bold '+(tab===t?'bg-emerald-700 text-white':'bg-slate-100')}>{t==='surveys'?'Surveys':t==='moderation'?'Moderation':'API access'}</button>)}</nav>
    {notice&&<p role="status" className="rounded-xl bg-slate-50 p-3 text-sm">{notice}</p>}
    {tab==='surveys'&&<>
      <form onSubmit={create} className="space-y-4 rounded-2xl bg-slate-50 p-5">
        <h3 className="font-black flex items-center gap-2"><Calendar size={18}/> Schedule a survey</h3>
        <label className="block text-sm font-bold">Question<input required maxLength={500} value={form.question} onChange={e=>setForm({...form,question:e.target.value})} className="block w-full border rounded-xl p-3 mt-1"/></label>
        <div className="grid md:grid-cols-2 gap-2">{(Object.keys(form.translations) as (keyof typeof form.translations)[]).map(lang=><label key={lang} className="text-xs capitalize font-bold">{lang}<input maxLength={500} className="block w-full rounded-xl border p-3 mt-1" value={form.translations[lang]} onChange={e=>setForm({...form,translations:{...form.translations,[lang]:e.target.value}})}/></label>)}</div>
        {form.options.map((opt,i)=><div key={i} className="flex gap-2"><input required maxLength={200} placeholder={'Option '+(i+1)} value={opt} onChange={e=>setForm({...form,options:form.options.map((x,n)=>n===i?e.target.value:x)})} className="flex-1 border rounded-xl p-3"/>{form.options.length>2&&<button type="button" onClick={()=>setForm({...form,options:form.options.filter((_,n)=>n!==i)})}>Remove</button>}</div>)}
        {form.options.length<10&&<button type="button" className="text-emerald-700 font-bold" onClick={()=>setForm({...form,options:[...form.options,'']})}>Add option</button>}
        <div className="grid md:grid-cols-2 gap-3">{(['activeFrom','activeTo'] as const).map(k=><label key={k} className="text-sm font-bold">{k==='activeFrom'?'Starts':'Ends'}<input type="datetime-local" required value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} className="block rounded-xl border w-full p-3"/></label>)}</div>
        <label className="text-sm font-bold">Week label<input required maxLength={80} className="block border rounded-xl p-3 w-full" value={form.weekLabel} onChange={e=>setForm({...form,weekLabel:e.target.value})}/></label>
        <button disabled={busy} className="bg-emerald-700 text-white font-bold rounded-xl px-5 py-3 disabled:opacity-50">Create survey</button>
      </form>
      <div className="flex justify-between"><h3 className="font-black text-xl">Stored surveys</h3><button onClick={()=>void run(async()=>{},'Refreshed.')} disabled={busy} className="text-emerald-700 font-bold">Refresh</button></div>
      {surveys.length===0?<p>No surveys.</p>:surveys.map(s=><article key={s.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
        <div><p className="font-bold">{s.question}</p><p className="text-sm text-slate-500">{s.weekLabel} · {s.status} · {s.integrityVersion===2?s.totalVotes+' recorded responses':'Legacy: quarantined; totals not verified'}</p></div>
        <div className="flex gap-3 flex-wrap text-xs font-bold">
          {s.status!=='archived'&&<button disabled={busy} onClick={()=>archive(s.id)} className="flex gap-1 items-center"><Archive size={16}/> Archive</button>}
          {s.integrityVersion===2&&s.status==='active'&&<button disabled={busy} onClick={()=>broadcast(s.id)} className="flex gap-1 items-center"><Bell size={16}/> Broadcast</button>}
          {s.integrityVersion===2&&s.status!=='planned'&&<button disabled={busy} onClick={()=>exportCsv(s.id)} className="flex gap-1 items-center"><Download size={16}/> Aggregate CSV</button>}
        </div>
      </article>)}
    </>}
    {tab==='moderation'&&<div className="space-y-3"><h3 className="font-black flex items-center gap-2"><MessageSquare size={18}/> Pending discussion</h3><p className="text-xs text-slate-500">Reject identifying details, contact information, threats and other inappropriate content. Approval publishes only the comment text.</p>
      {items.length===0?<p>No pending comments.</p>:items.map(i=><div key={i.id} className="rounded-xl border p-4"><p className="break-words">{i.comment}</p><p className="text-xs text-slate-500">{i.surveyId}</p><div className="flex gap-4 mt-2">{(['approve','reject'] as const).map(decision=><button key={decision} disabled={busy} className="font-bold text-sm capitalize" onClick={()=>void run(async()=>{await post('/api/v1/admin/moderation/'+encodeURIComponent(i.id),{decision});},'Moderation decision saved.')}>{decision}</button>)}</div></div>)}
    </div>}
    {tab==='keys'&&<div className="space-y-4"><h3 className="font-black flex items-center gap-2"><Key size={18}/> Scoped API credentials</h3><p className="text-sm text-slate-600">Analytics-only credentials expire after 30 days; copy the secret once. Send it in the Authorization bearer header, never in a URL.</p>
      <button disabled={busy} className="bg-emerald-700 rounded-xl p-3 text-white font-bold" onClick={()=>void run(async()=>{const r=await post('/api/v1/admin/keys',{});setOneTimeKey(r.key);},'Key generated.')}>Generate key</button>
      {oneTimeKey&&<div className="border rounded-xl p-3 break-all"><code>{oneTimeKey}</code><button className="ml-2 underline" onClick={()=>navigator.clipboard.writeText(oneTimeKey)}>Copy</button><button className="ml-2 underline" onClick={()=>setOneTimeKey('')}>Dismiss</button></div>}
      {keys.map(k=><div key={k.keyId} className="flex justify-between gap-3 border rounded-xl p-3"><div><p className="font-bold text-sm">Key fingerprint {k.keyId.slice(0,12)}</p><p className="text-xs">{k.status} · {k.expiresAt}</p></div>{k.status==='active'&&<button disabled={busy} onClick={()=>void run(async()=>{await api('/api/v1/admin/keys/'+k.keyId,{method:'DELETE'},'required');},'Key revoked.')} className="text-red-700 font-bold">Revoke</button>}</div>)}
    </div>}
  </section>;
}
