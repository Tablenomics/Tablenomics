/* "Put it to work": when someone really spent less on groceries, suggest something useful to do with the difference.
   General ideas only: no accounts, links, partners or personal advice, and nothing leaves the phone.
   S.moved = [{t:day, amt, to, key}], S.moveSkip = {key: 'no' | date to ask again}. Loaded before the main script. */
const SAVINGS=(()=>{
const IDEAS={
 debt:['Pay down debt','Cuts the interest you pay','Put it toward the card or loan with the highest interest rate, on top of your regular payment.'],
 save:['High-yield savings','For emergencies','Look for no monthly fee, a rate that beats your current account, and FDIC or NCUA insurance.'],
 index:['Index fund','For the long run','It spreads your money across many companies at low cost. It can lose value, so it suits money you won’t need for at least 5 years. If your job matches retirement savings, look at that first.'],
 family:['A family goal','College, a trip, the holidays','Set it aside where you won’t spend it on something else.'],
 give:['Share it','A food pantry near you','Even a few dollars helps another family eat well.']};
let dlg;
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const plus=(k,n)=>{const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const open$=k=>{const s=S.moveSkip[k];return!S.moved.some(m=>m.key===k)&&s!=='no'&&!(s&&s>iso(new Date()))};
/* Real savings only. 1) A logged week where the amount actually spent beat the budget (saved receipts count if they add up to more).
   2) If no weeks were logged lately: the last 4 weeks of receipts against the 4 before, when both are well covered. */
function found(){ const now=weekKey();
  for(const k of [plus(now,-7),now]){const w=S.log[k];if(!w||!w.shopped||w.actual==null||w.actual===''||!(+w.actual>0))continue;const spent=Math.max(+w.actual,RECEIPTS.between(k,plus(k,6))),amt=Math.floor(w.budget-spent);
    if(amt>=5&&open$('w'+k))return{key:'w'+k,amt,say:`You spent ${money(w.budget-spent)} less than your budget ${k===now?'this':'last'} week`}}
  const from=plus(iso(new Date()),-34);if(Object.entries(S.log).some(([k,w])=>k>=from&&w.shopped&&w.actual!=null&&w.actual!==''))return null;
  const W=RECEIPTS.weeks(),a=W.slice(5,9),b=W.slice(9),sum=x=>x.reduce((s,k)=>s+k.sum,0),full=x=>x.filter(k=>k.n).length>=3,amt=Math.floor(sum(a)-sum(b)),key='m'+iso(new Date()).slice(0,7);
  return full(a)&&full(b)&&amt>=10&&open$(key)?{key,amt,say:`You spent ${money(sum(a)-sum(b))} less in the last 4 weeks than in the 4 before`}:null }
const total=()=>S.moved.reduce((s,m)=>s+m.amt,0);
function card(){ const f=found();if(!f)return'';
  return `<section class="card" id="putToWork"><div class="eyebrow">Nice work</div><h2>${f.say}</h2><p class="sub">Put $${f.amt} to work before it gets spent.</p><div class="swrap">${Object.entries(IDEAS).map(([k,x])=>`<button class="sidea" data-sv="${k}"><b>${x[0]}</b><span>${x[1]}</span></button>`).join('')}</div><div class="row2"><button class="btn sec" data-sv="later">Ask me later</button><button class="btn sec" data-sv="no">Not this time</button></div><p class="small" style="margin:0">General ideas, not financial advice.</p></section>` }
function tally(){ if(!S.moved.length)return'';const by={};S.moved.forEach(m=>by[m.to]=(by[m.to]||0)+m.amt);
  return `<section class="card"><div class="eyebrow">Put to work</div><div class="rbig">${money(total())}</div><p class="small" style="margin:0">From grocery savings</p>${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="rline"><span>${IDEAS[k]?IDEAS[k][0]:'Other'}</span><b>${money(v)}</b></div>`).join('')}<button class="rm" data-sv="undo" style="min-height:44px">Remove the last one</button></section>` }
function pick(k){ const f=found(),x=IDEAS[k];if(!f||!x)return;
  dlg.innerHTML=`<h2>${x[0]}</h2><p>${x[2]}</p>${k==='index'||k==='save'?'<p>Many people pay off high-interest debt and build a small emergency fund before investing.</p>':''}<form id="svForm" class="hstack" data-k="${k}" data-key="${f.key}"><label>How much<input name="amt" type="number" inputmode="decimal" min="1" max="9999" step="0.01" required value="${f.amt}"></label><button class="btn pri">I moved the money</button><button type="button" class="btn sec" data-sv="close">Back</button></form><p class="small" style="margin:14px 0 0">You move the money yourself at your bank. We only keep the tally, on this phone. This is general information, not financial advice.</p>`;dlg.showModal() }
function init(){ if(!Array.isArray(S.moved))S.moved=[];if(!S.moveSkip||typeof S.moveSkip!=='object')S.moveSkip={};
  document.body.insertAdjacentHTML('beforeend','<dialog class="hdlg" id="svDlg"></dialog>');dlg=$('svDlg');
  document.addEventListener('click',e=>{const b=e.target.closest('[data-sv]');if(!b)return;const a=b.dataset.sv,f=found(),y=scrollY;
    if(a==='close')return dlg.close();
    if(a==='undo'){S.moved.pop();render();scrollTo(0,y);return}
    if(a==='no'||a==='later'){if(f)S.moveSkip[f.key]=a==='no'?'no':plus(iso(new Date()),3);render();scrollTo(0,y);if(a==='later')toast('We’ll ask again in 3 days');return}
    pick(a)});
  document.addEventListener('submit',e=>{const f=e.target;if(f.id!=='svForm')return;e.preventDefault();const amt=Math.round(+f.amt.value*100)/100;if(!(amt>0))return;S.moved.push({t:iso(new Date()),amt,to:f.dataset.k,key:f.dataset.key});dlg.close();const y=scrollY;render();scrollTo(0,y);toast(`${money(total())} put to work so far`)}) }
return{init,card,tally,_found:found};
})();
