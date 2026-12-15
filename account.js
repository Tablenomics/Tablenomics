/* Tablenomics accounts: sign in with an email link, saved with Supabase.
   What syncs: spending, receipts, stores, savings, goals and plan.
   What never leaves the device: household members, health focus, allergies, health numbers, food standards and foods to avoid.
   Needs config.js filled in. Without it, the app works exactly as before, all on the device. */
(function(){
  const C=window.TN_CONFIG||{};
  const A=window.TNA={state:'off',email:null,tierFromServer:false,syncMsg:'',err:''};
  if(!C.supabaseUrl||!C.supabaseAnonKey) return;
  A.state='out';

  // Only these keys of the app's state are saved to the account.
  const SYNC_KEYS=['ledger','ledgerDel','sources','verified','expHist','vault','vaultLog','goalName','goalTarget','goal','saveTarget','budget','stores','zip','spend','log','waste','tier','since','snap','billing','vparts','eng','miles'];
  const MAPS=['sources','verified','expHist','spend','log','waste'];
  let sb=null, user=null, pushT=null, busy=false;
  const redraw=()=>{ try{ const y=window.scrollY; render(); window.scrollTo(0,y); }catch(e){} };
  const payload=()=>{ const o={}; SYNC_KEYS.forEach(k=>{ if(S[k]!==undefined) o[k]=S[k]; });
    const ad=(S.members||[]).filter(m=>m.age==='adult').length; o.household={adults:ad,kids:(S.members||[]).length-ad}; return o; };
  const stamp=()=>new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});

  const tag=document.createElement('script');
  tag.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  tag.onload=init;
  tag.onerror=()=>{ A.state='out'; A.err='Couldn’t reach the sign-in service. Check your connection and try again.'; redraw(); };
  document.head.appendChild(tag);

  async function init(){
    sb=window.supabase.createClient(C.supabaseUrl,C.supabaseAnonKey,{auth:{persistSession:true,detectSessionInUrl:true,autoRefreshToken:true}});
    sb.auth.onAuthStateChange((ev,session)=>{ setTimeout(()=>setUser(session&&session.user),0); });
    const {data}=await sb.auth.getSession(); await setUser(data.session&&data.session.user);
  }
  async function setUser(u){
    const was=user&&user.id; user=u||null;
    if(!user){ if(A.state==='in') A.state='out'; A.tierFromServer=false; redraw(); return; }
    A.state='in'; A.email=user.email; A.err='';
    if(/access_token|refresh_token|[?&]code=/.test(location.href)){ try{ history.replaceState(null,'',location.pathname+'#me'); }catch(e){} }
    if(was!==user.id) await pull();
    redraw();
  }

  async function pull(){
    if(!sb||!user||busy) return; busy=true; A.syncMsg='Syncing…'; redraw();
    try{
      const {data,error}=await sb.from('households').select('data,tier,snapshot,since,updated_at').eq('user_id',user.id).maybeSingle();
      if(error) throw error;
      if(data){ const D=data.data||{}, unchanged=JSON.stringify(payload())===S._syncHash;
        const dead=new Set([...(S.ledgerDel||[]),...(D.ledgerDel||[])]); S.ledgerDel=[...dead];
        const byId=new Map(); [...(D.ledger||[]),...(S.ledger||[])].forEach(e=>{ if(e&&e.id&&!dead.has(e.id)) byId.set(e.id,e); }); S.ledger=[...byId.values()];
        SYNC_KEYS.forEach(k=>{ if(k==='ledger'||k==='ledgerDel'||D[k]===undefined) return;
          if(MAPS.includes(k)) S[k]=unchanged?{...(S[k]||{}),...D[k]}:{...D[k],...(S[k]||{})};
          else if(unchanged||S[k]==null) S[k]=D[k]; });
        // Set by Tablenomics on the server: these win.
        if(data.tier){ S.tier=data.tier; A.tierFromServer=true; } else A.tierFromServer=false;
        if(data.snapshot) S.snap=data.snapshot;
        if(data.since) S.since=data.since;
      }
      await pullChecks();
      busy=false; await push(true);
      A.syncMsg='Saved to your account at '+stamp()+'.';
    }catch(e){ A.syncMsg='Couldn’t reach your account. Your data is still on this device.'; busy=false; }
    redraw();
  }
  async function pullChecks(){
    const {data,error}=await sb.from('receipts').select('ledger_id,status,found,coach_note,created_at,checked_at');
    if(error||!data) return; const m={}; data.forEach(r=>{ m[r.ledger_id]={status:r.status,found:+r.found||0,note:r.coach_note||'',created_at:r.created_at,checked_at:r.checked_at}; }); S.checks=m;
  }
  async function push(force){
    if(!sb||!user||busy) return; const p=payload(), h=JSON.stringify(p); if(!force&&h===S._syncHash) return;
    const {error}=await sb.from('households').upsert({user_id:user.id,data:p,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error){ A.syncMsg='Not saved to your account yet. We’ll try again.'; return; }
    S._syncHash=h; A.syncMsg='Saved to your account at '+stamp()+'.'; try{ localStorage.setItem('platewell1',JSON.stringify(S)); }catch(e){}
  }
  // Save to the account a couple of seconds after changes settle.
  const baseSave=window.save;
  window.save=function(){ baseSave(); if(user){ clearTimeout(pushT); pushT=setTimeout(()=>push(false),2500); } };

  async function shrink(file){
    try{ const url=URL.createObjectURL(file), img=await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=url; });
      const k=Math.min(1,1600/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url);
      return await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.82)); }catch(e){ return null; }
  }
  A.sendReceipt=async function(b,file){
    if(!sb||!user) return;
    let path=null;
    if(file){ const blob=await shrink(file); if(blob){ path=user.id+'/'+b.id+'.jpg'; const up=await sb.storage.from('receipts').upload(path,blob,{contentType:'image/jpeg',upsert:true}); if(up.error) path=null; } }
    const {error}=await sb.from('receipts').insert({ledger_id:b.id,store:b.store,total:b.amt,purchased_on:b.d,photo_path:path});
    if(!error&&(S.tier==='savings'||S.tier==='coaching')){ S.checks[b.id]={status:'waiting',found:0,created_at:new Date().toISOString()}; redraw(); toast('Sent to us. Checked within 48 hours.'); }
    push(false);
  };
  A.removeBuy=async function(id){
    if(!Array.isArray(S.ledgerDel)) S.ledgerDel=[]; S.ledgerDel.push(id); delete S.checks[id];
    if(!sb||!user) return;
    await sb.storage.from('receipts').remove([user.id+'/'+id+'.jpg']);
    await sb.from('receipts').delete().eq('ledger_id',id);
    push(false);
  };
  A.signIn=async function(email){
    if(!sb){ A.err='Still connecting. Try again in a moment.'; redraw(); return; }
    A.email=email; A.err='';
    const {error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+'/'}});
    if(error){ A.err='We couldn’t send the link. Check the email address and try again.'; redraw(); return; }
    A.state='sent'; redraw();
  };
  A.action=async function(a){
    if(a==='back'){ A.state='out'; redraw(); return; }
    if(a==='out'){ if(sb) await sb.auth.signOut(); A.state='out'; A.tierFromServer=false; redraw(); toast('Signed out. Your data is still on this device.'); return; }
    if(a==='del'){ openSheet(`<h2 id="sheetTitle">Delete my data?</h2>
      <p style="margin:0">This permanently deletes your account, the receipt photos you sent and the spending, stores and savings saved to it. It can’t be undone.</p>
      <p class="small" style="margin:0">What’s on this device stays here. To clear it too, clear this app’s data in your phone’s settings.</p>
      <button class="btn pri" data-acct="delyes" style="background:var(--bad)">Delete my account and data</button><button class="btn sec" id="closeSheet">Keep it</button>`); return; }
    if(a==='delyes'){ if(!sb||!user) return; closeSheet();
      try{ const {data:files}=await sb.storage.from('receipts').list(user.id,{limit:1000});
        if(files&&files.length) await sb.storage.from('receipts').remove(files.map(f=>user.id+'/'+f.name));
        const {error}=await sb.rpc('delete_my_account'); if(error) throw error;
        await sb.auth.signOut(); S._syncHash=null; A.state='out'; A.tierFromServer=false; redraw(); toast('Your account and data were deleted');
      }catch(e){ toast('Something went wrong. Email hello@tablenomics.app and we’ll delete it for you.'); }
      return; }
  };
})();
