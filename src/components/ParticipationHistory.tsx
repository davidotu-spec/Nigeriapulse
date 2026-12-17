import React,{useEffect,useState} from 'react';
import {useSurvey} from '../context/SurveyContext';
import {api} from '../lib/api';
type HistoryItem={surveyId:string;question:string;optionIndex:number;votedAt:string|null};
export function ParticipationHistory(){
  const {user}=useSurvey();const [history,setHistory]=useState<HistoryItem[]>([]),[status,setStatus]=useState('Loading history…');
  useEffect(()=>{let live=true;setHistory([]);if(!user)return;api<{participation:HistoryItem[]}>('/api/v1/user/me/participation',{},'required').then(x=>{if(live){setHistory(x.participation);setStatus(x.participation.length?'':'No recorded participation yet.');}}).catch(()=>{if(live)setStatus('History unavailable.');});return()=>{live=false;};},[user?.uid]);
  if(!user)return null;
  return <section className="space-y-4 mt-10"><h3 className="text-xl font-black">Your recorded participation</h3>{status&&<p className="text-sm text-slate-500">{status}</p>}{history.map(h=><div key={h.surveyId} className="p-4 rounded-2xl border bg-white"><h4 className="font-bold">{h.question}</h4><p className="text-xs text-slate-500">{h.votedAt?new Date(h.votedAt).toLocaleDateString():'Recorded'} · Response submitted</p></div>)}</section>;
}
