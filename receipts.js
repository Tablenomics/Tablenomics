/* Grocery receipts and household photos. Everything here stays on the phone: nothing in this file uses the network.
   Receipts live in the browser's IndexedDB ("tablenomics" → "receipts"): {id, store, date, total, kind:'image'|'pdf'|'text', file, text, name}.
   Household photos are small JPEGs saved on each member (m.pic). Loaded before the main script, like home.js. */
const RECEIPTS=(()=>{
let list=[],dlg,ready=false,failed=false,draft=null,urls=[];
const STORES_R=['Stop & Shop','ALDI','Target',"BJ's",'Market Basket',"Dave's Marketplace",'Walmart','Other'];
const dbp=()=>new Promise((ok,no)=>{const r=indexedDB.open('tablenomics',1);r.onupgradeneeded=()=>r.result.createObjectStore('receipts',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(mode,f)=>{const db=await dbp();try{return await new Promise((ok,no)=>{const t=db.transaction('receipts',mode),q=f(t.objectStore('receipts'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})}finally{db.close()}};
const order=()=>list.sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const show=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const free=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls=[]};
const url=b=>{const u=URL.createObjectURL(b);urls.push(u);return u};

/* best guesses from pasted email text; the person confirms them */
function guess(t){ const out={store:'',date:'',total:''};
  for(const [s,x] of [['Stop & Shop',/stop\s*(?:&|and)\s*shop/i],['ALDI',/\baldi\b/i],['Target',/\btarget\b/i],["BJ's",/\bbj['’]?s\b/i],['Market Basket',/market basket/i],["Dave's Marketplace",/dave['’]?s (?:fresh )?market/i],['Walmart',/walmart/i]])if(x.test(t)){out.store=s;break}
  const today=iso(new Date()),ok=(y,m,d)=>{y=+y;if(y<100)y+=2000;const x=new Date(y,m-1,d),s=iso(x);return x.getMonth()===m-1&&x.getDate()===+d&&y>2015&&s<=today?s:''};
  for(const m of t.matchAll(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4}|\d{2})\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi)){const d=m[1]?ok(m[3],+m[1],+m[2]):ok(m[6],['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[4].toLowerCase())+1,+m[5]);if(d){out.date=d;break}}
  let best=-1;for(const m of t.matchAll(/([^\n]*)\b(total|balance(?: due)?|amount (?:paid|due|charged))\b([^\n\d$]*)\n?\s*\$?\s*(\d{1,4}(?:,\d{3})*\.\d{2})\b/gi)){const line=m[1]+m[2]+m[3];if(/sub|sav|tax|discount|coupon|points|items|reward|gift/i.test(line))continue;const rank=/order|grand|amount/i.test(line)?3:/total/i.test(m[2])?2:1;if(rank>=best){best=rank;out.total=m[4].replace(/,/g,'')}}
  return out }

/* ----- screens ----- */
function view(head){ const ym=iso(new Date()).slice(0,7),mine=list.filter(r=>r.date.startsWith(ym)),priced=mine.filter(r=>r.total!=null),sum=priced.reduce((s,r)=>s+r.total,0);let last='';
  return `<div><h1>Shop</h1></div>${head}
  <section class="card">${mine.length?`<div class="eyebrow">${new Date().toLocaleDateString('en-US',{month:'long'})}</div><div style="font:800 34px/1 var(--f-display)">${money(sum)}</div><p class="small" style="margin:0">From ${priced.length} receipt${priced.length===1?'':'s'}${mine.length>priced.length?`. ${mine.length-priced.length} without a total.`:''}</p>`:'<h2>Keep your receipts here</h2><p class="sub">Snap a paper one, or add one from your email.</p>'}
    <div class="hstack"><label class="btn pri hfile2">Take a photo<input type="file" accept="image/*" capture="environment" data-rfile aria-label="Take a photo of a receipt"></label><label class="btn sec hfile2">Upload a file<input type="file" accept="image/*,application/pdf" data-rfile aria-label="Upload a receipt picture or PDF"></label><button class="btn sec" data-r="paste">Paste from email</button></div></section>
  ${failed?'<div class="banner">This browser can’t save receipts. Try Chrome, not in a private tab.</div>':''}
  ${list.length?`<section class="card">${list.map(r=>{const m=new Date(r.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}),h=m!==last?`<div class="grp">${m}</div>`:'';last=m;return h+`<button class="rrow" data-r="open" data-rid="${esc(r.id)}"><span><b>${esc(r.store||'Receipt')}</b><small>${show(r.date)} · ${r.kind==='pdf'?'PDF':r.kind==='text'?'Email':'Photo'}</small></span><b>${r.total!=null?money(r.total):'Add total'}</b></button>`}).join('')}</section>`:''}
  <p class="small" style="text-align:center">Receipts are saved only on this phone. Deleting the app or clearing its data deletes them.</p>`; }
const open=h=>{dlg.innerHTML=h;if(!dlg.open)dlg.showModal();dlg.scrollTop=0};
function form(r,isNew,err){ free();const pic=r.kind==='image'?`<img class="rpic" src="${url(r.file)}" alt="Receipt">`:r.kind==='pdf'?`<a class="btn sec" href="${url(r.file)}" download="${esc(r.name||'receipt.pdf')}">Open PDF</a>`:`<details class="hwas"${isNew?'':' open'}><summary>Receipt text</summary><pre class="rtext">${esc(r.text)}</pre></details>`;
  draft=r;open(`<h2>${isNew?'Save this receipt':'Receipt'}</h2>${err?`<p role="alert" style="color:var(--bad)">${esc(err)}</p>`:''}<form id="rForm" class="hstack" data-new="${isNew?1:''}"><label>Store<select name="store"><option value="">Choose</option>${[...new Set([...STORES_R,r.store].filter(Boolean))].map(s=>`<option${s===r.store?' selected':''}>${esc(s)}</option>`).join('')}</select></label><label>Date<input type="date" name="date" required max="${iso(new Date())}" value="${esc(r.date)}"></label><label>Total<input name="total" type="number" inputmode="decimal" min="0" max="9999" step="0.01" placeholder="84.12" value="${r.total??''}"></label><button class="btn pri">Save</button></form><div class="hstack" style="margin-top:10px">${pic}${isNew?'':'<button class="btn sec" data-r="del">Delete receipt</button>'}<button class="btn sec" data-r="close">${isNew?'Cancel':'Close'}</button></div>`) }
async function small(file,max,q,square){ const b=await createImageBitmap(file),c=document.createElement('canvas'),g=c.getContext('2d');
  if(square){const s=Math.min(b.width,b.height);c.width=c.height=max;g.drawImage(b,(b.width-s)/2,(b.height-s)/2,s,s,0,0,max,max)}else{const k=Math.min(1,max/Math.max(b.width,b.height));c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);g.drawImage(b,0,0,c.width,c.height)}
  b.close();return square?c.toDataURL('image/jpeg',q):new Promise((ok,no)=>c.toBlob(x=>x?ok(x):no(new Error('blob')),'image/jpeg',q)) }
const fresh=x=>({id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),store:'',date:iso(new Date()),total:null,...x});
async function take(f){ if(f.size>15e6)return toast('That file is too big. The limit is 15 MB.');
  if(f.type==='application/pdf'||/\.pdf$/i.test(f.name))return form(fresh({kind:'pdf',file:new Blob([f],{type:'application/pdf'}),name:f.name.slice(0,80)}),true);
  try{form(fresh({kind:'image',file:await small(f,3000,.8)}),true)}catch(e){toast('That file couldn’t be opened. Use a photo or a PDF.')} }

/* ----- household photos ----- */
const face=(m,c)=>m.pic&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.pic)?`<img class="face ${c||''}" src="${m.pic}" alt="">`:`<span class="face ${c||''}" aria-hidden="true">${esc((m.name||'?').charAt(0).toUpperCase())}</span>`;
const plateFace=m=>m.pic?face(m,'sm'):'';
const facePick=m=>`<label class="facepick">${face(m)}<span>${m.pic?'Change photo':'Add photo'}</span><input type="file" accept="image/*" data-face aria-label="${m.pic?'Change':'Add'} photo of ${esc(m.name)}"></label>${m.pic?`<button class="rm" data-r="noface" style="min-height:44px">Remove photo</button>`:''}`;

function init(){ document.body.insertAdjacentHTML('beforeend','<dialog class="hdlg" id="rDlg"></dialog>');dlg=$('rDlg');dlg.onclose=()=>{free();draft=null};
  tx('readonly',s=>s.getAll()).then(x=>{list=x;order();ready=true;render()}).catch(()=>{failed=true});
  document.addEventListener('change',async e=>{const t=e.target;if(t.type!=='file')return;
    if(t.dataset.rfile!==undefined){const f=t.files[0];t.value='';if(f)take(f)}
    if(t.dataset.face!==undefined){const f=t.files[0],m=memOf(t);t.value='';if(!f||!m)return;try{m.pic=await small(f,192,.8,true);render();toast('Photo saved on this phone')}catch(x){toast('That picture couldn’t be opened')}} });
  document.addEventListener('click',async e=>{const b=e.target.closest('[data-r]');if(!b)return;const a=b.dataset.r;
    if(a==='close')dlg.close();
    if(a==='noface'){const m=memOf(b);if(m){delete m.pic;render()}}
    if(a==='open'){const r=list.find(x=>x.id===b.dataset.rid);if(r)form({...r},false)}
    if(a==='paste'){open('<h2>Paste your receipt</h2><p>Open the email, select all the text, copy it, then paste it here.</p><form id="rPaste" class="hstack"><textarea class="rtext" name="t" required rows="8" aria-label="Receipt text"></textarea><button class="btn pri">Next</button><button type="button" class="btn sec" data-r="close">Cancel</button></form>');dlg.querySelector('textarea').focus()}
    if(a==='del'){if(b.dataset.sure){const id=draft.id;try{await tx('readwrite',s=>s.delete(id));list=list.filter(x=>x.id!==id);dlg.close();render();toast('Receipt deleted')}catch(x){toast('That didn’t delete. Try again.')}}else{b.dataset.sure=1;b.textContent='Tap again to delete for good'}} });
  document.addEventListener('submit',async e=>{const f=e.target;
    if(f.id==='rPaste'){e.preventDefault();const text=f.t.value.trim().slice(0,50000);if(!text)return;const g=guess(text);form(fresh({kind:'text',text,store:g.store,date:g.date||iso(new Date()),total:g.total?+g.total:null}),true)}
    if(f.id==='rForm'){e.preventDefault();const v=f.total.value,r={...draft,store:f.store.value,date:f.date.value,total:v===''?null:Math.round(+v*100)/100};
      try{await tx('readwrite',s=>s.put(r));list=[...list.filter(x=>x.id!==r.id),r];order();failed=false;dlg.close();render();toast('Receipt saved');if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
      catch(x){form(r,!!f.dataset.new,x&&x.name==='QuotaExceededError'?'This phone is out of space for receipts.':'That didn’t save. Try again.')}} }); }
return{init,view,facePick,plateFace,_guess:guess,get count(){return list.length}};
})();
