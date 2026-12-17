import React,{useEffect,useState} from 'react';
import { useSurvey } from '../context/SurveyContext';
import { api,post } from '../lib/api';
import { MessageSquare } from 'lucide-react';
type Comment={id:string;comment:string;parentId:string|null};
export function CommentSection(){
  const {currentSurvey}=useSurvey();
  const [comments,setComments]=useState<Comment[]>([]),[body,setBody]=useState(''),[parentId,setParentId]=useState<string|null>(null);
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const surveyId=currentSurvey?.id;
  useEffect(()=>{
    let alive=true;setComments([]);setStatus('');setBody('');setParentId(null);setLoading(true);
    if(!surveyId)return;
    const load=()=>api<{comments:Comment[]}>('/api/v1/public/surveys/'+encodeURIComponent(surveyId)+'/comments').then(x=>{if(alive)setComments(x.comments);}).catch(()=>{if(alive)setStatus('Discussion temporarily unavailable.');}).finally(()=>{if(alive)setLoading(false);});
    void load();const t=setInterval(load,30000);return()=>{alive=false;clearInterval(t);};
  },[surveyId]);
  if(!surveyId)return null;
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(!body.trim()||busy)return;setBusy(true);
    try{await post('/api/v1/pulse/'+encodeURIComponent(surveyId)+'/comments',{comment:body,parentId},'guest');setBody('');setParentId(null);setStatus('Submitted for moderation. Do not include identifying details.');}
    catch(e){setStatus(e instanceof Error?e.message:'Unable to submit.');}finally{setBusy(false);}
  };
  return <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 space-y-5">
    <h3 className="text-xl font-black flex gap-2 items-center"><MessageSquare/> Public discussion</h3>
    <p className="text-xs text-slate-500">Only moderator-approved comments are published. Names, account identifiers and voting choices are not displayed.</p>
    {loading?<p>Loading comments…</p>:comments.filter(c=>!c.parentId).length===0?<p className="text-slate-500">No approved comments yet.</p>:comments.filter(c=>!c.parentId).map(c=><div key={c.id} className="rounded-2xl bg-slate-50 p-4 space-y-3">
      <p className="break-words">{c.comment}</p>
      {comments.filter(r=>r.parentId===c.id).map(r=><p key={r.id} className="border-l-2 border-slate-300 pl-3 text-sm break-words">{r.comment}</p>)}
      <button onClick={()=>setParentId(c.id)} className="text-emerald-700 font-bold text-sm">Reply</button>
    </div>)}
    <form onSubmit={submit} className="space-y-3">
      {parentId&&<p className="text-xs">Reply selected. <button type="button" onClick={()=>setParentId(null)} className="underline">Cancel reply</button></p>}
      <textarea required maxLength={1000} value={body} onChange={e=>setBody(e.target.value)} placeholder="Share a comment without personal information" rows={3} className="w-full rounded-xl border p-3"/>
      <button disabled={busy||!body.trim()} className="bg-emerald-700 text-white rounded-xl px-4 py-2 disabled:opacity-50">Submit for review</button>
      {status&&<p role="status" className="text-sm text-slate-600">{status}</p>}
    </form>
  </section>;
}
