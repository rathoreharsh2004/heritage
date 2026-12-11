const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../admin/js/auth.js'),'utf8');
function setup(uid='N5qIoWgku6cbbzDMUcVUCj1jAUA2'){
 const calls=[];
 const user={uid,email:'admin@rathoreheritage.com',getIdTokenResult:async()=>({claims:{email_verified:true,email:'admin@rathoreheritage.com'}}),reauthenticateWithCredential:async c=>{calls.push('reauth');if(c.password!=='old')throw Error('invalid password')},updatePassword:async()=>calls.push('password'),verifyBeforeUpdateEmail:async e=>calls.push(e)};
 const service={currentUser:user,signInWithEmailAndPassword:async()=>({user}),sendPasswordResetEmail:async e=>calls.push(e)};
 const auth=()=>service;auth.EmailAuthProvider={credential:(email,password)=>({email,password})};
 const api=vm.runInNewContext(source+'\nAuth',{Database:{isConfigured:()=>true},firebase:{auth}});
 return {api,calls};
}
test('password change requires correct current password',async()=>{const {api,calls}=setup();await api.login('admin@rathoreheritage.com','old');await assert.rejects(api.changePassword('new-password','bad'));assert.deepEqual(calls,['reauth']);await api.changePassword('new-password','old');assert.deepEqual(calls,['reauth','reauth','password']);});
test('email change uses verified update after reauthentication',async()=>{const {api,calls}=setup();await api.login('admin@rathoreheritage.com','old');await api.requestEmailChange('old','new@example.com');assert.deepEqual(calls,['reauth','new@example.com']);});
test('email-only admin cannot change email and lose authorization',async()=>{const {api,calls}=setup('other');await api.login('admin@rathoreheritage.com','old');await assert.rejects(api.requestEmailChange('old','new@example.com'));assert.deepEqual(calls,['reauth']);});
test('reset uses supplied email',async()=>{const {api,calls}=setup();await api.sendPasswordReset(' admin@example.com ');assert.deepEqual(calls,['admin@example.com']);});
