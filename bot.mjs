// Headless UI-only bot for 卡店求生錄 / Card Shop Survival. Clicks real buttons only.
// Usage: node bot.mjs [--runs N] [--speed 60] [--headed] [--csv runs.csv] [--hand-max 900] [--debug]
import {launch,PROFILE as BASE_PROFILE,workerProfile} from './common.mjs';
import fs from 'fs';
const A=process.argv.slice(2),arg=(k,d)=>{const i=A.indexOf('--'+k);return i<0?d:(A[i+1]&&!A[i+1].startsWith('--')?A[i+1]:true);};
const WORKER=arg('worker',false),PAR=+arg('parallel',1),PROFILE=arg('profile',undefined),RUNS=+arg('runs',1),SPEED=String(arg('speed','60')),CSV=arg('csv','runs.csv'),HAND_MAX=+arg('hand-max',1100),DEBUG=!!arg('debug',false);
const URL='https://survival.vinciworld.xyz/campaign',DAYS=1260;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TAG=process.env.WTAG?`[w${process.env.WTAG}] `:'';
const ABANDON=(String(arg('abandon','')||'')).split(',').filter(Boolean).map(x=>x.split(':').map(Number));// day:minNet e.g. 200:2900,500:3300
const log=(...a)=>console.log(TAG,new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Taipei'}),...a);
if(!fs.existsSync(CSV))fs.writeFileSync(CSV,'ts,run,profit,net_worth,saved,events,note\n');
// regulars' counter-accept chance (face c1..c4 = student, collector, dealer, old collector)
const ACC={buy:[.1,.65,.3,.4],sell:[.75,.15,.05,.5]};
// strategy knobs (CLI): --buy-max 0.9 (accept seller ask <= x*ref), --sell-min 1.0 (accept collector offer >= x*ref),
// --counter buy|sell|both|none, --late N (from day N accept deals within --late-band of ref), --future 1|0, --hand-min X (reroll until stock >= X), --tag name (CSV note)
const V13=String(arg('v13','0'))==='1';
const BUY_MAX=+arg('buy-max',0.9),SELL_MIN=+arg('sell-min',1.0),COUNTER=String(arg('counter','both')),LATE=+arg('late',0),LATE_BAND=+arg('late-band',0.05),FUTURE=String(arg('future','1'))!=='0',ALWAYS_COUNTER=String(arg('always-counter','0'))==='1',HAND_BIG=String(arg('hand-big','0'))==='1',HAND_TRIES=+arg('hand-tries',15),FAIR_BIG=String(arg('fair-big','0'))==='1',HAND_MIN=+arg('hand-min',0),STRAT=String(arg('tag','base'));
const money=s=>{const m=String(s||'').match(/\$([\d,]+(?:\.\d+)?)/);return m?+m[1].replace(/,/g,''):null;};

// Read-only DOM snapshot of the game frame.
const SNAP=()=>{
  const vis=e=>e&&e.offsetParent!==null;
  const q=s=>[...document.querySelectorAll(s)].filter(vis);
  const txt=document.body.innerText;
  const left=(txt.match(/餘\s*([\d,]+)\s*個交易日/)||[])[1];
  const choices=q('[data-choice],[data-customer-reply]').map(b=>({id:b.dataset.choice||b.dataset.customerReply,first:!!b.dataset.customerReply,dis:b.disabled,t:b.innerText.trim()}));
  const bar=document.querySelector('.deal-bar');
  const panel=document.querySelector('.deal-panel');
  const face=document.querySelector('.shop-speaker .speaker-portrait,.visitor-figure');
  const play=document.querySelector('[data-action=play]');
  const dlg=document.querySelector('dialog[open]');
  return {
    left:left?+left.replace(/,/g,''):null,
    net:(txt.match(/資產淨值\s*\$([\d,]+(?:\.\d+)?)/)||[])[1]||null,cash:(txt.match(/收銀箱\s*\$([\d,]+(?:\.\d+)?)/)||[])[1]||null,
    choices,
    selling:bar?bar.classList.contains('is-buying'):null, // true = customer sells to us
    offerProp:document.querySelector('.counter-prop b')?.innerText||null,
    panel:panel?panel.innerText.replace(/\s+/g,' '):null,
    face:face?(face.getAttribute('src')||''):null,
    speaker:document.querySelector('.speaker-name')?.innerText||null,
    dlgTitle:dlg?dlg.querySelector('h2')?.innerText:null,
    dlgText:dlg?dlg.innerText.replace(/\s+/g,' ').slice(0,300):null,
    playOn:play?{dis:play.disabled,pressed:play.getAttribute('aria-pressed')}:null,
    resume:!!document.querySelector('.shop-resume'),
    ended:!left&&/卡店結算/.test(txt),endText:txt.slice(0,0),
    talkNext:!!q('[data-talk-next]').length,
    btns:q('button,a[href]').map(b=>(b.dataset.action||'')+'|'+b.innerText.trim().replace(/\s+/g,' ').slice(0,30)).filter(s=>s!='|'),
    head:txt.slice(0,0)
  };
};

function decideDeal(s,st){
  const ids=Object.fromEntries(s.choices.map(c=>[c.id,c]));
  const ok=id=>ids[id]&&!ids[id].dis;
  const face=+((s.face||'').match(/c(\d)\.webp/)||[])[1]-1;
  const ref=money((s.panel||'').match(/參考價\s*\$[\d,.]+/)?.[0]);
  const price=money(s.offerProp);
  if(price==null||ref==null||!ids['card-accept']&&!ids['hold'])return null;
  const r=price/ref,fresh=!!ids['card-counter'];
  if(V13){
    const cents=n=>Math.round((n+Number.EPSILON)*100)/100;
    const collector=s.selling===false; // customer buys our card
    const TB=[[.10,.60],[.65,.30],[.30,.07],[.40,.58]], TS=[[.75,.20],[.15,.20],[.05,.65],[.50,.50]];
    const [a,s2]=(collector?TB:TS)[face]||[.3,.3];
    const cash=+String(s.cash||'0').replace(/,/g,'');
    const ev={hold:0};
    if(collector){const V=ref*1.05;ev.hold=V;ev['card-accept']=price;const hi=cents(price*1.12);ev['card-counter']=a*hi+(1-a)*(s2*Math.max(price,V)+(1-s2)*V);}
    else{const V=ref;const cashOk=cash-price>=0;ev.hold=0;ev['card-accept']=cashOk?V-price:-1e9;const lo=cents(price*0.88);ev['card-counter']=cashOk?a*Math.max(0,V-lo)+(1-a)*s2*Math.max(0,V-price):-1e9;}
    st.kind=collector?'sell':'buy';
    let best=ids.hold?'hold':s.choices[0]?.id,bv=-1e18;
    for(const c of s.choices){if(c.dis)continue;const v=ev[c.id]??-1e18;if(v>bv+1e-9){bv=v;best=c.id;}}
    return best;
  }
  if(s.choices.some(c=>c.first)&&ok('card-accept')){st.kind='first';return 'card-accept';} // day-0 customer: always accept
  const day=s.left==null?0:DAYS-s.left;
  const late=LATE>0&&day>=LATE;
  if(s.selling===false){ // customer buys our card (we sell)
    st.kind='sell';
    const mn=late?Math.min(SELL_MIN,1-LATE_BAND):SELL_MIN;
    if(!fresh)return ok('card-accept')&&r>=Math.min(1.0,mn)?'card-accept':'hold';
    if(ALWAYS_COUNTER&&ok('card-counter'))return 'card-counter';
    const p=ACC.buy[face]??0,cb=(COUNTER==='both'||COUNTER==='sell')&&!late;
    if(r<mn)return (cb&&p>=.5&&ok('card-counter'))?'card-counter':'hold'; // only haggle when likely
    if(cb&&p>=.5&&ok('card-counter'))return 'card-counter';
    return ok('card-accept')?'card-accept':'hold';
  }
  // customer sells to us
  st.kind='buy';
  const mx=late?Math.max(BUY_MAX,1+LATE_BAND):BUY_MAX;
  if(!fresh)return ok('card-accept')&&r<=Math.max(1.0,mx)?'card-accept':'hold'; // agreed/final price
  if(ALWAYS_COUNTER&&ok('card-counter'))return 'card-counter';
  const p=ACC.sell[face]??0;
  if((COUNTER==='both'||COUNTER==='buy')&&!late&&p>=.5&&r<=1.0&&ok('card-counter'))return 'card-counter';
  if(r<=mx&&ok('card-accept'))return 'card-accept';
  return 'hold';
}
function decideShop(s){
  const ids=Object.fromEntries(s.choices.map(c=>[c.id,c]));
  const ok=id=>ids[id]&&!ids[id].dis;
  if(V13){
    for(const id of ['lot-all','lot-pair','buyout-all','buyout-half','auction-send','fake-buy','future-buy','fair-small'])if(ok(id))return id;
    return ids.hold?'hold':null;
  }
  for(const id of ['lot-all','lot-pair','buyout-all','buyout-half','auction-send','fake-buy',...(FUTURE?['future-buy']:[]),...(FAIR_BIG?['fair-big']:[])])if(ok(id))return id;
  return ids.hold?'hold':null;
}

async function main(){
  const ctx=await launch(!arg('headed',false),PROFILE);
  const page=ctx.pages()[0]||await ctx.newPage();
  const frame=()=>page.frames().find(f=>f.url().includes('/campaign/index.html'));
  const snap=async()=>{try{return await frame().evaluate(SNAP);}catch{return null;}};
  const click=async(sel,opt={})=>{try{await frame().locator(sel).first().click({timeout:5000,...opt});return true;}catch(e){if(DEBUG)log('click fail',sel,e.message.split('\n')[0]);return false;}};
  const shot=async n=>{try{await page.screenshot({path:`shots/${n}.png`});}catch{}};
  fs.mkdirSync('shots',{recursive:true});
  const apiErrors=[];
  page.on('response',r=>{if(r.url().includes('/api/campaign/run')){if(r.status()===409)c409++;if(r.status()>=400){apiErrors.push(r.status());log('API',r.status());r.text().then(t=>log('API body',t.slice(0,200))).catch(()=>{});}}});
  page.on('requestfailed',r=>{if(r.url().includes('/api/'))log('REQFAIL',r.url().slice(-30),r.failure()?.errorText);});
  page.on('console',m=>{if(DEBUG&&m.type()==='error')log('console.error',m.text().slice(0,150));});
  let stopAll=false,finishSeen=false,c409=0;
  page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/campaign/run')&&(r.postData()||'').includes('"finish"'))finishSeen=r;});
  for(let run=1;run<=RUNS&&!stopAll;run++){
    if(fs.existsSync('STOP')){log('STOP file present; exiting');break;}
    for(let k=0;k<5;k++){try{await page.goto(URL,{waitUntil:'domcontentloaded',timeout:60000});break;}catch(e){log('goto failed',e.message.split('\n')[0]);await sleep(10000);}}
    await sleep(4000);
    // --- start a run if we are on the landing page / opening hand
    let s=await snap();
    const body=async()=>frame().evaluate(()=>document.body.innerText).catch(()=>'');
    if(s&&s.left==null){
      if((await body()).includes('打開我的卡店'))await click('text=打開我的卡店');
      await sleep(2000);
      // choose a cheap starting hand: reroll with 換一批卡 until stock value <= HAND_MAX
      let bestSeen=-1;
      for(let i=0;i<(HAND_BIG?HAND_TRIES:15);i++){
        const t=await body();const v=money((t.match(/存貨總值\s*\$[\d,.]+/)||[])[0]);
        if(HAND_BIG){if(v==null)break;bestSeen=Math.max(bestSeen,v);if(v>=(HAND_MIN>0?HAND_MIN:1500)||i===HAND_TRIES-1)break;log('reroll hand (big), stock',v);await click('button:has-text("換一批卡")');await sleep(900);continue;}
        if(v==null||(HAND_MIN>0?v>=HAND_MIN:v<=HAND_MAX))break;
        log('reroll hand, stock',v);await click('button:has-text("換一批卡")');await sleep(900);
      }
      const t=await body();log('hand stock',money((t.match(/存貨總值\s*\$[\d,.]+/)||[])[0]));
      await click('button:has-text("用這些卡開店")');
      await sleep(3000);
      const t2=await body();
      if(/上限|limit/i.test(t2)||apiErrors.includes(429)){log('START LIMIT HIT');fs.appendFileSync(CSV,`${new Date().toISOString()},${WORKER||0}.${run},,,,,start-limit\n`);fs.writeFileSync('STOP','start limit');stopAll=true;break;}
    }
    for(let k=0;k<40;k++){s=await snap();if(s?.left!=null)break;await sleep(500);}
    if(s?.left==null){log('no run state after start; try reset');await click('[data-action=reset]');await sleep(800);await click('[data-action=confirm-reset]');await sleep(2500);for(let k=0;k<20;k++){s=await snap();if(s?.left!=null)break;await sleep(500);}}
    if(s?.left==null){await shot('nostart');fs.appendFileSync(CSV,`${new Date().toISOString()},${WORKER?WORKER+'.':''}${run},,,,,no-run-state\n`);continue;}
    // speed
    try{await frame().locator('details.cc-clock-settings summary').first().click({timeout:3000});}catch{}
    try{await frame().locator('#time-speed').selectOption(SPEED,{timeout:3000});log('speed',SPEED);}catch(e){log('speed select failed',e.message.split('\n')[0]);}
    const RKEY=(WORKER||0)+'.'+run+'@'+new Date().toISOString().slice(0,19);let handStock=null;{const tt=await body();handStock=money((tt.match(/存貨總值\s*\$[\d,.]+/)||[])[0]);}
    let cpNext=0,abandoned=null;
    // --- play loop
    const ev={};let lastSig='',lastProg=Date.now(),reloads=0,reloadsInRow=0,lastLeftLog=null,last=Date.now(),lastLeft=null,unk=0,done=false,idle=0;
    while(!done){
      await sleep(250);
      s=await snap();
      if(!s){await sleep(1000);continue;}
      if(s.ended){await sleep(1500);done=true;break;}
      const psig=JSON.stringify([s.left,s.choices.map(x=>x.id+x.dis),s.offerProp,s.dlgTitle,s.talkNext]);
      if(psig!==lastSig){lastSig=psig;lastProg=Date.now();reloadsInRow=0;}
      else if(Date.now()-lastProg>20000&&!(s.left===0)){
        if(++reloads>40||++reloadsInRow>4){log('STALL unrecoverable at left',s.left,'c409',c409,'-> reset run');await shot('stall');fs.appendFileSync(CSV,[new Date().toISOString(),(WORKER?WORKER+'.':'')+run,'','','','','stall@'+(DAYS-s.left)+' reset',''].join(',')+'\n');await click('[data-action=reset]');await sleep(800);const okc=await click('[data-action=confirm-reset]');await sleep(3000);log('stall reset confirm',okc);done='abandon';break;}
        log('no progress 20s -> reload (resume from server) at D'+(DAYS-s.left),'reload#'+reloads);
        try{await page.reload({waitUntil:'domcontentloaded',timeout:60000});}catch(e){log('reload failed',e.message.split('\n')[0]);await sleep(5000);}await sleep(4000);
        try{await frame().locator('details.cc-clock-settings summary').first().click({timeout:3000});await frame().locator('#time-speed').selectOption(SPEED,{timeout:3000});}catch{}
        lastProg=Date.now();continue;
      }
      if(s.choices.length){
        idle=0;
        const isDeal=s.offerProp!=null&&s.panel;
        const st={};
        const c=isDeal?decideDeal(s,st):decideShop(s);
        const key=(isDeal?'deal-'+(st.kind||'?'):'shop-'+s.choices.map(x=>x.id).join('/'))+'→'+c;
        if(!c){if(unk++%20===0){log('UNKNOWN choices',JSON.stringify(s.choices),s.dlgTitle);await shot('unknown'+Date.now());}continue;}
        ev[key]=(ev[key]||0)+1;
        if(DEBUG||ev[key]==1)log(`D${DAYS-s.left}`,key,isDeal?`price ${s.offerProp} face ${s.face?.slice(-8)} ${s.speaker}`:'');
        const sig=JSON.stringify([s.choices.map(x=>x.id+x.dis),s.offerProp,s.dlgTitle]);
        await click(`[data-choice="${c}"],[data-customer-reply="${c}"]`);
        for(let k=0;k<16;k++){await sleep(250);const n=await snap();if(!n||JSON.stringify([n.choices.map(x=>x.id+x.dis),n.offerProp,n.dlgTitle])!==sig)break;}
        continue;
      }
      unk=0;
      if(s.talkNext){await click('[data-talk-next]');await sleep(150);continue;}
      // run finished?
      const t=await body();
      if(s.left===0||/最終資產|結業結算|本局結束|Final/.test(t)&&s.left<=1){
        await sleep(2500);done=true;break;
      }
      // other overlay buttons (result dialogs etc.)
      if(s.dlgTitle||s.dlgText){
        const b=s.btns.find(x=>/^(|data-action)?\|?(知道了|好|繼續|確定|關閉|OK|Continue|Close|Got it)/.test(x.split('|')[1]||''));
        // result dialogs (future-person prophecy / auction result) block the clock until dismissed
        let okd=await click('#shop-result-dialog[open] [data-cc-result-ok]');
        if(!okd)okd=await click('dialog[open] button:text-is("知道了")');
        if(!okd){log('dialog',s.dlgTitle,'|',s.dlgText?.slice(0,120),'| btns',s.btns.join(';'));await shot('dlg'+Date.now());await sleep(1500);}
        else {await sleep(300);const n=await snap();if(n&&(n.dlgTitle||n.dlgText))log('DLG still open after click',okd,n.dlgTitle,'choices',JSON.stringify(n.choices),'talk',n.talkNext);}
      }
      // keep the clock running
      if(s.playOn&&!s.playOn.dis&&s.playOn.pressed==='false'){await click('[data-action=play]');await sleep(300);}
      else if(s.resume){await click('.shop-resume');}
      if(s.left!=null&&s.net){const dd=DAYS-s.left;if(dd>=cpNext){const nv=+s.net.replace(/,/g,'');fs.appendFileSync('checkpoints.csv',[RKEY,dd,nv,(s.cash||'').replace(/,/g,''),handStock??''].join(',')+'\n');cpNext=(Math.floor(dd/50)+1)*50;
        const ab=ABANDON.find(([d,m])=>dd>=d&&dd<d+50&&nv<m);if(ab&&!abandoned){abandoned=dd+':'+nv;log('ABANDON at D'+dd,'net',nv,'<',ab[1]);}}}
      if(abandoned){const ok=await click('[data-action=reset]');await sleep(800);const ok2=await click('[data-action=confirm-reset]');await sleep(2500);log('reset clicked',ok,ok2);fs.appendFileSync(CSV,new Date().toISOString()+','+(WORKER?WORKER+'.':'')+run+',,,false,,'+STRAT+',abandoned@'+abandoned+' key='+RKEY+'\n');done='abandon';break;}
      if(s.left!==lastLeft){lastLeft=s.left;last=Date.now();if(Math.floor((DAYS-s.left)/100)!==Math.floor((DAYS-(lastLeftLog??DAYS))/100)||lastLeftLog==null){lastLeftLog=s.left;log(TAG+'day',DAYS-s.left);}}
      if(false){log('STALL >120s at left',s.left,s.btns.join(';'));await shot('stall');fs.appendFileSync(CSV,`${new Date().toISOString()},${WORKER?WORKER+'.':''}${run},,,,,stall@${DAYS-s.left}\n`);stopAll=true;break;}
    }
    if(done==='abandon')continue;
    if(!done)break;
    // --- result
    await shot('end'+run);
    const t=await body();
    fs.writeFileSync(`shots/end${run}.txt`,t);
    log('END screen text:',t.replace(/\s+/g,' ').slice(0,600));
    const m=(re)=>{const x=t.match(re);return x?money(x[0]):null;};
    const profit=m(/累計盈虧\s*[+\-−]?\$[\d,.]+/);const net=m(/資產淨值\s*\$[\d,.]+/);
    const neg=/累計盈虧\s*[-−]/.test(t);
    let saved=false;if(finishSeen){try{const rs=await finishSeen.response();saved=!!rs&&rs.ok();}catch{}}
    finishSeen=false;
    const warn=/不會計分/.test(t);if(warn)saved=false;
    fs.appendFileSync(CSV,`${new Date().toISOString()},${WORKER?WORKER+'.':''}${run},${profit==null?'':(neg?-profit:profit)},${net??''},${saved},${JSON.stringify(ev).replace(/,/g,';')},${STRAT},key=${RKEY}\n`);
    log('RUN',run,'profit',profit,'net',net,'saved?',saved);
    // go back to start screen for next run: handled by page.goto at loop head + UI buttons
  }
  await ctx.close();
}
async function parallel(){
  const {spawn,execSync}=await import('child_process');
  try{fs.unlinkSync('STOP');}catch{}
  const per=Math.ceil(RUNS/PAR);const procs=[];
  for(let i=1;i<=PAR;i++){
    const prof=workerProfile(i);
    if(!fs.existsSync(prof)){if(!fs.existsSync(BASE_PROFILE)){console.error('login profile not found: '+BASE_PROFILE+' - run npm run login first');process.exit(1);}fs.cpSync(BASE_PROFILE,prof,{recursive:true});}
    const args=['bot.mjs','--worker',String(i),'--profile',prof,'--runs',String(per),'--speed',SPEED,'--csv',CSV,'--hand-max',String(HAND_MAX)];
    for(const k of ['buy-max','sell-min','counter','late','late-band','future','hand-min','tag','abandon','always-counter','hand-big','hand-tries','fair-big','v13'])if(A.includes('--'+k))args.push('--'+k,String(arg(k)));
    if(DEBUG)args.push('--debug');
    const c=spawn('node',args,{env:{...process.env,WTAG:String(i)},stdio:'inherit'});
    procs.push(new Promise(r=>c.on('exit',r)));
    await sleep(6000); // stagger starts
  }
  await Promise.all(procs);
}
(PAR>1&&!WORKER?parallel():main()).catch(e=>{console.error(e);process.exit(1);});
