import React from 'react';
import { useSurvey } from '../context/SurveyContext';
export function LiveActivityFeed({surveyId}:{surveyId:string}){
  const {currentSurvey}=useSurvey();
  if(!currentSurvey||currentSurvey.id!==surveyId)return null;
  return <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
    <p className="text-xs uppercase font-bold text-slate-500">Aggregate participation</p>
    <p className="text-2xl font-black text-emerald-700">{currentSurvey.totalVotes.toLocaleString()} responses</p>
    <p className="text-xs text-slate-500">Individual votes and identities are private.</p>
  </div>;
}
