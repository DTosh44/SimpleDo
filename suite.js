'use strict';
(()=>{
 const app=location.pathname.split('/')[1], hub=app==='apps';
 const box=document.getElementById('account');
 const show=(msg)=>{ box.textContent=msg };
 const link=(name,url)=>{const a=document.createElement('a');a.textContent=name;a.href=url;box.append(a)};
 if(location.protocol!=='https:'||location.hostname!=='simpledo.co.uk'){show('Use the secure site. ');link('Open Simple','https://simpledo.co.uk/apps/');return}
 if(!window.supabase||!window.SIMPLEDO_CONFIG){show('Unable to load sign-in. Please reload.');return}
 const config=window.SIMPLEDO_CONFIG;
 const client=window.supabase.createClient(config.supabaseUrl,config.supabasePublicKey,{auth:{persistSession:true,autoRefreshToken:true,flowType:'pkce',detectSessionInUrl:false}});
 let owner,locked=false;
 function lock(){
   locked=true;document.body.replaceChildren();location.replace('/apps/');
 }
 client.auth.onAuthStateChange((event,s)=>{
   if(owner!==undefined && (s?.user.id||null)!==owner){if(hub)location.reload();else lock()}
 });
 function login(){
   show('');const form=document.createElement('form');
   form.innerHTML='<label for="loginEmail">Use your SimpleDo account</label><input required type="email" id="loginEmail" placeholder="Email address" autocomplete="email"><button>Send sign-in link</button><p role="status"></p>';
   box.append(form);
   form.onsubmit=async e=>{
     e.preventDefault();const button=form.querySelector('button'),msg=form.querySelector('p');button.disabled=true;
     try{
       const {error}=await client.auth.signInWithOtp({email:form.querySelector('input').value.trim(),options:{shouldCreateUser:false,emailRedirectTo:'https://simpledo.co.uk/'}});
       if(error)throw error;
       msg.textContent='Open the link in this browser to sign in to all three apps. Use the email you registered with SimpleDo.';
       localStorage.setItem('simple.login.pending',JSON.stringify({app,time:Date.now()}));
     }catch{msg.textContent='Could not request the link. Use your existing SimpleDo email and try again shortly.'}
     finally{button.disabled=false}
   }
 }
 async function start(){
   const result=await client.auth.getSession();if(result.error)throw result.error;
   if(!result.data.session){owner=null;login();return}
   const {data:{user},error}=await client.auth.getUser();if(error||!user)throw Error();
   owner=user.id;if(app==="notes")window.notesOwner=owner;
   show('Signed in as '+user.email+' ');
   if(!hub)link('All apps','/apps/');
   const logout=document.createElement('button');logout.textContent='Sign out';box.append(logout);
   logout.onclick=async()=>{if(!hub&&!confirm('Sign out of all three apps in this browser? Any unsaved edits will be lost.'))return;
    const {error}=await client.auth.signOut({scope:'local'});if(error)alert('Could not sign out. Please retry.')};
   if(hub)return;
   const empty=(target=app)=>target==='notes'?[]:{days:{},reviews:[]};
   async function api(change,target=app){
     if(locked || (await client.auth.getSession()).data.session?.user.id!==owner)throw 401;
     let q=client.from('simple_documents');
     if(!change){
       const {data,error}=await q.select('revision,body').eq('user_id',owner).eq('app',target).maybeSingle();
       if(error)throw error;
       return data?{rev:data.revision,data:data.body}:{rev:0,data:empty(target)};
     }
     const {rev,data}=change;
     if(new Blob([JSON.stringify(data)]).size>1800000)throw 413;
     const row={body:data,revision:rev+1};
     const write=rev===0?q.insert({...row,user_id:owner,app:target}):q.update(row).eq('user_id',owner).eq('app',target).eq('revision',rev);
     const res=await write.select('revision').maybeSingle();
     if(res.error?.code==='23505'||(!res.error&&!res.data))throw 409;
     if(res.error)throw res.error;return {rev:res.data.revision};
   }
   const localKey='simple.cache.v1.'+owner+'.'+app;
   const read=()=>JSON.parse(localStorage.getItem(localKey)||'null');
   let first;
   function launchLocal(){
     if(locked)return;
     show('Device only · Saved in this browser. Clearing site data removes these entries. ');
     link('All apps','/apps/');
     document.getElementById('privateApp').hidden=false;
     window.deviceOnly=true;
     async function localApi(change,target=app){
       const localKey='simple.cache.v1.'+owner+'.'+target;
       const read=()=>JSON.parse(localStorage.getItem(localKey)||'null');
       if(locked||(await client.auth.getSession()).data.session?.user.id!==owner)throw 401;
       function write(){
         const last=read()||{rev:0,data:empty(target)};
         if(!change)return last;
         if(last.rev!==change.rev)throw 409;
         if(new Blob([JSON.stringify(change.data)]).size>1800000)throw 413;
         const next={rev:last.rev+1,data:change.data};
         localStorage.setItem(localKey,JSON.stringify(next));return {rev:next.rev};
       }
       return navigator.locks? navigator.locks.request(localKey,write):write()
     }
     window.openSimple(localApi, change=>localApi(change,'notes'));
     
   }
   function offerLocal(message){
     show(message);
     const opt=document.createElement('button');opt.textContent='Use this browser only';
     opt.onclick=launchLocal;box.append(opt);
     link('Original private app','https://simple-life.dt05h.chatgpt.site/'+(app==='notes'?'notes':''));
     link('All apps','/apps/');
   }
   try{first=await api()}catch(e){
     if(locked)return;
     if(!['PGRST205','42P01','42501'].includes(e.code))throw e;
     offerLocal('Cloud storage isn’t set up yet. Device-only entries stay in this browser, can be read by others with access to its storage and are lost if you clear site data.');return;
   }
   show('Cloud storage · '+user.email+' ');link('All apps','/apps/');box.append(logout);
   const draft=read();
   if(draft&&draft.rev>0){
     offerLocal('You have entries on this device. Keep them separate or open cloud storage.');
     const cloud=document.createElement('button');cloud.textContent='Use cloud';
     cloud.onclick=()=>{if(confirm('Keep the local copy as a download and switch to cloud entries?')){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(draft.data)],{type:'application/json'}));a.download=app+'-device-backup.json';a.click();localStorage.setItem(localKey+'.backup',JSON.stringify(draft));localStorage.removeItem(localKey);location.reload()}};
     box.append(cloud);
     if(first.rev===0){
       const copy=document.createElement('button');copy.textContent='Copy device entries to cloud';
       copy.onclick=async()=>{if(!confirm('Copy entries to your empty SimpleDo cloud storage?'))return;
         try{await api({rev:0,data:draft.data});if(read()?.rev===draft.rev){localStorage.setItem(localKey+'.backup',JSON.stringify(draft));localStorage.removeItem(localKey)}location.reload()}catch{alert('Could not copy. Your local entries are unchanged.')}}
       box.append(copy)
     }
     return;
   }
   if(locked)return;
   document.getElementById('privateApp').hidden=false;
   let initial=first;
   window.openSimple(async change=>{if(initial&&!change){let x=initial;initial=null;return x}return api(change)},change=>api(change,'notes'));
 }
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 start().catch(()=>{show('Unable to open your account or storage. ');link('Try again',location.pathname)});
})();