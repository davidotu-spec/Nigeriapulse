import React,{createContext,useContext,useEffect,useState,useCallback} from 'react';
import { auth,onAuthStateChanged,Timestamp,type User } from '../lib/firebase';
import { api,post } from '../lib/api';
import type { Survey,Vote } from '../types';

interface SurveyContextType{
  currentSurvey:Survey|null;loading:boolean;hasVoted:boolean;userVote:Vote|null;
  vote:(optionIndex:number,comment?:string,demographics?:Vote['demographics'])=>Promise<void>;
  deviceId:string;user:User|null;principal:User|null;userProfile:any|null;points:number;
  language:'en'|'pidgin'|'hausa'|'yoruba'|'igbo';setLanguage:(lang:'en'|'pidgin'|'hausa'|'yoruba'|'igbo')=>void;
  refreshProfile:()=>Promise<void>;
}
const SurveyContext=createContext<SurveyContextType|undefined>(undefined);
export function SurveyProvider({children}:{children:React.ReactNode}){
  const [currentSurvey,setCurrentSurvey]=useState<Survey|null>(null);
  const [loading,setLoading]=useState(true),[hasVoted,setHasVoted]=useState(false);
  const [userVote,setUserVote]=useState<Vote|null>(null),[principal,setPrincipal]=useState<User|null>(null);
  const [userProfile,setUserProfile]=useState<any|null>(null);
  const [language,setLanguage]=useState<SurveyContextType['language']>('en');
  useEffect(()=>onAuthStateChanged(auth,u=>setPrincipal(u)),[]);
  const refreshProfile=useCallback(async()=>{
    const uid=auth.currentUser?.uid;if(!uid){setUserProfile(null);return;}
    try{
      const data=await api('/api/v1/user/me',{},'required');
      if(auth.currentUser?.uid===uid)setUserProfile(data);
    }catch{if(auth.currentUser?.uid===uid)setUserProfile(null);}
  },[]);
  useEffect(()=>{setUserProfile(null);void refreshProfile();},[principal?.uid,refreshProfile]);
  useEffect(()=>{
    let alive=true,working=false;
    const refresh=async()=>{
      if(working)return;working=true;
      try{
        const data=await api<{surveys:any[]}>('/api/v1/public/surveys');
        const s=data.surveys.find(v=>v.status==='active');
        if(alive)setCurrentSurvey(s?{...s,activeFrom:Timestamp.fromDate(new Date(s.activeFrom)),activeTo:Timestamp.fromDate(new Date(s.activeTo))}:null);
      }catch{if(alive)setCurrentSurvey(null);}
      finally{working=false;if(alive)setLoading(false);}
    };
    void refresh();const t=setInterval(refresh,15000);return()=>{alive=false;clearInterval(t);};
  },[]);
  useEffect(()=>{
    let alive=true;
    setHasVoted(false);setUserVote(null);
    if(!currentSurvey||!principal)return;
    api<{vote:any}>('/api/v1/pulse/'+encodeURIComponent(currentSurvey.id)+'/my-vote',{},'required').then(({vote})=>{
      if(alive&&vote){setHasVoted(true);setUserVote({...vote,timestamp:vote.timestamp?Timestamp.fromDate(new Date(vote.timestamp)):Timestamp.now()});}
    }).catch(()=>{});
    return()=>{alive=false;};
  },[currentSurvey?.id,principal?.uid]);
  const vote=async(optionIndex:number,comment='',demographics?:Vote['demographics'])=>{
    if(!currentSurvey)throw new Error('No active survey.');
    const surveyId=currentSurvey.id;
    const result=await post('/api/v1/pulse/'+encodeURIComponent(surveyId)+'/vote',{optionIndex,comment,demographics:demographics||{}},'guest');
    if(result.success){setHasVoted(true);setUserVote({surveyId,optionIndex:result.optionIndex,timestamp:Timestamp.now(),deviceId:''});await refreshProfile();}
  };
  return <SurveyContext.Provider value={{currentSurvey,loading,hasVoted,userVote,vote,deviceId:'',principal,user:principal?.isAnonymous?null:principal,userProfile,points:userProfile?.points||0,language,setLanguage,refreshProfile}}>{children}</SurveyContext.Provider>;
}
export const useSurvey=()=>{const v=useContext(SurveyContext);if(!v)throw new Error('SurveyProvider required.');return v;};
