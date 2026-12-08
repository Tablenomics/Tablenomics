/* Feedback and feature requests. Opens the person's own email app with the message filled in; the app itself sends nothing.
   Only the app version is added, never household, health or shopping details. Loaded before the main script. */
const FEEDBACK=(()=>{
const TO='hello@tablenomics.app',VERSION='2026-12-08';
const KINDS={idea:['Idea','What would you like Tablenomics to do?','Feature request'],problem:['Problem','What went wrong? What were you doing?','Problem report'],other:['Comment','What’s on your mind?','Feedback']};
let dlg,kind='idea',draft='';
const body=()=>`${draft.trim()}\n\n--\nTablenomics ${VERSION}`;
const link=()=>`mailto:${TO}?subject=${encodeURIComponent('Tablenomics: '+KINDS[kind][2])}&body=${encodeURIComponent(body().replace(/\n/g,'\r\n'))}`;
const card=()=>`<section class="card" id="feedback"><h2>Help shape Tablenomics</h2><p class="sub">Tell us what’s missing, broken or working well.</p><div class="row2"><button class="btn pri" data-fb="idea">Request a feature</button><button class="btn sec" data-fb="other">Give feedback</button></div></section>`;
const tile=()=>`<button class="tile" data-fb="idea"><div class="ic">${ICON.bulb}</div><div><b>Have an idea?</b><span>Request a feature or give feedback</span></div><span class="chev">${ICON.chev}</span></button>`;
function draw(){ dlg.innerHTML=`<h2>Feedback</h2><div class="seg" role="group" aria-label="Type of feedback">${Object.entries(KINDS).map(([k,x])=>`<button data-fk="${k}" aria-pressed="${k===kind}">${x[0]}</button>`).join('')}</div><div class="hstack" style="margin-top:14px"><label for="fbTxt">${KINDS[kind][1]}</label><textarea class="rtext" id="fbTxt" rows="6" maxlength="1500" style="font-family:inherit">${esc(draft)}</textarea><p id="fbErr" role="alert" hidden style="margin:0;color:var(--bad)">Write a few words first.</p><a class="btn pri" id="fbSend" href="${esc(link())}">Open email to send</a><button class="btn sec" data-fb="copy">Copy message</button><button class="btn sec" data-fb="close">Close</button></div><p class="small" id="fbNote" style="margin:14px 0 0">Your email app opens with this message. Tap Send there. No email app? Copy the message and send it to ${TO}. Please leave out anything private, like health details.</p>` }
function init(){ document.body.insertAdjacentHTML('beforeend','<dialog class="hdlg" id="fbDlg"></dialog>');dlg=$('fbDlg');
  dlg.addEventListener('input',e=>{if(e.target.id==='fbTxt'){draft=e.target.value;$('fbSend').href=link();$('fbErr').hidden=true}});
  document.addEventListener('click',e=>{ const k=e.target.closest('[data-fk]');if(k){kind=k.dataset.fk;draw();return}
    const need=()=>{if(draft.trim())return true;$('fbErr').hidden=false;$('fbTxt').focus();return false};
    if(e.target.closest('#fbSend')){if(!need())e.preventDefault();else $('fbNote').textContent='Thank you! Remember to tap Send in your email app.';return}
    const b=e.target.closest('[data-fb]');if(!b)return;const a=b.dataset.fb;
    if(a==='close')return dlg.close();
    if(a==='copy'){if(need())navigator.clipboard.writeText(body()).then(()=>{$('fbNote').textContent=`Copied. Send it to ${TO}.`},()=>{$('fbNote').textContent=`Couldn’t copy. Select the text above and send it to ${TO}.`});return}
    kind=a;draw();dlg.showModal() }) }
return{init,card,tile};
})();
