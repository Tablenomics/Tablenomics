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
/* brand names looked for in receipt lines; whole words only, so "Season" never matches "seasoned" */
const BRANDS=`Goya|Barilla|De Cecco|Ronzoni|Prince|Banza|Nature's Promise|Stop & Shop|Taste of Inspirations|Guaranteed Value|Good & Gather|Market Pantry|Favorite Day|Up & Up|Simply Nature|Friendly Farms|Happy Farms|Millville|Baker's Corner|Fremont|Kirkwood|Northern Catch|Season's Choice|Clancy's|Wellsley Farms|Berkley Jensen|Chobani|Fage|Siggi's|Oikos|Dannon|Yoplait|Stonyfield|Cabot|Hood|Garelick|Lactaid|Fairlife|Horizon|Silk|Oatly|Almond Breeze|Califia|Land O Lakes|Kerrygold|Philadelphia|Kraft|Sargento|Polly-O|BelGioioso|Vermont Creamery|Eggland's Best|Pete & Gerry's|Nellie's|Teddie|Skippy|Jif|Smucker's|Welch's|Bonne Maman|Progresso|Campbell's|Swanson|Pacific Foods|Amy's|Annie's|Prego|Rao's|Ragu|Classico|Bertolli|Hunt's|Muir Glen|Pastene|Cento|Tuttorosso|Bush's|B&M|Season|Wild Planet|Bumble Bee|StarKist|Chicken of the Sea|Heinz|Hellmann's|French's|Grey Poupon|Ken's|Newman's Own|Wish-Bone|Hidden Valley|Frank's|Cholula|Tabasco|Kikkoman|McCormick|Old Bay|King Arthur|Gold Medal|Domino|Bob's Red Mill|Quaker|Cheerios|Kellogg's|Post|Kashi|Nature Valley|Kind|Clif|Near East|Uncle Ben's|Ben's Original|Carolina|Success|Mahatma|Dave's Killer Bread|Pepperidge Farm|Arnold|Thomas|Nature's Own|Sara Lee|Mission|Old El Paso|Ritz|Triscuit|Wheat Thins|Nabisco|Oreo|Chips Ahoy|Goldfish|Cheez-It|Carr's|Lay's|Doritos|Tostitos|Cape Cod|Wise|Utz|Pringles|SkinnyPop|Smartfood|Stacy's|Sabra|Cedar's|Hershey's|Ghirardelli|Lindt|Reese's|M&M's|Ben & Jerry's|Haagen-Dazs|Breyers|Talenti|Birds Eye|Green Giant|Eggo|Stouffer's|Lean Cuisine|Healthy Choice|DiGiorno|Red Baron|Gorton's|Perdue|Tyson|Bell & Evans|Applegate|Boar's Head|Oscar Mayer|Kayem|Hillshire Farm|Jimmy Dean|Jones|Dole|Driscoll's|Earthbound Farm|Taylor Farms|Fresh Express|Chiquita|Sunkist|Tropicana|Simply Orange|Florida's Natural|Ocean Spray|Minute Maid|Autocrat|Coke|Coca-Cola|Pepsi|Polar|Poland Spring|LaCroix|Spindrift|Gatorade|Powerade|Dunkin|Starbucks|Folgers|Maxwell House|New England Coffee|Keurig|Lipton|Tetley|Bigelow|Twinings|Bounty|Charmin|Scott|Cottonelle|Kleenex|Puffs|Viva|Brawny|Tide|Gain|Downy|Arm & Hammer|Seventh Generation|Dawn|Palmolive|Cascade|Finish|Clorox|Lysol|Windex|Swiffer|Ziploc|Glad|Hefty|Reynolds|Colgate|Crest|Dove|Purina|Blue Buffalo|Pedigree|Iams`.split('|');
const flat=t=>' '+t.toLowerCase().replace(/['’.]/g,'').replace(/[^a-z0-9&]+/g,' ').replace(/ ?& ?/g,'&').trim()+' ',joined=t=>flat(t).replace(/s $/,' ');
const BKEY=BRANDS.map(b=>[b,flat(b),joined(b)]).sort((a,b)=>b[1].length-a[1].length);
const SHORT=[["Stop & Shop",/^s ?& ?s\b/i],["Nature's Promise",/\bnat(?:ures?)? prom\b/i],["Boar's Head",/\bboars? hd\b/i],["Pepperidge Farm",/\bpep(?:p?eridge)? f(?:ar)?m\b/i]];
/* what the person taught us comes first: exact item, then first word; '-' means no brand */
function brand(n){ const M=S.brandMap||{},x=n.toLowerCase().trim(),w=x.split(/\s+/)[0],t=(M.items||{})[x]||(M.starts||{})[w];if(t)return t==='-'?'':t;
  const f=flat(n),own=[...new Set([...Object.values(S.home.items).map(d=>d.brand),...S.mine.map(m=>m.brand)].filter(b=>b&&b.length>2))].sort((a,b)=>b.length-a.length),o=own.find(b=>f.includes(flat(b)));
  if(o)return BRANDS.find(b=>flat(b)===flat(o))||o;
  const k=BKEY.find(b=>f.includes(b[1])||(b[2].length>5&&f.includes(b[2])));return k?k[0]:(SHORT.find(b=>b[1].test(n))||[''])[0] }
const taught=n=>{const M=S.brandMap||{},x=n.toLowerCase().trim();return!!((M.items||{})[x]||(M.starts||{})[x.split(/\s+/)[0]])};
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
  const t0=new Date(end+'T12:00:00'),wk=d=>Math.max(0,12-Math.floor(Math.round((t0-new Date(d+'T12:00:00'))/864e5)/7)),weeks=[...Array(13)].map((_,i)=>{const a=new Date(t0);a.setDate(a.getDate()-(12-i)*7-6);return{from:iso(a),sum:0,n:0}});
  paid.forEach(r=>{const w=weeks[wk(r.date)];w.sum+=r.total;w.n++});
  const third=d=>d<cut[1]?0:d<cut[2]?1:2,thirds=f=>{const a=[0,0,0];its.filter(f).forEach(i=>a[third(i.d)]+=i.p);return a};
  const ask=[...names.values()].map(a=>({n:a[0].n,b:a[0].b,k:a[0].k,lb:a[0].lb,p:a.reduce((s,i)=>s+i.p,0)})).filter(i=>!i.b&&!i.lb&&!taught(i.n)&&!/Produce|Meat/.test(i.k)).sort((a,b)=>b.p-a.p);
  return{weeks,thirds,ask,all,paid,sum,spans,its,itemized,stores:tally(paid,r=>r.store||'Other',r=>r.total),brands:tally(its.filter(i=>i.b),i=>i.b,i=>i.p),kinds:tally(its,i=>i.k,i=>i.p),most:[...names.values()].map(a=>({n:a[0].n,q:a.reduce((s,i)=>s+(i.lb?1:i.q),0),p:a.reduce((s,i)=>s+i.p,0)})).filter(x=>x.q>1).sort((a,b)=>b.q-a.q||b.p-a.p).slice(0,5),moves,unread:paid.filter(r=>!read(r).ok).length} }
const pct=(a,b)=>b?Math.round(a/b*100)+'%':'';
const short$=n=>'$'+Math.round(n).toLocaleString(),D1=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
/* columns are weeks; the line is the average of the last four weeks */
function trend(W){ const w=340,h=190,L=38,B=24,T=10,top=Math.max(...W.map(x=>x.sum),1),raw=top/3,mag=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(x=>x*mag).find(x=>x>=raw),max=step*Math.ceil(top/step-1e-9),y=v=>T+(h-T-B)*(1-v/max),cw=(w-L)/13,x=i=>L+cw*i,avg=W.map((_,i)=>i<3?null:W.slice(i-3,i+1).reduce((s,k)=>s+k.sum,0)/4);let lm='',g='';
  for(let v=0;v<=max+1e-9;v+=step)g+=`<line x1="${L}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${short$(v)}</text>`;
  const cols=W.map((k,i)=>{const a=x(i)+3,b=cw-6,t=y(k.sum),z=y(0),rd=Math.min(4,z-t);return k.sum?`<path class="rcol" data-w="${i}" d="M${a} ${z}V${t+rd}q0-${rd} ${rd}-${rd}h${b-2*rd}q${rd} 0 ${rd} ${rd}V${z}z"/>`:''}).join('');
  const ticks=W.map((k,i)=>{const m=new Date(k.from+'T12:00:00').toLocaleDateString('en-US',{month:'short'});if(m===lm)return'';lm=m;return (i===0&&new Date(W[1].from+'T12:00:00').getMonth()!==new Date(k.from+'T12:00:00').getMonth())?'':`<text x="${x(i)+3}" y="${h-6}">${m}</text>`}).join('');
  const pts=avg.map((v,i)=>v==null?null:[x(i)+cw/2,y(v)]).filter(Boolean),e=pts[pts.length-1];
  return `<div class="rkey"><span><i class="kc"></i>Each week</span><span><i class="kl"></i>4-week average</span></div><svg class="rtrend" viewBox="0 0 ${w} ${h}" role="img" aria-label="Weekly grocery spending over the last 13 weeks">${g}${cols}<path d="M${pts.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="var(--warm)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${e[0]}" cy="${e[1]}" r="5" fill="var(--warm)" stroke="var(--card)" stroke-width="2"/>${ticks}${W.map((k,i)=>`<rect class="rhit" data-w="${i}" data-say="${D1(k.from)} week: ${k.n?money(k.sum)+', '+k.n+' receipt'+(k.n>1?'s':''):'no receipts'}${avg[i]!=null?' · average '+money(avg[i]):''}" x="${x(i)}" y="0" width="${cw}" height="${h}" fill="transparent"/>`).join('')}</svg><p class="small" id="rSay" aria-live="polite" style="margin:0;min-height:1.5em">Tap a week to see it.</p><details class="hwas"><summary>See the numbers</summary>${W.map(k=>`<div class="rline"><span>Week of ${D1(k.from)}</span><b>${k.n?money(k.sum):'No receipts'}</b></div>`).join('')}</details>` }
/* three small columns: first, second and latest month of the period */
const spark=a=>{const m=Math.max(...a,.01);return `<svg class="rspark" viewBox="0 0 44 28" role="img" aria-label="${a.map(v=>money(v)).join(', then ')}">${a.map((v,i)=>{const h=v?Math.max(2,v/m*26):1;return `<rect x="${i*15+1}" y="${27-h}" width="12" height="${h}" rx="2" fill="var(--accent)" opacity="${i===2?1:.45}"/>`}).join('')}</svg>`};
const rows=(a,of,f,dot)=>{const top=Math.max(...a.map(x=>x[1]),.01);return a.map(([n,v],i)=>`<div class="rrow2">${dot?`<i class="dot" style="background:${dot(i)}"></i>`:''}<div class="rn"><span>${esc(n)}</span>${dot?'':`<i style="width:${Math.max(1.5,v/top*100)}%"></i>`}</div>${f?spark(f(n)):''}<b>${pct(v,of)}<small>${money(v)}</small></b></div>`).join('')};
function headline(W){ const a=W.slice(0,4),b=W.slice(9),sum=x=>x.reduce((s,k)=>s+k.sum,0),n=x=>x.filter(k=>k.n).length;if(n(a)<2||n(b)<2)return'Your weekly spending';const c=Math.round((sum(b)/sum(a)-1)*100);return Math.abs(c)<3?'Your spending is holding steady':`Your spending is ${c>0?'up':'down'} ${Math.abs(c)}%` }
function report(){ const x=stats();if(!x.paid.length)return list.length?'<section class="card"><h2>Last 3 months</h2><p class="sub">Add a total to a receipt to see your spending.</p></section>':'';
  const W=x.weeks,hl=headline(W),starred=b=>Object.values(S.home.items).some(d=>d.star&&d.brand.toLowerCase()===b.toLowerCase()),top=x.brands.slice(0,5),rest=x.brands.slice(5).reduce((s,b)=>s+b[1],0),none=Math.max(0,x.itemized-x.brands.reduce((s,b)=>s+b[1],0)),C=i=>`var(--v${i+1})`,seg=[...top.map(([b,v],i)=>[b,v,C(i)]),['Other brands',rest,'var(--muted)'],['No brand found',none,'var(--line)']].filter(a=>a[1]>.004);
  return `<section class="card" id="rReport"><div class="eyebrow">Last 3 months</div><h2>${hl}</h2><div><span class="rbig">${money(x.sum)}</span></div><p class="small" style="margin:0">${x.paid.length} receipt${x.paid.length===1?'':'s'} · ${money(x.sum/x.paid.length)} a trip${/%/.test(hl)?' · last 4 weeks compared with the first 4':''}</p>${trend(W)}</section>
  ${x.its.length?`<section class="card"><h2>${top[0]?`${pct(top[0][1],x.itemized)} went to ${esc(top[0][0])}`:'Your brands'}</h2><div class="rseg" role="img" aria-label="${seg.map(a=>esc(a[0])+' '+pct(a[1],x.itemized)).join(', ')}">${seg.map(a=>`<i style="flex:${a[1]};background:${a[2]}"></i>`).join('')}</div>
    ${rows(seg.map(a=>[(starred(a[0])?'★ ':'')+a[0],a[1]]),x.itemized,n=>{const b=n.replace(/^★ /,''),o=x.brands.slice(5).map(z=>z[0]);return x.thirds(i=>b==='Other brands'?o.includes(i.b):b==='No brand found'?!i.b:i.b===b)},i=>seg[i][2])}
    ${x.brands.length>5?`<details class="hwas"><summary>All ${x.brands.length} brands</summary>${x.brands.map(([b,v])=>`<div class="rline"><span>${starred(b)?'★ ':''}${esc(b)}</span><b>${money(v)}</b></div>`).join('')}</details>`:''}
    <p class="small" style="margin:0">Small columns show each month, oldest to newest.</p></section>
  ${x.ask.length?`<section class="card"><h2>Know these brands?</h2><p class="small" style="margin:0">Tell us once and we’ll remember.</p>${x.ask.slice(0,5).map(i=>`<button class="rrow" data-r="tag" data-rn="${esc(i.n)}"><span>${esc(i.n)}</span><b>${money(i.p)}</b></button>`).join('')}</section>`:''}
  <section class="card"><h2>What you buy</h2>${rows(x.kinds,x.itemized,n=>x.thirds(i=>i.k===n))}</section>`:''}
  ${x.stores.length>1?`<section class="card"><h2>Where you shop</h2>${rows(x.stores.slice(0,6),x.sum)}</section>`:''}
  ${x.most.length?`<section class="card"><h2>Bought most</h2>${x.most.map(i=>`<div class="rline"><span>${esc(i.n)}</span><b>${i.q}× · ${money(i.p)}</b></div>`).join('')}</section>`:''}
  ${x.moves.length?`<section class="card"><h2>Price changes</h2>${x.moves.map(i=>`<div class="rline"><span>${esc(i.n)}<small>${esc(i.s||'')}</small></span><b>${i.to>i.from?'▲':'▼'} ${money(i.from)} → ${money(i.to)}</b></div>`).join('')}</section>`:''}
  <p class="small">${x.its.length?`Brands and items come from ${x.paid.length-x.unread} of ${x.paid.length} receipts (${money(x.itemized)}). `:'Brands and items need receipts pasted from email. '}${x.its.length&&x.unread?'The rest are photos, PDFs or text we couldn’t itemize. ':''}Based only on receipts you’ve saved.</p>` }
function tag(n){ const w=n.trim().split(/\s+/)[0],many=/[A-Za-z]/.test(w)&&w.length>1&&w.length<n.trim().length;open(`<h2>${esc(n)}</h2><form id="rTag" class="hstack" data-rn="${esc(n)}"><label>Brand<input name="b" list="rBrands" maxlength="30" autocomplete="off" required></label><datalist id="rBrands">${BRANDS.map(b=>`<option value="${esc(b)}">`).join('')}</datalist>${many?`<label class="rchk"><input type="checkbox" name="all"> Use for everything starting with “${esc(w)}”</label>`:''}<button class="btn pri">Save</button><button type="button" class="btn sec" data-r="nobrand">It has no brand</button><button type="button" class="btn sec" data-r="close">Cancel</button></form>`) }
function learn(n,b,all){ const M=S.brandMap=S.brandMap&&typeof S.brandMap==='object'?S.brandMap:{};M.items=M.items||{};M.starts=M.starts||{};const x=n.toLowerCase().trim();if(all)M.starts[x.split(/\s+/)[0]]=b;else M.items[x]=b;const y=scrollY;dlg.close();render();scrollTo(0,y);toast('Saved') }

/* ----- screens ----- */
function view(head){ const ym=iso(new Date()).slice(0,7),mine=list.filter(r=>r.date.startsWith(ym)),priced=mine.filter(r=>r.total!=null),sum=priced.reduce((s,r)=>s+r.total,0);let last='';
  return `<div><h1>Shop</h1></div>${head}
  <section class="card">${mine.length?`<div class="eyebrow">${new Date().toLocaleDateString('en-US',{month:'long'})}</div><div style="font:800 34px/1 var(--f-display)">${money(sum)}</div><p class="small" style="margin:0">From ${priced.length} receipt${priced.length===1?'':'s'}${mine.length>priced.length?`. ${mine.length-priced.length} without a total.`:''}</p>`:'<h2>Keep your receipts here</h2><p class="sub">Snap a paper one, or add one from your email.</p>'}
    <div class="hstack"><label class="btn pri hfile2">Take a photo<input type="file" accept="image/*" capture="environment" data-rfile aria-label="Take a photo of a receipt"></label><label class="btn sec hfile2">Upload a file<input type="file" accept="image/*,application/pdf" data-rfile aria-label="Upload a receipt picture or PDF"></label><button class="btn sec" data-r="paste">Paste from email</button></div></section>
  ${SAVINGS.card()}${report()}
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
    if(a==='paste')paste();if(a==='tag')tag(b.dataset.rn);if(a==='nobrand')learn($('rTag').dataset.rn,'-');
    if(a==='del'){if(b.dataset.sure){const id=draft.id;try{await tx('readwrite',s=>s.delete(id));list=list.filter(x=>x.id!==id);dlg.close();render();toast('Receipt deleted')}catch(x){toast('That didn’t delete. Try again.')}}else{b.dataset.sure=1;b.textContent='Tap again to delete for good'}} });
  for(const ev of ['pointerover','click'])document.addEventListener(ev,e=>{const h=e.target.closest&&e.target.closest('.rhit');if(!h)return;$('rSay').textContent=h.dataset.say;document.querySelectorAll('.rcol').forEach(c=>c.classList.toggle('on',c.dataset.w===h.dataset.w))});
  document.addEventListener('submit',async e=>{const f=e.target;
    if(f.id==='rTag'){e.preventDefault();const v=f.b.value.trim();if(v)learn(f.dataset.rn,BRANDS.find(b=>flat(b)===flat(v))||v,f.all&&f.all.checked)}
    if(f.id==='rPaste'){e.preventDefault();const text=f.t.value.trim().slice(0,50000);if(!text)return;const g=guess(text);form(fresh({kind:'text',text,store:g.store,date:g.date||iso(new Date()),total:g.total?+g.total:null}),true)}
    if(f.id==='rForm'){e.preventDefault();const again=e.submitter&&e.submitter.name==='again',v=f.total.value,r={...draft,store:f.store.value,date:f.date.value,total:v===''?null:Math.round(+v*100)/100};
      if(f.dataset.new&&!f.dataset.dup&&r.total!=null&&list.some(x=>x.date===r.date&&x.total===r.total&&x.store===r.store)){form(r,true,'You already saved a receipt like this. Save again only if it’s a different trip.');$('rForm').dataset.dup=1;return}
      try{await tx('readwrite',s=>s.put(r));list=[...list.filter(x=>x.id!==r.id),r];order();failed=false;dlg.close();render();toast('Receipt saved');if(again)paste();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
      catch(x){form(r,!!f.dataset.new,x&&x.name==='QuotaExceededError'?'This phone is out of space for receipts.':'That didn’t save. Try again.')}} }); }
const between=(a,b)=>list.filter(r=>r.total!=null&&r.date>=a&&r.date<=b).reduce((s,r)=>s+r.total,0);
return{init,view,family,between,weeks:()=>stats().weeks,_items:items,_stats:stats,_brand:brand,facePick,plateFace,_guess:guess,get count(){return list.length}};
})();
