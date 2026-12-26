/* UpcycleAI screens (Yousef Hany). Uses the backend API when the backend serves this page at /app/,
   and a copy of the same data everywhere else. Follows docs/API_GUIDE_frontend.md. */
{
const LIVE=/^\/app(\/|$)/.test(location.pathname);
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const MATS=['Plastic','Cardboard','Glass','Metal','Fabric','Paper','Wood'];
const day=d=>d?new Date(String(d).slice(0,10)+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'not checked';

/* ---------- data: live API or local copy ---------- */
class ApiError extends Error{constructor(s,m){super(m);this.status=s}}
let demoDown=false,seed=structuredClone(SEED);
const http=async(path,opt)=>{let r;try{r=await fetch(path,opt)}catch{throw new ApiError(0,'No connection. Please try again.')}
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new ApiError(r.status,r.status==400&&d.detail?'Something in the form is not valid.':typeof d.error=='string'?d.error:''||'Something went wrong.');return{...d,stale:r.headers.get('X-Data-Stale')==='1'}};
const km=(a,b,c,d)=>{const R=x=>x*Math.PI/180,h=Math.sin(R(c-a)/2)**2+Math.cos(R(a))*Math.cos(R(c))*Math.sin(R(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const local={ // same rules as app/matching.py
  rules:m=>({material:m,rules:seed.rules.filter(r=>r.material===m),general:seed.rules.filter(r=>!r.material)}),
  places:({material,action,lat,lon})=>{if(demoDown)throw new ApiError(503,'Could not load places. Please try again.');
    const T={recycle:['centre','collector'],sell:['collector','buyer']}[action];let L=seed.places.filter(p=>T.includes(p.type)&&p.accepts.includes(material));
    if(lat==null)L=L.map(p=>({...p,distance_km:null})).sort((a,b)=>a.name.localeCompare(b.name));
    else L=L.map(p=>({...p,distance_km:Math.round(km(+lat.toFixed(3),+lon.toFixed(3),p.latitude,p.longitude)*10)/10})).filter(p=>p.distance_km<=20).sort((a,b)=>a.distance_km-b.distance_km||a.name.localeCompare(b.name));
    L=L.slice(0,20);return{material,action,location_used:lat!=null,count:L.length,places:L}}};
const API={
  rules:async m=>LIVE?http('/bin-rules?material='+encodeURIComponent(m)):local.rules(m),
  places:async b=>{if(demoDown)throw new ApiError(503,'Could not load places. Please try again.');return LIVE?http('/places/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}):local.places(b)}};

/* admin calls: the token stays in this variable only, so it is gone when the tab closes */
let token=null,canCreate=!LIVE,adminHere=true;
const send=(method,path,body)=>http(path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
const loadAdmin=async()=>{const [p,...r]=await Promise.all([fetch('/admin/places',{headers:{Authorization:'Bearer '+token}}).then(async x=>{if(!x.ok)throw new ApiError(x.status,'Please log in again.');return x.json()}),...MATS.map(m=>http('/bin-rules?material='+m.toLowerCase()))]);
  seed={places:p,rules:[...r.flatMap(x=>x.rules),...r[0].general]}};
const today=()=>new Date().toLocaleDateString('en-CA');

/* ---------- state ---------- */
const FROM=[["Taylor's Lakeside",3.0639,101.6167],['SS15',3.078331,101.586417],['IOI Mall Puchong',3.045938,101.61822]];
const ACT={Plastic:'upcycle',Cardboard:'recycle',Glass:'upcycle',Metal:'sell',Fabric:'keep',Wood:'upcycle',Paper:'recycle'};
const ACTT={upcycle:['Upcycle it','The top idea needs only basic tools.'],recycle:['Recycle it','Clean and dry, it can go to a place near you.'],sell:['Sell it','Collectors and buyers near you take this.'],keep:['Keep it','If it is still in good condition, keep using it.']};
let st={v:'photo',mat:'Plastic',img:SAMPLES.plastic,src:'model',top:[],ms:0,why:'',fail:false,pick:0,act:'recycle',loc:null,tab:'places',edit:null,q:'',auth:false,hist:[]};
let run=0,map,req=0;
const accounts=new Map; // demo accounts: memory only, never stored or sent. Same limits as app/auth.py: 12+ characters, 5 wrong tries lock for 15 minutes
const IC={back:'<path d="M15 5l-7 7 7 7"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',cam:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="4"/>',up:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',pin:'<path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'};
const ic=n=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const pc=p=>Math.min(99,Math.round(p*100)); // never claim full certainty
const total=x=>Math.round((x.f+x.c+x.s)/15*100);
const ranked=m=>IDEAS[m].map((x,i)=>({...x,i})).sort((a,b)=>total(b)-total(a)||a.i-b.i).slice(0,3);
const B=(t,a,p='')=>`<button class="btn ${p}" data-a="${esc(a)}">${t}</button>`;
const view=(c='')=>`<div class="view ${c}"><img src="${esc(st.img)}" alt="Your photo"></div>`;
const src=s=>{const m=String(s||'').match(/^(.*?):?\s*(https:\/\/\S+)$/);return m?`<a href="${esc(m[2])}" target="_blank" rel="noopener">${esc(m[1]||'Source')}</a>`:esc(s||'')};
const bars=L=>L.map(r=>`<div class="sc"><span>${r.material}</span><div class="bar"><i style="width:${r.p*100}%"></i></div><b>${pc(r.p)}%</b></div>`).join('');

/* ---------- screens ---------- */
const T={photo:'UpcycleAI',checking:'Checking photo',blurry:'Photo not clear',low:'Not sure yet',choose:'Choose material',result:'Your item',ideas:'Top 3 ideas',steps:'How to make it',rate:'Rate this idea',where:'Nearby places',places:'Nearby places',login:'Admin login',signup:'Create account',admin:'Manage data',done:'All done'};
const STEP={photo:0,checking:0,blurry:0,low:0,choose:0,result:0,ideas:1,steps:1,rate:1,done:1,where:2,places:2};
const S=[['plastic','Bottle'],['cardboard','Box'],['glass','Jar'],['metal','Tin can'],['fabric','Cloth'],['paper','Flyer']];
const V={
photo:()=>`<h1>What are you holding?</h1><p class="mut">Take one photo. We name the material, then show what to do with it.</p>
<label class="btn p">${ic('cam')}Take a photo<input id="cam" type="file" accept="image/*" capture="environment"></label>
<label class="btn">${ic('up')}Upload from gallery<input id="gal" type="file" accept="image/*"></label>
<h2>Or try one of these</h2><div class="shots">${S.map(s=>`<button class="shot" data-a="sample:${s[0]}"><img src="${SAMPLES[s[0]]}" alt=""><span>${s[1]}</span></button>`).join('')}</div>
${st.hist.length?`<h2>Checked just now</h2><div class="shots">${st.hist.map((h,i)=>`<button class="shot" data-a="again:${i}"><img src="${esc(h.img)}" alt=""><span>${h.mat}</span></button>`).join('')}</div>`:''}
<p class="mut sm">The photo is checked on this device and is not uploaded or saved.</p>`,
checking:()=>`${view('scan')}<h2>Checking your photo</h2><p class="mut" id="cm">Looking at sharpness and material.</p>${B('Cancel','go:photo')}`,
blurry:()=>`${view()}<div class="card warn"><h2>The photo is too ${st.why}</h2><p>${st.why=='dark'?'Move to better light or turn on the flash.':'Hold the phone still and move a little closer.'}</p></div>${B('Retake photo','go:photo','p')}${B('Choose the material myself','go:choose')}`,
low:()=>{const t=st.top.slice(0,3);return `${view()}<div class="card warn"><h2>${t.length?`We are only ${pc(t[0].p)}% sure`:'We could not check this photo'}</h2><p>${t.length?'Is it one of these?':'You can still choose the material by hand.'}</p>${t.length?`<div class="chips">${t.map(r=>`<button class="chip" data-a="hand:${r.material}">${r.material} ${pc(r.p)}%</button>`).join('')}</div>`:''}</div>${B('Retake photo','go:photo','p')}${B('Something else','go:choose')}`},
choose:()=>`<h1>What is it made of?</h1><p class="mut">Pick the closest match. The photo check cannot recognise wood yet.</p><div class="two">${MATS.map(m=>B(m,'hand:'+m)).join('')}</div>`,
result:()=>`${view()}<div class="row"><div><p class="mut sm">Material</p><h1>${st.mat}</h1></div><div style="text-align:right"><p class="mut sm">${st.src=='hand'?'Chosen by you':'Confidence'}</p>${st.src=='hand'?'':`<b style="font-size:24px">${pc(st.top[0].p)}%</b>`}</div></div>
${st.src=='hand'?'':`<details><summary>Why this answer?</summary><div style="display:grid;gap:8px">${bars(st.top.slice(0,3))}<p class="mut sm">Checked in ${(st.ms/1000).toFixed(1)} seconds on this device.</p></div></details>`}
<div id="rules" class="card" aria-live="polite"><p class="mut">Loading the bin rule</p></div>
${B('See reuse ideas','go:ideas','p')}${B('Find places to take it','find:recycle')}<button class="btn t" data-a="go:choose">Wrong material? Change it</button>`,
ideas:()=>{const a=ACT[st.mat],r=ranked(st.mat);return `${st.fail?'<div class="card warn"><h3>Live ideas are not available</h3><p class="sm">These come straight from the idea bank.</p></div>':''}
<div class="card rec"><p class="sm" style="font-weight:600">Recommended for ${st.mat.toLowerCase()}</p><h2>${ACTT[a][0]}</h2><p>${ACTT[a][1]}</p>${B(a=='upcycle'?'Start idea 1':a=='keep'?'Keep it':'Show places','act:'+a)}</div>
${r.map((x,i)=>`<article class="card"><div class="row"><span class="rank">${i+1}</span><h3 class="g">${esc(x.n)}</h3><b>${total(x)}<span class="mut sm">/100</span></b></div><p>${esc(x.why)}</p>${[['Feasibility',x.f],['Low cost',x.c],['Sustainability',x.s]].map(q=>`<div class="sc"><span>${q[0]}</span><div class="bar"><i style="width:${q[1]*20}%"></i></div><b>${q[1]}/5</b></div>`).join('')}<p class="sm"><b style="color:var(--amber)">Safety:</b> ${esc(x.safe)}</p>${B('See steps','pick:'+x.i)}</article>`).join('')}
<h2>Or do something else</h2><div class="two">${['recycle','sell','keep','upcycle'].filter(k=>k!=a).map(k=>B(ACTT[k][0],'act:'+k)).join('')}</div><p class="mut sm">Sample ideas and scores</p>`},
steps:()=>{const x=IDEAS[st.mat][st.pick];return `<h1>${esc(x.n)}</h1><div class="card warn"><h3>Before you start</h3><p>${esc(x.safe)}</p></div><div class="card"><h3>Steps</h3><ol>${x.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol></div>${B('I made this','go:done','p')}${B('Rate this idea','go:rate')}`},
rate:()=>`<h1>${esc(IDEAS[st.mat][st.pick].n)}</h1><p class="mut">1 is poor, 5 is excellent.</p><form id="rf" style="display:grid;gap:16px">${['Feasibility','Low cost','Sustainability','Safety'].map((q,k)=>`<fieldset><legend>${q}</legend><div class="r5">${[1,2,3,4,5].map(n=>`<label><input type="radio" name="q${k}" value="${n}" id="q${k}${n}"><span>${n}</span></label>`).join('')}</div></fieldset>`).join('')}<p id="re" class="err" role="alert"></p><button class="btn p">Send rating</button></form>`,
done:()=>`${view()}<h1>One less item in the bin</h1><p class="mut">Your ${st.mat.toLowerCase()} item stays in use.</p>${B('Check another item','go:photo','p')}${B('Rate the idea','go:rate')}`,
where:()=>`<h1>Where are you starting from?</h1><p class="mut">We use this only to sort places by distance. It is rounded to about 100 metres and is not saved.</p>${(LIVE?isSecureContext:location.protocol=='https:'&&self===top)?B(ic('pin')+'Use my location','gps','p'):''}${FROM.map((f,i)=>B(esc(f[0]),'from:'+i)).join('')}<button class="btn t" data-a="from:none">Skip, show all places by name</button><p id="ge" class="err" role="alert"></p>`,
places:()=>`<div class="two" role="group" aria-label="Action">${['recycle','sell'].map(a=>`<button class="chip" aria-pressed="${a==st.act}" data-a="action:${a}">${a=='sell'?'Sell':'Recycle'}</button>`).join('')}</div>
<div class="row"><p class="g"><b>${st.mat}</b> <span class="mut">from ${esc(st.loc?st.loc[0]:'the whole pilot area')}</span></p><button class="btn t" style="width:auto" data-a="go:where">Change</button></div>
<div id="map" role="region" aria-label="Map of places"></div><div id="list" style="display:grid;gap:14px" aria-live="polite"><p class="mut">Loading places</p></div>`,
login:()=>!adminHere?`<h1>Admin is on the laptop</h1><p class="mut">For safety, you can log in only on the computer that runs the project.</p>${B('Back to the app','go:photo','p')}`:`<h1>Log in</h1><p class="mut">Only the project team can change bin rules and places.</p><form id="lf" class="card"><label class="f">Username<input id="lu" maxlength="40" autocomplete="off" autocapitalize="none" value="${esc(st.user||'')}"></label><label class="f">Password<input id="lp" type="password" maxlength="72" autocomplete="off"></label><p id="le" class="err" role="alert"></p><button class="btn p">Log in</button></form>${canCreate?`<p class="mut" style="text-align:center">No account yet?</p>${B('Create account','go:signup')}`:''}${LIVE?(canCreate?'':'<p class="mut sm">Forgot the password? See START_HERE.md.</p>'):B('Open demo admin without an account','auth','t')}`,
signup:()=>`<h1>Create account</h1><p class="mut">${LIVE?'This is the first admin account for this project. It is saved in the database on this computer, with the password scrambled.':'This is a demo account. It works until you reload the page and is not sent anywhere, so do not use a password you use elsewhere.'}</p><form id="sf" class="card"><label class="f">Username<input id="su" maxlength="40" autocomplete="off" autocapitalize="none"></label><label class="f">Password<input id="sp" type="password" maxlength="72" autocomplete="off" aria-describedby="sh"></label><p id="sh" class="mut sm">At least 12 characters</p><label class="f">Type the password again<input id="sp2" type="password" maxlength="72" autocomplete="off"></label><p id="se" class="err" role="alert"></p><button class="btn p">Create account</button></form>${B('I already have an account','go:login','t')}`,
admin:()=>{const t=st.tab,e=st.edit;let h=`<div class="chips" role="group" aria-label="Table">${[['places','Places'],['rules','Bin rules']].map(x=>`<button class="chip" aria-pressed="${t==x[0]}" data-a="tab:${x[0]}">${x[1]}</button>`).join('')}<button class="chip" data-a="logout">Log out</button></div>${LIVE?'<p class="sm"><a href="/admin-ui/" target="_blank" rel="noopener">Add or delete places in the full admin screen</a></p>':''}`;
if(e!=null){if(t=='rules'){const r=seed.rules.find(r=>r.rule_id==e);return h+`<form id="ef" class="card"><h2>${esc(r.material||'Every material')}</h2><label class="f">Bin type<input id="e0" maxlength="60" value="${esc(r.bin_type)}"></label><label class="f">Rule<textarea id="e1" rows="7" maxlength="2000">${esc(r.rule_text)}</textarea></label><p id="ee" class="err" role="alert"></p><button class="btn p">Save rule</button>${B('Cancel','edit:','').replace('<button','<button type="button"')}</form>`}
const p=seed.places.find(p=>p.place_id==e);return h+`<form id="ef" class="card"><h2>Edit place ${p.place_id}</h2><label class="f">Name<input id="e0" maxlength="120" value="${esc(p.name)}"></label><label class="f">Opening hours<textarea id="e1" rows="3" maxlength="160">${esc(p.hours)}</textarea></label><fieldset><legend>Accepts</legend><div class="two">${MATS.map(m=>`<label><input type="checkbox" name="acc" value="${m.toLowerCase()}" ${p.accepts.includes(m.toLowerCase())?'checked':''}> ${m}</label>`).join('')}</div></fieldset><p id="ee" class="err" role="alert"></p><button class="btn p">Save place</button>${B('Cancel','edit:','').replace('<button','<button type="button"')}</form>`}
return h+(t=='rules'?seed.rules.map(r=>`<div class="card"><div class="row"><div class="g"><h3>${esc(r.material||'Every material')}</h3><p class="mut sm">${esc(r.bin_type)}</p></div><button class="chip" data-a="edit:${r.rule_id}">Edit</button></div></div>`).join(''):`<label class="f">Search<input id="aq" value="${esc(st.q)}" placeholder="Name or material"></label><div id="al" style="display:grid;gap:14px">${adminList()}</div>`)}
};
const adminList=()=>seed.places.filter(p=>(p.name+' '+p.accepts.join(' ')).toLowerCase().includes(st.q.toLowerCase())).map(p=>`<div class="card"><div class="row"><div class="g"><h3>${esc(p.name)}</h3><p class="mut sm">${esc(p.type)}, last checked ${day(p.verified_at)}</p></div><button class="chip" data-a="edit:${p.place_id}">Edit</button></div></div>`).join('')||'<p class="mut">No match.</p>';

/* ---------- after a screen is drawn ---------- */
const AFTER={
result:async()=>{const id=++req;try{const d=await API.rules(st.mat.toLowerCase());if(id!=req||!$('rules'))return;
  $('rules').innerHTML=d.rules.map(r=>`<h3>${esc(r.bin_type)}</h3><p>${esc(r.rule_text)}</p>`).join('')+d.general.map(r=>`<details><summary>${esc(r.bin_type)}</summary><p>${esc(r.rule_text)}</p></details>`).join('')+(d.rules[0]?`<p class="mut sm">${esc(d.rules[0].area)}, updated ${day(d.rules[0].updated_at)}. Source: ${src(d.rules[0].source)}</p>`:'<p>No rule for this material yet.</p>')+(d.stale?'<p class="sm err">Showing saved data; it may be a little out of date.</p>':'')}
  catch(e){if(id==req&&$('rules'))$('rules').innerHTML=`<h3>Bin rule not available</h3><p>${esc(e.message)}</p>${B('Try again','redraw')}`}},
places:async()=>{const id=++req,l=st.loc;map=L.map('map',{attributionControl:true,minZoom:10,maxZoom:18}).setView([3.055,101.605],13);map.attributionControl.setPrefix(false);
  L.imageOverlay('map.jpg',MAP_BOUNDS,{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  if(LIVE)L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(map);else{map.setMaxZoom(16);map.setMaxBounds(MAP_BOUNDS)}
  try{const body={material:st.mat.toLowerCase(),action:st.act};if(l){body.lat=l[1];body.lon=l[2]}
    const d=await API.places(body);if(id!=req||!$('list'))return;
    if(!d.count){$('list').innerHTML=`<div class="card warn"><h3>No place nearby takes this yet</h3><p>Check the bin rule, or try ${st.act=='sell'?'Recycle':'Sell'} above.</p></div>${B('Back to the bin rule','go:result')}`;if(l)map.setView([l[1],l[2]],13);return}
    const pts=[];if(l){L.marker([l[1],l[2]],{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[18,18]}),interactive:false}).addTo(map);pts.push([l[1],l[2]])}
    d.places.forEach((p,i)=>{const m=L.marker([p.latitude,p.longitude],{title:p.name,alt:p.name,icon:L.divIcon({className:'mk'+i,html:`<div class="pin"><b>${i+1}</b></div>`,iconSize:[30,30],iconAnchor:[15,34]})}).addTo(map).on('click',()=>select(i,true));if(!l||i<5)pts.push([p.latitude,p.longitude])});
    map.fitBounds(pts,{paddingTopLeft:[40,52],paddingBottomRight:[30,30],maxZoom:15,animate:false});V.pl=d.places;
    $('list').innerHTML=(d.stale?'<p class="err">Showing saved data; it may be a little out of date.</p>':'')+`<p class="mut sm">${d.count} places ${st.act=='sell'?'buy or collect':'accept'} ${st.mat.toLowerCase()}${l?', nearest first':', by name'}</p>`+d.places.map((p,i)=>{const tel=(p.contact||'').match(/\b(01\d-\d{3,4} ?\d{4}|0\d-\d{4} ?\d{4}|1[38]00-\d{2}-\d{4})\b/);
      return `<article class="card place" id="p${i}"><div class="row"><span class="rank">${i+1}</span><div class="g"><h3>${esc(p.name)}</h3><span class="tag">${{centre:'Recycling centre',collector:'Collector',buyer:'Buyer'}[p.type]||esc(p.type)}</span></div>${p.distance_km==null?'':`<b>${p.distance_km} km</b>`}</div><p class="sm">${esc(p.hours||'Hours not listed')}</p><details><summary>Address and contact</summary><div class="sm" style="display:grid;gap:6px"><p>${esc(p.address)}</p><p>${esc(p.contact||'Not listed')}</p><p>Accepts ${esc(p.accepts.join(', '))}</p></div></details><div class="${tel?'two':''}"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${+p.latitude},${+p.longitude}">Directions</a>${tel?`<a class="btn" href="tel:${tel[0].replace(/[^\d]/g,'')}">Call</a>`:''}</div><p class="mut sm">Last checked ${day(p.verified_at)}. Call before you go.</p></article>`}).join('')}
  catch(e){if(id==req&&$('list'))$('list').innerHTML=`<div class="card warn"><h3>${esc(e.message)}</h3><p>The bin rule still works without places.</p></div>${B('Try again','retry','p')}${B('Back to the bin rule','go:result')}`}}
};
const select=(i,scroll)=>{document.querySelectorAll('.place').forEach((e,k)=>e.classList.toggle('on',k==i));document.querySelectorAll('[class*=mk]').forEach(e=>e.classList.toggle('sel',e.classList.contains('mk'+i)));if(scroll)$('p'+i).scrollIntoView({block:'start',behavior:'smooth'})};
const toast=t=>{$('toast').textContent=t;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').textContent='',2600)};
const draw=()=>{const v=st.v;if(map){map.remove();map=null}
$('top').innerHTML=(v=='photo'?'':`<button class="ib" aria-label="Back" data-a="back">${ic('back')}</button>`)+`<b>${T[v]}</b>`+(v=='admin'||v=='login'||v=='signup'?'':`<button class="ib" aria-label="Admin" data-a="go:admin">${ic('user')}</button>`);
$('steps').style.display=v in STEP?'':'none';$('steps').innerHTML=['Identify','Decide','Connect'].map((s,i)=>`<li class="${i<=STEP[v]?'on':''}" ${i==STEP[v]?'aria-current="step"':''}>${s}</li>`).join('');
$('scr').innerHTML=V[v]();$('scr').scrollTop=0;AFTER[v]?.()};
const go=v=>{if(v!='checking')run++;if(v=='admin'&&!st.auth||v=='signup'&&!canCreate)v='login';st.v=v;draw();$('scr').focus({preventScroll:true});if(location.hash.slice(1)!=v)location.hash=v};

/* ---------- photo check ---------- */
const check=async url=>{demoDown=false;st.img=url;st.fail=false;go('checking');const id=++run,t0=performance.now();
  const img=new Image;let r;
  try{await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('photo'));img.src=url});
    r=await Classifier.classify(img)}catch(e){if(id!=run)return;if(e.message=='photo'){toast('This file is not a photo we can open.');return go('photo')}console.error(e);st.top=[];return go('low')}
  await new Promise(f=>setTimeout(f,Math.max(0,900-(performance.now()-t0))));if(id!=run)return;
  const k=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=img.naturalWidth*k;c.height=img.naturalHeight*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  if(url.startsWith('blob:')){st.img=c.toDataURL('image/jpeg',.8);URL.revokeObjectURL(url)}
  st.top=r.results;st.ms=r.ms||0;
  if(!r.quality.ok){st.why=r.quality.why;return go('blurry')}
  if(r.results[0].p<Classifier.MIN)return go('low');
  setMat(r.results[0].material,'model')};
const setMat=(m,s)=>{st.mat=m;st.src=s;st.pick=ranked(m)[0].i;st.act=ACT[m]=='sell'?'sell':'recycle';st.hist=[{mat:m,img:st.img},...st.hist.filter(h=>h.img!=st.img)].slice(0,3);go('result')};

/* ---------- actions ---------- */
const BACK={checking:'photo',blurry:'photo',low:'photo',choose:'photo',result:'photo',ideas:'result',steps:'ideas',rate:'steps',done:'ideas',where:'result',places:'where',login:'photo',signup:'login',admin:'photo'};
const A={go,redraw:draw,back:()=>{if(st.v=='admin'&&st.edit!=null){st.edit=null;return draw()}go(BACK[st.v])},sample:n=>check(SAMPLES[n]),again:i=>{const h=st.hist[i];st.img=h.img;setMat(h.mat,'hand')},hand:m=>setMat(m,'hand'),pick:i=>{st.pick=+i;go('steps')},
act:a=>a=='upcycle'?A.pick(ranked(st.mat)[0].i):a=='keep'?go('done'):A.find(a),find:a=>{st.act=a;go(st.loc?'places':'where')},action:a=>{st.act=a;draw()},
from:i=>{st.loc=i=='none'?null:FROM[i];go('places')},gps:()=>{$('ge').textContent='';if(!navigator.geolocation)return $('ge').textContent='This browser cannot share a location. Choose a starting point.';navigator.geolocation.getCurrentPosition(p=>{st.loc=['your location',p.coords.latitude,p.coords.longitude];go('places')},()=>{if($('ge'))$('ge').textContent='Location is off. Choose a starting point, or skip.'},{timeout:8000})},
retry:()=>{demoDown=false;draw()},auth:()=>{st.auth=true;go('admin')},logout:()=>{token=null;st.auth=false;st.edit=null;go('login');toast('Logged out.')},tab:t=>{st.tab=t;st.edit=null;draw()},edit:i=>{st.edit=i===''?null:+i;draw()},
demo:async k=>{if(innerWidth<=820)scrollTo(0,0);if(k=='admin')return go('admin');if(k=='down'){st.img=SAMPLES.metal;st.mat='Metal';st.act='recycle';st.loc=FROM[0];demoDown=true;return go('places')}
  await check(SAMPLES[{ok:'plastic',low:'unsure',blurry:'blurry',fail:'glass',sell:'metal'}[k]]);if(k=='fail'&&st.v=='result'){st.fail=true;go('ideas')}}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const i=b.dataset.a.indexOf(':'),k=i<0?b.dataset.a:b.dataset.a.slice(0,i);A[k](i<0?undefined:b.dataset.a.slice(i+1))});
document.addEventListener('change',e=>{const t=e.target;if((t.id=='cam'||t.id=='gal')&&t.files[0]){if(!t.files[0].type.startsWith('image/'))return toast('Please choose a photo.');check(URL.createObjectURL(t.files[0]))}});
document.addEventListener('input',e=>{if(e.target.id=='aq'){st.q=e.target.value;$('al').innerHTML=adminList()}});
const signup=async()=>{const u=$('su').value.trim(),p=$('sp').value,m=!u?'Choose a username.':!/^[\w.-]+$/.test(u)?'Use letters, numbers, dots or dashes in the username.':accounts.has(u.toLowerCase())?'That username is taken.':p.length<12?`Use at least 12 characters (${p.length} so far).`:p!==$('sp2').value?'The passwords do not match.':'';
  if(m)return $('se').textContent=m;
  if(LIVE){try{await send('POST','/setup/admin',{username:u,password:p})}catch(e){return $('se').textContent=e.message}canCreate=false;st.user=u;go('login');$('lp').focus();return toast('Account created. Now log in.')}
  accounts.set(u.toLowerCase(),{p,bad:0,until:0});st.user=u;go('login');$('lp').focus();toast('Account created. Now log in.')};
const login=async()=>{if(LIVE){const u=$('lu').value.trim(),p=$('lp').value;st.user=u;if(!u||!p)return $('le').textContent='Type your username and password.';
  try{token=(await send('POST','/admin/login',{username:u,password:p})).access_token;await loadAdmin();st.auth=true;go('admin');toast('Logged in as '+u)}catch(e){token=null;$('le').textContent=e.message;$('lp').value=''}return}
  const a=accounts.get($('lu').value.trim().toLowerCase()),p=$('lp').value;st.user=$('lu').value.trim();$('lp').value='';
  if(a&&Date.now()>=a.until&&a.p===p){a.bad=0;A.auth();return toast('Logged in as '+st.user)}
  if(a&&Date.now()>=a.until&&++a.bad>=5){a.bad=0;a.until=Date.now()+9e5}
  $('le').textContent=accounts.size?'Wrong username or password, or the account is locked. Try again later.':'There is no account yet. Press Create account first.'};
document.addEventListener('submit',async e=>{e.preventDefault();if(e.target.id=='sf')return signup();if(e.target.id=='lf')return login();if(e.target.id=='rf'){const n=e.target.querySelectorAll('input:checked').length;if(n<4){$('re').textContent=`Please answer all 4 (${4-n} left).`;return}toast('Thank you. Ratings are not saved in this prototype.');return go('ideas')}
  const a=$('e0').value.trim(),b=$('e1').value.trim();if(!a||!b){$('ee').textContent='Please fill in every field.';return}
  if(LIVE){const f=e.target,acc=[...f.querySelectorAll('[name=acc]:checked')].map(c=>c.value);if(st.tab=='places'&&!acc.length){$('ee').textContent='Tick at least one material.';return}
    try{if(st.tab=='rules'){const x=seed.rules.find(r=>r.rule_id==st.edit);await send('PUT','/admin/bin-rules/'+x.rule_id,{material:x.material,bin_type:a,rule_text:b,area:x.area,source:x.source})}
      else{const x=seed.places.find(p=>p.place_id==st.edit);await send('PUT','/admin/places/'+x.place_id,{name:a,type:x.type,address:x.address,latitude:x.latitude,longitude:x.longitude,contact:x.contact,hours:b,source:x.source,verified_at:today(),accepts:acc})}
      await loadAdmin();st.edit=null;draw();toast('Saved in the database.')}
    catch(err){if(err.status==401){A.logout();toast('Your session ended. Please log in again.')}else if($('ee'))$('ee').textContent=err.message}return}
  if(st.tab=='rules')Object.assign(seed.rules.find(r=>r.rule_id==st.edit),{bin_type:a,rule_text:b,updated_at:today()});
  else{const acc=[...e.target.querySelectorAll('[name=acc]:checked')].map(c=>c.value);if(!acc.length){$('ee').textContent='Tick at least one material.';return}Object.assign(seed.places.find(p=>p.place_id==st.edit),{name:a,hours:b,accepts:acc,verified_at:today()})}
  st.edit=null;draw();toast('Saved. The app shows the change now.')});
if(!LIVE&&self===top&&'serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
addEventListener('hashchange',()=>{const h=location.hash.slice(1)||'photo';if(T[h]&&h!=st.v)go(h=='checking'||h=='low'||h=='blurry'?'photo':h)});

$('mode').textContent=LIVE?'Connected to the UpcycleAI backend. Bin rules, places, accounts and admin edits come from its database.':'Take a photo, or start from one of these situations for the demo. Bin rules and places are a copy of the backend data.';
$('demo').innerHTML=[['Clear photo','The model names the material','ok'],['Unclear item','The model is unsure and offers its best guesses','low'],['Blurry photo','The quality check asks for a retake','blurry'],['AI ideas fail','Ideas come straight from the idea bank','fail'],['Metal to sell','The recommendation leads to buyers','sell'],['Places database down',(LIVE?'Simulated: a':'A')+' clear message and a retry button','down'],['Admin',LIVE?'Create your account, then change a place or rule':'Change a place or rule, then see it in the app','admin']].map(d=>`<button class="chip" data-a="demo:${d[2]}">${d[0]}<small>${d[1]}</small></button>`).join('');
if(LIVE)http('/setup/status').then(d=>{canCreate=d.can_create;adminHere=d.admin_here!==false;if(st.v=='login')draw()}).catch(()=>{});
const h=self.claude?.hot;h?.snapshot?.(()=>({st,seed}));
const boot=d=>{if(d?.st){st=d.st;seed=d.seed}const k=location.hash.slice(1);if(T[k])st.v=k;if(LIVE)st.auth=false;if(st.v=='admin'&&!st.auth||st.v=='signup'&&!canCreate)st.v='login';if(['checking','low','blurry'].includes(st.v)||st.v=='result'&&st.src=='model'&&!st.top.length)st.v='photo';draw();setTimeout(()=>Classifier.load().catch(()=>{}),600)};
h?.ready?h.ready(boot):boot(h?.data);
}
