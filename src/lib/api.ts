import { getToken } from 'firebase/app-check';
import { appCheck, auth, ensureIdentity } from './firebase';

const base=((import.meta as any).env.VITE_API_BASE_URL||'').replace(/\/$/,'');
if(base&&!/^https:\/\/[^/?#]+$/.test(base)&&!((import.meta as any).env.DEV&&/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))) throw new Error('Invalid API origin.');
export async function apiResponse(path:string,init:RequestInit={},identity:'public'|'required'|'guest'='public'){
  if(!path.startsWith('/api/'))throw new Error('Invalid API path.');
  const headers=new Headers(init.headers);
  if(init.body)headers.set('Content-Type','application/json');
  if(identity!=='public'){
    const user=identity==='guest'?await ensureIdentity():auth.currentUser;
    if(!user)throw new Error('Please sign in.');
    headers.set('Authorization','Bearer '+await user.getIdToken());
    if(appCheck)headers.set('X-Firebase-AppCheck',(await getToken(appCheck)).token);
  }
  const result=await fetch(base+path,{...init,headers,cache:'no-store',credentials:'omit'});
  if(!result.ok){
    const detail=await result.json().catch(()=>null);
    throw new Error(detail?.error||'Request failed.');
  }
  return result;
}
export async function api<T=any>(path:string,init:RequestInit={},identity:'public'|'required'|'guest'='public'):Promise<T>{
  return (await apiResponse(path,init,identity)).json();
}
export function post<T=any>(path:string,payload:unknown,identity:'required'|'guest'='required'):Promise<T>{
  return api(path,{method:'POST',body:JSON.stringify(payload)},identity);
}
