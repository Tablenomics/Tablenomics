/* Current stock, shelf scanning and the voice shopping list.
   Loaded before the main script in index.html and uses its S, esc, $, toast, render, go, currentRows, matchProduct, short.
   Data: S.home = {items:{id:{name,brand,size,star,label,at:{Fridge,Pantry,Downstairs},home}}, place, micOk, camOk}. The shopping list itself is S.extra.
   S.buys = purchase history for later spending insights: {t:day, id, b:brand, n:name, z:size, q:how many, p:price or null, est:price is our estimate, st:store}. It stays on the phone. */
const HOME=(()=>{
const PLACES=['Fridge','Pantry','Downstairs'],IN={Fridge:'in the fridge',Pantry:'in the pantry',Downstairs:'downstairs'};
const H=()=>S.home, I=()=>S.home.items;
let view='buy',boughtOpen=false,dlg,bar,tip,undoTo=null,tt,busy=false;
const num=n=>Math.max(0,Math.min(99,Math.round(+n)||0));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const newId=()=>'h'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const total=d=>PLACES.reduce((s,p)=>s+(d.at[p]||0),0);
const where=d=>PLACES.filter(p=>d.at[p]).map(p=>`${d.at[p]} ${IN[p]}`).join(' and ');
const one=w=>w.length<4||/(ss|us|is)$/.test(w)?w:/ies$/.test(w)&&w.length>5?w.slice(0,-3)+'y':/(oes|ches|shes|xes|sses)$/.test(w)?w.slice(0,-2):w.replace(/s$/,'');
const key=n=>n.toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}%]+/gu,' ').trim().split(' ').map(one).join(' ');
const clean=d=>{const at={};for(const p of PLACES)if(num(d.at&&d.at[p]))at[p]=num(d.at[p]);return{name:String(d.name||'Item').slice(0,60),brand:short1(d.brand),size:short1(d.size),star:!!d.star&&!!short1(d.brand),label:d.label&&typeof d.label==='object'?d.label:null,at,home:PLACES.includes(d.home)?d.home:''}};
const guess=n=>/\b(ice cream|milk|cream|egg|yogurt|cheese|butter|juice|lettuce|salad|spinach|chicken|beef|pork|fish|salmon|shrimp|turkey|ham|bacon|berr|grape|carrot|celery|broccoli|frozen)/i.test(n)&&!/peanut|almond butter|broth|soup|canned|coconut|evaporated|cracker/i.test(n)?'Fridge':'Pantry';
/* an item is brand + name + size. "Goya, Butter beans 15.5 oz" is its full label */
const full=d=>(d.brand?d.brand+', ':'')+d.name+(d.size?' '+d.size:'');
const short1=v=>String(v||'').trim().slice(0,30);
const skey=v=>key(v||'').replace(/(\d) (?=[a-z])/g,'$1').replace(/ounce/g,'oz').replace(/pound|lbs/g,'lb');
const calls=(d,k)=>key(d.name)===k||(d.brand&&key(d.brand+' '+d.name)===k); // what people say out loud
/* the saved item a scanned product belongs to; a blank brand or size on either side still matches */
function sameAs(r,list,used){ const fits=list.filter(([id,d])=>!used.has(id)&&(key(d.name)===key(r.n)||(!d.brand&&r.b&&key(d.name)===key(r.b+' '+r.n)))&&(!d.brand||!r.b||key(d.brand)===key(r.b))&&(!d.size||!r.z||skey(d.size)===skey(r.z)));
  const score=([,d])=>(d.brand&&r.b?2:0)+(d.size&&r.z?2:0)+(!d.brand===!r.b?1:0)+(!d.size===!r.z?1:0);
  return fits.sort((a,b)=>score(b)-score(a))[0]; }
/* tidy the reader's answer: one row per brand + name + size */
function tidy(x){ const m=new Map();for(const i of Array.isArray(x)?x:[]){const n=String(i&&i.name||'').trim().slice(0,60);if(!n)continue;const b=short1(i.brand),z=short1(i.size),k=key(b)+'|'+key(n)+'|'+skey(z),c=num(i.count)||1;if(m.has(k))m.get(k).c+=c;else m.set(k,{k,n:cap(n),b,z,c})}return[...m.values()] }
const fill=(d,r)=>({...d,name:!d.brand&&r.b&&key(d.name)===key(r.b+' '+r.n)?r.n:d.name,brand:d.brand||r.b,size:d.size||r.z});
const find=n=>{const k=key(n);return Object.keys(I()).find(id=>key(full(I()[id]))===k)};
/* keep the shopping list in step when an item's label changes */
function relabel(from,to){ if(from===to)return;const k=key(from);S.extra.forEach(e=>{if(key(plain(e))===k){e.stock=to;if(e.src==='home')e.name=to}}) }
const sorted=()=>Object.entries(I()).sort((a,b)=>a[1].name.localeCompare(b[1].name));

/* ----- the shopping list (S.extra) ----- */
const plain=e=>{if(e.stock)return e.stock;const m=e.mineId&&S.mine.find(x=>x.id===e.mineId);if(m)return m.name;if(e.src==='bj'){const b=bulkItems().find(x=>x.id===e.bulkId);if(b)return b.name}return e.name};
const wanted=n=>{const k=key(n);return S.extra.find(e=>!S.done[e.id]&&key(plain(e))===k)};
function want(name,q){ const k=key(name),it=I()[find(name)],old=S.extra.filter(e=>S.done[e.id]&&key(plain(e))===k);
  old.forEach(e=>delete S.done[e.id]);S.extra=S.extra.filter(e=>!old.includes(e));
  const m=S.mine.find(x=>key(x.name)===k||(it&&key(x.name)===key(it.name)&&(!x.brand||!it.brand||key(x.brand)===key(it.brand))));if(m&&m.type==='staple')m.status='low';
  S.extra.push({id:'x'+newId(),name:m&&!(it&&it.brand)?mineLabel(m):name,stock:name,qty:q||1,pid:null,mineId:m?m.id:null,src:m?'mine':'home'}); }
function unwant(name){ const e=wanted(name);if(e){S.extra=S.extra.filter(x=>x!==e);const m=e.mineId&&S.mine.find(x=>x.id===e.mineId);if(m&&m.type==='staple')m.status='have'} }
/* one preferred brand for each kind of product */
function star(id){ const d=I()[id],on=!d.star;Object.values(I()).forEach(x=>{if(key(x.name)===key(d.name))x.star=false});d.star=on }
const starBtn=(id,d)=>d.brand?`<button class="hstar" data-h="star" data-hid="${esc(id)}" aria-pressed="${!!d.star}" aria-label="Preferred brand: ${esc(d.brand)} ${esc(d.name)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="${d.star?'currentColor':'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z"/></svg></button>`:'<span class="hstar"></span>';
/* purchase history; unchecking by mistake takes the entry back out */
function logBuy(id,on,x){ if(on){const t=new Date(),day=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;S.buys.push({t:day,id,...x});if(S.buys.length>5000)S.buys.splice(0,S.buys.length-5000)}
  else{const i=S.buys.map(b=>b.id).lastIndexOf(id);if(i>=0)S.buys.splice(i,1)} }
const logPlan=(row,on)=>{if(row)logBuy(row.p.id,on,{b:'',n:row.p.name,z:'',q:row.qty,p:Math.round(row.cost*100)/100,est:true,st:row.store})};
/* checking something off puts it into Current stock; unchecking takes it back out */
function checked(e,on){ if(!e)return;
  if(on){ if(e.got)return;const n=plain(e);let id=find(n);if(!id){id=newId();I()[id]=clean({name:n})}
    const d=I()[id],p=d.home||guess(n),q=num(e.qty)||1;d.at[p]=num((d.at[p]||0)+q);d.home=p;e.got={id,p,q,t:Date.now()};logBuy(e.id,true,{b:d.brand,n:d.name,z:d.size,q,p:e.src==='bj'?e.cost:null,est:e.src==='bj',st:e.src==='bj'?'bj':S.store}); }
  else if(e.got){ logBuy(e.id,false);const d=I()[e.got.id];if(d){d.at[e.got.p]=num((d.at[e.got.p]||0)-e.got.q);if(!d.at[e.got.p])delete d.at[e.got.p]}delete e.got; } }
function bought(name,q){ let e=wanted(name);if(!e){e={id:'x'+newId(),name,stock:name,qty:q||1,pid:null,mineId:null,src:'home'};S.extra.push(e)}else e.qty=Math.max(q||1,e.qty||1);
  S.done[e.id]=1;checked(e,true);const m=e.mineId&&S.mine.find(x=>x.id===e.mineId);if(m&&m.type==='staple')m.status='have'; }

/* ----- starred brands in this week's sales ----- */
const MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function adDays(t){ const m=String(t||'').match(/([A-Za-z]{3})[a-z]*\s+(\d+)\s*[–-]\s*(?:([A-Za-z]{3})[a-z]*\s+)?(\d+)/);if(!m)return null;
  const up=new Date(TN.updated+'T12:00:00'),mk=(mo,d)=>{const x=new Date(up.getFullYear(),MON.indexOf(mo.toLowerCase()),+d);if(x-up>15e9)x.setFullYear(x.getFullYear()-1);if(up-x>15e9)x.setFullYear(x.getFullYear()+1);return x};
  const a=mk(m[1],m[2]),b=mk(m[3]||m[1],m[4]);b.setHours(23,59,59);return[a,b] }
function sales(d){ if(!d.star||!d.brand||outOfArea())return[];const out=[],b=` ${key(d.brand)} `,n=key(d.name).split(' '),last=n[n.length-1],now=new Date();
  for(const k of myStores()){const D=(TN.DEALS||{})[k],days=D&&adDays(D.dates);if(!days||now>days[1])continue;
    for(const it of D.items){const t=` ${key(it[0])} `;if(t.includes(b)&&t.replace(b,' ').includes(` ${last} `))out.push({store:STORES[k].name,deal:it[1],what:it[0],from:now<days[0]?days[0].toLocaleDateString('en-US',{weekday:'long'}):''})}}
  return out.slice(0,3) }
const saleLine=d=>sales(d).map(x=>`<div class="hsale">On sale at ${esc(x.store)}${x.from?' from '+x.from:''}: ${esc(x.deal)}<small>${esc(x.what)}</small></div>`).join('');
function saleCard(){ const L=sorted().map(([,d])=>[d,sales(d)]).filter(x=>x[1].length);if(!L.length)return'';
  return `<section class="card"><div class="eyebrow">Your starred brands on sale</div>${L.slice(0,5).map(([d,x])=>`<div><b>${esc(full(d))}</b>${saleLine(d)}<div class="small">${total(d)?'You have '+esc(where(d)):'You’re out'}${wanted(full(d))?' · on your list':''}</div></div>`).join('')}<p class="small" style="margin:0">Check that the sale covers your kind and size.</p></section>` }
const prefNote=p=>{const w=words(p.name),d=Object.values(I()).find(x=>{const n=words(x.name);return x.star&&n.length&&n.every(y=>w.includes(y)||(BSYN[y]||[]).some(z=>w.includes(sing(z))))});return d&&!(' '+key(p.name)+' ').includes(' '+key(d.brand)+' ')?`<div class="q">★ You prefer ${esc(d.brand)}</div>`:''};

/* ----- label check: compares a product's label with this household's own settings, on the phone ----- */
const LRX={milk:/\b(milk|cheese|whey|casein\w*|yogurt|butter|buttermilk|cream|lactose|ghee)\b/i,egg:/\b(eggs?|albumin)\b/i,fish:/\b(fish|salmon|tuna|cod|sardines?|anchov(?:y|ies)|pollock|tilapia|haddock|halibut|mackerel|herring|trout|bass|flounder)\b/i,shellfish:/\b(shellfish|shrimps?|prawns?|crabs?|lobsters?|crayfish|krill|clams?|oysters?|scallops?|mussels?)\b/i,treenut:/\b(tree nuts?|almonds?|walnuts?|pecans?|cashews?|pistachios?|hazelnuts?|macadamias?|brazil nuts?|pine nuts?)\b/i,peanut:/\bpeanuts?\b/i,wheat:/\b(wheat|semolina|durum|spelt|farro|graham|enriched flour|bleached flour|unbleached flour)\b/i,soy:/\b(soy\w*|tofu|edamame)\b/i,sesame:/\b(sesame|tahini)\b/i};
const notMilk=t=>t.replace(/\b(?:(?:coconut|almond|oat|rice|soy|cashew) ?milk|(?:peanut|almond|cashew|cocoa|shea|nut|apple) butter|butter ?beans?|coconut cream|cream of tartar)\b/gi,x=>x.replace(/milk|butter|cream/gi,''));
const NONFOOD=/towel|toilet|tissue|napkin|trash|bag|soap|detergent|pods?$|sponge|foil|shampoo|conditioner|toothpaste|cleaner|bleach|batter(?:y|ies)|dog|cat |pet |diaper|wrap/i;
const who=m=>m.name==='Me'?'you':m.name;
function verdict(d){ const L=d.label;if(!L)return null;const bad=[],mind=[],txt=L.ingr+', '+L.contains,al=t=>Object.keys(LRX).filter(a=>LRX[a].test(a==='milk'?notMilk(t):t));
  const has=al(txt),may=al(L.may);
  S.members.forEach(m=>{(m.allergies||[]).forEach(a=>{if(has.includes(a))bad.push(`Contains ${ALLERGENS[a].toLowerCase()}: allergy for ${who(m)}`);else if(may.includes(a))bad.push(`May contain ${ALLERGENS[a].toLowerCase()}: allergy for ${who(m)}`)});
    (m.allergyOther||[]).forEach(w=>{if(pat(w).test(txt+' '+L.may+' '+d.name))bad.push(`May contain ${w}: allergy for ${who(m)}`)});
    if((m.conds||[]).includes('celiac')&&(has.includes('wheat')||/\b(barley|rye|malt)\b/i.test(txt)||may.includes('wheat')))bad.push(`Gluten: celiac for ${who(m)}`);
    if((m.conds||[]).includes('gout')&&/\b(sardine|anchov|herring|mackerel|shrimp|scallop|mussel|liver|beef)/i.test(d.name+' '+txt))mind.push(`High in purines: gout for ${who(m)}`);
    const lim=limits(m);for(const k in lim)if(L[k]!=null){const t=`${NLAB[k][0]} ${L[k]} ${NLAB[k][1]} a serving`;if(L[k]>lim[k])bad.push(`${t}: over ${m.name==='Me'?'your':m.name+'’s'} ${lim[k]} ${NLAB[k][1]} meal limit`);else if(L[k]>lim[k]/2)mind.push(`${t}: more than half of ${m.name==='Me'?'your':m.name+'’s'} ${lim[k]} ${NLAB[k][1]} meal limit`)}});
  S.avoid.forEach(w=>{if(pat(w).test(d.name+' '+L.ingr))bad.push(`You avoid ${w}`)});
  const j=judge({processedMeat:/sodium nitrite|sodium nitrate|celery powder/i.test(L.ingr),grain:/pasta|spaghetti|noodle|bread|bagel|muffin|tortilla|cracker|cereal|bun|roll/i.test(d.name),label:{ingr:L.ingr,na:L.na||0,sug:L.sug||0,trans:L.trans||0,fiber:L.fiber||0}},S.rules);
  if(j.v==='fail')bad.push(...j.why);if(j.v==='flag')mind.push(...j.why);
  const miss=[!L.ingr?'ingredients':!L.whole&&'all of the ingredients',L.na==null&&'sodium',L.sug==null&&'added sugar',...new Set(S.members.flatMap(m=>Object.keys(limits(m)).filter(k=>k!=='na'&&L[k]==null).map(k=>NLAB[k][0].toLowerCase())))].filter(Boolean);
  return{bad:[...new Set(bad)],mind:[...new Set(mind)],miss} }
const labelShot=(id,t,c)=>`<div data-lab="${esc(id)}">${shot(t,c)}</div>`;
function labelLine(id,d){ const v=verdict(d);if(v)return `<button class="hchk${v.bad.length?' bad':''}" data-h="label" data-hid="${esc(id)}">${v.bad.length?'⚠ '+esc(v.bad[0])+(v.bad.length>1?` +${v.bad.length-1} more`:''):v.mind.length?esc(v.mind[0]):v.miss.length?'Label partly read':'Nothing flagged on the label'}</button>`;
  return d.star&&!NONFOOD.test(d.name)?`<button class="hchk" data-h="label" data-hid="${esc(id)}">Check ingredients</button>`:'' }
const more=(id,d)=>{const h=saleLine(d)+labelLine(id,d);return h?`<div class="hmore">${h}</div>`:''};
function showLabel(id){ const d=I()[id];if(!d)return;closer();const v=verdict(d),L=d.label,li=(a,c)=>a.length?`<ul class="hlist ${c}">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
  if(!v)return open(`<h2>${esc(full(d))}</h2><p>Take a photo of the back of the package, with the ingredients and Nutrition Facts in view. We’ll check it against your household’s health settings, allergies and food standards.</p><div class="hstack">${labelShot(id,'Photo of the label')}<button class="btn sec" data-x="close">Not now</button></div>`);
  open(`<h2>${esc(full(d))}</h2>${v.bad.length?'<b>Doesn’t fit your settings</b>'+li(v.bad,'bad'):''}${v.mind.length?'<b>Worth knowing</b>'+li(v.mind,''):''}${!v.bad.length&&!v.mind.length?'<b>Nothing flagged</b>':''}${v.miss.length?`<p><b>Couldn’t read:</b> ${esc(v.miss.join(', '))}. Those weren’t checked.</p>`:''}${L.ingr?`<details class="hwas"><summary>Ingredients</summary>${esc(L.ingr)}${L.contains?`<br><b>Contains:</b> ${esc(L.contains)}`:''}${L.may?`<br><b>May contain:</b> ${esc(L.may)}`:''}</details>`:''}<p class="small" style="margin-top:14px">Label read ${esc(L.t||'')}${L.serving?` · serving: ${esc(L.serving)}`:''}. Photos can be misread and recipes change. For an allergy, always read the package yourself. Not medical advice.</p><div class="hstack"><button class="btn pri" data-x="close">Done</button>${labelShot(id,'Read the label again','sec')}</div>`) }

/* ----- one-step undo ----- */
const snap=()=>JSON.stringify({extra:S.extra,done:S.done,mine:S.mine,items:I(),buys:S.buys});
function back(s){const o=JSON.parse(s);S.extra=o.extra;S.done=o.done;S.mine=o.mine;S.home.items=o.items;S.buys=o.buys}
function say(msg,before){ $('toast').hidden=true;tip.firstChild.textContent=msg;undoTo=before||null;tip.lastChild.hidden=!before;tip.hidden=false;clearTimeout(tt);tt=setTimeout(()=>tip.hidden=true,before?7000:4500); }

/* ----- screens ----- */
const CAM='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const shot=(t,c)=>`<label class="btn ${c||'pri'} hfile">${CAM}${t}<input type="file" accept="image/*" capture="environment" aria-label="${t}"></label>`;
const head=()=>`<div class="seg h2seg" role="group" aria-label="Choose a list"><button data-h="buy" aria-pressed="${view==='buy'}">To buy</button><button data-h="stock" aria-pressed="${view==='stock'}">Current stock</button><button data-h="receipts" aria-pressed="${view==='receipts'}">Receipts</button></div>`;
function vStock(){ const all=sorted();let h='';
  for(const p of PLACES){const g=all.filter(([,d])=>d.at[p]);if(g.length)h+=`<div class="grp">${p}</div>`+g.map(([id,d])=>`<div class="khrow">${starBtn(id,d)}<button class="hname" data-h="edit" data-hid="${esc(id)}" aria-label="Edit ${esc(full(d))}">${esc(full(d))}</button><div class="stepper"><button data-h="less" data-hp="${p}" data-hid="${esc(id)}" aria-label="One less ${esc(full(d))}">−</button><output>${d.at[p]}</output><button data-h="more" data-hp="${p}" data-hid="${esc(id)}" aria-label="One more ${esc(full(d))}">+</button></div>${more(id,d)}</div>`).join('')}
  const none=all.filter(([,d])=>!total(d));
  if(none.length)h+='<div class="grp">Out</div>'+none.map(([id,d])=>`<div class="khrow">${starBtn(id,d)}<button class="hname" data-h="edit" data-hid="${esc(id)}" aria-label="Edit ${esc(full(d))}">${esc(full(d))}</button>${wanted(full(d))?'<span class="hon">On your list</span>':`<button class="khadd" data-h="need" data-hid="${esc(id)}">Add to list</button>`}${more(id,d)}</div>`).join('');
  return `<div><h1>Shop</h1></div>${head()}${shot('Scan shelves')}<section class="card">${all.length?h:'<h2>What’s at home?</h2><p class="sub">Take a photo of each shelf. We’ll make the list.</p>'}</section>`; }
const tile=()=>`<button class="tile" data-h="open"><div class="ic">${CAM}</div><div><b>${Object.keys(I()).length?'Current stock':'See what you have at home'}</b><span>${Object.keys(I()).length?'Check before you buy':'Scan a shelf to start'}</span></div><span class="chev">${ICON.chev}</span></button>`;
const stockNote=id=>{const e=S.extra.find(x=>x.id===id);if(!e||S.done[id])return'';const f=find(plain(e)),d=f&&I()[f];if(!d)return'';const v=verdict(d);return(total(d)?`<div class="q">You have ${esc(where(d))}</div>`:'')+saleLine(d)+(v&&v.bad.length?`<div class="hwarn">⚠ ${esc(v.bad[0])}</div>`:'')};
const boughtBox=(h,n)=>n?`<details class="hwas"${boughtOpen?' open':''}><summary>Bought (${n})</summary>${h}</details>`:'';

/* ----- questions ----- */
function open(html){dlg.innerHTML=html;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function ask(title,text,opts){return new Promise(r=>{let v=null;dlg.onclick=e=>{const b=e.target.closest('[data-i]');if(b){v=opts[b.dataset.i][1];dlg.close()}};dlg.onclose=()=>r(v);
  open(`<h2>${esc(title)}</h2>${text?`<p>${esc(text)}</p>`:''}<div class="hstack">${opts.map((o,i)=>`<button class="btn ${i?'sec':'pri'}" data-i="${i}">${esc(o[0])}</button>`).join('')}</div>`)})}
function edit(id){ const d=I()[id];if(!d)return;dlg.onclose=null;
  dlg.onclick=e=>{const b=e.target.closest('[data-e]');if(!b)return;const s=snap();
    if(b.dataset.e==='del'){delete I()[id];dlg.close();render();return say(`${full(d)} deleted`,s)}
    const at={};dlg.querySelectorAll('[data-ep]').forEach(i=>at[i.dataset.ep]=i.value);const n=clean({...d,name:$('hN').value.trim()||d.name,brand:$('hB').value,size:$('hZ').value,at});n.home=PLACES.find(p=>n.at[p])||n.home;if(key(n.name)!==key(d.name)||(d.brand&&key(n.brand)!==key(d.brand)))n.label=null;relabel(full(d),full(n));I()[id]=n;dlg.close();render();say('Saved',s)};
  open(`<h2>${esc(full(d))}</h2><div class="hstack"><label>Name<input id="hN" maxlength="60" value="${esc(d.name)}"></label><label>Brand<input id="hB" maxlength="30" value="${esc(d.brand)}"></label><label>Size<input id="hZ" maxlength="30" placeholder="15.5 oz" value="${esc(d.size)}"></label>${PLACES.map(p=>`<label>How many ${IN[p]}<input type="number" inputmode="numeric" min="0" max="99" data-ep="${p}" value="${d.at[p]||0}"></label>`).join('')}<button class="btn pri" data-e="save">Save</button><button class="btn sec" data-e="del">Delete item</button></div>`); }

/* ----- turn a sentence into actions ----- */
const NUMS={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12};
const KEEP=['mac and cheese','half and half','macaroni and cheese','pork and beans','rice and beans','salt and vinegar chips','cookies and cream','oil and vinegar','sweet and sour sauce'];
/* Phone speech arrives without commas, so "milk eggs bread" is split only when every part is a known item. Longer names win. */
const KNOWN=new Set(('milk,eggs,bread,sliced bread,butter,cheese,yogurt,greek yogurt,cream cheese,sour cream,heavy cream,orange juice,apple juice,juice,coffee,coffee milk,coffee creamer,tea,iced tea,water,bottled water,seltzer,soda,chocolate milk,almond milk,oat milk,coconut milk,rice milk,soy milk,rice,brown rice,white rice,pasta,spaghetti,pasta sauce,tomato sauce,tomatoes,potatoes,sweet potatoes,onions,garlic,carrots,celery,broccoli,spinach,lettuce,cucumbers,peppers,mushrooms,corn,peas,green beans,black beans,kidney beans,beans,chickpeas,lentils,apples,bananas,oranges,lemons,limes,grapes,strawberries,blueberries,raspberries,avocados,chicken,chicken breast,chicken broth,ground beef,ground turkey,turkey,ham,bacon,sausage,salmon,shrimp,tuna,sardines,cereal,oatmeal,granola,granola bars,flour,sugar,brown sugar,salt,pepper,olive oil,vegetable oil,vinegar,ketchup,mustard,mayonnaise,mayo,salsa,hummus,honey,peanut butter,almond butter,jelly,jam,maple syrup,crackers,chips,tortilla chips,potato chips,popcorn,cookies,ice cream,frozen pizza,tortillas,bagels,english muffins,salad dressing,soy sauce,hot sauce,paper towels,toilet paper,tissues,napkins,trash bags,dish soap,hand soap,laundry detergent,dishwasher pods,sponges,aluminum foil,shampoo,conditioner,toothpaste,dog food,cat food,dog treats').split(','));
function pieces(n){ const w=n.toLowerCase().split(' ');if(w.length<2||w.length>14)return[n];const own=new Set(Object.values(I()).flatMap(d=>[d.name.toLowerCase(),(d.brand+' '+d.name).trim().toLowerCase()])),is=t=>KNOWN.has(t)||own.has(t);
  if(is(w.join(' ')))return[n];const best=[[]];
  for(let i=1;i<=w.length;i++)for(let j=Math.max(0,i-4);j<i;j++){const t=w.slice(j,i).join(' ');if(best[j]&&is(t)&&(!best[i]||best[j].length+1<best[i].length))best[i]=[...best[j],t]}
  return best[w.length]||[n]; }
function parse(raw){ let t=' '+raw.toLowerCase().replace(/[’‘]/g,"'").replace(/&/g,' and ').replace(/\s+/g,' ')+' ';
  [...KEEP,...Object.values(I()).map(d=>d.name.toLowerCase().replace(/&/g,'and')).filter(n=>/ and /.test(n))].forEach(k=>t=t.split(k).join(k.replace(/ and /g,'_and_')));
  const we="(?:(?:we|i)(?:'re|'m|'ve| are| am| have| just)? )?",ad='(?:all |just |completely |totally |now |almost |nearly |running |getting |run |ran )*';
  const out=[];let act='add';
  for(const part of t.split(/[.;!?](?=\s)|\n/)){
    if(/\b(don't|do not|not|never ?mind|cancel|aren't|isn't)\b/.test(part)){out.push({act:'no'});continue}
    let s=' '+part+' ';
    s=s.replace(/ ([^,]+?)(?:'s| is| are) (?:all |almost |running |completely )*(low|out|gone|empty|finished)(?= |,)/g,(m,n,w)=>/^(we|i|that|it|and we|what)$/.test(n.trim())?m:` |${w==='low'?'low':'out'}| ${n}, `)
     .replace(new RegExp(' '+we+ad+'low on ','g'),' |low| ').replace(new RegExp(' '+we+'(?:just )?(?:almost|nearly|running) out of ','g'),' |low| ').replace(new RegExp(' '+we+ad+'out of ','g'),' |out| ')
     .replace(/ (?:(?:we|i)(?:'ve)? )?(?:just |already )*(?:used up|finished|ate) (?:the last (?:of )?)?/g,' |out| ')
     .replace(/ (?:(?:we|i)(?:'ve)? )?(?:just |already )*(?:bought|got|picked up|ordered) /g,' |got| ')
     .replace(/ (?:take|cross|check|remove|delete) ([^,]+?) (?:off|from)(?: (?:of )?(?:the|my|our)(?: shopping| grocery)? list)? (?= *$)/g,' |off| $1 ').replace(/ (?:cross off|check off|take off|remove|delete) /g,' |off| ')
     .replace(/ (?:please |can you |could you )*(?:(?:we|i)(?:'ll)? )?(?:also )?(?:need to (?:buy|get)|need|add|buy|get|put|want) /g,' |add| ');
    for(const seg of s.split(/(\|\w+\|)/)){ const m=seg.match(/^\|(\w+)\|$/);if(m){act=m[1];continue}
      for(let n of seg.split(/,|\band\b|\bplus\b/)){ n=n.replace(/\b(?:to|on|off|from) (?:the |my |our )?(?:shopping |grocery )?list\b/g,' ').replace(/\b(please|thanks|thank you|alexa|too|as well|again|also)\b/g,' ').replace(/\s+/g,' ').trim();
        let q=1,w=n.split(' ');while(w.length>1&&/^(some|more|the|our|my|any|another|um|uh|of)$/.test(w[0]))w.shift();
        if(w.length>1&&(NUMS[w[0]]||/^\d{1,2}$/.test(w[0]))){q=NUMS[w[0]]||+w[0];w.shift()}
        if(w.length>1&&/^(more|dozen)$/.test(w[0]))w.shift();
        if(w.length>2&&w[1]==='of'&&/^(box|bag|can|jar|bottle|pack|package|carton|gallon|loaf|roll|bunch|container|tub|case|loave)(e?s)?$/.test(w[0]))w.splice(0,2);
        n=w.join(' ').replace(/_/g,' ').replace(/[.!?]+$/,'').trim();
        if(n&&/\p{L}/u.test(n)&&!/^(we|i|it|the|of|some|more|off|off the|to|just)$/.test(n))pieces(n).forEach((x,i)=>out.push({act,name:cap(x).slice(0,60),q:i?1:num(q)||1})); } } }
  return out; }
async function hear(text){ if(!text.trim())return;if(busy||dlg.open)return;busy=true;const before=snap();
  try{ const added=[],got=[],notes=[],L=parse(text);
    for(const r of L){ if(r.act==='no'){notes.push('Nothing changed');continue}
      let name=r.name,id=find(name),on=wanted(name),picked=false;
      let grp=null;if(!id&&!on){ let same=Object.values(I()).filter(d=>calls(d,key(name)));if(/got|off/.test(r.act)&&same.some(d=>wanted(full(d))))same=same.filter(d=>wanted(full(d)));
        const fav=same.find(d=>d.star);
        if(same.length===1)name=full(same[0]);
        else if(fav){name=full(fav);grp=same}
        else if(same.length){const c=await ask(`Which ${name.toLowerCase()}?`,'',[...same.slice(0,6).map(d=>[full(d)+(total(d)?` (${where(d)})`:''),full(d)]),[`Any ${name.toLowerCase()}`,'']]);if(c===null)continue;picked=true;if(c)name=c}
        id=find(name);on=wanted(name) }
      if(!id&&!on&&!picked){ const k=key(name).split(' '),last=k[k.length-1],near=[...new Set([...Object.values(I()).map(full),...S.extra.filter(e=>!S.done[e.id]).map(plain)])].filter(n=>{const f=find(n),x=key(f?I()[f].name:n).split(' ');return x[x.length-1]===last&&(k.every(w=>x.includes(w))||x.every(w=>k.includes(w)))&&(!/got|off/.test(r.act)||wanted(n))}).slice(0,4);
        if(near.length){const c=await ask(`Which ${name.toLowerCase()}?`,'',[...near.map(n=>{const f=find(n);return[n+(f&&total(I()[f])?` (${where(I()[f])})`:''),n]}),[`Just “${name}”`,'']]);if(c===null)continue;if(c)name=c} }
      id=find(name);on=wanted(name);const d=id&&I()[id],many=grp||(d?[d]:[]),n=many.reduce((t,x)=>t+total(x),0),down=many.some(x=>x.at.Downstairs),label=d?full(d):name;
      if(r.act==='off'){if(on){bought(label,0);got.push(label)}else notes.push(`${label} isn’t on the list`);continue}
      if(r.act==='got'){bought(label,r.q);got.push(label);continue}
      if(on){if(r.q>on.qty)on.qty=r.q;notes.push(`${label} is already on the list`);continue}
      if(!picked&&(r.act==='add'?n>0:(n>1||down))){const a=await ask(grp?`You have ${n} ${r.name.toLowerCase()}`:`You have ${where(d)}`,(grp?many.filter(total).map(x=>`${full(x)}: ${where(x)}`).join('. ')+'. ':'')+`Add ${label} anyway?`,[['Don’t add it','no'],...(r.act==='out'?[]:[['Add it anyway','yes']]),['They’re gone. Add it.','gone']]);
        if(a==='gone')many.forEach(x=>x.at={});else if(a!=='yes')continue}
      else if(r.act==='out')many.forEach(x=>x.at={});
      const p=matchProduct(d?d.name:label,currentRows().filter(x=>!S.done[x.p.id]).map(x=>x.p));
      if(p&&await ask('Already on your list for dinners',short(p.name),[['That covers it','no'],[`Add ${label} too`,'yes']])!=='yes')continue;
      want(label,r.q);added.push(label);const v=d&&verdict(d);if(v&&v.bad.length)notes.push('Heads up: '+v.bad[0]); }
    const msg=[added.length&&'Added '+added.join(', '),got.length&&'Bought '+got.join(', '),...new Set(notes)].filter(Boolean).join('. '),changed=snap()!==before;
    if(changed){if(added.length)view='buy';render();const l=added.length&&$('yourList');if(l)l.scrollIntoView({block:'start'})}
    if(msg||!L.length||changed)say(msg||(changed?'Saved':'Didn’t catch an item. Try “We’re out of milk.”'),changed?before:null);
  }finally{busy=false} }

/* ----- voice: the phone's own speech service ----- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null;
const hint=t=>{$('hHint').textContent=t;$('hHint').hidden=!t};
const typeIt=m=>{hint(m);$('hTxt').focus()};
async function mic(){ if(rec){rec.stop();return}
  if(!SR)return typeIt('Tap the mic on your keyboard, speak, then press Done.');
  if(!H().micOk){const a=await ask('Use your voice?','Your phone’s speech service turns your words into text. On Android that’s usually Google. Tablenomics never gets the recording.',[['Turn on the mic','yes'],['Type instead','no']]);if(a!=='yes')return $('hTxt').focus();H().micOk=true;save()}
  let heard='',err='';const r=rec=new SR();r.lang='en-US';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  try{if(SR.available&&await SR.available({langs:['en-US'],processLocally:true})==='available')r.processLocally=true}catch(e){/* not offered on this phone */}
  if(rec!==r)return;
  r.onresult=e=>{heard=[...e.results].map(x=>x[0].transcript).pop()||heard;hint(heard)};
  r.onerror=e=>{err=e.error};
  r.onend=()=>{rec=null;live(false);hint('');if(heard.trim())return hear(heard);
    if(/not-allowed/.test(err))typeIt('The mic is blocked. Allow the microphone for Tablenomics in your phone’s settings, or type here.');else if(/service|language|audio-capture/.test(err))typeIt('Voice isn’t available on this phone. Use your keyboard’s mic, or type.');else if(err==='network')typeIt('Voice needs a signal. You can still type.');else if(err!=='aborted')hint('Didn’t hear anything. Tap the mic and try again.')};
  live(true);hint('Listening…');try{r.start()}catch(e){rec=null;live(false);hint('The mic didn’t start. Try again.')} }
const live=on=>{$('hMic').classList.toggle('live',on);$('hMic').setAttribute('aria-label',on?'Stop':'Speak')};

/* ----- one tap: camera opens, the photo is read, items are added ----- */
let ctl=null,cont=false,labFor=null,sess={place:'',seen:{}};
const closer=()=>{dlg.onclose=null;dlg.onclick=e=>{if(e.target.closest('[data-x=close]'))dlg.close()}};
function problem(t){closer();open(`<h2>${esc(t)}</h2><div class="hstack" data-next>${shot('Try again')}<button class="btn sec" data-x="close">Close</button></div>`)}
async function shrink(f){ const b=await createImageBitmap(f),k=Math.min(1,2576/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);b.close();return c.toDataURL('image/jpeg',.82).split(',')[1]; }
async function post(body,signal){ return fetch('/api/scan',{method:'POST',signal,headers:{'content-type':'application/json'},body:JSON.stringify(body)}) }
const whyNot=c=>c===429?'Too many scans right now. Try again in a minute.':c===503||c===404?'Scanning isn’t turned on yet.':'That didn’t work.';
async function readLabel(file,id){ const my=ctl=new AbortController();closer();dlg.onclose=()=>{my.abort();if(ctl===my)ctl=null};
  open('<h2>Reading the label…</h2><p>This can take up to a minute.</p><button class="btn sec" data-x="close">Cancel</button>');
  try{ let image;try{image=await shrink(file)}catch(e){if(ctl===my){ctl=null;problem('That photo couldn’t be read.')}return}
    const r=await post({image,mode:'label'},my.signal);if(ctl!==my)return;if(!r.ok){ctl=null;return problem(whyNot(r.status))}
    const L=(await r.json()).label;if(ctl!==my)return;ctl=null;if(!L||(!L.ingr&&L.na==null&&L.sug==null))return problem('Couldn’t read a label there. Try closer, with more light.');
    if(!I()[id])return dlg.close();I()[id].label={...L,t:fmt(new Date())};render();showLabel(id);
  }catch(e){if(ctl!==my)return;ctl=null;problem(navigator.onLine===false?'Scanning needs a signal.':'That didn’t work.')} }
async function read(file){ const my=ctl=new AbortController();closer();dlg.onclose=()=>{my.abort();if(ctl===my)ctl=null};
  open('<h2>Adding your products…</h2><p>This can take up to a minute.</p><button class="btn sec" data-x="close">Cancel</button>');
  try{ let image;try{image=await shrink(file)}catch(e){if(ctl===my){ctl=null;problem('That photo couldn’t be read.')}return}
    const r=await post({image,known:[...new Set(Object.values(I()).map(d=>d.name))].slice(0,200)},my.signal);
    if(ctl!==my)return;if(!r.ok){ctl=null;return problem(whyNot(r.status))}
    const x=(await r.json()).items;if(ctl!==my)return;ctl=null;
    const rows=tidy(x);if(!rows.length)return problem('No products found. Try closer, with more light.');added(rows);
  }catch(e){if(ctl!==my)return;ctl=null;problem(navigator.onLine===false?'Scanning needs a signal.':'That didn’t work.')} }
/* "Scan next shelf" adds to what this round already counted; a fresh scan replaces the old count */
function added(rows){ const was=cont?sess:{place:'',seen:{}},before=snap();let place=H().place||'Pantry';
  const used=new Set();rows.sort((a,b)=>(b.b?1:0)+(b.z?1:0)-(a.b?1:0)-(a.z?1:0)).forEach(r=>{const f=sameAs(r,Object.entries(I()),used);r.id=f?f[0]:newId();used.add(r.id);r.old=f?JSON.parse(JSON.stringify(f[1])):null;r.d=fill(r.old||{name:r.n,at:{}},r)});
  const apply=()=>{const more=was.place===place;sess={place,seen:more?{...was.seen}:{}};
    for(const r of rows){const d=r.d,c=num(r.c+(sess.seen[r.id]||0));sess.seen[r.id]=c;if(r.old)relabel(full(r.old),full(d));I()[r.id]=clean({...d,at:{...d.at,[place]:c},home:place})}H().place=place;view='stock';render()};
  const show=()=>open(`<h2>Added ${rows.length} item${rows.length>1?'s':''}</h2><div class="seg" role="group" aria-label="Where is this shelf?">${PLACES.map(p=>`<button data-pl="${p}" aria-pressed="${p===place}">${p}</button>`).join('')}</div><div style="margin:8px 0 18px">${rows.map(r=>`<div class="khrow"><span class="hname">${esc(full(r.d))}</span><b>${r.c}</b></div>`).join('')}</div>${rows.some(r=>!r.b||!r.z)?'<p>Missing a brand or size? Get closer, or tap the item in Current stock to add it.</p>':''}<div class="hstack"><div data-next>${shot('Scan next shelf')}</div><button class="btn sec" data-x="close">Done</button><button class="btn sec" data-x="undo">Undo</button></div>`);
  apply();dlg.onclose=null;dlg.onclick=e=>{const b=e.target.closest('[data-pl],[data-x]');if(!b)return;
    if(b.dataset.pl){place=b.dataset.pl;apply();return show()}
    if(b.dataset.x==='undo'){back(before);sess=was;render();say('Scan undone')}dlg.close()};show(); }

/* ----- wiring ----- */
function init(){ // called once, after saved data has loaded
  if(!S.home||typeof S.home!=='object')S.home={};const it=S.home.items||{};S.home.items={};for(const id in it)S.home.items[id]=clean(it[id]);
  if(!Array.isArray(S.buys))S.buys=[];
  const wk=weekKey();if(S.doneWk&&S.doneWk!==wk)Object.keys(S.done).forEach(k=>{if(!S.extra.some(e=>e.id===k))delete S.done[k]});S.doneWk=wk; // a new week's dinner ingredients start unchecked
  const old=S.extra.filter(e=>e.got&&S.done[e.id]&&Date.now()-e.got.t>2592e5);old.forEach(e=>delete S.done[e.id]);S.extra=S.extra.filter(e=>!old.includes(e)); // bought over 3 days ago
  document.body.insertAdjacentHTML('beforeend',`<div class="htip" role="status" hidden><span></span><button hidden>Undo</button></div><div class="htalk" hidden><div class="hhint" id="hHint" aria-live="polite" hidden></div><form><input id="hTxt" aria-label="What do you need?" placeholder="“We’re out of milk”" autocomplete="off" enterkeyhint="done"><button type="button" id="hMic" aria-label="Speak"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></form></div><dialog class="hdlg"></dialog>`);
  dlg=document.querySelector('.hdlg');bar=document.querySelector('.htalk');tip=document.querySelector('.htip');
  bar.querySelector('form').onsubmit=e=>{e.preventDefault();const v=$('hTxt').value;$('hTxt').value='';hint('');$('hTxt').blur();hear(v)};
  $('hMic').onclick=mic;tip.lastChild.onclick=()=>{tip.hidden=true;if(undoTo){back(undoTo);undoTo=null;render()}};
  document.addEventListener('click',e=>{ if(!tip.hidden&&!tip.contains(e.target)&&e.isTrusted)tip.hidden=true;
    const l=e.target.closest('label.hfile');if(l&&e.target.type==='file'){cont=!!l.closest('[data-next]');const lb=l.closest('[data-lab]');if(lb)labFor=lb.dataset.lab;else if(!l.closest('dialog'))labFor=null;if(!H().camOk){e.preventDefault();consent()}return}
    const b=e.target.closest('[data-h]');if(!b)return;const a=b.dataset.h,id=b.dataset.hid,d=I()[id],p=b.dataset.hp;
    if(a==='buy'||a==='stock'||a==='receipts'){view=a;render();scrollTo(0,0);return} if(a==='open'){view='stock';go('shop');return} if(!d)return;
    if(a==='edit')return edit(id);if(a==='label')return showLabel(id);const s=snap();
    if(a==='star'){star(id);render();say(d.star?`${d.brand} is your brand for ${d.name.toLowerCase()}`:'Star removed',s)}
    if(a==='need'){want(full(d),1);render();say(`${full(d)} added`,s)}
    if(a==='more'){d.at[p]=num(d.at[p]+1);render()}
    if(a==='less'){d.at[p]=num(d.at[p]-1);d.home=p;if(!d.at[p])delete d.at[p];const t=total(d),out=!t&&!wanted(full(d));if(out)want(full(d),1);render();if(out)say(`Out of ${full(d)}. Added to your list.`,s);else if(t&&!d.at[p])say(`${full(d)}: you still have ${where(d)}`,s)} });
  document.addEventListener('change',e=>{if(e.target.type==='file'&&e.target.closest('.hfile')){const f=e.target.files[0];e.target.value='';if(f)(labFor?readLabel(f,labFor):read(f))}});
  document.addEventListener('toggle',e=>{if(e.target.className==='hwas')boughtOpen=e.target.open},true); }
function consent(){ dlg.onclose=null;dlg.onclick=e=>{if(e.target.closest('[data-x=close]'))dlg.close();if(e.target.closest('[data-x=ok]')&&e.target.type==='file'){H().camOk=true;save()}};
  // agreeing and opening the camera are the same tap
  open(`<h2>${labFor?'Read a label':'Scan your shelves'}</h2><p>Your photos, plus the item names in Current stock when you scan a shelf, are sent to Claude, an AI service made by Anthropic, to read. Your health settings and allergies stay on this phone. Tablenomics doesn’t keep photos. Anthropic normally deletes them within 30 days. Get close enough to read the labels. Keep people, mail and medicines out of the picture.</p><div class="hstack"><div data-x="ok">${shot('Agree and open camera')}</div><button class="btn sec" data-x="close">Not now</button></div>`); }
function onRender(){ const on=S.onboarded&&TAB==='shop'&&view!=='receipts';bar.hidden=!on;document.body.classList.toggle('htalking',!!on);if(!on&&rec)rec.abort(); }
return{init,onRender,checked,logPlan,saleCard,prefNote,notMilk,_verdict:verdict,_sales:sales,vStock,head,tile,stockNote,boughtBox,get view(){return view},_parse:parse};
})();
