import React from 'react';
import { motion } from 'motion/react';
import { Trophy, Medal, Award, Users } from 'lucide-react';

export function Leaderboard() {
  return <div className="bg-white rounded-3xl p-6 border border-slate-200">
    <h4 className="font-black flex items-center gap-2"><Trophy size={18}/> Leaderboard unavailable</h4>
    <p className="text-sm text-slate-500 mt-2">Individual rankings are not published to protect participant privacy.</p>
  </div>;
}

export function StateCompetition({ stateData }: { stateData: { name: string, value: number }[] }) {
  const topState = stateData[0];
  
  return (
    <div className="bg-slate-900 rounded-3xl md:rounded-[40px] p-6 md:p-8 text-white relative overflow-hidden shadow-xl shadow-slate-900/20">
      <div className="absolute top-0 right-0 w-64 h-64 bg-nigeria-green/10 rounded-full blur-3xl -mr-32 -mt-32"></div>
      
      <div className="flex items-center gap-3 mb-8 relative z-10">
        <div className="h-10 w-10 bg-white/10 rounded-2xl flex items-center justify-center text-nigeria-gold">
          <Award size={20} />
        </div>
        <div>
          <h4 className="text-sm font-black uppercase tracking-widest">State Participation</h4>
          <p className="text-[10px] text-emerald-400/70 font-bold uppercase tracking-wider">The race for the national voice</p>
        </div>
      </div>

      <div className="space-y-6 relative z-10">
        {stateData.slice(0, 3).map((state, idx) => (
          <div key={state.name} className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${idx === 0 ? 'bg-nigeria-gold text-white' : 'bg-white/10 text-white/60'}`}>
                  {idx + 1}
                </span>
                <span className="font-bold text-sm tracking-tight">{state.name}</span>
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">{state.value} voices</span>
            </div>
            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${(state.value / (topState?.value || 1)) * 100}%` }}
                className={`h-full ${idx === 0 ? 'bg-nigeria-gold' : 'bg-nigeria-green'}`}
              />
            </div>
          </div>
        ))}

        <div className="pt-6 border-t border-white/5 text-center">
            <p className="text-[10px] text-white/40 font-medium italic mb-4">
              {topState ? topState.name + " has the most disclosed responses." : "Demographic results withheld for privacy."}
            </p>
            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
              <div className="flex items-center justify-center gap-2 text-nigeria-gold mb-1">
                <Users size={14} />
                <span className="text-xs font-black uppercase tracking-widest">Global Streak</span>
              </div>
              <p className="text-lg font-black tracking-tight">{stateData.reduce((sum,s)=>sum+s.value,0).toLocaleString()} disclosed</p>
              <p className="text-[8px] font-bold text-white/30 uppercase tracking-[0.2em] mt-1">Privacy-filtered state counts</p>
            </div>
        </div>
      </div>
    </div>
  );
}
