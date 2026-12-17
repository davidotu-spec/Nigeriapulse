import React,{useEffect,useState} from 'react';
import {ResearchService,PublicSurveyAggregate} from '../services/researchService';
export function PublicAggregates(){
  const [surveys,setSurveys]=useState<PublicSurveyAggregate[]>([]),[selected,setSelected]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let alive=true;ResearchService.listAllPublicAggregates().then(list=>{if(alive){setSurveys(list);setSelected(list[0]?.id||'');}}).catch(()=>{if(alive)setError('Research data is temporarily unavailable.');}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[]);
  const s=surveys.find(x=>x.id===selected);
  return <section className="bg-white border border-slate-200 rounded-3xl p-6 md:p-10 space-y-6">
    <header><h2 className="text-2xl md:text-3xl font-black">Public Voice Research Portal</h2><p className="text-sm text-slate-500 mt-2">Recorded, self-selected platform responses. Not representative of Nigeria's population; no probability-based margin of error is asserted.</p></header>
    {loading?<p>Loading recorded results…</p>:error?<p role="status">{error}</p>:!s?<p>No eligible published results yet. Legacy and unavailable data are not substituted with mock figures.</p>:<>
      <label className="block font-bold text-sm">Select a survey<select className="block w-full rounded-xl border p-3 mt-2" value={selected} onChange={e=>setSelected(e.target.value)}>{surveys.map(x=><option key={x.id} value={x.id}>{x.weekLabel}: {x.question}</option>)}</select></label>
      <div className="bg-slate-50 p-5 rounded-2xl"><h3 className="font-black">{s.question}</h3><p className="text-3xl font-black text-emerald-700 mt-2">{s.totalVotes.toLocaleString()}</p><p className="text-xs text-slate-500">Recorded responses</p></div>
      <div className="space-y-4">{s.options.map((opt,i)=>{const count=s.results[i]||0,pct=s.totalVotes?count/s.totalVotes*100:0;return <div key={i}><div className="flex justify-between gap-4 text-sm font-bold"><span>{opt}</span><span>{count.toLocaleString()} ({pct.toFixed(1)}%)</span></div><div className="bg-slate-100 h-2 rounded-full mt-2"><div className="bg-emerald-600 h-2 rounded-full" style={{width:pct+'%'}}/></div></div>;})}</div>
      <h3 className="font-black">Demographics</h3>
      {Object.entries(s.demographics).length===0?<p className="text-sm text-slate-500">Demographic counts are withheld during voting or when privacy thresholds are not met.</p>:Object.entries(s.demographics).map(([k,v])=><div key={k}><h4 className="font-bold capitalize">{k}</h4><div className="grid grid-cols-2 gap-2 mt-2">{Object.entries(v).map(([name,count])=><div className="bg-slate-50 rounded-xl p-3 text-sm" key={name}>{name}: <strong>{count}</strong></div>)}</div></div>)}
      <p className="text-xs text-slate-500 border-t pt-3">{s.methodology} Demographic counts do not identify individuals.</p>
    </>}
  </section>;
}
