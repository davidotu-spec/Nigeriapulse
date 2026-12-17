// Generates a named-database-specific Firebase CLI config; does not deploy.
import fs from 'node:fs';
const id=process.env.FIRESTORE_DATABASE_ID;
if(!id || !/^(\(default\)|[a-z][a-z0-9-]{2,62})$/.test(id))throw Error('Set the exact FIRESTORE_DATABASE_ID.');
const config={firestore:[{database:id,rules:'firestore.rules',indexes:'firestore.indexes.json'}]};
fs.writeFileSync('firebase.deploy.local.json',JSON.stringify(config,null,2)+'\n');
console.log('Generated firebase.deploy.local.json for database '+id+'; review it before deploying.');
