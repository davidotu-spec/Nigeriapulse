import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getAppCheck } from 'firebase-admin/app-check';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { createApi } from './src/server/api';

async function startServer(){
  const dev=process.argv.includes('--dev');
  // A production service cannot accidentally launch Vite or silently use another database.
  if(dev&&process.env.NODE_ENV==='production') throw new Error('Development server prohibited in production.');
  const localConfig=JSON.parse(fs.readFileSync('./firebase-applet-config.json','utf8'));
  const projectId=process.env.FIREBASE_PROJECT_ID;
  const databaseId=process.env.FIRESTORE_DATABASE_ID;
  if(!projectId||!databaseId) throw new Error('Set FIREBASE_PROJECT_ID and FIRESTORE_DATABASE_ID explicitly.');
  if(!dev&&(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)) throw new Error('Emulator configuration prohibited in production.');
  const appIds=(process.env.APP_CHECK_APP_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!dev&&!appIds.length)throw new Error('Set APP_CHECK_APP_IDS explicitly.');
  const firebase=initializeApp({projectId});
  const db=getFirestore(firebase,databaseId);
  const port=Number(process.env.PORT||3000);
  const hops=Number(process.env.TRUST_PROXY_HOPS||0);
  if(!Number.isInteger(port)||port<1||port>65535||!Number.isInteger(hops)||hops<0||hops>5) throw new Error('Invalid server configuration.');
  const app=createApi({db,auth:getAuth(firebase),appCheck:getAppCheck(firebase),messaging:getMessaging(firebase)},{
    production:!dev,requireAppCheck:!dev||process.env.REQUIRE_APP_CHECK==='true',requireAdminMfa:!dev||process.env.REQUIRE_ADMIN_MFA==='true',
    origins:(process.env.APP_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean),trustProxyHops:hops,firebaseAuthDomain:process.env.VITE_FIREBASE_AUTH_DOMAIN||localConfig.authDomain,appIds
  });
  if(dev){
    const {createServer}=await import('vite');
    const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);
  }else{
    const dist=path.resolve('dist');
    if(!fs.existsSync(path.join(dist,'index.html')))throw new Error('Frontend build not found.');
    app.use(express.static(dist,{dotfiles:'deny',index:false}));
    app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')));
  }
  app.listen(port,dev?'127.0.0.1':'0.0.0.0',()=>console.log(JSON.stringify({event:'server_started',mode:dev?'local-dev':'production',port})));
}
startServer().catch(()=>{console.error('Server startup failed. Verify project, database and environment settings.');process.exitCode=1;});
