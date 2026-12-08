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

/* ----- items and prices from pasted text. Works line by line, then checks itself against the receipt's own total ----- */
const ENDS=/\b(sub ?-?total|total|balance|amount (?:paid|due|charged))\b/i,
  SKIP=/\b(tax|visa|master ?card|amex|discover|debit|credit|cash|change|tender|ebt|snap|payment|card|auth|points|rewards?|approved|acct|account|phone|cashier|savings total|you saved|total sav\w*|reg(?:ular)? price|was|items?(?: sold)?|order (?:#|number)|unit price|price|qty|quantity)\b/i,
  OFF=/\b(coupon|discount|sav(?:e|ed|ings?)|bonus ?buy|card sav\w*|promo\w*|deal|off)\b/i;
function items(t){ const out=[];let hold='',q=1,lb=false,m;
  const add=(n,p)=>{n=n.replace(/\$?\d+\.\d{2}\b.*$/,'').replace(/^[\d\s#*-]{6,}/,'').replace(/[\s.:*-]+$/,'').replace(/\s+/g,' ').trim().slice(0,60);if(/[A-Za-z]{2}/.test(n)&&p>0)out.push({n,p,q,lb});hold='';q=1;lb=false};
  for(const raw of t.split(/\r?\n/)){ const x=raw.replace(/\t/g,'  ').trim();if(!x)continue;
    if(ENDS.test(x)&&out.length&&!/sav/i.test(x))break;
    const neg=/-\s*\$?\d+\.\d{2}|\d+\.\d{2}\s*-/.test(x)||/\(\s*\$?\d+\.\d{2}\s*\)/.test(x);m=x.match(/^(.*?)[\s(]*-?\s*\$?(\d{1,3}\.\d{2})\s*[-)]?\s*(?:[A-Z*]{1,2})?$/);
    if(m&&(neg||(OFF.test(m[1])&&/[A-Za-z]/.test(m[1])&&!/[a-z]{3,}.*\d+ ?oz/i.test(m[1])))){ if(neg&&out.length){const l=out[out.length-1];l.p=Math.max(0,Math.round((l.p-+m[2])*100)/100)}continue }
    const w=x.match(/^(\d+(?:\.\d+)?)\s*(lbs?|x|@|ea\b|for\b)/i);
    if(w){ if(/lb/i.test(w[2]))lb=true;else q=+w[1]||1; const a=x.match(/\$?\d+\.\d{2}.*?\s\$?(\d{1,3}\.\d{2})\s*[A-Z*]{0,2}$/);
      if(a){if(hold)add(hold,+a[1]);else if(out.length&&/x|@|ea|for|lb/i.test(w[2])&&Math.abs(out[out.length-1].p-a[1])<.005){out[out.length-1].q=q;out[out.length-1].lb=lb;q=1;lb=false}}
      else if(!hold&&out.length&&/@/.test(x)){out[out.length-1].q=q;out[out.length-1].lb=lb;q=1;lb=false}
      continue }
    if(SKIP.test(x)&&!(m&&/[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(m[1])&&!/\b(tax|visa|total|cash|change|debit|credit|payment|price|was|points|saved)\b/i.test(x))){continue}
    if(m&&/[A-Za-z]{2}/.test(m[1]))add(m[1],+m[2]);
    else if(m&&hold)add(hold,+m[2]);
    else if(!m&&/[A-Za-z]{3}/.test(x)&&x.length<90){hold=x;q=1;lb=false} }
  return out }
const subtotal=t=>{const m=t.match(/\bsub ?-?total\b[^\d\n]*\n?\s*\$?(\d{1,4}(?:,\d{3})*\.\d{2})/i);return m?+m[1].replace(/,/g,''):null};
/* items count only when they add up to roughly what the receipt says */
const memo=new Map();
function read(r){ if(r.kind!=='text')return{items:[],sum:0,ok:false};const k=r.id+'|'+r.total;if(memo.has(k))return memo.get(k);
  const it=items(r.text),sum=it.reduce((s,i)=>s+i.p,0),goal=subtotal(r.text)??r.total,ok=!!goal&&it.length>0&&sum<=goal*1.03+.05&&sum>=goal*.6,v={items:it,sum,goal,ok};memo.set(k,v);return v }

/* ----- last three months ----- */
const BRANDS={'Goya':/\bgoya\b/i,'Barilla':/\bbarilla\b/i,"Nature's Promise":/\bnat(?:ure'?s?|r?)? ?prom(?:ise)?\b/i,'Stop & Shop':/\bs ?& ?s\b|\bstop ?& ?shop\b/i,'Chobani':/\bchobani\b/i,'Teddie':/\bteddie\b/i,'Good & Gather':/\bgood ?& ?gather\b/i,'Simply Nature':/\bsimply nature\b/i,"Ben & Jerry's":/\bben ?& ?jerry/i,'Progresso':/\bprogresso\b/i,"Campbell's":/\bcampbell'?s?\b/i,'Kraft':/\bkraft\b/i,'Heinz':/\bheinz\b/i,"Kellogg's":/\bkellogg'?s?\b/i,'Cabot':/\bcabot\b/i,'Hood':/\bhood\b/i,'Tropicana':/\btropicana\b/i,'Bounty':/\bbounty\b/i,'Tide':/\btide\b/i,"Boar's Head":/\bboar'?s? ?head\b/i,'Prego':/\bprego\b/i,"Rao's":/\brao'?s\b/i,'Bumble Bee':/\bbumble ?bee\b/i,"Land O Lakes":/\bland ?o'? ?lakes\b/i};
function brand(n){ const own=[...new Set([...Object.values(S.home.items).map(d=>d.brand),...S.mine.map(m=>m.brand)].filter(b=>b&&b.length>2))].sort((a,b)=>b.length-a.length),x=' '+n.toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ';
  const o=own.find(b=>x.includes(' '+b.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '));if(o)return Object.keys(BRANDS).find(b=>b.toLowerCase()===o.toLowerCase())||o;return Object.keys(BRANDS).find(b=>BRANDS[b].test(n))||'' }
const KINDS=[['Household',/towel|tissue|toilet|napkin|detergent|soap|trash|foil|sponge|shampoo|tooth|cleaner|dog|cat fd|pet|bounty|\btide\b/i],['Snacks & drinks',/chip|cookie|candy|choc|soda|coke|pepsi|seltzer|juice|\bjce\b|water|coffee|\btea\b|cracker|popcorn|ice cr|snack|beer|wine/i],['Frozen',/frozen|\bfrz\b|pizza/i],['Pantry',/bean|\bbns\b|pasta|rice|soup|broth|sauce|\bsce\b|cereal|oat|flour|sugar|oil|peanut b|\bpb\b|\bjam\b|spice|canned|tuna|sardine|bread|\bbrd\b|bagel|tortilla|quinoa|lentil|chickpea/i],['Meat & seafood',/chick|\bchkn\b|beef|\bbf\b|pork|turkey|\btrky\b|ham\b|bacon|sausage|salmon|shrimp|fish|cod\b|steak/i],['Dairy & eggs',/milk|\bmlk\b|egg|yog|\bygt\b|cheese|\bchs\b|butter|\bbttr\b|cream/i],['Produce',/banana|apple|orange|lemon|lime|grape|berr|avocado|avoc|tomato|potato|onion|garlic|carrot|celery|broccoli|\bbroc\b|spinach|lettuce|salad|kale|pepper|cucumber|mushroom|organic prod/i]];
const kindOf=n=>(KINDS.find(([,x])=>x.test(n))||['Other'])[0];
const tally=(a,f,v)=>{const m=new Map();a.forEach(i=>{const k=f(i);m.set(k,(m.get(k)||0)+v(i))});return[...m].sort((x,y)=>y[1]-x[1])};
const back=n=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-n);const t=new Date(),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(t.getDate(),last));return d};
function stats(){ const next=d=>{const x=new Date(d);x.setDate(x.getDate()+1);return iso(x)},cut=[next(back(3)),next(back(2)),next(back(1))],end=iso(new Date()),all=list.filter(r=>r.date>=cut[0]&&r.date<=end),paid=all.filter(r=>r.total!=null);
  const D=x=>new Date(x+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}),prev=x=>{const d=new Date(x+'T12:00:00');d.setDate(d.getDate()-1);return iso(d)};
  const spans=[[cut[0],prev(cut[1])],[cut[1],prev(cut[2])],[cut[2],end]].map(([a,b])=>{const x=paid.filter(r=>r.date>=a&&r.date<=b);return{label:D(a)+' – '+D(b),sum:x.reduce((s,r)=>s+r.total,0),n:x.length}});
  const its=paid.flatMap(r=>{const v=read(r);return v.ok?v.items.map(i=>({...i,b:brand(i.n),k:kindOf(i.n),d:r.date,s:r.store})):[]}),sum=paid.reduce((s,r)=>s+r.total,0),itemized=its.reduce((s,i)=>s+i.p,0);
  const names=new Map();its.forEach(i=>{const k=i.n.toLowerCase();(names.get(k)||names.set(k,[]).get(k)).push(i)});
  const moves=[...names.values()].flatMap(a=>{const by={};a.filter(i=>!i.lb).forEach(i=>(by[i.s]=by[i.s]||[]).push(i));return Object.values(by).map(x=>{x.sort((p,q)=>p.d.localeCompare(q.d));const f=x[0],l=x[x.length-1];return{n:f.n,s:f.s,from:f.p/f.q,to:l.p/l.q,same:f.d===l.d}})}).filter(x=>!x.same&&Math.abs(x.to-x.from)>=.1).sort((a,b)=>Math.abs(b.to-b.from)-Math.abs(a.to-a.from)).slice(0,5);
  return{all,paid,sum,spans,its,itemized,stores:tally(paid,r=>r.store||'Other',r=>r.total),brands:tally(its.filter(i=>i.b),i=>i.b,i=>i.p),kinds:tally(its,i=>i.k,i=>i.p),most:[...names.values()].map(a=>({n:a[0].n,q:a.reduce((s,i)=>s+(i.lb?1:i.q),0),p:a.reduce((s,i)=>s+i.p,0)})).filter(x=>x.q>1).sort((a,b)=>b.q-a.q||b.p-a.p).slice(0,5),moves,unread:paid.filter(r=>!read(r).ok).length} }
const pct=(a,b)=>b?Math.round(a/b*100)+'%':'';
const bars=(rows,of)=>{const top=Math.max(...rows.map(x=>x[1]),.01);return rows.map(([n,v,note])=>`<div class="rbar"><div><span>${esc(n)}</span><b>${of?pct(v,of)+' · ':''}${money(v)}</b></div><i style="width:${v?Math.max(1.5,v/top*100):0}%"></i>${note?`<small>${esc(note)}</small>`:''}</div>`).join('')};
function report(){ const x=stats();if(!x.paid.length)return list.length?'<section class="card"><h2>Last 3 months</h2><p class="sub">Add a total to a receipt to see your spending.</p></section>':'';
  const lead=x.brands[0],star=x.brands.filter(([b])=>Object.values(S.home.items).some(d=>d.star&&d.brand.toLowerCase()===b.toLowerCase())),quiet=x.spans.filter(s=>!s.n).length;
  return `<section class="card" id="rReport"><div class="eyebrow">Last 3 months</div><div class="rbig">${money(x.sum)}</div><p class="small" style="margin:0">${x.paid.length} receipt${x.paid.length===1?'':'s'} · ${money(x.sum/x.paid.length)} a trip on average</p>${bars(x.spans.map(s=>[s.label,s.sum,s.n?'':'No receipts saved']))}${quiet?'<p class="small" style="margin:0">Add older receipts to fill in the gaps.</p>':''}</section>
  ${x.stores.length>1?`<section class="card"><h2>Where you shop</h2>${bars(x.stores.slice(0,6),x.sum)}</section>`:''}
  ${x.its.length?`<section class="card"><h2>${lead?`${pct(lead[1],x.itemized)} went to ${esc(lead[0])}`:'Your brands'}</h2>${x.brands.length?bars(x.brands.slice(0,6).map(([b,v])=>[(star.some(s=>s[0]===b)?'★ ':'')+b,v]),x.itemized):'<p class="sub">No brand names recognized yet. Brands you add in Current stock are looked for here.</p>'}<p class="small" style="margin:0">${money(Math.max(0,x.itemized-x.brands.reduce((s,b)=>s+b[1],0)))} had no brand we recognized, like produce or shortened names.</p></section>
  <section class="card"><h2>What you buy</h2>${bars(x.kinds,x.itemized)}</section>
  ${x.most.length?`<section class="card"><h2>Bought most</h2>${x.most.map(i=>`<div class="rline"><span>${esc(i.n)}</span><b>${i.q}× · ${money(i.p)}</b></div>`).join('')}</section>`:''}
  ${x.moves.length?`<section class="card"><h2>Price changes</h2>${x.moves.map(i=>`<div class="rline"><span>${esc(i.n)}<small>${esc(i.s||'')}</small></span><b>${i.to>i.from?'▲':'▼'} ${money(i.from)} → ${money(i.to)}</b></div>`).join('')}</section>`:''}`:''}
  <p class="small">${x.its.length?`Brands and items come from ${x.paid.length-x.unread} of ${x.paid.length} receipts (${money(x.itemized)}). `:'Brands and items need receipts pasted from email. '}${x.its.length&&x.unread?'The rest are photos, PDFs or text we couldn’t itemize. ':''}Based only on receipts you’ve saved.</p>` }

/* ----- screens ----- */
function view(head){ const ym=iso(new Date()).slice(0,7),mine=list.filter(r=>r.date.startsWith(ym)),priced=mine.filter(r=>r.total!=null),sum=priced.reduce((s,r)=>s+r.total,0);let last='';
  return `<div><h1>Shop</h1></div>${head}
  <section class="card">${mine.length?`<div class="eyebrow">${new Date().toLocaleDateString('en-US',{month:'long'})}</div><div style="font:800 34px/1 var(--f-display)">${money(sum)}</div><p class="small" style="margin:0">From ${priced.length} receipt${priced.length===1?'':'s'}${mine.length>priced.length?`. ${mine.length-priced.length} without a total.`:''}</p>`:'<h2>Keep your receipts here</h2><p class="sub">Snap a paper one, or add one from your email.</p>'}
    <div class="hstack"><label class="btn pri hfile2">Take a photo<input type="file" accept="image/*" capture="environment" data-rfile aria-label="Take a photo of a receipt"></label><label class="btn sec hfile2">Upload a file<input type="file" accept="image/*,application/pdf" data-rfile aria-label="Upload a receipt picture or PDF"></label><button class="btn sec" data-r="paste">Paste from email</button></div></section>
  ${report()}
  ${failed?'<div class="banner">This browser can’t save receipts. Try Chrome, not in a private tab.</div>':''}
  ${list.length?`<section class="card"><h2>Your receipts</h2>${list.map(r=>{const m=new Date(r.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}),h=m!==last?`<div class="grp">${m}</div>`:'';last=m;return h+`<button class="rrow" data-r="open" data-rid="${esc(r.id)}"><span><b>${esc(r.store||'Receipt')}</b><small>${show(r.date)} · ${r.kind==='pdf'?'PDF':r.kind==='text'?'Email':'Photo'}</small></span><b>${r.total!=null?money(r.total):'Add total'}</b></button>`}).join('')}</section>`:''}
  <p class="small" style="text-align:center">Receipts are saved only on this phone. Deleting the app or clearing its data deletes them.</p>`; }
const open=h=>{dlg.innerHTML=h;if(!dlg.open)dlg.showModal();dlg.scrollTop=0};
function form(r,isNew,err){ free();const pic=r.kind==='image'?`<img class="rpic" src="${url(r.file)}" alt="Receipt">`:r.kind==='pdf'?`<a class="btn sec" href="${url(r.file)}" download="${esc(r.name||'receipt.pdf')}">Open PDF</a>`:(()=>{const v=read(r);return v.items.length?`<p style="margin:0">${v.ok?`Found ${v.items.length} items adding up to ${money(v.sum)} of ${money(v.goal)}.`:'The items didn’t add up to the total, so only the total is used.'}</p>`:'<p style="margin:0">No item prices found, so only the total is used.</p>'})()+`<details class="hwas"><summary>Receipt text</summary><pre class="rtext">${esc(r.text)}</pre></details>`;
  draft=r;open(`<h2>${isNew?'Save this receipt':'Receipt'}</h2>${err?`<p role="alert" style="color:var(--bad)">${esc(err)}</p>`:''}<form id="rForm" class="hstack" data-new="${isNew?1:''}"><label>Store<select name="store"><option value="">Choose</option>${[...new Set([...STORES_R,r.store].filter(Boolean))].map(s=>`<option${s===r.store?' selected':''}>${esc(s)}</option>`).join('')}</select></label><label>Date<input type="date" name="date" required max="${iso(new Date())}" value="${esc(r.date)}"></label><label>Total<input name="total" type="number" inputmode="decimal" min="0" max="9999" step="0.01" placeholder="84.12" value="${r.total??''}"></label><button class="btn pri">Save</button>${isNew&&r.kind==='text'?'<button class="btn sec" name="again" value="1">Save and paste another</button>':''}</form><div class="hstack" style="margin-top:10px">${pic}${isNew?'':'<button class="btn sec" data-r="del">Delete receipt</button>'}<button class="btn sec" data-r="close">${isNew?'Cancel':'Close'}</button></div>`) }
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

function paste(){ open('<h2>Paste your receipt</h2><p>Open the email, select all the text, copy it, then paste it here.</p><form id="rPaste" class="hstack"><textarea class="rtext" name="t" required rows="8" aria-label="Receipt text"></textarea><button class="btn pri">Next</button><button type="button" class="btn sec" data-r="close">Cancel</button></form>');dlg.querySelector('textarea').focus() }
/* faces at the top of Me */
const family=()=>`<section class="card"><h2>Your family</h2><div class="famrow">${S.members.map(m=>`<label class="fam" data-mid="${m.id}">${face(m)}<span>${esc(m.name)}</span><small>${m.pic?'Change':'Add photo'}</small><input type="file" accept="image/*" data-face aria-label="${m.pic?'Change':'Add'} photo of ${esc(m.name)}"></label>`).join('')}</div></section>`;
function init(){ document.body.insertAdjacentHTML('beforeend','<dialog class="hdlg" id="rDlg"></dialog>');dlg=$('rDlg');dlg.onclose=()=>{free();draft=null};
  tx('readonly',s=>s.getAll()).then(x=>{list=x;order();ready=true;render()}).catch(()=>{failed=true});
  document.addEventListener('change',async e=>{const t=e.target;if(t.type!=='file')return;
    if(t.dataset.rfile!==undefined){const f=t.files[0];t.value='';if(f)take(f)}
    if(t.dataset.face!==undefined){const f=t.files[0],m=memOf(t);t.value='';if(!f||!m)return;try{m.pic=await small(f,192,.8,true);render();toast('Photo saved on this phone')}catch(x){toast('That picture couldn’t be opened')}} });
  document.addEventListener('click',async e=>{const b=e.target.closest('[data-r]');if(!b)return;const a=b.dataset.r;
    if(a==='close')dlg.close();
    if(a==='noface'){const m=memOf(b);if(m){delete m.pic;render()}}
    if(a==='open'){const r=list.find(x=>x.id===b.dataset.rid);if(r)form({...r},false)}
    if(a==='paste')paste();
    if(a==='del'){if(b.dataset.sure){const id=draft.id;try{await tx('readwrite',s=>s.delete(id));list=list.filter(x=>x.id!==id);dlg.close();render();toast('Receipt deleted')}catch(x){toast('That didn’t delete. Try again.')}}else{b.dataset.sure=1;b.textContent='Tap again to delete for good'}} });
  document.addEventListener('submit',async e=>{const f=e.target;
    if(f.id==='rPaste'){e.preventDefault();const text=f.t.value.trim().slice(0,50000);if(!text)return;const g=guess(text);form(fresh({kind:'text',text,store:g.store,date:g.date||iso(new Date()),total:g.total?+g.total:null}),true)}
    if(f.id==='rForm'){e.preventDefault();const again=e.submitter&&e.submitter.name==='again',v=f.total.value,r={...draft,store:f.store.value,date:f.date.value,total:v===''?null:Math.round(+v*100)/100};
      if(f.dataset.new&&!f.dataset.dup&&r.total!=null&&list.some(x=>x.date===r.date&&x.total===r.total&&x.store===r.store)){form(r,true,'You already saved a receipt like this. Save again only if it’s a different trip.');$('rForm').dataset.dup=1;return}
      try{await tx('readwrite',s=>s.put(r));list=[...list.filter(x=>x.id!==r.id),r];order();failed=false;dlg.close();render();toast('Receipt saved');if(again)paste();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
      catch(x){form(r,!!f.dataset.new,x&&x.name==='QuotaExceededError'?'This phone is out of space for receipts.':'That didn’t save. Try again.')}} }); }
return{init,view,family,_items:items,_stats:stats,facePick,plateFace,_guess:guess,get count(){return list.length}};
})();
