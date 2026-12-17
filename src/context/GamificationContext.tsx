import React,{createContext,useContext,useState,useEffect,useMemo} from 'react';
import {UserProfile,LEVELS,BADGES,Level,Badge} from '../types';
import {useSurvey} from './SurveyContext';
import {api} from '../lib/api';
interface GamificationContextType{
  profile:UserProfile;streak:number;addPoints:(amount:number)=>void;recordParticipation:()=>void;unlockBadge:(id:string)=>void;
  updateDemographics:(data:Partial<UserProfile>)=>void;currentLevel:Level;nextLevel:Level|null;progressToNext:number;
  isNewBadgeOpen:boolean;setIsNewBadgeOpen:(open:boolean)=>void;latestBadge:Badge|null;
}
const GamificationContext=createContext<GamificationContextType|undefined>(undefined);
export const GamificationProvider:React.FC<{children:React.ReactNode}>=({children})=>{
  const {principal,userProfile,refreshProfile,currentSurvey,hasVoted}=useSurvey();
  const [demographics,setDemographics]=useState<Partial<UserProfile>>({});
  const [history,setHistory]=useState<UserProfile['history']>([]);
  const [isNewBadgeOpen,setIsNewBadgeOpen]=useState(false);
  const [latestBadge,setLatestBadge]=useState<Badge|null>(null);
  // Do not trust or persist old client-controlled rewards, identifiers or demographic details.
  useEffect(()=>{try{localStorage.removeItem('nigeria_pulse_gamification');}catch{}},[]);
  useEffect(()=>{setDemographics({});setHistory([]);},[principal?.uid]);
  useEffect(()=>{
    let alive=true;
    if(principal)api<{participation:{surveyId:string;votedAt:string}[]}>('/api/v1/user/me/participation',{},'required').then(x=>{if(alive)setHistory(x.participation.map(h=>({surveyId:h.surveyId,timestamp:h.votedAt})));}).catch(()=>{});
    return()=>{alive=false;};
  },[principal?.uid,currentSurvey?.id,hasVoted]);
  const points=userProfile?.points||0,streak=userProfile?.streak||0;
  const currentLevel=[...LEVELS].reverse().find(l=>points>=l.minPoints)||LEVELS[0];
  const nextLevel=LEVELS.find(l=>l.rank===currentLevel.rank+1)||null;
  const badges=[...(history.length?['first_voice']:[]),...(streak>=4?['pulse_guardian']:[])];
  const profile:UserProfile={uid:principal?.uid||'',email:principal?.isAnonymous?null:principal?.email||null,isAdmin:false,points,streak,level:currentLevel.rank,badges,history,referralCount:0,referralCode:'',...demographics};
  const updateDemographics=(v:Partial<UserProfile>)=>setDemographics({state:v.state,ageRange:v.ageRange,gender:v.gender,employmentStatus:v.employmentStatus,lastDemographicsUpdate:new Date().toISOString()});
  // Existing UI callbacks remain, but cannot locally award authoritative points.
  return <GamificationContext.Provider value={{profile,streak,addPoints:()=>{},unlockBadge:()=>{},recordParticipation:()=>{void refreshProfile();},updateDemographics,currentLevel,nextLevel,
    progressToNext:nextLevel?Math.max(0,Math.min(100,(points-currentLevel.minPoints)/(nextLevel.minPoints-currentLevel.minPoints)*100)):100,
    isNewBadgeOpen,setIsNewBadgeOpen,latestBadge}}>{children}</GamificationContext.Provider>;
};
export const useGamification=()=>{const v=useContext(GamificationContext);if(!v)throw Error('GamificationProvider required.');return v;};
