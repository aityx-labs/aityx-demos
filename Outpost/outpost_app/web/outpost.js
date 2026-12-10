(()=>{
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const HOURS=["8 PM","10 PM","Midnight","2 AM","4 AM","6 AM"];
// The weather of the first ten nights; after night 10 the weather of nights 6 to 10 comes round again.
const WEATHER=[
  {name:"Village",text:"Four blocks and a few streetlights. Learn the ropes.",sun:8,wind:[2,2,1,1,2,2]},
  {name:"Town",text:"A hospital opens tonight. It must never go dark.",sun:7,wind:[2,1,1,1,1,2]},
  {name:"Industry",text:"A factory arrives. It grows your battery, but it is hungry.",sun:7,wind:[2,2,1,1,1,2]},
  {name:"Storm",text:"Clouds all day, strong wind all night.",sun:3,wind:[5,6,6,5,4,3],wx:"storm"},
  {name:"Winter",text:"The longest, coldest night.",sun:5,wind:[2,2,1,1,2,2],wx:"snow"},
  {name:"Autumn",text:"A calm autumn night: no wind at all.",sun:6,wind:[0,0,0,0,0,0],wx:"autumn"},
  {name:"Storm",text:"A storm rolls in over the new blocks.",sun:3,wind:[4,5,5,4,3,3],wx:"storm"},
  {name:"Still night",text:"A hot, still night: no wind at all.",sun:6,wind:[0,0,0,0,0,0]},
  {name:"Snow",text:"Snow again, and little sun.",sun:4,wind:[2,2,1,1,2,2],wx:"snow"},
  {name:"Heavy storm",text:"A heavy storm and little sun.",sun:3,wind:[4,4,3,3,3,2],wx:"storm"}];
const GRID0=2, GROW_EVERY=5;   // the city is a grid of blocks: 2 x 2, one more row and column every 5 nights
// The city gets a little more chaotic every night, the same way in every game:
// party hours (one row, one hour: each of its blocks uses one more), 1 on night 3 and one more every 2 nights;
// and from night 5 the wind swings around the usual: up to ±1 an hour, ±1 more every 4 nights (calm nights stay calm).
const PARTY_FROM=3, PARTY_EVERY=2, SWING_FROM=5, SWING_EVERY=4;
const mix=(a,b)=>{ let x=Math.imul(a+1,2654435761)^Math.imul(b+1,40503); x^=x>>>15; x=Math.imul(x,2246822507); x^=x>>>13; x=Math.imul(x,3266489909); x^=x>>>16; return x>>>0; };
const partiesOn=n=>n<PARTY_FROM?0:1+Math.floor((n-PARTY_FROM)/PARTY_EVERY), swingOn=n=>n<SWING_FROM?0:1+Math.floor((n-SWING_FROM)/SWING_EVERY);
const PHASES=[];
// night n+1: its weather, the size of the city, what stands in it, and its party hours
function ensurePhase(n){ while(PHASES.length<=n){ const i=PHASES.length, nt=i+1; let w=i; while(w>=10) w-=5; const W=WEATHER[w];
  const rows=GRID0+Math.floor(i/GROW_EVERY), grew=i>0&&i%GROW_EVERY===0, sw=swingOn(nt), calm=W.wind.every(x=>x===0);
  const wind=W.wind.map((x,h)=>calm||!sw?x:Math.max(0,x+mix(nt,h)%(2*sw+1)-sw));
  const cells=[]; for(let r=1;r<=rows;r++) for(let h=0;h<6;h++) cells.push([r,h]);
  cells.sort((a,b)=>mix(nt,a[0]*10+a[1]+300)-mix(nt,b[0]*10+b[1]+300));
  const party=cells.slice(0,Math.min(cells.length,partiesOn(nt))).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);   // [row, hour index]
  PHASES.push({name:W.name,text:grew?`The city grows a row and a column: ${rows} × ${rows} blocks. ${W.text}`:W.text,sun:W.sun,wind,swing:calm?0:sw,party,wx:W.wx||"clear",
    rows,blocks:rows*rows,grew,has_lights:true,has_hospital:i>=1,has_factory:i>=2}); } return PHASES[n]; }
// 1 where a row has a party in an hour: row 1's six hours, then row 2's, ... (what aityx reads as "parties")
const partyFlags=P=>Array.from({length:P.rows*6},(_,k)=>P.party.some(([r,h])=>r===Math.floor(k/6)+1&&h===k%6)?1:0);
ensurePhase(9);
const START={panels:5,capacity:90,turbines:0};
const BUILDS={panel:{name:"Solar panel",what:"Stores 5 × sunlight by day"},battery:{name:"Battery",what:"+30 storage for the night"},turbine:{name:"Wind turbine",what:"Adds the wind, every hour"}};
const PASS=70;   // approval needed at dawn to pass the night
const FACTORY_STORAGE=4;   // battery storage gained for each hour the factory runs
const ROOM={panel:15,turbine:7};   // the most the city has room for (batteries: no limit)
const hasRoom=(k,city)=>!ROOM[k]||city[k+"s"]<ROOM[k];
const ASK="What is the city building today?", GO="Confirm and start the night";   // asked every day; the button that starts the night once a build is picked
const ITEMS={lights:"Streetlights",factory:"Factory"};
const label=it=>ITEMS[it]||"Row "+it.slice(3);   // row1, row2, ...: a row of blocks
const rowIds=n=>Array.from({length:n},(_,i)=>"row"+(i+1));
// the player's list with the rows of tonight's city: a new row joins the others, just before the first of them
function withRows(order,n){ const o=order.filter(it=>!/^row/.test(it)||+it.slice(3)<=n), have=o.filter(it=>/^row/.test(it)).length;
  const add=rowIds(n).slice(have); if(!add.length) return o; const at=o.findIndex(it=>/^row/.test(it)); return at<0?[...o,...add]:[...o.slice(0,at),...add.reverse(),...o.slice(at)]; }
const REC=window.OUTPOST_RECORDINGS||{};
let REC_MODE=/record/i.test(location.hash+location.search);
addEventListener("hashchange",()=>{REC_MODE=/record/i.test(location.hash+location.search);ui();});

/* ---------- the decision: the night, hour by hour. Every number on the page comes from here ---------- */
// One list: the hospital first, then the player's list from the last to go dark to the first. Each hour, power goes
// down the list, and nothing takes power that the ones before it will need in the hours left until morning, beyond
// what the wind brings in those hours. Each row of blocks is a line in the list.
const LOAD={hospital:"(if has_hospital then hospital_load else 0)",lights:"(if has_lights then lights_load else 0)",factory:"(if has_factory then factory_load else 0)"};
const WHO=it=>({hospital:"the hospital",lights:"the streetlights",factory:"the factory"})[it]||"row "+it.slice(3);
const HAS={hospital:"has_hospital",lights:"has_lights",factory:"has_factory"};
const loadAt=(it,h)=>/^row/.test(it)?`rows * h${h}_${it}_use`:LOAD[it];   // what an item uses in night hour h
function decision(rules,P){
  const n=(d,e,t="number")=>({type:t,desc:d,expr:String(e)});
  const serve=["hospital",...[...rules.order].reverse()];   // the hospital, then the last to go dark first
  const rows=rules.order.filter(it=>/^row/.test(it)).sort((a,b)=>a.slice(3)-b.slice(3));
  const who=list=>list.map(WHO).join(", ");
  const D={
    "panel_yield":n("Energy one panel stores per point of sunlight",5),"battery_step":n("Storage one battery adds",30),
    "room_panels":n("Most solar panels the city has room for",ROOM.panel),"room_turbines":n("Most wind turbines the city has room for",ROOM.turbine),
    "block_load":n("Energy one block uses per night hour",3),"party_extra":n("Energy one block uses on top in its row's party hour",1),"lights_load":n("Energy the streetlights use per hour",3),
    "hospital_load":n("Energy the hospital uses per hour",4),"factory_load":n("Energy the factory uses per hour",6),
    "lights_dark_penalty":n("Approval lost per hour of dark streetlights",3),
    "factory_storage":n("Battery storage the city gains for each hour the factory runs",FACTORY_STORAGE),"pass_approval":n("Approval needed to pass the night",PASS),
    "blocks":n("Blocks in the city: rows x rows","rows * rows"),"block_hours":n("Block-hours in the night: every block, each of the 6 hours","blocks * 6"),
    "panels_now":{type:"number",desc:"Panels after today's build, up to the room there is",expr:"min(room_panels, panels + (if build = \"panel\" then 1 else 0))"},
    "turbines_now":{type:"number",desc:"Turbines after today's build, up to the room there is",expr:"min(room_turbines, turbines + (if build = \"turbine\" then 1 else 0))"},
    "capacity_now":{type:"number",desc:"Battery capacity after today's build",expr:"capacity + (if build = \"battery\" then battery_step else 0)"},
    "dusk_battery":{type:"number",desc:"Energy stored at dusk: what the panels made by day, up to capacity",expr:"min(capacity_now, panels_now * sun * panel_yield)"}
  };
  // what one block of each row uses in each hour: more in that row's party hours
  for(let h=1;h<=6;h++) rows.forEach(r=>{ D[`h${h}_${r}_use`]={type:"number",desc:`Energy one block of ${WHO(r)} uses in hour ${h}`,expr:`block_load + party_extra * parties[${(+r.slice(3)-1)*6+h}]`}; });
  for(let h=1;h<=6;h++){
    const p=`h${h}_`, prev=h===1?"dusk_battery":`h${h-1}_left`;
    D[p+"avail"]={type:"number",desc:`Energy available in night hour ${h}: battery plus wind`,expr:`${prev} + wind[${h}] * turbines_now`};
    let cur=p+"avail";
    serve.forEach((it,i)=>{
      let res="0";
      if(i&&h<6){ res=p+it+"_reserve";
        D[res]={type:"number",desc:`Energy ${WHO(it)} must leave in hour ${h} for ${who(serve.slice(0,i))} until morning, beyond the wind`,expr:Array.from({length:6-h},(_,q)=>`max(0, ${serve.slice(0,i).map(x=>loadAt(x,h+q+1)).join(" + ")} - wind[${h+q+1}] * turbines_now)`).join(" + ")}; }
      if(/^row/.test(it)){
        D[p+it+"_lit"]={type:"number",desc:`Blocks of ${WHO(it)} with power in hour ${h}`,expr:`max(0, min(rows, floor((${cur} - ${res}) / ${p}${it}_use)))`};
        D[p+"after_"+it]={type:"number",desc:`Energy left in hour ${h} after ${WHO(it)}`,expr:`${cur} - ${p}${it}_lit * ${p}${it}_use`};
      } else {
        D[p+it+"_on"]={type:"boolean",desc:`${({hospital:"Hospital",lights:"Streetlights",factory:"Factory"})[it]} on in hour ${h}`,expr:`${HAS[it]} and ${cur} - ${it}_load >= ${res}`};
        D[p+"after_"+it]={type:"number",desc:`Energy left in hour ${h} after ${WHO(it)}`,expr:`${cur} - (if ${p}${it}_on then ${it}_load else 0)`};
      }
      cur=p+"after_"+it;
    });
    D[p+"left"]={type:"number",desc:`Energy stored after hour ${h}`,expr:`min(capacity_now, ${cur})`};
    D[p+"blocks_lit"]={type:"number",desc:`Blocks with power in hour ${h}`,expr:rows.map(r=>`${p}${r}_lit`).join(" + ")};
    D[p+"lights_dark"]={type:"number",desc:`1 if the streetlights were dark in hour ${h}`,expr:`if has_lights and not(${p}lights_on) then 1 else 0`};
    D[p+"approval"]={type:"number",desc:`Approval so far, after hour ${h}`,expr:`max(0, floor(100 * (block_hours - (${Array.from({length:h},(_,k)=>`(blocks - h${k+1}_blocks_lit)`).join(" + ")})) / block_hours) - (${Array.from({length:h},(_,k)=>`h${k+1}_lights_dark`).join(" + ")}) * lights_dark_penalty)`};
  }
  const H=[1,2,3,4,5,6];
  Object.assign(D,{
    "dark_block_hours":{type:"number",desc:"Block-hours spent in the dark",expr:H.map(h=>`(blocks - h${h}_blocks_lit)`).join(" + ")},
    "dark_light_hours":{type:"number",desc:"Hours the streetlights were dark",expr:H.map(h=>`h${h}_lights_dark`).join(" + ")},
    "hospital_failed":{type:"boolean",desc:"Did the hospital go dark at any hour?",expr:`has_hospital and not(${H.map(h=>`h${h}_hospital_on`).join(" and ")})`},
    "factory_hours":{type:"number",desc:"Hours the factory ran tonight",expr:H.map(h=>`(if h${h}_factory_on then 1 else 0)`).join(" + ")},
    "approval":{type:"number",desc:"City approval at dawn, 0 to 100: the share of the night's block-hours that had power, less the dark streetlight hours",expr:"max(0, min(100, floor(100 * (block_hours - dark_block_hours) / block_hours) - dark_light_hours * lights_dark_penalty))"},
    "passed":{type:"boolean",desc:"The city made it: the hospital never went dark and approval stayed at or above the bar",expr:"not(hospital_failed) and approval >= pass_approval"},
    "hours":{type:["Hour"],desc:"Each night hour, for drawing",expr:"["+H.map(h=>`{hour: ${h}, available: h${h}_avail, hospital_on: h${h}_hospital_on, lights_on: h${h}_lights_on, factory_on: h${h}_factory_on, blocks_lit: h${h}_blocks_lit, battery: h${h}_left, approval: h${h}_approval}`).join(", ")+"]"},
    "lit_by_row":{type:["RowHour"],desc:"Blocks with power in each row, each hour, for drawing",expr:"["+H.flatMap(h=>rows.map(r=>`{hour: ${h}, row: ${r.slice(3)}, lit: h${h}_${r}_lit}`)).join(", ")+"]"},
    "city_next":{type:"City",desc:"What the city keeps for the next night",expr:"{panels: panels_now, capacity: capacity_now + factory_hours * factory_storage, turbines: turbines_now}"},
    "lines":{type:["Line"],desc:"The night, line by line, with the rule behind each",expr:"[{label: \"Battery at dusk\", value: dusk_battery, why: string(panels_now) + \" panels x sunlight \" + string(sun) + \" x \" + string(panel_yield) + \", up to \" + string(capacity_now)}, {label: \"Wind over the night\", value: (wind[1] + wind[2] + wind[3] + wind[4] + wind[5] + wind[6]) * turbines_now, why: (if turbines_now = 1 then \"1 turbine\" else string(turbines_now) + \" turbines\")}, {label: \"Block-hours in the dark\", value: dark_block_hours, why: \"Of \" + string(block_hours) + \" tonight (\" + string(blocks) + \" blocks x 6 hours). Approval is the share that had power\"}, {label: \"Streetlight hours in the dark\", value: dark_light_hours, why: \"Each costs \" + string(lights_dark_penalty) + \" approval\"}, {label: \"Factory hours\", value: factory_hours, why: if has_factory then \"Only when the hospital and what is below it on your list have their power until morning. +\" + string(factory_hours * factory_storage) + \" battery storage for the next nights\" else \"No factory yet\"}, {label: \"Hospital\", value: if hospital_failed then 0 else 1, why: if has_hospital then (if hospital_failed then \"It went dark. The night is lost\" else \"Served first, with its power kept until morning: it stayed on\") else \"No hospital yet\"}, {label: \"Approval at dawn\", value: approval, why: \"You need \" + string(pass_approval) + \" to pass\"}]"}
  });
  // the player's list, shown in the model for reading
  D["off_first"]={type:"string",desc:"Player rule: what goes dark first when power runs short",expr:`"${rules.order.filter(it=>it!=="factory"||!P||P.has_factory).map(label).join(", then ")}"`};
  return {"name":"OUTPOST · Mission 02 · How many nights",
    "types":{"Hour":{"hour":"number","available":"number","hospital_on":"boolean","lights_on":"boolean","factory_on":"boolean","blocks_lit":"number","battery":"number","approval":"number"},
      "RowHour":{"hour":"number","row":"number","lit":"number"},
      "City":{"panels":"number","capacity":"number","turbines":"number"},"Line":{"label":"string","value":"number","why":"string"}},
    "inputs":{
      "phase":{"type":"number > 0","desc":"Which night, from 1","from":"game"},
      "rows":{"type":"number > 0","desc":"Rows of blocks tonight; the city is rows x rows blocks, one more row and column every 5 nights","from":"phase"},
      "has_lights":{"type":"boolean","desc":"The city has streetlights","from":"phase"},
      "has_hospital":{"type":"boolean","desc":"The city has a hospital","from":"phase"},
      "has_factory":{"type":"boolean","desc":"The city has a factory","from":"phase"},
      "sun":{"type":"number >= 0","desc":"Sunlight during the day, 0 to 10","from":"phase"},
      "wind":{"type":["number"],"desc":"Wind for each of the 6 night hours, energy per turbine","from":"phase"},
      "parties":{"type":["number"],"desc":"Party hours: 1 where a row has a party in an hour, row 1's six hours, then row 2's, and so on","from":"phase"},
      "panels":{"type":"number >= 0","desc":"Solar panels before today's build","from":"city"},
      "capacity":{"type":"number >= 0","desc":"Battery capacity before today's build","from":"city"},
      "turbines":{"type":"number >= 0","desc":"Wind turbines before today's build","from":"city"},
      "build":{"type":"none|panel|battery|turbine","desc":"What the player builds today","from":"player"}},
    "decisions":D};
}
// The recorded games: a build and the player's list for each night, played on aityx with #record.
// A list is written in letters, first to go dark first: L streetlights, F factory, R every row of blocks (row 1 first).
const expandList=(code,n)=>code.split("").flatMap(c=>c==="L"?["lights"]:c==="F"?["factory"]:rowIds(n));
const plan=s=>s.split(" ").map(x=>{ const [b,code]=x.split("/"); return [{p:"panel",b:"battery",t:"turbine"}[b],code]; });
const planNight=(g,ph)=>{ const [build,code]=g.plan[ph]; return [build,{order:expandList(code,ensurePhase(ph).rows)}]; };
const PLANS={
  best:{label:"Longest game",plan:plan("p/LFR b/LFR t/LFR p/LFR p/LFR b/LRF t/FRL p/LFR p/LRF t/LRF t/RLF t/FRL p/RLF p/RLF p/FRL t/FRL t/FRL")},
  turbines:{label:"Only wind turbines",plan:plan("t/LFR t/LFR t/LFR t/LFR t/LFR t/LFR")},
  rhythm:{label:"A turbine, a panel, a battery",plan:plan("t/FLR p/FLR b/FLR t/FLR p/FLR b/FLR t/FLR")},
  homes:{label:"Homes go dark first",plan:plan("p/RLF p/RLF")}};
/* ---------- state ---------- */
/* ---------- the aityx key, as in every aityx demo (packages/aityx_web) ----------
   1. The user's key, set, changed or forgotten in this page's own small form (the key strip), or on the demos
      page (/demos/#aityx-key): sessionStorage, else localStorage, "aityx.key", with "aityx.url" from
      the same storage (https://api.aityx.ai by default).
      The app calls <url>/v1/systemone itself, with the key as a bearer token.
   2. Else the index server's dev key: GET /demos/aityx/config says whether the server holds one (never the
      key), and calls go through /demos/aityx/v1/systemone, where the server adds it.
   3. Else none: recorded games only.
   This page never shows or logs a key, and saves only one aityx accepts, where the demos page does. */
const DEMOS="/demos/", DEFAULT_URL="https://api.aityx.ai";
const EMBED=new URLSearchParams(location.search).get("embed")==="1"&&window.parent!==window;
const LIVE={conn:null};             // the connection aityx accepted: live mode while it is set
const CONN={state:"checking",msg:""};   // none | checking | ok | invalid | error
const live=()=>!!LIVE.conn;
function normUrl(u){ u=String(u||"").trim().replace(/\/+$/,""); try{ const p=new URL(u); if((p.protocol==="https:"||p.protocol==="http:")&&p.host) return u; }catch(_){} return DEFAULT_URL; }
function userKey(){ for(const s of ["sessionStorage","localStorage"]){ try{ const st=window[s], k=st.getItem("aityx.key"); if(k) return {key:k,url:normUrl(st.getItem("aityx.url"))}; }catch(_){} } return null; }
async function resolveConn(){
  const u=userKey(); if(u) return {source:"user",systemone:u.url+"/v1/systemone",key:u.key,url:u.url,whose:"your key"};
  if(!/^https?:$/.test(location.protocol)) return null;
  const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),10000);
  try{ const r=await fetch(DEMOS+"aityx/config",{headers:{Accept:"application/json"},cache:"no-store",signal:ctl.signal}), c=await r.json();
    if(r.ok&&c&&c.available===true) return {source:"dev",systemone:location.origin+DEMOS+"aityx/v1/systemone",key:null,url:typeof c.url==="string"?c.url:"",
      whose:c.source===".env"?"dev key from .env":c.source==="environment"?"dev key from the environment":"dev key"}; }
  catch(_){} finally{ clearTimeout(to); }
  return null;
}
const headersFor=c=>Object.assign({"Content-Type":"application/json"},c&&c.key?{Authorization:"Bearer "+c.key}:{});
const endpoint=()=>LIVE.conn?LIVE.conn.systemone:DEFAULT_URL+"/v1/systemone";
// This page's own key form: there already with no key; with one, opened to change it (body.keychange), with
// Forget key and Cancel. Embedded (?embed=1), the form of the page around the app instead.
function openKey(){ if(CONN.state==="none"){ $("keyin").focus(); return; } if(EMBED){ window.parent.postMessage("aityx:key","*"); return; } changeKey(true); }
function changeKey(on){
  document.body.classList.toggle("keychange",on); $("keymsg").textContent=""; if(!on){ $("keyin").value=""; $("urlin").value=DEFAULT_URL; }
  ui();
  if(on){ $("keystrip").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"}); $("keyin").focus({preventScroll:true}); }
}
// Forget key: out of the browser, for every aityx demo; then the dev key, or the recorded games.
function forgetKey(){ for(const s of ["sessionStorage","localStorage"]){ try{ window[s].removeItem("aityx.key"); window[s].removeItem("aityx.url"); }catch(_){} } changeKey(false); checkKey("again"); }
// The URL as typed, as the demos page takes it: the default when empty, else https on a host under aityx.ai
// (all this page's content security policy lets it reach), no trailing slash. Null when it isn't one.
function cleanUrl(t){ t=String(t||"").trim(); if(!t) return DEFAULT_URL; let u; try{ u=new URL(t); }catch(_){ return null; }
  if(u.protocol!=="https:"||u.search||u.hash||u.username||u.password||!u.hostname.endsWith(".aityx.ai")) return null;
  return (u.origin+u.pathname).replace(/\/+$/,""); }
// The form's Save: one empty call checks the key with aityx (no model runs), and only a key aityx accepts is
// saved, on this device, where the demos page and every aityx demo read it. Then the usual check goes live.
let savingKey=false;
async function saveKey(e){
  e.preventDefault(); if(savingKey) return;
  const say=t=>{ $("keymsg").textContent=t; }, key=$("keyin").value.trim(), url=cleanUrl($("urlin").value);
  if(!key) return say("Paste your key first.");
  if(/\s/.test(key)) return say("That doesn't look like a key: it has spaces in it.");
  if(!url) return say("The URL must be an https URL on aityx.ai, like "+DEFAULT_URL+".");
  savingKey=true; $("keysave").disabled=true; $("keysave").textContent="Checking…"; say("");
  try{
    const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),15000); let res, data;
    try{ res=await fetch(url+"/v1/systemone",{method:"POST",signal:ctl.signal,headers:headersFor({key}),body:"{}",credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"}); data=await res.json().catch(()=>null); }
    catch(_){ return say("aityx did not answer (the network, or the URL is wrong). Not saved."); }
    finally{ clearTimeout(to); }
    if(!(res.status===400&&data&&data.code==="invalid_request")) return say((res.status===401||res.status===403?"aityx rejected the key":"aityx answered HTTP "+res.status)+". Not saved.");
    try{ for(const s of ["sessionStorage","localStorage"]){ try{ window[s].removeItem("aityx.key"); window[s].removeItem("aityx.url"); }catch(_){} }
      localStorage.setItem("aityx.key",key); if(url!==DEFAULT_URL) localStorage.setItem("aityx.url",url); }
    catch(_){ return say("aityx accepts the key, but this browser could not save it."); }
    $("keyin").value=""; $("urlin").value=DEFAULT_URL; document.body.classList.remove("keychange"); checkKey("again");
  } finally{ savingKey=false; $("keysave").disabled=false; $("keysave").textContent="Save"; }
}
// the header's way back to the demos page: not shown embedded, where the user stays on the page around the app
if(EMBED) document.getElementById("demoslink").hidden=true;
const V=(a,k)=>{const x=a&&a[k]; if(x==null) return undefined; if(typeof x!=="object"||Array.isArray(x)) return x; for(const f of ["value","choice","number","date","noul","level","score"]) if(f in x) return x[f]; return x;};
let bestNights=0; try{ bestNights=+localStorage.getItem("outpost.nights.survived.v7")||0; }catch(_){}
const RULES_V=7; // v7: approval is the share of block-hours with power, 70 to pass, dark streetlights cost 3, the battery starts at 90; v6: no star rating; v5: party hours and wind swings that grow night by night; v4: the city is a grid of blocks that grows every 5 nights, each row a line in the list
const RUNORDER=Object.keys(PLANS);
const RUNTITLE=Object.fromEntries(RUNORDER.map(k=>[k,PLANS[k].label]));
const RUNINFO={best:"The longest game with the rows kept in order in the list (row 1 first to go dark), found by trying every build and every such list. It builds all three, each when the forecast asks for it. Order the rows yourself and your city can last even longer.",
  turbines:"Builds nothing but wind turbines. Fine in the storms, but the first calm night, with no wind at all, finds too little stored for a city that has just grown.",
  rhythm:"Builds a turbine, a panel and a battery in turn, whatever the forecast says, with the factory first to go dark.",
  homes:"Puts every row of blocks first in line to go dark, and builds only panels. On night 2 the hospital opens, and too many homes are left in the dark."};
const freshRules=()=>({order:["lights","factory",...rowIds(GRID0)]});
let G, RP={run:RUNORDER.find(k=>REC[k])||null,timer:0,phase:0,hour:-1,hold:0};
function newGame(){ G={phase:0,city:{...START},start:{...START},build:null,rules:freshRules(),won:[],state:"plan",a:null,hour:-1,timer:0,busy:false,eggOdds:0,egg:null,eggBag:[],best0:bestNights}; }
// Easter eggs: just for fun, drawn on the map and never sent to aityx, so they change no number in the game.
// Each night the chance of one grows by 10 points (10% the first night); when one shows, the chance starts again from zero.
const EGGS={
  money:"You made a trillion dollars. No use in the game, but we hope you are happy.",
  lizard:"A giant lizard climbs out of the pond and breathes fire on the barn. Five heroes in coloured suits run the other way. The barn will be fine by morning. Probably.",
  ufo:"A flying saucer borrows a cow from the barn field. It promises to bring it back.",
  carts:"Residents race shopping carts down the main road at 2 AM. Nobody wins.",
  conga:"Ten residents dance a conga line down the side road. Nobody remembers who started it.",
  diamond:"A resident walks around with a green diamond over their head. Nobody asks.",
  llama:"A llama crosses town. The splines are now fully reticulated.",
  shooting:"A shooting star crosses the sky. You're lucky today: make a wish.",
  excalibur:"A hand rises from the pond, holding a sword. It waits for someone worthy. It is very patient.",
  tank:"The water tower was a spaceship all along. It is off for a spin and will be back by morning.",
  house:"One of the homes has had a long night. It blinks its windows, yawns, and may well doze off.",
  ward:"There is a party behind the hospital's top-floor windows. Doctor's orders.",
  ducks:"A duck leads her ducklings down the middle of the main road. Everyone waits."};
// an event only on a night that has what it plays with: a clear sky, the water tower (from night 2), the hospital
const EGG_OK={shooting:P=>P.wx!=="storm", tank:(P,ph)=>ph>=1, ward:P=>P.has_hospital};
const eggChance=()=>Math.min(100,(G.eggOdds||0)+10);
function rollEgg(){
  G.eggOdds=eggChance(); G.egg=null;
  if(Math.random()*100<G.eggOdds){ const P=ensurePhase(G.phase), ok=k=>!EGG_OK[k]||EGG_OK[k](P,G.phase);
    if(!G.eggBag||!G.eggBag.some(ok)) G.eggBag=Object.keys(EGGS).sort(()=>Math.random()-.5);   // each one once, in a new order, before any comes again
    const i=G.eggBag.findIndex(ok); G.egg=G.eggBag.splice(i,1)[0]; G.eggOdds=0; }
}
function showEgg(on){ const el=$("egg"); if(!el) return; const t=on&&G.egg?EGGS[G.egg]:"";
  if(!t){ el.hidden=true; el.dataset.egg=""; return; }
  if(el.dataset.egg===G.egg+G.phase&&!el.hidden) return;
  el.dataset.egg=G.egg+G.phase; el.innerHTML=`<div class="k">Meanwhile, in town</div><div class="s">${esc(t)}</div>`; el.hidden=false; }
newGame();

/* ---------- aityx ---------- */
function stateFor(ph,city,build){ const P=ensurePhase(ph); return {phase:ph+1,rows:P.rows,has_lights:P.has_lights,has_hospital:P.has_hospital,has_factory:P.has_factory,sun:P.sun,wind:P.wind,parties:partyFlags(P),panels:city.panels,capacity:city.capacity,turbines:city.turbines,build}; }
async function callNight(ph,city,build,rules){
  const body={decision:decision(rules,ensurePhase(ph)),state:stateFor(ph,city,build)};
  const c=LIVE.conn;
  const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),30000); let res, data;   // 30 s for the call and its body
  try{ res=await fetch(c.systemone,{method:"POST",signal:ctl.signal,headers:headersFor(c),body:JSON.stringify(body)}); data=await res.json().catch(e=>{ if(e.name==="AbortError") throw e; return null; }); }
  finally{ clearTimeout(to); }
  if(data&&c.key&&JSON.stringify(data).includes(c.key)) throw Error("Unexpected response.");
  const err=!res.ok?(data&&(data.detail||data.title))||`HTTP ${res.status}`:data&&data.decision_error?(data.decision_error.message||data.decision_error.code):!data||!data.answers?"no answers":null;
  return {req:body,res:data,status:res.status,err};
}
const CONN_TEXT={none:["Replay · no key","No aityx key yet. Set yours here to play live."],checking:["Checking key…","Checking for an aityx key…"],ok:["Live · ready","Live mode is ready: your nights run on aityx."],invalid:["Key rejected","aityx did not accept the key. Set a new one here."],error:["Connection error","Couldn't reach aityx."]};
function setConn(st,msg){ CONN.state=st; CONN.msg=msg||""; ui(); }
function dropLive(){ if(!LIVE.conn) return; LIVE.conn=null; clearInterval(G.timer); resetReplay(RP.run); }
// The check the status light makes in every aityx demo: POST {} to systemone. aityx checks the key first,
// so a working key gets 400 invalid_request and no model runs; a bad one, 401.
let checking=null, lastCheck=0;
// how: "again" (the key changed: a check already running is followed by a new one), "quiet" (back to this tab:
// a page that is live, or has no key, doesn't flip to "Checking…" while it checks)
function checkKey(how){
  if(checking){ if(how!=="again") return checking; setConn("checking"); return checking.then(()=>checkKey(),()=>checkKey()); }
  return checking=(async()=>{ try{
    lastCheck=Date.now(); if(!(how==="quiet"&&(CONN.state==="ok"||CONN.state==="none"))) setConn("checking");
    const c=await resolveConn();
    if(!c){ dropLive(); setConn("none"); return; }
    const same=LIVE.conn&&LIVE.conn.systemone===c.systemone&&LIVE.conn.key===c.key;
    const where=c.source==="dev"?"the dev proxy":c.url;
    const ctl=new AbortController(), to=setTimeout(()=>ctl.abort(),15000); let res, data;
    try{ res=await fetch(c.systemone,{method:"POST",signal:ctl.signal,headers:headersFor(c),body:"{}"}); data=await res.json().catch(()=>null); }
    catch(e){ if(!same) dropLive(); setConn("error",e.name==="AbortError"?`No answer from ${where} in 15 s. Check again in a moment.`:`No answer from ${where} (network, CORS or a blocker).`); return; }
    finally{ clearTimeout(to); }
    const str=k=>data&&typeof data[k]==="string"&&(!c.key||!data[k].includes(c.key))?data[k].slice(0,160):"";
    const code=str("code"), detail=str("detail"), said=`HTTP ${res.status}${detail?": "+detail:""}`;
    if(res.status===400&&code==="invalid_request"){
      if(same) Object.assign(LIVE.conn,c); else LIVE.conn=c;   // the same key: the same object, so a night that is running is not taken for stale
      setConn("ok",`Live mode is ready, on ${c.whose}: your nights run on aityx.`);
      if(!same){ clearInterval(G.timer); stopReplay(); newGame(); drawPlan(); setBanner("",""); $("result").textContent=""; note(`Connected. Day 1: ${ASK.toLowerCase()} Pick it, check your night rules, then confirm and start the night.`,"ok"); ui(); }
      return; }
    if(res.status===401||res.status===403){ dropLive(); setConn("invalid",c.source==="user"?`aityx answered ${said}: set a new key here.`:`aityx did not accept the dev key (${said}).`); return; }
    if(!same) dropLive();
    if(c.source==="dev"&&res.status===502&&/^proxy_(unreachable|redirect)$/.test(code)) setConn("error",detail||"The dev proxy could not reach aityx.");
    else setConn("error",`aityx answered ${said}.`);
  } finally{ checking=null; } })();
}
async function startNight(){
  if(!live()||G.busy||G.state!=="plan"||!G.build) return;   // nothing picked yet: the button is off
  G.busy=true; ui(); note("aityx is running the night…");
  // Start over, a new key or a key gone while aityx answers: G or the connection is another one, and the answer is dropped.
  const game=G, conn=LIVE.conn, stale=()=>G!==game||LIVE.conn!==conn;
  let r; try{ r=await callNight(G.phase,G.city,G.build,G.rules); }catch(e){ game.busy=false; if(stale()){ if(G===game){ note(""); ui(); } return; } note(e.name==="AbortError"?"aityx did not answer in 30 s. Confirm and start the night again.":"Couldn't reach aityx. Check your connection, then confirm and start the night again.","warn"); setConn("error","Couldn't reach aityx on the last night. Confirm and start the night again to retry."); return; }
  game.busy=false; if(stale()){ if(G===game){ note(""); ui(); } return; }
  showCall(r.req,r.res,r.status);
  if(r.status===401||r.status===403){ dropLive(); note("aityx stopped accepting this key. Set a new one here to keep playing live.","warn"); setConn("invalid","aityx stopped accepting this key. Set a new one here to keep playing live."); showTab("play"); return; }
  if(!r.res&&r.status>=500){ note(`aityx couldn't run this night (HTTP ${r.status}).`,"warn"); setConn("error",`aityx answered HTTP ${r.status}. Confirm and start the night again to retry.`); return; }
  if(r.err){ note(`aityx couldn't run this night: ${r.err}`,"warn"); ui(); return; }
  if(CONN.state!=="ok") CONN.state="ok";
  G.a=r.res.answers; G.state="night"; G.hour=-1; note(""); rollEgg();
  G.timer=setInterval(tick,2000); tick();
}
function tick(){
  const hours=V(G.a,"hours")||[];
  if(G.hour>=hours.length-1){ clearInterval(G.timer); G.timer=0; endNight(); return; }
  G.hour++; drawNight(G.phase,G.a,G.hour); ui();
}
function endNight(){
  const a=G.a, ok=V(a,"passed");
  drawMorning(G.phase,a); // daylight returns when the night ends (drawing only)
  G.state=ok?"won":"lost"; renderReceipt(a);
  if(ok){ G.won[G.phase]=true; G.city=V(a,"city_next");
    if(live()){ const s=G.won.filter(Boolean).length; if(s>bestNights){ bestNights=s; try{localStorage.setItem("outpost.nights.survived.v7",s);}catch(_){} } }   // the best is kept night by night, so Start over doesn't drop it
    $("result").innerHTML=`Night ${G.phase+1} survived · approval ${Math.round(V(a,"approval"))}%.`;
    setBanner("ok",`Morning · the city made it`);
    if(live()){ clearTimeout(nextDay.t); nextDay.t=setTimeout(nextDay,3200); }   // the next day starts on its own
  } else {
    $("result").innerHTML=`Night ${G.phase+1}: the city went dark. ${V(a,"hospital_failed")?"The hospital lost power.":`Approval fell to ${Math.round(V(a,"approval"))}%.`} It survived ${G.phase} night${G.phase===1?"":"s"}.`;
    setBanner("out",V(a,"hospital_failed")?"Blackout at the hospital":"The city lost faith in you");
    { const g=G, n=G.phase; setTimeout(()=>{ if(G===g) gameOver(n,false); },900); }
  }
  ui();
}
async function recordAll(){
  if(!live()) return;
  const games=PLANS;
  // only the games that are not embedded yet; the file still carries all of them
  const missing=Object.keys(games).filter(k=>!REC[k]||REC[k].rv!==RULES_V), todo=missing.length?missing:Object.keys(games);
  const out=Object.fromEntries(Object.entries(REC).filter(([k])=>games[k]&&!todo.includes(k))), when=new Date().toLocaleDateString("en-CA");
  for(const [k,g] of Object.entries(games).filter(([k])=>todo.includes(k))){
    let city={...START}; const nights=[];
    for(let ph=0;ph<g.plan.length;ph++){
      const [build,rules]=planNight(g,ph); note(`Recording "${g.label}", night ${ph+1}…`);
      let r; try{ r=await callNight(ph,city,build,rules); }catch(e){ note(`Recording stopped on "${g.label}", night ${ph+1}: aityx did not answer.`,"warn"); return; }
      if(r.err){ note(`Recording stopped on "${g.label}", night ${ph+1}: ${r.err}`,"warn"); return; }
      nights.push({build,rules,req:r.req,res:r.res});
      if(!V(r.res.answers,"passed")) break;
      city=V(r.res.answers,"city_next");
    }
    out[k]={label:g.label,when,nights,rv:RULES_V};
  }
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:"application/json"})); a.download="outpost-nights-recordings.json";
  document.body.appendChild(a); a.click(); a.remove();
  note(`Recorded ${todo.length} game${todo.length===1?"":"s"} with real aityx calls. Saved outpost-nights-recordings.json (all ${Object.keys(out).length} games) to your Downloads.`,"ok");
}

/* ---------- replay (no key) ---------- */
/* replay only: a cursor makes the recorded choices by day, the way a player does with a key (drawing only; the choices come from the recording) */
function demoPick(night,prev,done){
  const box=$("demopick"), gh=$("ghost"), wrap=box, P=PHASES[RP.phase]||{}, r=night.rules, p=prev||freshRules();
  if(calm()){ done(); return; }
  const ord=o=>o.filter(i=>i!=="factory"||P.has_factory);
  const rules=(o,mv=[])=>`<span class="lab">Night rules · off first</span><span class="dpo">${ord(o).map(i=>`<span class="${mv.includes(i)?"moved":""}">${label(i)}</span>`).join("›")}</span>`;
  $("dpbuild").innerHTML=$("buildbar").innerHTML; $("dpbuild").querySelectorAll("button").forEach(b=>{ b.disabled=false; b.setAttribute("aria-pressed","false"); b.tabIndex=-1; });
  { const d=$("dpbuild").querySelector(".bbq .mono"); if(d) d.textContent="Day "+(RP.phase+1); }   // the day being picked
  $("dprules").innerHTML=rules(p.order);
  box.classList.remove("out"); box.hidden=false; gh.hidden=false;
  const W=wrap.getBoundingClientRect(); gh.style.transition="none"; gh.style.transform=`translate(${W.width*.85}px,-140px)`; gh.getBoundingClientRect(); gh.style.transition="";
  const to=el=>{ if(!el) return; const a=el.getBoundingClientRect(), w=wrap.getBoundingClientRect(); gh.style.transform=`translate(${a.left-w.left+a.width*.5}px,${a.top-w.top+a.height*.55}px)`; };
  const tap=()=>{ gh.classList.remove("tap"); void gh.getBoundingClientRect(); gh.classList.add("tap"); };
  const steps=[];
  const po=ord(p.order), ro=ord(r.order), ordChanged=po.join()!==ro.join();
  const pc=po.filter(x=>ro.includes(x)), rc=ro.filter(x=>po.includes(x)), far=rc.reduce((m,x)=>Math.abs(rc.indexOf(x)-pc.indexOf(x))>Math.abs(rc.indexOf(m)-pc.indexOf(m))?x:m,rc[0]);
  const mv=ordChanged?[...(pc.join()!==rc.join()?[far]:[]),...ro.filter(x=>!po.includes(x))]:[];   // the item that moved furthest, then any row that joined
  if(ordChanged) steps.push([()=>{ const ch=[...$("dprules").querySelectorAll(".dpo span")]; to(ch[po.indexOf(mv[0])]||ch[ch.length-1]); },()=>{ $("dprules").innerHTML=rules(r.order,mv); }]);
  steps.push([()=>to($("dpbuild").querySelector(`[data-build="${night.build}"]`)),()=>{ const b=$("dpbuild").querySelector(`[data-build="${night.build}"]`); if(b) b.setAttribute("aria-pressed","true"); }]);
  let i=0, t=0;
  const next=()=>{ if(!RP.picking){ end(); return; }
    if(i>=steps.length){ t=setTimeout(()=>{ box.classList.add("out"); gh.hidden=true; t=setTimeout(()=>{ box.hidden=true; done(); },300); },350); return; }
    const [move,act]=steps[i++]; move(); t=setTimeout(()=>{ tap(); act(); t=setTimeout(next,550); },800); };
  const end=()=>{ clearTimeout(t); box.hidden=true; gh.hidden=true; };
  demoPick.end=end; t=setTimeout(next,500);
}
function rTick(){
  const run=REC[RP.run]; if(!run){ stopReplay(); return false; }
  if(RP.picking) return true;
  if(RP.hold>0){ RP.hold--; return true; }
  if(RP.hour<0&&!RP.picked){ const nt=run.nights[RP.phase], pv=RP.phase?run.nights[RP.phase-1].rules:null; if(nt){ RP.picking=true; RP.picked=true; demoPick(nt,pv,()=>{ RP.picking=false; if(RP.timer){ clearInterval(RP.timer); RP.timer=setInterval(()=>{ if(!rTick()) stopReplay(); },2800); if(!rTick()) stopReplay(); } }); return true; } }   // the day stays on screen a little longer before night falls
  const night=run.nights[RP.phase]; if(!night){ stopReplay(); return false; }
  const a=night.res.answers, hours=V(a,"hours")||[];
  if(RP.hour<0){ G.rules=night.rules; G.build=night.build; G.phase=RP.phase; showCall(night.req,night.res,200,run.when); rollEgg(); }
  if(RP.hour<hours.length-1){ RP.hour++; G.state="night"; G.a=a; G.hour=RP.hour; drawNight(RP.phase,a,RP.hour); ui(); return true; }
  // end of this night
  G.a=a; endNight(); note(`Recorded aityx game "${run.label}" · night ${RP.phase+1} · built a ${night.build} · recorded ${run.when}.`,"ok");
  if(V(a,"passed")&&RP.phase<run.nights.length-1){ RP.phase++; ensurePhase(RP.phase); RP.hour=-1; RP.picked=false; RP.hold=1; previewNext(RP.phase); return true; }
  if(V(a,"passed")){ const g=G, n=RP.phase+1; setTimeout(()=>{ if(G===g) gameOver(n,true); },900); }   // the city was still standing: the recording just ends here
  stopReplay(); return false;
}
function stopReplay(){ clearInterval(RP.timer); RP.timer=0; if(RP.picking){ RP.picking=false; RP.picked=false; if(demoPick.end) demoPick.end(); } ui(); }
function resetReplay(k){ stopReplay(); RP.run=k; RP.phase=0; RP.hour=-1; RP.hold=0; RP.picked=false; RP.picking=false; newGame(); $("result").textContent=""; setBanner("",""); drawPlan(); if(!live()&&REC[k]) note(`"${REC[k].label}": press Play to watch it, night by night.`); ui(); }

/* ---------- drawing ---------- */
function setBanner(cls,t){ const b=$("banner"); b.className="banner"+(cls?" "+cls:""); b.textContent=t; b.hidden=!t; }
let shownPhase=null, lastTod=null, frameId=0, duskTimer=0;
const SVGNS="http://www.w3.org/2000/svg", calm=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
function announce(ph){
  // chapter card + a short fade of the city when the night changes (drawing only)
  const P=PHASES[ph], el=$("levelup"), sc=$("scene"); if(!el) return;
  el.hidden=true; void el.offsetWidth;
  el.className="levelup"; el.style.setProperty("--lv",{storm:"#9ab3eb",snow:"#dff1ff",autumn:"#f2a33a"}[P.wx]||["#a6d6b7","#f07a52","#f2c14e"][Math.min(ph,2)]);
  el.innerHTML=`<div class="k">Night ${ph+1}</div><div class="t">${esc(P.name)}</div><div class="s">${esc(P.text)}</div>`;
  el.hidden=false; clearTimeout(announce.t); announce.t=setTimeout(()=>{ el.hidden=true; },2900);
}
/* ---------- time of day: the light for each step of the existing clock (drawing only) ----------
   tod = "day" (planning) | "dusk" (the moment before 8 PM) | 0..5 (the six night steps: 8 PM .. 6 AM) | "morning" (after the night) */
function light(tod,ph){
  const WX=ensurePhase(ph).wx, STORM=WX==="storm", SNOW=WX==="snow", IND=ph>=2;
  const day=STORM?["#39424f","#6b7584"]:SNOW?["#a8bfd4","#e7eef4"]:IND?["#6aaee3","#ddd5bd"]:["#5db7f2","#a7dbfb"];
  const nTop=STORM?"#04070c":SNOW?"#0b1a36":"#0a1330", nBot=STORM?"#141b27":SNOW?"#2b4068":"#16204a";
  // dark 0..1, warm 0..1, sky top, sky bottom, stars, moon, sun [x,y,r,colour] or null, horizon glow [colour,opacity] or null
  const L={
    day:     [0,0,day[0],day[1],0,0,[640,60,18,SNOW?"#fbfbf3":IND?"#ffd98a":"#ffe08a"],null],
    dusk:    [.5,.7,STORM?"#1d2230":SNOW?"#34497c":"#2b3a78",STORM?"#5b4a4d":SNOW?"#f0b48e":"#f39a62",.15,.35,[668,170,24,"#ff8a4c"],["#ff9a5c",.6]],
    0:       [.92,0,nTop,STORM?"#1b2030":SNOW?"#34467a":"#2a2a5c",.75,1,null,["#6a4f8a",.2]],
    1:       [1,0,nTop,nBot,1,1,null,null],
    2:       [1,0,nTop,nBot,1,1,null,null],
    3:       [1,0,nTop,nBot,1,1,null,null],
    4:       [.86,.08,nTop,STORM?"#232838":SNOW?"#41588a":"#33427a",.5,.75,null,["#e7a3a0",.28]],
    5:       [.42,.6,STORM?"#2c3442":SNOW?"#6f8fc0":"#4f78c0",STORM?"#7d6f6e":SNOW?"#ffd0a6":"#ffb37a",0,0,[676,132,22,"#ffb04c"],["#ffc27a",.65]]};
  L.morning=L.day;
  const [dark,warm,top,bot,stars,moon,sun,glow]=L[tod]??L.day;
  return {dark,warm,top,bot,stars:STORM?0:stars,moon:STORM?0:moon,sun:STORM?null:sun,glow};
}
function paint(inner,dur){
  // new frame fades in over the last one, so light changes smoothly without touching the clock
  const svg=$("scene");
  if(!svg.querySelector("style.sc")) svg.innerHTML=`<style class="sc">${SCENE_CSS}</style>`;
  const frames=[...svg.querySelectorAll("g.frame")]; frames.slice(0,-1).forEach(f=>f.remove());
  const old=frames[frames.length-1], g=document.createElementNS(SVGNS,"g");
  g.setAttribute("class","frame"); g.innerHTML=inner;
  // safety net: whatever the browser does with animations, the frame ends fully drawn
  if(g.querySelector(".grow")) setTimeout(()=>{ g.querySelectorAll(".dust").forEach(e=>e.remove()); g.querySelectorAll(".grow").forEach(e=>e.classList.remove("grow")); },2600);
  if(!old||!dur||calm()){ if(old) old.remove(); svg.appendChild(g); return; }
  g.style.opacity="0"; svg.appendChild(g); g.getBoundingClientRect();
  g.style.transition=`opacity ${dur}ms ease`; g.style.opacity="1";
  setTimeout(()=>{ if(old.isConnected) old.remove(); g.style.transition="none"; g.style.opacity=""; },dur+80);
}
function scene(ph,state,shown){
  // shown(tod) runs when the frame for that moment is on screen (lets the clock read "Dusk" during the sunset)
  clearTimeout(duskTimer); duskTimer=0;
  const grow=shownPhase!==null&&ph===shownPhase+1&&!calm();   // a new chapter: what is new in it gets built on screen
  if(shownPhase!==null&&ph!==shownPhase) announce(ph);
  shownPhase=ph;
  const tod=state.tod??"day", gs=grow?{...state,grow:true}:state, WX=PHASES[ph].wx, gdur=WX==="snow"?1600:WX==="storm"?900:450;
  if(tod===0&&(lastTod==="day"||lastTod==="morning")&&!calm()){
    // Play starts the night at 8 PM: show the sunset first, then settle into 8 PM on the same step
    paint(sceneFrame(ph,gs,"dusk"),grow?gdur:700); lastTod="dusk"; if(shown) shown("dusk");
    duskTimer=setTimeout(()=>{ duskTimer=0; paint(sceneFrame(ph,state,0),900); lastTod=0; if(shown) shown(0); },grow?1500:850);
    return;
  }
  paint(sceneFrame(ph,gs,tod),grow?gdur:lastTod===null?0:tod===5?1300:tod==="morning"?1100:tod===4?1000:800);
  lastTod=tod; if(shown) shown(tod);
}
function previewNext(ph){
  // replay only: after the morning of a won night, build the next chapter in daylight before its dusk (same tick, no timer change)
  clearTimeout(previewNext.t);
  previewNext.t=setTimeout(()=>{ if(lastTod!=="morning"||shownPhase!==ph-1) return;
    scene(ph,{city:G.city,tod:"day"});
    const keep=G.phase; G.phase=ph; ui(); G.phase=keep;   // labels follow the map; the replay itself moves to this night on its next tick
  },400);
}
const SCENE_CSS=`.spin{animation:sp 2.4s linear infinite;transform-box:fill-box;transform-origin:center}@keyframes sp{to{transform:rotate(360deg)}}.spin.fast{animation-duration:.7s}.smoke circle{animation:sm 3s ease-out infinite}@keyframes sm{from{transform:translateY(6px);opacity:.7}to{transform:translateY(-12px);opacity:0}}.smoke.wind circle{animation-name:smw;animation-duration:1.6s}@keyframes smw{from{transform:translate(0,4px);opacity:.7}to{transform:translate(-30px,-2px);opacity:0}}.rain{animation:rn .6s linear infinite}@keyframes rn{to{transform:translate(-110px,480px)}}.snowf{animation:sf 9s linear infinite}@keyframes sf{to{transform:translate(-40px,480px)}}.flash{opacity:0;animation:fl 7s linear infinite}@keyframes fl{0%,86%{opacity:0}87%{opacity:.45}88%{opacity:.05}90%{opacity:.3}93%,100%{opacity:0}}.bolt{opacity:0;animation:bo 7s linear infinite}@keyframes bo{0%,86%{opacity:0}87%,89.5%{opacity:1}90.5%,100%{opacity:0}}.sway{animation:sw 2.2s ease-in-out infinite alternate}@keyframes sw{from{transform:rotate(-6deg)}to{transform:rotate(5deg)}}.windline{opacity:0;animation:wl 2.6s linear infinite}@keyframes wl{0%{transform:translateX(-160px);opacity:0}15%,80%{opacity:.75}100%{transform:translateX(620px);opacity:0}}.ripple{animation:rp 1.4s ease-out infinite}@keyframes rp{from{transform:scale(.4);opacity:.9}to{transform:scale(1.8);opacity:0}}.ghost{opacity:.5;animation:gho 1.4s ease-in-out infinite}@keyframes gho{50%{opacity:.9}}.grow{animation:grow .65s cubic-bezier(.2,.9,.3,1.12) both}@keyframes grow{from{transform:scaleY(0);opacity:0}45%{opacity:1}to{transform:scaleY(1);opacity:1}}.dust{opacity:0;animation:dust .9s ease-out both}@keyframes dust{0%{opacity:0;transform:scale(.3)}25%{opacity:.75}100%{opacity:0;transform:scale(1.7)}}.flash1{opacity:0;animation:f1 1.1s ease-out .15s both}@keyframes f1{0%{opacity:0}8%{opacity:.75}20%{opacity:.1}30%{opacity:.5}100%{opacity:0}}.fadein{animation:fi .5s ease both}@keyframes fi{from{opacity:0}to{opacity:1}}.flow{animation:fw 1.4s linear infinite}@keyframes fw{to{stroke-dashoffset:-14}}.flow.slow{animation-duration:2.8s}.glint{opacity:0;animation:gl 3.4s ease-in-out infinite}@keyframes gl{0%,58%,100%{opacity:0}74%{opacity:var(--gl,.5)}}.flick{opacity:0;animation:fk 1.1s linear 1 both}@keyframes fk{0%{opacity:1}20%{opacity:.15}35%{opacity:.9}55%{opacity:0}70%{opacity:.6}100%{opacity:0}}.alarm{opacity:0;animation:al 1.4s ease-out 3 both}@keyframes al{from{transform:scale(.6);opacity:.9}to{transform:scale(1.25);opacity:0}}.chev{animation:cv 1.6s ease-in-out infinite}.chev.up{animation-name:cvu}@keyframes cv{0%{transform:translateY(-2px);opacity:0}40%{opacity:1}100%{transform:translateY(3px);opacity:0}}@keyframes cvu{0%{transform:translateY(2px);opacity:0}40%{opacity:1}100%{transform:translateY(-3px);opacity:0}}.chv{opacity:.2;animation:cvf 1.2s linear infinite}@keyframes cvf{0%,100%{opacity:.18}25%{opacity:1}55%{opacity:.18}}.pulse2{animation:p2 .9s ease-in-out 3}@keyframes p2{50%{opacity:.35}}.eggmv{animation:emv 1.9s linear forwards}@keyframes emv{from{transform:translate(var(--x0),var(--y0))}to{transform:translate(var(--x1),var(--y1))}}.eggrace{animation-iteration-count:infinite}.eggbob{animation:ebb .45s ease-in-out infinite alternate}@keyframes ebb{to{transform:translateY(-2px)}}.eggconga{animation:ecg .5s ease-in-out infinite alternate}@keyframes ecg{from{transform:translateX(-2px)}to{transform:translate(2px,-1px)}}.eggspin{animation:esp 1.6s linear infinite}@keyframes esp{50%{transform:scaleX(.15)}}.eggfire{animation:efi .8s ease-in-out infinite alternate}@keyframes efi{to{transform:scale(1.15,1.3)}}.eggflame{animation:efl .25s ease-in-out infinite alternate}@keyframes efl{to{opacity:.6}}.disco{animation:dsc .5s steps(2) infinite}@keyframes dsc{50%{opacity:.15}}.eggblink{animation:ebl 3.2s linear infinite;transform-box:fill-box;transform-origin:50% 0}@keyframes ebl{0%,84%{transform:scaleY(0)}89%,94%{transform:scaleY(1)}to{transform:scaleY(0)}}.eggyawn{animation:eyw 6.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes eyw{0%,48%{transform:scale(.55,.14)}64%,84%{transform:scale(1,1)}to{transform:scale(.55,.14)}}.eggshoot{animation:esh 6s ease-in infinite}@keyframes esh{0%{transform:translate(0,0);opacity:0}3%{opacity:1}22%{transform:translate(var(--dx),var(--dy));opacity:0}to{transform:translate(var(--dx),var(--dy));opacity:0}}.pnote{animation:pn 1.2s ease-out infinite}@keyframes pn{from{transform:translateY(4px);opacity:0}30%{opacity:1}to{transform:translateY(-10px);opacity:0}}.fresh{animation:frs 1.6s ease-in-out infinite}@keyframes frs{0%,100%{filter:drop-shadow(0 0 1.5px #7dff9a)}50%{filter:drop-shadow(0 0 7px #7dff9a)}}.freshring{animation:frr 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes frr{50%{opacity:.32;transform:scale(1.12)}}.freshtag{animation:frt 1.6s ease-in-out infinite}@keyframes frt{50%{transform:translateY(-3px)}}@media (prefers-reduced-motion:reduce){.flow,.glint,.chev,.chv,.pulse2,.freshring,.freshtag{animation:none}.fresh{animation:none;filter:drop-shadow(0 0 4px #7dff9a)}.eggmv,.eggbob,.eggconga,.eggspin,.eggfire,.eggflame,.disco,.pnote,.eggshoot,.eggyawn{animation:none}.eggshoot{transform:translate(calc(var(--dx)*.5),calc(var(--dy)*.5))}.eggblink{animation:none;transform:scaleY(0)}.chv{opacity:.7}.flick{animation:none;opacity:0}.alarm{animation:none;opacity:.6}.ghost{animation:none}.grow,.fadein{animation:none}.dust,.flash1{animation:none;opacity:0}.spin,.smoke circle,.rain,.snowf,.sway,.ripple{animation:none}.flash,.bolt,.windline{animation:none;opacity:0}}`;
function sceneFrame(ph,state,tod){
  // Isometric island city in a soft "toy" style. Grid 10x10; x=(gx-gy)*TW/2, y=(gx+gy)*TH/2.
  // Only drawing: every number shown in the game comes from aityx. Each night is a chapter of the same city:
  // Village (farm, dirt roads) > Town (paved, shops, hospital) > Industry (factory district, rail) > Storm (rain, wind) > Winter (snow).
  // Only powered things light up at night (houses, streetlights, hospital, factory); new decor stays dark.
  const P=PHASES[ph], c=state.city, NX=10, NY=12, TW=70, TH=35, OX=360, OY=44;   // the island grew south: two more rows where the city expands from night 6
  const VIL=ph===0, TOWN=ph>=1, IND=ph>=2, STORM=P.wx==="storm", SNOW=P.wx==="snow", AUT=P.wx==="autumn";
  const LT=light(tod,ph), DARK=LT.dark, WARM=LT.warm, LIT=DARK>=.3, NIGHTISH=DARK>.55;
  const fid=++frameId, SKY="sky"+fid, LG="lg"+fid, HG="hg"+fid;
  const X=(gx,gy)=>OX+(gx-gy)*TW/2, Y=(gx,gy)=>OY+(gx+gy)*TH/2;
  const pt=(gx,gy,z=0)=>`${X(gx,gy).toFixed(1)},${(Y(gx,gy)-z).toFixed(1)}`;
  const poly=(pts,fill,extra="")=>`<polygon points="${pts.join(" ")}" fill="${fill}" ${extra}/>`;
  const now=Date.now()/1000, sync=(p,o=0)=>`animation-delay:-${((now+o)%p).toFixed(2)}s`;
  const rgb=h=>{ const n=parseInt(h.slice(1),16); return [n>>16,n>>8&255,n&255]; };
  const out=(r,g,b)=>`rgb(${[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v)))).join(",")})`;
  const mixc=(a,b,t)=>{ const A=rgb(a), B=rgb(b); return out(...A.map((v,i)=>v+(B[i]-v)*t)); };
  // every surface colour: stage tone, then the light of this moment (darkness and sunrise/sunset warmth)
  const shade=(hex,k)=>{ let [r,g,b]=rgb(hex);
    if(STORM){ const l=(r+g+b)/3; r=(r*.55+l*.45)*.66; g=(g*.55+l*.45)*.69; b=(b*.55+l*.45)*.8; }
    else if(SNOW){ r*=.95; g*=.98; b=b*1.02+8; }
    if(DARK){ r+=(r*.5+6-r)*DARK; g+=(g*.5+8-g)*DARK; b+=(b*.56+(SNOW?30:20)-b)*DARK; }
    if(WARM){ const w=WARM*(1-DARK*.4); r+=w*30; g+=w*6; b-=w*22; }
    return out(r*k,g*k,b*k); };
  const SNOWC="#f4f7fb";
  const quad=(g0,g1,z=0)=>[pt(g0[0],g0[1],z),pt(g1[0],g0[1],z),pt(g1[0],g1[1],z),pt(g0[0],g1[1],z)];
  // a box: top, front (+gy face) and side (+gx face); in winter every top carries snow
  const box=(gx,gy,w,d,h,top,front,side,z0=0)=>poly(quad([gx,gy],[gx+w,gy+d],h),shade(SNOW?SNOWC:top,1))+
    poly([pt(gx,gy+d,h),pt(gx+w,gy+d,h),pt(gx+w,gy+d,z0),pt(gx,gy+d,z0)],shade(front,1))+
    poly([pt(gx+w,gy,h),pt(gx+w,gy+d,h),pt(gx+w,gy+d,z0),pt(gx+w,gy,z0)],shade(side,1));
  const WARMW="#ffd36b", DAYWIN=shade("#a9dcf5",1), OFF="#232a36";
  const winF=(gx,gy,z,on,w=.16,h=8)=>poly([pt(gx,gy,z),pt(gx+w,gy,z),pt(gx+w,gy,z-h),pt(gx,gy,z-h)],LIT?(on?WARMW:OFF):DAYWIN,`stroke="${shade("#ffffff",.9)}" stroke-width=".6"`);
  const winS=(gx,gy,z,on,w=.16,h=8)=>poly([pt(gx,gy,z),pt(gx,gy+w,z),pt(gx,gy+w,z-h),pt(gx,gy,z-h)],LIT?(on?WARMW:OFF):DAYWIN,`stroke="${shade("#ffffff",.9)}" stroke-width=".6"`);
  const GL=Math.min(1,DARK*1.15);
  const glow=(gx,gy,rx,o=.22,col=WARMW)=>`<ellipse cx="${X(gx,gy)}" cy="${Y(gx,gy)}" rx="${rx}" ry="${rx/2}" fill="${col}" opacity="${(o*GL).toFixed(3)}"/>`;
  const smoke=(x,y,k=1,cls="smoke")=>`<g class="${cls}"><circle cx="${x}" cy="${y}" r="${5*k}" fill="#ffffff" opacity=".7"/><circle cx="${x+5*k}" cy="${y-7*k}" r="${6.5*k}" fill="#f1f1f1" opacity=".5"/></g>`;
  // ---- sky: gradient, horizon glow, sun, moon, stars, clouds, all from the time of day ----
  let s=`<defs><linearGradient id="${SKY}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${LT.top}"/><stop offset="1" stop-color="${LT.bot}"/></linearGradient>
  <radialGradient id="${LG}"><stop stop-color="#ffd36b" stop-opacity=".55"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>
  <radialGradient id="${HG}"><stop stop-color="${LT.glow?LT.glow[0]:"#000000"}" stop-opacity="1"/><stop offset="1" stop-color="${LT.glow?LT.glow[0]:"#000000"}" stop-opacity="0"/></radialGradient></defs>
  <rect x="-80" width="840" height="480" fill="url(#${SKY})"/>`;
  if(LT.glow) s+=`<ellipse cx="640" cy="190" rx="300" ry="130" fill="url(#${HG})" opacity="${LT.glow[1]}"/>`;
  if(LT.stars) for(let i=0;i<60;i++) s+=`<circle cx="${(i*97+13)%840-80}" cy="${(i*53)%150}" r="${i%7?0.9:1.6}" fill="#ffffff" opacity="${((i%3?.55:.85)*LT.stars).toFixed(2)}"/>`;
  if(state.egg==="shooting"&&typeof tod==="number"&&!STORM){ // an odd night event in the sky: a shooting star, behind the city
    // one place for the whole night (two frames cross-fade at each hour, and must draw the same star), in sky no card or roof covers at any screen size
    const [x0,y0]=[[440,6],[500,34],[470,14],[505,48],[455,22],[490,10]][ph%6], dx=120, dy=37, an=Math.atan2(dy,dx), c=Math.cos(an), n=Math.sin(an);
    const tail=(len,w,op)=>`<line x1="${(-len*c).toFixed(1)}" y1="${(-len*n).toFixed(1)}" x2="0" y2="0" stroke="#fffbe8" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`;
    s+=`<g transform="translate(${x0} ${y0})"><g class="eggshoot" style="--dx:${dx}px;--dy:${dy}px;${sync(6)}">${tail(70,1,.3)}${tail(38,1.6,.55)}${tail(14,2.4,.95)}<circle r="5" fill="#fff6c8" opacity=".3"/><circle r="2.2" fill="#ffffff"/></g></g>`; }
  if(LT.moon){ const M="mn"+fid, my=SNOW?54:52, mr=SNOW?21:20;
    s+=`<mask id="${M}"><rect x="-80" width="840" height="480" fill="#fff"/><circle cx="650" cy="${my-7}" r="${mr-1}" fill="#000"/></mask><g opacity="${LT.moon}">`+(SNOW?`<circle cx="640" cy="54" r="34" fill="#cfe2ff" opacity=".12"/>`:"")+
      `<circle cx="640" cy="${my}" r="${mr}" fill="${SNOW?"#eef4ff":"#ffe08a"}" mask="url(#${M})"/></g>`; }
  if(LT.sun){ const [x,y,r,col]=LT.sun; s+=`<circle cx="${x}" cy="${y}" r="${r*1.9}" fill="${col}" opacity="${tod==="day"||tod==="morning"?(IND?.25:.35):.3}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}"${SNOW&&(tod==="day"||tod==="morning")?' opacity=".75"':""}/>`; }
  const cloud=(x,y,k,fill="#ffffff",o=.95)=>`<g opacity="${o}" fill="${fill}"><ellipse cx="${x}" cy="${y}" rx="${26*k}" ry="${11*k}"/><ellipse cx="${x-14*k}" cy="${y+3*k}" rx="${16*k}" ry="${9*k}"/><ellipse cx="${x+6*k}" cy="${y-7*k}" rx="${15*k}" ry="${11*k}"/></g>`;
  const tint=base=>mixc(WARM?mixc(base,"#ffc4a0",WARM*.75):base,"#3a4466",DARK*.5);
  if(STORM){ const a=mixc("#262d38","#0c1119",DARK), b=mixc("#3e4755","#151c28",DARK);
    s+=cloud(40,92,1.5,a,1)+cloud(120,48,2.1,b,1)+cloud(235,24,1.6,a,1)+cloud(560,40,2.2,b,1)+cloud(675,74,1.6,a,1)+cloud(470,16,1.2,a,.9); }
  else if(DARK<.6){ const o=((1-DARK/.6)*.95).toFixed(2);
    if(SNOW){ const f1=tint("#f3f6f9"), f2=tint("#eef2f6"); s+=cloud(90,62,1.5,f1,o)+cloud(235,30,1.3,f2,o)+cloud(540,46,1.6,f1,o)+cloud(665,104,1.2,f2,o)+cloud(400,10,1,f1,o*.85); }
    else { const cf=tint(IND?"#f4f0e6":"#ffffff"); s+=cloud(90,70,1,cf,o)+cloud(250,34,.8,cf,o)+cloud(560,62,1.1,cf,o)+cloud(660,120,.7,cf,o); } }

  if(IND&&!STORM&&!SNOW&&DARK<.6){ const o=1-DARK/.6; s+=`<ellipse cx="360" cy="235" rx="430" ry="85" fill="#b39a74" opacity="${(.3*o).toFixed(2)}"/><ellipse cx="575" cy="150" rx="150" ry="24" fill="#8f8a80" opacity="${(.32*o).toFixed(2)}"/><ellipse cx="150" cy="175" rx="120" ry="18" fill="#9a907f" opacity="${(.22*o).toFixed(2)}"/>`; }
  if(STORM) s+=`<rect x="-80" width="840" height="130" fill="${mixc("#1c222c","#05070b",DARK)}" opacity=".55"/>`+cloud(330,-10,2.4,mixc("#2a313c","#0b1017",DARK),1)+cloud(620,6,2,mixc("#30384a","#0e131c",DARK),1)+cloud(90,20,1.9,mixc("#2a313c","#0b1017",DARK),1);
  // ---- floating island ----
  s+=poly([pt(0,NY),pt(NX,NY),pt(NX,NY,-22),pt(0,NY,-22)],shade("#7a5434",1))+poly([pt(NX,0),pt(NX,NY),pt(NX,NY,-22),pt(NX,0,-22)],shade("#5f3f26",1))
    +poly([pt(0,NY),pt(NX,NY),pt(NX,NY,-6),pt(0,NY,-6)],shade(SNOW?"#e6edf3":"#5aa53d",1))+poly([pt(NX,0),pt(NX,NY),pt(NX,NY,-6),pt(NX,0,-6)],shade(SNOW?"#d3dce6":"#4b8f33",1));
  // ground: grass, or snow in winter
  for(let gx=0;gx<NX;gx++) for(let gy=0;gy<NY;gy++){ const a=(gx*7+gy*3)%5<2; s+=poly(quad([gx,gy],[gx+1,gy+1]),shade(SNOW?(a?"#f4f7fa":"#eaf0f5"):AUT?(a?"#a6c95a":"#9bbf52"):(a?"#8fd160":"#86c957"),1)); }
  // fields: the village farm (where the hospital will stand) and the small field by the barn, which stays all game
  const field=(g0,g1,crop,soil)=>{ let f=poly(quad(g0,g1),shade(soil,1)); const n=Math.floor((g1[0]-g0[0])/.24);
    for(let i=0;i<n;i++){ const a=g0[0]+i*.24+.06; f+=poly(quad([a,g0[1]+.06],[a+.12,g1[1]-.06]),shade(crop,1)); } return f; };
  if(VIL) s+=field([6.35,.45],[8.4,2.45],"#9ccf5a","#a77b4f");
  s+=field([8.55,2.6],[9.6,3.7],SNOW?"#eef3f8":STORM?"#6f8f3e":IND?"#e2c45c":"#9ccf5a",SNOW?"#dbe3ec":"#a77b4f");
  // industrial district: concrete lot where the meadow was
  if(IND){ s+=poly(quad([6.2,5.2],[9.05,8.42]),shade(SNOW?"#e1e7ed":"#b7b2a7",1));
    for(let i=0;i<4;i++) s+=poly(quad([6.35+i*.5,5.3],[6.4+i*.5,5.85]),shade(SNOW?"#cfd7e0":"#e8e4da",1)); }

  // ---- roads: dirt lanes in the village, paved with sidewalks from the town on ----
  const dash=(a,b,col,o=.85)=>`<line x1="${X(...a)}" y1="${Y(...a)}" x2="${X(...b)}" y2="${Y(...b)}" stroke="${col}" stroke-width="1.6" opacity="${o}"/>`;
  if(VIL){ const D=shade("#c9a877",1), R=shade("#b08d60",1);
    s+=poly(quad([0,4.1],[NX,4.9]),D)+poly(quad([5.1,0],[5.9,NY]),D);
    s+=poly(quad([0,4.3],[NX,4.36]),R)+poly(quad([0,4.64],[NX,4.7]),R)+poly(quad([5.3,0],[5.36,NY]),R)+poly(quad([5.64,0],[5.7,NY]),R); }
  else { const SIDE=shade(SNOW?"#f4f7fa":"#d8d2c4",1), ROAD=shade(SNOW?"#c4ccd6":STORM?"#3f454e":"#4b525c",1), DC=mixc("#ffffff","#9aa1aa",DARK);
    s+=poly(quad([0,3.86],[NX,5.14]),SIDE)+poly(quad([4.86,0],[6.14,NY]),SIDE);
    s+=poly(quad([0,4],[NX,5]),ROAD)+poly(quad([5,0],[6,NY]),ROAD);
    for(let gx=0;gx<NX;gx++) if(gx!==5) s+=dash([gx+.15,4.5],[gx+.6,4.5],DC,SNOW?0:.85);
    for(let gy=0;gy<NY;gy++) if(gy!==4) s+=dash([5.5,gy+.15],[5.5,gy+.6],DC,SNOW?0:.85);
    // crosswalks around the crossing
    for(let i=0;i<5;i++){ s+=poly(quad([4.35,4.08+i*.18],[4.8,4.18+i*.18]),DC);
      s+=poly(quad([5.08+i*.18,5.2],[5.18+i*.18,5.65]),DC); }
    if(SNOW){ [[0,3.98],[0,5.02]].forEach(([a,b])=>s+=poly(quad([a,b],[NX,b+.04]),shade("#ffffff",1)));
      const T=shade("#8c96a2",1); [4.22,4.36,4.64,4.78].forEach(b=>s+=poly(quad([0,b],[NX,b+.05]),T)); [5.22,5.36,5.64,5.78].forEach(a=>s+=poly(quad([a,0],[a+.05,NY]),T));
      for(let i=0;i<NY;i++) if(i!==4&&i!==5){ s+=`${i<NX?`<ellipse cx="${X(i+.5,3.92)}" cy="${Y(i+.5,3.92)}" rx="13" ry="4.5" fill="${shade("#ffffff",1)}"/>`:""}<ellipse cx="${X(4.92,i+.5)}" cy="${Y(4.92,i+.5)}" rx="11" ry="4" fill="${shade("#ffffff",1)}"/>`; } }
    if(STORM) [[2.2,4.45],[7.8,4.6],[5.45,2.3],[5.6,7.4],[3.6,4.3],[8.9,4.4]].forEach(([gx,gy],i)=>{ const x=X(gx,gy), y=Y(gx,gy);
      s+=`<ellipse cx="${x}" cy="${y}" rx="14" ry="5" fill="${mixc("#8ea3bb","#24344d",DARK)}" opacity=".6"/><ellipse class="ripple" cx="${x}" cy="${y}" rx="6" ry="2" fill="none" stroke="#dfe8f2" stroke-width=".8" style="transform-origin:${x}px ${y}px;${sync(1.4,i*.3)}"/>`; }); }
  // railway along the east edge, from the industrial night on
  if(IND){ for(let gy=.05;gy<NY;gy+=.3) s+=poly(quad([9.7,gy],[9.98,gy+.1]),shade("#7b5b3e",1));
    [9.78,9.9].forEach(gx=>s+=`<line x1="${X(gx,0)}" y1="${Y(gx,0)}" x2="${X(gx,NY)}" y2="${Y(gx,NY)}" stroke="${shade("#a3acb6",1)}" stroke-width="1.5"/>`); }

  // ================= objects =================
  // Every object has a grid footprint [x0,y0]-[x1,y1] and a height. Buildings and machines are "solids";
  // props (streetlights, trees, flowers, people, park lamps) are placed afterwards, only where they clear every solid.
  const items=[], solids=[], zones=[], props=[]; let late="";
  const hullOf=(x0,y0,x1,y1,h)=>[[X(x0,y0),Y(x0,y0)-h],[X(x1,y0),Y(x1,y0)-h],[X(x1,y0),Y(x1,y0)],[X(x1,y1),Y(x1,y1)],[X(x0,y1),Y(x0,y1)],[X(x0,y1),Y(x0,y1)-h]];
  const inHull=(H,x,y)=>{ let sg=0; for(let i=0;i<H.length;i++){ const [ax,ay]=H[i], [bx,by]=H[(i+1)%H.length], c=(bx-ax)*(y-ay)-(by-ay)*(x-ax); if(Math.abs(c)>1e-9){ const t=Math.sign(c); if(sg&&t!==sg) return false; sg=t; } } return true; };
  const add=(x0,y0,x1,y1,h,svg,o={})=>{ const it={x0,y0,x1,y1,h,svg,name:o.name||""}; items.push(it); if(o.solid!==false) solids.push({...it,hull:(o.parts||[[x0,y0,x1,y1,h]]).map(q=>hullOf(...q))}); return it; };   // parts: one outline per piece (body, chimney, mast), so checks match what is drawn
  const addAt=(gx,gy,w,d,h,svg,o)=>add(gx,gy,gx+w,gy+d,h,svg,o);
  const zone=(x0,y0,x1,y1)=>zones.push([x0,y0,x1,y1]);   // ground that props must not sit on (fields, lots, panel rows)
  const prop=(kind,gx,gy,r,h,samples,svg)=>props.push({kind,gx,gy,r,h,samples,svg});
  // construction: on the first frame of a new chapter, what is new in it rises from the ground with a puff of dust
  const GROW=state.grow?ph:-1;
  const rise=(svg,gx,gy,w,d,stage,delay)=>{ if(stage!==GROW) return svg; const ox=X(gx+w/2,gy+d/2).toFixed(1), oy=Y(gx+w,gy+d).toFixed(1), dl=delay.toFixed(2);
    return `<g class="grow" style="transform-origin:${ox}px ${oy}px;animation-delay:${dl}s">${svg}</g><ellipse class="dust" cx="${ox}" cy="${oy}" rx="${(18+w*12).toFixed(0)}" ry="${(7+w*4).toFixed(0)}" fill="#e6dccb" style="transform-origin:${ox}px ${oy}px;animation-delay:${dl}s"/>`; };
  const dk=(h,k)=>"#"+rgb(h).map(v=>Math.round(v*k).toString(16).padStart(2,"0")).join("");

  // ---- energy state for this moment, only from aityx answers and the night's inputs ----
  const E0=state.energy||{mode:tod==="morning"?"morning":"plan"};
  const E=tod==="dusk"?{mode:"dusk",dusk:E0.dusk,after:E0.dusk}:E0, NIGHT=E.mode==="night", HR=E.h??0;
  const cap=Math.max(1,c.capacity), stored=E.mode==="plan"?null:(E.mode==="dusk"?E.dusk:E.after);
  const windNow=NIGHT?(P.wind[HR]||0):0;
  const solarOn=E.mode==="plan"&&P.sun>0;

  // ---- decoration shapes ----
  const tree=(gx,gy,k=1)=>{ const x=X(gx,gy), y=Y(gx,gy); let t;
    if(SNOW){ const g1=shade("#2f6b45",1), g2=shade("#3c7d52",1), sn=shade(SNOWC,1);
      t=`<ellipse cx="${x}" cy="${y}" rx="${9*k}" ry="${4*k}" fill="#000" opacity=".12"/><rect x="${x-1.8*k}" y="${y-8*k}" width="${3.6*k}" height="${8*k}" fill="${shade("#7a5030",1)}"/>`+
        [[6,12,14],[14,10,13],[22,7,12]].map(([b,w,h],i)=>{ const yb=y-b*k, ya=y-(b+h)*k;
          return `<polygon points="${x-w*k},${yb} ${x+w*k},${yb} ${x},${ya}" fill="${i%2?g2:g1}"/><polygon points="${x-w*.5*k},${ya+h*.5*k} ${x+w*.5*k},${ya+h*.5*k} ${x},${ya}" fill="${sn}"/>`; }).join(""); }
    else { const a=shade(AUT?"#e8913a":"#6cc04a",1), b=shade(AUT?"#c8642c":"#4e9f36",1), hi=shade(AUT?"#f2c14e":"#9be06b",1);
      t=`<ellipse cx="${x}" cy="${y}" rx="${10*k}" ry="${4.5*k}" fill="#000" opacity=".18"/><rect x="${x-2*k}" y="${y-11*k}" width="${4*k}" height="${11*k}" rx="${1.5*k}" fill="${shade("#8a5a33",1)}"/>`+
        `<circle cx="${x-6*k}" cy="${y-15*k}" r="${8*k}" fill="${b}"/><circle cx="${x+6*k}" cy="${y-15*k}" r="${8*k}" fill="${b}"/><circle cx="${x}" cy="${y-22*k}" r="${10*k}" fill="${a}"/><circle cx="${x-3*k}" cy="${y-25*k}" r="${4*k}" fill="${hi}" opacity=".8"/>`; }
    return STORM?`<g class="sway" style="transform-origin:${x}px ${y}px;${sync(2.2,gx*.37+gy*.21)}">${t}</g>`:t; };
  const TREE_S=[[0,0],[0,-8],[0,-22],[-12,-15],[12,-15],[0,-32],[-8,-26],[8,-26]];
  const flowers=(gx,gy)=>{ const x=X(gx,gy), y=Y(gx,gy), cols=["#ff8fb3","#ffd34d","#ff6f61","#c79bff"];
    return `<ellipse cx="${x}" cy="${y}" rx="9" ry="4" fill="${shade("#4e9f36",1)}"/>`+[[-4,-2],[0,-4],[4,-2],[-1,0],[3,1]].map(([dx,dy],i)=>`<circle cx="${x+dx}" cy="${y+dy-2}" r="1.8" fill="${shade(cols[(i+Math.round(gx*3))%4],1)}"/>`).join(""); };

  // ---- pond with a dock, in the park at the bottom (frozen in winter) ----
  const PX=7.9, PY=9.1, px=X(PX,PY), py=Y(PX,PY);
  s+=`<ellipse cx="${px}" cy="${py}" rx="52" ry="20" fill="${shade(SNOW?"#e8eef3":"#b9ad97",1)}"/><ellipse cx="${px}" cy="${py-1}" rx="47" ry="17" fill="${SNOW?mixc("#cfe5f1","#3d5579",DARK):STORM?mixc("#3f5d78","#0f2340",DARK):mixc(WARM?"#7fb6d8":"#4fb3ea","#123160",DARK)}"/>`;
  if(SNOW) s+=`<polyline points="${px-30},${py-4} ${px-12},${py+2} ${px+4},${py-3} ${px+22},${py+5}" fill="none" stroke="#ffffff" stroke-width="1" opacity=".75"/><polyline points="${px-4},${py-3} ${px+2},${py-11}" fill="none" stroke="#ffffff" stroke-width="1" opacity=".75"/><ellipse cx="${px+10}" cy="${py+3}" rx="18" ry="5" fill="none" stroke="#ffffff" stroke-width=".8" opacity=".6"/>`;
  else { s+=`<ellipse cx="${px-7}" cy="${py-3}" rx="20" ry="5" fill="${STORM?"#2a4f86":mixc(WARM?"#ffd2a8":"#9fdcff","#2a4f86",DARK)}" opacity="${STORM?.35:.7}"/>`;
    if(STORM) [[-26,-2],[-4,5],[16,-5],[24,4]].forEach(([dx,dy])=>s+=`<path d="M${px+dx-6} ${py+dy} q3 -3 6 0 t6 0" fill="none" stroke="#dfe8f2" stroke-width="1" opacity=".7"/>`);
    else [[7.4,9.4],[8.3,8.8],[8.6,9.3]].forEach(([gx,gy])=>s+=`<ellipse cx="${X(gx,gy)}" cy="${Y(gx,gy)}" rx="4" ry="2" fill="${shade("#5fbf5a",1)}"/>`); }
  s+=poly([pt(6.95,8.65,3),pt(7.45,8.65,3),pt(7.45,8.85,3),pt(6.95,8.85,3)],shade(SNOW?SNOWC:"#a26b3c",1));
  const inPond=(gx,gy,r)=>{ const dx=(X(gx,gy)-px)/(54+r*30), dy=(Y(gx,gy)-py)/(21+r*15); return dx*dx+dy*dy<1; };
  if(SNOW){ const x=X(6.7,9.5), y=Y(6.7,9.5), w=shade("#ffffff",1);
    addAt(6.6,9.4,.2,.2,29,`<ellipse cx="${x}" cy="${y}" rx="8" ry="3" fill="#000" opacity=".12"/><circle cx="${x}" cy="${y-6}" r="6.5" fill="${w}"/><circle cx="${x}" cy="${y-15}" r="4.6" fill="${w}"/><circle cx="${x}" cy="${y-22}" r="3.4" fill="${w}"/><path d="M${x+1} ${y-22}l5 1.2l-5 1z" fill="#f07a32"/><rect x="${x-3.4}" y="${y-29}" width="6.8" height="4.6" fill="#2b2f36"/><rect x="${x-5}" y="${y-25}" width="10" height="1.6" fill="#2b2f36"/><rect x="${x-4.2}" y="${y-19}" width="8.4" height="2" fill="#e36742"/>`,{name:"snowman"}); }

  // ---- the barn and its field: there from the first night to the last ----
  { const gx=8.62, gy=1.55, w=.85, d=.75, h=16, R=SNOW?SNOWC:"#6b4a3a";
    let g=box(gx,gy,w,d,h,"#b8432f","#c94d36","#a63c2a");
    g+=poly([pt(gx-.04,gy-.04,h),pt(gx+w+.04,gy-.04,h),pt(gx+w+.04,gy+d/2,h+11),pt(gx-.04,gy+d/2,h+11)],shade(R,.85));
    g+=poly([pt(gx+w,gy,h),pt(gx+w,gy+d,h),pt(gx+w,gy+d/2,h+11)],shade("#b8432f",1));
    g+=poly([pt(gx-.04,gy+d+.04,h),pt(gx+w+.04,gy+d+.04,h),pt(gx+w+.04,gy+d/2,h+11),pt(gx-.04,gy+d/2,h+11)],shade(SNOW?SNOWC:"#7d5643",1));
    g+=poly([pt(gx+.28,gy+d,11),pt(gx+.58,gy+d,11),pt(gx+.58,gy+d,0),pt(gx+.28,gy+d,0)],shade("#f3ead8",1))+poly([pt(gx+.31,gy+d,9.5),pt(gx+.55,gy+d,9.5),pt(gx+.55,gy+d,0),pt(gx+.31,gy+d,0)],shade("#8f3324",1));
    add(gx-.04,gy-.04,gx+w+.04,gy+d+.04,h+11,g,{name:"barn"}); }
  zone(8.55,2.6,9.6,3.7);                                  // the barn's field
  if(VIL){ zone(6.35,.45,8.4,2.45);                        // the village farm, where the hospital will stand
    let f=""; for(let gx=6.35;gx<=8.41;gx+=.26) f+=`<line x1="${X(gx,2.5)}" y1="${Y(gx,2.5)}" x2="${X(gx,2.5)}" y2="${Y(gx,2.5)-6}" stroke="${shade("#8a5a33",1)}" stroke-width="1.4"/>`;
    f+=`<line x1="${X(6.35,2.5)}" y1="${Y(6.35,2.5)-4.5}" x2="${X(8.41,2.5)}" y2="${Y(8.41,2.5)-4.5}" stroke="${shade("#a8774a",1)}" stroke-width="1.2"/>`;
    add(6.35,2.47,8.41,2.53,6,f,{name:"fence"});
    [[6.75,1.95],[7.95,.85]].forEach(([gx,gy])=>{ const x=X(gx,gy), y=Y(gx,gy);
      add(gx-.22,gy-.22,gx+.22,gy+.22,16,`<ellipse cx="${x}" cy="${y}" rx="11" ry="4.5" fill="#000" opacity=".15"/><path d="M${x-10} ${y}Q${x-10} ${y-15} ${x} ${y-16}Q${x+10} ${y-15} ${x+10} ${y}Z" fill="${shade("#e8c35a",1)}"/><path d="M${x-6} ${y-6}Q${x} ${y-9} ${x+6} ${y-6}" fill="none" stroke="${shade("#c99a3a",1)}" stroke-width="1"/>`,{name:"hay"}); });
    const gx=7.3, gy=1.35;
    addAt(gx,gy,.45,.3,17,box(gx,gy,.45,.3,9,"#3f9a4a","#4aa857","#357f3e")+box(gx+.05,gy+.04,.22,.22,17,"#d8e9f2","#bcd6e4","#a9c6d6",9)+`<circle cx="${X(gx+.1,gy+.3)}" cy="${Y(gx+.1,gy+.3)-4}" r="5.5" fill="${shade("#2b2f36",1)}"/><circle cx="${X(gx+.42,gy+.3)}" cy="${Y(gx+.42,gy+.3)-3}" r="3.5" fill="${shade("#2b2f36",1)}"/>`,{name:"tractor"}); }

  // ---- the blocks: a grid of rows x rows homes in the north-west quarter; it grows a row and a column every 5 nights,
  // and the homes get smaller as it fills. Windows follow each row's lit blocks from aityx; a block that just lost power flickers out once ----
  const RW=P.rows, AX0=.15, AX1=4.5, AY0=.12, AY1=3.62, CPX=(AX1-AX0)/RW, CPY=(AY1-AY0)/RW;
  const KB=Math.min(1,(CPX-.28)/1.12,(CPY-.22)/1.02), PREVR=ph>0?PHASES[ph-1].rows:0;
  const blockAt=(r,c)=>[AX0+c*CPX+(CPX-1.12*KB)/2+.12*KB, AY0+r*CPY+(CPY-1.02*KB)/2+.08*KB];
  const rowLineY=r=>AY0+(r+1)*CPY-.03;   // each row's service line, in the gap in front of its doors
  const partyAt=r=>NIGHT&&P.party.some(([a,h])=>a===r+1&&h===HR), partyHours=r=>P.party.filter(([a])=>a===r+1).map(([,h])=>HOURS[h]);
  const rowLit=r=>LIT&&state.rowsLit?(state.rowsLit[r]??RW):RW, rowPrev=r=>E.prevRows?(E.prevRows[r]??RW):rowLit(r);
  const roofs=["#d9573f","#f2a33a","#3f74c9","#9a5bd6","#e0703a","#5b8ee0"];
  for(let r=0;r<RW;r++) for(let c=0;c<RW;c++){ const [gx,gy]=blockAt(r,c), i=r*RW+c, on=LIT&&c<rowLit(r), w=1, d=.9, h=22, rf=roofs[(i*5+r)%roofs.length];
    let g=poly(quad([gx-.12,gy-.08],[gx+w+.12,gy+d+.12]),shade(SNOW?"#e3eaf1":VIL?"#a6dd78":"#9fdc72",1),VIL?`stroke="${shade("#efe3c4",1)}" stroke-width="1.8" stroke-dasharray="2.5 2"`:`stroke="${shade(SNOW?"#c9d4df":"#3f8a2c",1)}" stroke-width="2.4"`);
    g+=poly([pt(gx+.05,gy+.05,13+h),pt(gx+.95,gy+.05,13+h),pt(gx+.95,gy+d/2,h+16),pt(gx+.05,gy+d/2,h+16)],shade(SNOW?SNOWC:rf,.75));
    g+=box(gx,gy,w,d,h,"#f3ead8","#f6eedf","#dfd2bb");
    g+=poly([pt(gx+w,gy,h),pt(gx+w,gy+d,h),pt(gx+w,gy+d/2,h+16)],shade("#e8dcc5",1));
    g+=box(gx+.68,gy+.18,.14,.14,h+20,"#b7b0a6","#9d958b","#8a837a",h+6);
    g+=poly([pt(gx-.08,gy+d+.1,h-1),pt(gx+w+.06,gy+d+.1,h-1),pt(gx+w+.06,gy+d/2,h+16),pt(gx-.08,gy+d/2,h+16)],shade(rf,1));
    if(SNOW){ const e=gy+d+.1-.3*(d/2+.1), z=h-1+.3*17;
      g+=poly([pt(gx-.08,e,z),pt(gx+w+.06,e,z),pt(gx+w+.06,gy+d/2,h+16),pt(gx-.08,gy+d/2,h+16)],shade(SNOWC,1));
      for(let k=0;k<7;k++){ const [x,y]=pt(gx-.02+k*.16,gy+d+.1,h-1).split(",").map(Number); g+=`<path d="M${x-1.6} ${y}L${x+1.6} ${y}L${x} ${y+4+(k%3)*1.5}Z" fill="${shade("#e8f3ff",1)}"/>`; }
      if(on) for(let k=0;k<8;k++){ const [x,y]=pt(gx-.02+k*.15,gy+d+.1,h-3).split(",").map(Number); g+=`<circle cx="${x}" cy="${y}" r="1.4" fill="${["#ff5a5a","#ffd35a","#5ad1ff","#7dff8a"][k%4]}"/>`; } }
    g+=poly([pt(gx+.44,gy+d,13),pt(gx+.6,gy+d,13),pt(gx+.6,gy+d,0),pt(gx+.44,gy+d,0)],shade("#a8683a",1));
    g+=winF(gx+.12,gy+d,h-6,on)+winF(gx+.72,gy+d,h-6,on)+winS(gx+w,gy+.35,h-6,on,.2);
    if(NIGHT&&state.egg==="house"&&r===RW-1&&c===0){ // an odd night event: this home's front windows are eyes and its door yawns; without power it sleeps
      const [fx,fy]=pt(gx+.52,gy+d,h-9).split(",").map(Number), eyes=[-10.5,10.5];
      g+=`<g transform="translate(${fx} ${fy}) skewY(26.565)">`+(on
        ?eyes.map((x,k)=>`<circle cx="${x}" cy="-1" r="4.8" fill="#fff7d6" stroke="#2b2f36" stroke-width=".8"/><circle cx="${x+1}" cy="-.4" r="2.1" fill="#2b2f36"/><circle cx="${x+.3}" cy="-1.2" r=".7" fill="#fff"/><rect class="eggblink" x="${x-5.4}" y="-6.4" width="10.8" height="10.8" rx="5" fill="${shade("#f3ead8",1)}" stroke="#2b2f36" stroke-width=".6" style="${sync(3.2)}"/>`).join("")+
          `<g class="eggyawn" style="${sync(6.4)}"><ellipse cx="0" cy="8" rx="4.4" ry="5.6" fill="#3a1f1a"/><ellipse cx="0" cy="11" rx="2.6" ry="1.9" fill="#e5727f"/></g>`
        :eyes.map(x=>`<path d="M${x-4.5} -1q4.5 3.6 9 0" fill="none" stroke="#cfd6df" stroke-width="1.4" stroke-linecap="round"/>`).join("")+
          `<ellipse cx="0" cy="8" rx="1.8" ry="1.4" fill="#3a1f1a"/><text class="pnote" x="13" y="-13" font-size="10" font-weight="700" fill="#cfe6ff">z</text><text class="pnote" x="19" y="-23" font-size="13" font-weight="700" fill="#cfe6ff" style="animation-delay:-.6s">Z</text>`)+`</g>`; }
    if(NIGHT){ const [mx,my]=pt(gx+.68,gy+d,6).split(",").map(Number), mc=on?"#6fe0ff":"#ef6b6b";   // service point beside the door: this block's connection to the grid
      g+=(on?`<circle cx="${mx}" cy="${my}" r="4.2" fill="${mc}" opacity=".28"/>`:"")+`<rect x="${mx-1.8}" y="${my-2.2}" width="3.6" height="4.4" rx="1" fill="${on?mc:"#5a2a30"}" stroke="${on?"#e8fdff":"#ef6b6b"}" stroke-width=".6"/>`; }
    if(on) g+=glow(gx+.5,gy+d+.35,26,.2);
    if(on&&partyAt(r)){ // party hour: disco lights over the roof and notes in the air (this row uses more power this hour)
      const [rx,ry]=pt(gx+.5,gy+d/2,h+22).split(",").map(Number);
      g+=["#ff5ad1","#5ad1ff","#ffd35a","#7dff8a"].map((col,k)=>`<circle class="disco" cx="${rx-15+k*10}" cy="${ry-4+(k%2)*5}" r="3.4" fill="${col}" style="animation-delay:-${(k*.13+c*.07).toFixed(2)}s"/>`).join("")+
        `<text class="pnote" x="${rx+12}" y="${ry-8}" font-size="13" fill="#ffd35a" style="animation-delay:-${(c*.3).toFixed(1)}s">♪</text>`+glow(gx+.5,gy+d/2,30,.35,"#ff5ad1"); }
    if(NIGHT&&!on&&c<rowPrev(r)) g+=`<g class="flick">${poly([pt(gx+.12,gy+d,h-6),pt(gx+.28,gy+d,h-6),pt(gx+.28,gy+d,h-14),pt(gx+.12,gy+d,h-14)],WARMW)+poly([pt(gx+.72,gy+d,h-6),pt(gx+.88,gy+d,h-6),pt(gx+.88,gy+d,h-14),pt(gx+.72,gy+d,h-14)],WARMW)}</g>`;
    if(SNOW&&(!LIT||on)) g+=smoke(X(gx+.75,gy+.25),Y(gx+.75,gy+.25)-h-26,.8);
    // drawn at full size, then scaled about its corner: the projection is linear, so this is the same block at KB of the size
    const ax=X(gx,gy).toFixed(1), ay=Y(gx,gy).toFixed(1); if(KB<.999) g=`<g transform="translate(${ax} ${ay}) scale(${KB.toFixed(3)}) translate(${-ax} ${-ay})">${g}</g>`;
    const nw=r>=PREVR||c>=PREVR, kb=v=>v*KB;
    add(gx-kb(.12),gy-kb(.08),gx+kb(w+.12),gy+kb(d+.12),kb(h+20),rise(g,gx,gy,kb(w),kb(d),PREVR&&nw?ph:-9,.05+(nw?(r+c)*.08:0)),{name:"block"+i,parts:[[gx-kb(.08),gy,gx+kb(w+.06),gy+kb(d+.1),kb(38)],[gx+kb(.68),gy+kb(.18),gx+kb(.82),gy+kb(.32),kb(42)]]}); }
  // the row tags: which row is which in your list, and at night how many of its blocks have power
  for(let r=0;r<RW;r++){ const gy=AY0+(r+.5)*CPY, x=X(AX0-.1,gy)-8, y=Y(AX0-.1,gy)+3, n=rowLit(r), ph0=partyHours(r), t=NIGHT?`ROW ${r+1}${partyAt(r)?" · PARTY":""} · ${n}/${RW}`:`ROW ${r+1}${ph0.length?" · PARTY"+(ph0.length>1?" ×"+ph0.length:""):""}`, wd=t.length*5.6+12, th=Math.min(14,CPY*TH/2-1.3);
    const col=NIGHT?(n>=RW?"#6fe0ff":n>0?"#f2c14e":"#ef6b6b"):"#cfd6df";
    late+=`<g class="rowtag"><rect x="${(x-wd).toFixed(1)}" y="${(y-2-th/2).toFixed(1)}" width="${wd.toFixed(1)}" height="${th.toFixed(1)}" rx="${(th/2).toFixed(1)}" fill="rgba(10,14,20,.72)" stroke="${col}" stroke-width=".8"/><text x="${(x-wd/2).toFixed(1)}" y="${y+1}" text-anchor="middle" font-family="Red Hat Mono,monospace" font-size="9" font-weight="600" fill="${col}">${t}</text></g>`; }

  // ---- shops on the main road (closed at night: not on the grid), clock tower on the middle one ----
  if(TOWN){ const fac=["#f2d7b6","#d4e6ea","#f1cccc"], sid=["#dcc2a2","#bdd0d4","#dbb6b6"], aw=["#e36742","#3f74c9","#5aa53d"];
    for(let i=0;i<3;i++){ const gx=6.3+i*.69, gy=3.1, w=.64, d=.62, h=21;
      let g=box(gx,gy,w,d,h,"#d9d3c7",fac[i],sid[i]);
      g+=poly([pt(gx+.07,gy+d,12),pt(gx+w-.07,gy+d,12),pt(gx+w-.07,gy+d,2),pt(gx+.07,gy+d,2)],LIT?OFF:DAYWIN,`stroke="${shade("#ffffff",.9)}" stroke-width=".6"`);
      g+=poly([pt(gx+.02,gy+d,17),pt(gx+w-.02,gy+d,17),pt(gx+w-.02,gy+d+.2,12.5),pt(gx+.02,gy+d+.2,12.5)],shade(aw[i],1));
      for(let k=0;k<3;k++){ const a=gx+.1+k*.18; g+=poly([pt(a,gy+d,17),pt(a+.07,gy+d,17),pt(a+.07,gy+d+.2,12.5),pt(a,gy+d+.2,12.5)],shade("#ffffff",.95)); }
      let top=h+8;
      if(i===1){ const tx=gx+.17, ty=gy+.16, tw=.3, th=h+24; top=th+13;
        g+=box(tx,ty,tw,tw,th,"#e9dcc6","#f1e6d2","#d8c9b0",h);
        const cx=X(tx+tw/2,ty+tw), cy=Y(tx+tw/2,ty+tw)-th+8, ap=pt(tx+tw/2,ty+tw/2,th+13);
        g+=`<circle cx="${cx}" cy="${cy}" r="4" fill="${shade("#ffffff",1)}" stroke="${shade("#6b5a44",1)}" stroke-width="1"/><path d="M${cx} ${cy}v-2.8M${cx} ${cy}h2.2" stroke="${shade("#2b2f36",1)}" stroke-width=".9"/>`;
        g+=poly([pt(tx,ty+tw,th),pt(tx+tw,ty+tw,th),ap],shade(SNOW?SNOWC:"#3f74c9",1))+poly([pt(tx+tw,ty,th),pt(tx+tw,ty+tw,th),ap],shade(SNOW?SNOWC:"#2f5ea8",1)); }
      else g+=box(gx+.12,gy+.14,.4,.08,h+8,"#ffffff",aw[i],aw[i],h);
      add(gx,gy,gx+w,gy+d+.2,top,rise(g,gx,gy,w,d,1,.3+i*.12),{name:"shop"+i,parts:[[gx,gy,gx+w,gy+d+.2,h],i===1?[gx+.17,gy+.16,gx+.47,gy+.46,h+37]:[gx+.12,gy+.14,gx+.52,gy+.22,h+8]]}); } }
  let eggTank=null;
  // ---- town landmarks: the water tower (stays all game) and a bandstand in the park (paved over by industry) ----
  if(TOWN){ const gx=4.5, gy=9.6, x=X(gx,gy), y=Y(gx,gy), lg=shade("#8b939c",1);
    const sh=`<ellipse cx="${x}" cy="${y}" rx="16" ry="6" fill="#000" opacity=".15"/>`;
    const g=[[-11,4],[11,4],[-6,-3],[6,-3]].map(([dx,dy])=>`<line x1="${x+dx}" y1="${y+dy}" x2="${x+dx*.45}" y2="${y-40}" stroke="${lg}" stroke-width="2"/>`).join("")+
      `<line x1="${x-9}" y1="${y-14}" x2="${x+9}" y2="${y-26}" stroke="${lg}" stroke-width="1"/><line x1="${x+9}" y1="${y-14}" x2="${x-9}" y2="${y-26}" stroke="${lg}" stroke-width="1"/>`+
      `<ellipse cx="${x}" cy="${y-40}" rx="14" ry="5" fill="${shade("#79aad0",1)}"/><rect x="${x-14}" y="${y-62}" width="28" height="22" fill="${shade("#8fc0e3",1)}"/><rect x="${x}" y="${y-62}" width="14" height="22" fill="#000" opacity=".12"/><rect x="${x-14}" y="${y-55}" width="28" height="3" fill="${shade("#ffffff",1)}" opacity=".8"/><ellipse cx="${x}" cy="${y-62}" rx="15" ry="5" fill="${shade(SNOW?SNOWC:"#cf5a38",1)}"/><path d="M${x-15} ${y-62}L${x} ${y-75}L${x+15} ${y-62}Z" fill="${shade(SNOW?SNOWC:"#e36742",1)}"/>`;
    if(NIGHT&&state.egg==="tank") eggTank={g,x,y};   // an odd night event: it lifts off
    else add(gx-.22,gy-.22,gx+.22,gy+.22,75,rise(sh+g,gx-.2,gy-.2,.4,.4,1,.5),{name:"watertower"}); }
  if(TOWN&&!IND){ const gx=7.3, gy=6.6, w=.5, d=.5, h=13, post=shade("#f3ead8",1), R=SNOW?SNOWC:"#d9573f";
    let g=poly(quad([gx-.08,gy-.08],[gx+w+.08,gy+d+.08],1.5),shade("#d8cfc0",1));
    [[gx,gy],[gx+w,gy],[gx,gy+d],[gx+w,gy+d]].forEach(([a,b])=>g+=`<line x1="${X(a,b)}" y1="${Y(a,b)}" x2="${X(a,b)}" y2="${Y(a,b)-h}" stroke="${post}" stroke-width="1.6"/>`);
    const ap=pt(gx+w/2,gy+d/2,h+11);
    g+=poly([pt(gx-.1,gy+d+.1,h),pt(gx+w+.1,gy+d+.1,h),ap],shade(R,1))+poly([pt(gx+w+.1,gy-.1,h),pt(gx+w+.1,gy+d+.1,h),ap],shade(R,.8));
    add(gx-.1,gy-.1,gx+w+.1,gy+d+.1,h+11,rise(g,gx,gy,w,d,1,.6),{name:"bandstand"});
    [[6.5,7.0],[8.0,7.45]].forEach(([a,b],i)=>add(a,b,a+.3,b+.08,4,rise(poly(quad([a,b],[a+.3,b+.08],3),shade("#a26b3c",1)),a,b,.3,.08,1,.65+i*.05),{name:"bench"+i})); }

  // ---- hospital: the one building that must never go dark ----
  if(P.has_hospital){ const on=!LIT||state.hosp, gx=6.25, gy=.5, w=2.1, d=1.9, h=52;
    let g=box(gx,gy,w,d,h,"#e9edf1","#ffffff","#dfe5ec");
    g+=box(gx+.2,gy+.2,.45,.3,h+7,"#c9d1da","#b6c0cb","#a6b1bd",h)+box(gx+1.5,gy+.2,.4,.3,h+4,"#7fb8e8","#5e9fd6","#4f8cc2",h);
    const cross=on?(NIGHTISH?"#ff4d4f":"#e5383b"):"#4a2a2e";
    g+=poly([pt(gx+.9,gy+.7,h),pt(gx+1.2,gy+.7,h),pt(gx+1.2,gy+1.5,h),pt(gx+.9,gy+1.5,h)],cross)+poly([pt(gx+.65,gy+.95,h),pt(gx+1.45,gy+.95,h),pt(gx+1.45,gy+1.25,h),pt(gx+.65,gy+1.25,h)],cross);
    if(LIT&&on) g+=glow(gx+1.05,gy+1.1,40,.3,"#ff4d4f");
    for(let f=0;f<3;f++){ for(let i=0;i<5;i++) g+=winF(gx+.12+i*.4,gy+d,h-8-f*15,LIT&&on,.2,9); for(let i=0;i<4;i++) g+=winS(gx+w,gy+.15+i*.42,h-8-f*15,LIT&&on,.22,9); }
    if(NIGHT&&LIT&&on&&state.egg==="ward"){ // an odd night event: a party behind the top-floor windows
      const cols=["#ff5ad1","#5ad1ff","#ffd35a","#7dff8a","#ff8a2a"];
      for(let i=0;i<5;i++){ const a=gx+.12+i*.4, [hx,hy]=pt(a+.1,gy+d,h-13.5).split(",").map(Number);
        g+=poly([pt(a,gy+d,h-8),pt(a+.2,gy+d,h-8),pt(a+.2,gy+d,h-17),pt(a,gy+d,h-17)],cols[i],`class="disco" style="animation-delay:-${(i*.13).toFixed(2)}s"`)+
          `<g class="eggbob" style="animation-delay:-${(i*.11).toFixed(2)}s"><circle cx="${hx}" cy="${hy}" r="1.9" fill="#2b2f36"/><rect x="${hx-1.6}" y="${hy+1.6}" width="3.2" height="3" fill="#2b2f36"/></g>`; }
      const [nx,ny]=pt(gx+.9,gy+d,h+4).split(",").map(Number);
      g+=`<text class="pnote" x="${nx-16}" y="${ny}" font-size="13" fill="#ffd35a">♪</text><text class="pnote" x="${nx+8}" y="${ny+6}" font-size="15" fill="#ff5ad1" style="animation-delay:-.5s">♫</text>`+glow(gx+1,gy+d+.3,44,.3,"#ff5ad1"); }
    g+=poly([pt(gx+.75,gy+d,14),pt(gx+1.35,gy+d,14),pt(gx+1.35,gy+d+.35,12),pt(gx+.75,gy+d+.35,12)],shade("#7fc4ee",1))+poly([pt(gx+.85,gy+d,12),pt(gx+1.25,gy+d,12),pt(gx+1.25,gy+d,0),pt(gx+.85,gy+d,0)],LIT&&on?WARMW:shade("#9fd3ef",1));
    if(NIGHT){ const [mx,my]=pt(gx+w,gy+1.55,7).split(",").map(Number), mc=state.hosp?"#6fe0ff":"#ef6b6b";   // service point where the hospital's line arrives
      g+=(state.hosp?`<circle cx="${mx}" cy="${my}" r="5" fill="${mc}" opacity=".3"/>`:"")+`<rect x="${mx-2.2}" y="${my-2.6}" width="4.4" height="5.2" rx="1" fill="${state.hosp?mc:"#5a2a30"}" stroke="${state.hosp?"#e8fdff":"#ef6b6b"}" stroke-width=".6"/>`; }
    if(!on){ const x=X(gx+1.05,gy+.95), y=Y(gx+1.05,gy+.95)-h/2; g+=glow(gx+1,gy+1,60,.22,"#ff4d4f")+`<ellipse class="alarm" cx="${x}" cy="${y}" rx="62" ry="40" fill="none" stroke="#ef6b6b" stroke-width="2.5" style="transform-origin:${x}px ${y}px"/>`; }
    add(gx,gy,gx+w,gy+d,h+7,rise(g,gx,gy,w,d,1,.1),{name:"hospital",parts:[[gx,gy,gx+w,gy+d,h],[gx+.2,gy+.2,gx+.65,gy+.5,h+7],[gx+1.5,gy+.2,gx+1.9,gy+.5,h+4]]});
    zone(6.95,2.4,7.65,2.8);   // entrance canopy
    add(7.68,2.45,8.23,2.75,14,rise(box(7.68,2.45,.55,.3,11,"#ffffff","#f5f5f5","#e2e2e2")+poly([pt(7.83,2.75,9),pt(8.03,2.75,9),pt(8.03,2.75,5),pt(7.83,2.75,5)],shade("#e5383b",1))+box(7.91,2.55,.1,.1,14,"#e5383b","#c92f32","#b0282b",11),7.68,2.45,.55,.3,1,.65),{name:"ambulance"}); }

  // ---- factory: windows and smoke follow factory_on; dark if the rules wanted it on and power ran short ----
  if(P.has_factory){ const on=!LIT||state.fac, gx=6.25, gy=6.1, w=2.3, d=1.5, h=26;
    let g=box(gx,gy,w,d,h,"#8b8f96","#a5a9b0","#8e9299");
    for(let i=0;i<3;i++){ const a=gx+i*.75; g+=poly([pt(a,gy,h),pt(a,gy+d,h),pt(a+.75,gy+d,h+12),pt(a+.75,gy,h+12)],shade(SNOW?SNOWC:"#6f747c",1))+poly([pt(a+.75,gy,h+12),pt(a+.75,gy+d,h+12),pt(a+.75,gy+d,h),pt(a+.75,gy,h)],shade("#bfe3f5",1-DARK*.4)); }
    for(let k=0;k<2;k++){ const cx=gx+1.5+k*.45, cy=gy+.2; for(let b=0;b<4;b++) g+=box(cx,cy,.24,.24,h+12+(b+1)*9,b%2?"#ffffff":"#e8662f",b%2?"#f2f2f2":"#d9582a",b%2?"#dcdcdc":"#bf4c24",h+12+b*9); }
    for(let i=0;i<5;i++) g+=winF(gx+.12+i*.43,gy+d,h-8,LIT&&on,.24,9);
    if(on) g+=`<g class="smoke${STORM?" wind":""}">${[0,1].map(k=>{ const x=X(gx+1.62+k*.45,gy+.32), y=Y(gx+1.62+k*.45,gy+.32)-h-56; return `<circle cx="${x}" cy="${y}" r="8" fill="#ffffff" opacity=".75"/><circle cx="${x+9}" cy="${y-10}" r="10" fill="#f1f1f1" opacity=".55"/>`; }).join("")}</g>`;
    if(NIGHT&&E.facWanted&&!state.fac){ const x=X(gx+w/2,gy+d/2), y=Y(gx+w/2,gy+d/2)-h/2; g+=`<ellipse class="alarm" cx="${x}" cy="${y}" rx="70" ry="40" fill="none" stroke="#ef6b6b" stroke-width="2" style="transform-origin:${x}px ${y}px"/>`; }
    add(gx,gy,gx+w,gy+d,h+48,rise(g,gx,gy,w,d,2,.05),{name:"factory",parts:[[gx,gy,gx+w,gy+d,h+12],[gx+1.5,gy+.2,gx+1.74,gy+.44,h+48],[gx+1.95,gy+.2,gx+2.19,gy+.44,h+48]]});
    add(7.62,7.75,8.34,8.05,13,rise(box(7.62,7.75,.5,.3,13,"#f4f4f4","#ffffff","#dedede")+box(8.12,7.75,.22,.3,10,"#e8662f","#d9582a","#bf4c24"),7.62,7.75,.72,.3,2,.4),{name:"delivery truck"}); }
  // ---- industrial district: warehouse, tanks, containers, smokestack, freight cars, power line ----
  if(IND){ zone(6.2,5.2,9.05,8.42);
    const wx=6.35, wy=7.85, ww=1.15, wd=.45, wh=15;
    let g=box(wx,wy,ww,wd,wh,"#c7b28c","#d6c29c","#b8a37f");
    for(let i=0;i<3;i++) g+=poly([pt(wx+.1+i*.36,wy+wd,10),pt(wx+.36+i*.36,wy+wd,10),pt(wx+.36+i*.36,wy+wd,0),pt(wx+.1+i*.36,wy+wd,0)],shade("#7d7466",1));
    g+=poly([pt(wx,wy+wd,wh),pt(wx+ww,wy+wd,wh),pt(wx+ww,wy+wd,wh-2),pt(wx,wy+wd,wh-2)],shade("#e36742",1));
    addAt(wx,wy,ww,wd,wh,rise(g,wx,wy,ww,wd,2,.35),{name:"warehouse"});
    [[8.8,7.7],[8.8,8.2]].forEach(([gx,gy],i)=>{ const x=X(gx,gy), y=Y(gx,gy), r=11, h=28;
      add(gx-.22,gy-.22,gx+.22,gy+.22,h+6,rise(`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r/2}" fill="${shade("#9aa2ab",1)}"/><rect x="${x-r}" y="${y-h}" width="${2*r}" height="${h}" fill="${shade("#d5dbe1",1)}"/><rect x="${x}" y="${y-h}" width="${r}" height="${h}" fill="#000" opacity=".12"/><rect x="${x-r}" y="${y-h+9}" width="${2*r}" height="4" fill="${shade("#e36742",1)}"/><ellipse cx="${x}" cy="${y-h}" rx="${r}" ry="${r/2}" fill="${shade(SNOW?SNOWC:"#eef1f4",1)}"/>`,gx-.2,gy-.2,.4,.4,2,.5),{name:"tank"+i}); });
    [6.2,7.0,7.8].forEach((gy,i)=>addAt(9.72,gy,.24,.7,11,rise(box(9.72,gy,.24,.7,11,"#a8503a","#b85a42","#94432f"),9.72,gy,.24,.7,2,.6+i*.08),{name:"freight"+i}));
    // containers: one item per stack, so stacked boxes share a footprint instead of colliding
    [[8.62,5.3,["#e36742","#2f8f9a"]],[8.86,5.3,["#3f74c9"]],[8.62,5.66,["#5aa53d"]],[8.86,5.66,["#d9a23a","#c0392b"]]].forEach(([gx,gy,cols],i)=>{
      const g=cols.map((col,l)=>box(gx,gy,.22,.34,l*8+8,col,dk(col,.85),dk(col,.7),l*8)).join("");
      addAt(gx,gy,.22,.34,cols.length*8,rise(g,gx,gy,.22,.34,2,.4+i*.06),{name:"containers"+i}); });
    { const gx=8.66, gy=6.75, w=.2, d=.2, h=78; let g="";
      for(let b=0;b<6;b++) g+=box(gx,gy,w,d,(b+1)*13,b%2?"#f2f2f2":"#a8503a",b%2?"#e8e8e8":"#b85a42",b%2?"#d6d6d6":"#94432f",b*13);
      if(P.has_factory&&(!LIT||state.fac)) g+=smoke(X(gx+.1,gy+.1),Y(gx+.1,gy+.1)-h-8,1.4,"smoke"+(STORM?" wind":""));
      addAt(gx,gy,w,d,h+20,rise(g,gx,gy,w,d,2,.2),{name:"smokestack"}); }
    const pyl=[[9.4,5.5],[9.4,6.95],[9.4,8.4]], PH=50, st=shade("#7d8792",1);
    pyl.forEach(([gx,gy],i)=>{ const x=X(gx,gy), y=Y(gx,gy);
      add(gx-.15,gy-.1,gx+.15,gy+.1,PH,rise(`<path d="M${x-7} ${y}L${x-1.5} ${y-PH}M${x+7} ${y}L${x+1.5} ${y-PH}M${x-5.6} ${y-12}L${x+4.4} ${y-24}M${x+5.6} ${y-12}L${x-4.4} ${y-24}M${x-4} ${y-26}L${x+3} ${y-38}M${x+4} ${y-26}L${x-3} ${y-38}M${x-12} ${y-PH+4}H${x+12}M${x-9} ${y-PH+12}H${x+9}" stroke="${st}" stroke-width="1.3" fill="none"/>`,gx-.1,gy-.1,.2,.2,2,.3+i*.1),{name:"pylon"+i}); });
    let wires=""; for(let i=0;i<2;i++){ const a=pyl[i], b=pyl[i+1]; for(const [dy,dx] of [[PH-4,-12],[PH-4,12],[PH-12,-9],[PH-12,9]]){ const x1=X(...a)+dx, y1=Y(...a)-dy, x2=X(...b)+dx, y2=Y(...b)-dy; wires+=`<path d="M${x1} ${y1}Q${(x1+x2)/2} ${(y1+y2)/2+8} ${x2} ${y2}" stroke="${shade("#3a4048",1)}" stroke-width=".7" fill="none"/>`; } }
    late+=GROW===2?`<g class="fadein" style="animation-delay:.85s">${wires}</g>`:wires; }

  // ---- generation: solar panels (they only make energy by day, in the model) ----
  // the build of the day is drawn in full and highlighted, from the plan (picked, not built yet) to the morning after its first night
  const NEWB=state.fresh||null;
  const freshG=(svg,gx,gy,w,d,h,label,below)=>{ const x=X(gx+w/2,gy+d/2), y=Y(gx+w/2,gy+d/2), top=below?Y(gx+w,gy+d)+26:Y(gx+w/2,gy+d/2)-h-14;   // below: the tag sits on the ground in front
    late+=`<g class="freshtag"><rect x="${(x-label.length*3.1-10).toFixed(1)}" y="${(top-11).toFixed(1)}" width="${(label.length*6.2+20).toFixed(1)}" height="16" rx="8" fill="rgba(10,14,20,.82)" stroke="#7dff9a"/><text x="${x.toFixed(1)}" y="${(top+1).toFixed(1)}" text-anchor="middle" font-family="Red Hat Mono,monospace" font-size="10" font-weight="700" fill="#7dff9a">${label}</text></g>`;
    return `<ellipse class="freshring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(22+w*20).toFixed(0)}" ry="${(10+d*9).toFixed(0)}" fill="#7dff9a" opacity=".16" stroke="#7dff9a" stroke-width="1.4"/><g class="fresh">${svg}</g>`; };
  const nPan=Math.min(c.panels+(state.ghost==="panel"?1:0),15);
  zone(.6,5.25,4.45,(nPan>10?8.1:nPan>5?7.05:6.0)+.8);   // panel rows plus a clear strip in front, so nothing hides them
  const PAN=mixc(WARM?"#4a6fc0":"#2f6fd1","#14284c",DARK), PANL=mixc("#d8ecff","#2c4478",DARK), FRAME=shade("#c7ccd3",1);
  for(let i=0;i<nPan;i++){ const gx=.7+(i%5)*.75, gy=5.35+Math.floor(i/5)*1.05, x=X(gx+.31,gy+.3), y=Y(gx+.31,gy+.3);
    const A=[gx,gy,8], B=[gx+.62,gy,8], Cc=[gx+.62,gy+.6,16], D=[gx,gy+.6,16], L=(p,q,t)=>p.map((v,k)=>v+(q[k]-v)*t), P2=p=>pt(...p);
    let g=`<line x1="${x}" y1="${y}" x2="${x}" y2="${y-10}" stroke="${shade("#8d96a1",1)}" stroke-width="1.8"/><line x1="${X(gx+.1,gy+.55)}" y1="${Y(gx+.1,gy+.55)}" x2="${X(gx+.1,gy+.55)}" y2="${Y(gx+.1,gy+.55)-15}" stroke="${shade("#8d96a1",1)}" stroke-width="1.2"/>`;
    g+=poly([P2(A),P2(B),P2(Cc),P2(D)],PAN,`stroke="${FRAME}" stroke-width="1.2"`);
    for(const t of [1/3,2/3]) g+=`<line x1="${X(...L(A,B,t))}" y1="${Y(...L(A,B,t))-L(A,B,t)[2]}" x2="${X(...L(D,Cc,t))}" y2="${Y(...L(D,Cc,t))-L(D,Cc,t)[2]}" stroke="${PANL}" stroke-width=".6"/>`;
    const m1=L(A,D,.5), m2=L(B,Cc,.5); g+=`<line x1="${X(...m1)}" y1="${Y(...m1)-m1[2]}" x2="${X(...m2)}" y2="${Y(...m2)-m2[2]}" stroke="${PANL}" stroke-width=".6"/>`;
    if(solarOn){ const a=L(A,B,.15), b=L(A,B,.35), cc=L(D,Cc,.55), dd=L(D,Cc,.35); g+=`<polygon class="glint" points="${[a,b,cc,dd].map(P2).join(" ")}" fill="#ffffff" style="--gl:${(.25+P.sun/14).toFixed(2)};${sync(3.4,i*.45)}"/>`; }
    addAt(gx,gy,.62,.6,16,NEWB==="panel"&&i===nPan-1?freshG(g,gx,gy,.62,.6,i>=10?50:16,"NEW PANEL"):g,{name:"panel"+i}); }

  // ---- storage: battery containers with a charge gauge (stored energy vs capacity, from aityx) ----
  const capDraw=cap+(state.ghost==="battery"?30:0), cells=Math.min(5,Math.max(1,Math.round(capDraw/30))), cellCap=capDraw/cells;
  zone(.3,8.5,.65+cells*.85,9.95);                                 // battery yard and the ground in front of it
  for(let i=0;i<cells;i++){ const gx=.65+i*.85, gy=8.55, w=.7, d=.6, h=22;
    const f=stored==null?0:Math.max(0,Math.min(1,(stored-i*cellCap)/cellCap));
    const lvl=stored==null?"#5f6b78":stored/cap>.5?"#5fd38a":stored/cap>.2?"#f2c14e":"#ef6b6b";
    let g=box(gx,gy,w,d,h,"#5f9a6a","#4f8a5b","#3f7a4c");
    g+=box(gx+.28,gy+.22,.14,.16,h+3,"#c9ced6","#b6bcc5","#a3aab3",h);                         // terminal: reads as a battery
    const g0=gx+.14, g1=gx+.56, z0=3, z1=h-4;                                                  // gauge window on the front face
    g+=poly([pt(g0,gy+d,z1),pt(g1,gy+d,z1),pt(g1,gy+d,z0),pt(g0,gy+d,z0)],NIGHTISH?"#0d151c":"#20302a",`stroke="${shade("#cfe9d8",1)}" stroke-width=".6"`);
    if(f>0){ const zt=z0+(z1-z0)*f; g+=poly([pt(g0+.03,gy+d,zt),pt(g1-.03,gy+d,zt),pt(g1-.03,gy+d,z0+1),pt(g0+.03,gy+d,z0+1)],lvl,LIT?`opacity=".95"`:""); }
    addAt(gx,gy,w,d,h+3,NEWB==="battery"&&i===cells-1?freshG(g,gx,gy,w,d,h+3,"NEW +30 STORAGE",true):g,{name:"battery"+i}); }
  { // the yard tag: stored / capacity, and whether it is charging or discharging this hour
    const bx=X(.65+cells*.85/2,8.55)-6, by=Y(.65+cells*.85/2,8.55)-40;
    const empty=stored===0, dir=NIGHT?(E.after<E.before?-1:E.after>E.before?1:0):0;
    const txt=E.mode==="plan"?`CAPACITY ${Math.round(cap)}`+(capDraw>cap?` → ${Math.round(capDraw)}`:""):`${Math.round(stored)} / ${Math.round(cap)}`+(E.mode==="dusk"?" AT DUSK":E.mode==="morning"?" LEFT":"");
    const col=empty?"#ef6b6b":dir<0?"#f2c14e":dir>0?"#7dff9a":"#cfd6df", wdt=(empty?("EMPTY · 0 / "+Math.round(cap)).length:txt.length)*6.15+(dir?24:14);
    late+=`<g${empty?' class="pulse2"':""}><rect x="${(bx-wdt/2).toFixed(1)}" y="${by-11}" width="${wdt.toFixed(1)}" height="16" rx="8" fill="rgba(10,14,20,.78)" stroke="${col}" stroke-width="1"/>`+
      `<text x="${(bx-wdt/2+8).toFixed(1)}" y="${by+1}" font-family="Red Hat Mono,monospace" font-size="10" font-weight="600" fill="${col}">${empty?"EMPTY · 0 / "+Math.round(cap):txt}</text>`+
      (dir?`<g class="chev${dir>0?" up":""}" style="${sync(1.6)}"><path d="M${(bx+wdt/2-15).toFixed(1)} ${dir>0?by-1:by-6}l3.5 ${dir>0?-4:4}l3.5 ${dir>0?4:-4}" fill="none" stroke="${col}" stroke-width="1.6"/></g>`:"")+`</g>`; }

  // ---- generation: wind turbines, in the energy park with the panels and batteries; they spin only while the night's wind feeds them ----
  const nTurb=Math.min(c.turbines+(state.ghost==="turbine"?1:0),7);
  for(let i=0;i<nTurb;i++){ const gx=.24, gy=5.45+i*.7, nw=NEWB==="turbine"&&i===nTurb-1, x=X(gx,gy), y=Y(gx,gy), spin=windNow>0;
    const tg=`<ellipse cx="${x}" cy="${y}" rx="7" ry="3" fill="#000" opacity=".15"/><path d="M${x-2.4} ${y}L${x-1} ${y-70}L${x+1} ${y-70}L${x+2.4} ${y}Z" fill="${shade("#ffffff",1)}"/><g transform="translate(${x} ${y-70})"><g${spin?` class="spin" style="animation-duration:${(3.4/windNow).toFixed(2)}s"`:` transform="rotate(${i*23})"`}>${[0,120,240].map(a=>`<g transform="rotate(${a})"><path d="M0 0L-2 -24L0 -27L2 -24Z" fill="${shade("#ffffff",1)}"/><path d="M-1.6 -19L0 -27L1.6 -19Z" fill="${shade("#e8662f",1)}"/></g>`).join("")}</g></g><circle cx="${x}" cy="${y-70}" r="2.6" fill="${shade(spin?"#7dff9a":"#c9ced6",1)}"/>`;
    addAt(gx-.06,gy-.06,.12,.12,97,nw?freshG(tg,gx-.06,gy-.06,.12,.12,97,"NEW TURBINE"):tg,{name:"turbine"+i}); }

  // ================= placement helpers =================
  const onRoad=(gx,gy,r)=>(gy+r>4&&gy-r<5)||(gx+r>5&&gx-r<6);
  const inZone=(gx,gy,r)=>zones.some(z=>gx+r>z[0]&&gx-r<z[2]&&gy+r>z[1]&&gy-r<z[3]);
  const behind=(a,b)=>{ if(b.x0>=a.x1-1e-6) return true; if(a.x0>=b.x1-1e-6) return false; if(b.y0>=a.y1-1e-6) return true; if(a.y0>=b.y1-1e-6) return false; return a.x0+a.x1+a.y0+a.y1<=b.x0+b.x1+b.y0+b.y1; };
  const gapTo=(p,b)=>Math.hypot(Math.max(b.x0-p.gx,0,p.gx-b.x1),Math.max(b.y0-p.gy,0,p.gy-b.y1))-p.r;
  const taken=[];
  const fits=p=>{ if(onRoad(p.gx,p.gy,p.r)||inZone(p.gx,p.gy,p.r)||inPond(p.gx,p.gy,p.r)) return false;
    if(p.gx-p.r<.05||p.gy-p.r<.05||p.gx+p.r>NX-.05||p.gy+p.r>NY-.05||(IND&&p.gx+p.r>9.66)) return false;
    const x=X(p.gx,p.gy), y=Y(p.gx,p.gy), me={x0:p.gx-p.r,y0:p.gy-p.r,x1:p.gx+p.r,y1:p.gy+p.r}, hit=(b,list)=>list.some(([dx,dy])=>b.hull.some(H=>inHull(H,x+dx,y+dy)));
    for(const b of solids){ const g=gapTo(p,b); if(g<(p.kind==="pole"?.18:.04)) return false;   // never on a building's ground
      if(b.h<=26) continue;                                                                    // low things never hide a prop
      if(behind(b,me)){ if(g<.5&&hit(b,p.samples)) return false; }                             // in front: only with open ground between
      else if(hit(b,p.samples.slice(0,3))) return false; }                                    // behind a tall one: its base and pole stay in view
    for(const q of taken) if(Math.hypot(q.gx-p.gx,q.gy-p.gy)<q.r+p.r) return false;
    return true; };
  const place=p=>{ if(!fits(p)) return false; taken.push(p); add(p.gx-p.r,p.gy-p.r,p.gx+p.r,p.gy+p.r,p.h,p.svg(),{solid:false,name:p.kind}); return true; };

  // ================= power distribution network (illustrative) =================
  // The model counts energy for the whole city per hour; it does not route wires. This network only shows the idea:
  // sun and wind -> battery yard -> main line along the south kerb -> branches to the houses, the hospital and the factory.
  // Every colour comes from aityx's answers for this hour. Poles are the streetlights; they sit only on kerbs that stay clear in every chapter.
  {   // all distribution lines run on the ground; streetlights are plain lamps beside them
    const dischg=NIGHT&&E.after<E.before, chg=NIGHT&&E.after>E.before, windOn=NIGHT&&c.turbines>0&&windNow>0, supply=dischg||windOn||chg;
    const hoSt=NIGHT&&P.has_hospital?(state.hosp?"flow":"dead"):"idle";
    const fSt=NIGHT&&P.has_factory&&E.facWanted?(state.fac?"flow":"dead"):"idle";
    const lSt=NIGHT&&P.has_lights&&E.lightsWanted?(state.lights?"flow":"dead"):"idle";
    const COL={flow:"#6fe0ff",charge:"#7dff9a",weak:"#f2c14e",dead:"#ef6b6b"};
    // -- streetlights: plain lamps on fixed sidewalk spots (south kerb of the main road, east kerb of the side road), each checked against every building --
    const LAMPS={W:[.6,5.07,[0,-1]],A:[1.98,5.07,[0,-1]],B:[4.62,5.07,[0,-1]],C:[6.38,5.07,[0,-1]],D:[7.6,5.07,[0,-1]],E:[9.5,5.07,[0,-1]],F:[6.065,7.9,[-1,0]],G:[6.065,9.35,[-1,0]]};
    const LH=32, PS=[[0,0],[0,-10],[0,-20],[0,-32],[-5,-30],[5,-30]], up={};
    for(const [k,[gx,gy]] of Object.entries(LAMPS)) up[k]=fits({kind:"pole",gx,gy,r:.06,samples:PS});
    const lampOn=LIT&&state.lights;
    const lampSvg=(gx,gy,arm)=>{ const x=X(gx,gy), y=Y(gx,gy), pc=shade(VIL?"#7a5430":"#4a535e",1), ac=shade(VIL?"#5a3d22":"#3a424c",1);
      const ae=[gx+arm[0]*.22,gy+arm[1]*.22], lx=X(...ae), ly=Y(...ae)-LH+3;
      let g=`<ellipse cx="${x}" cy="${y}" rx="4" ry="1.8" fill="#000" opacity=".2"/><rect x="${(x-1.2).toFixed(1)}" y="${(y-LH).toFixed(1)}" width="2.4" height="${LH}" rx="1" fill="${pc}"/>`;
      g+=`<path d="M${x} ${(y-LH+1).toFixed(1)}Q${((x+lx)/2).toFixed(1)} ${(y-LH-3).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}" fill="none" stroke="${ac}" stroke-width="1.5" stroke-linecap="round"/>`;
      g+=`<rect x="${(lx-3.4).toFixed(1)}" y="${(ly-1.6).toFixed(1)}" width="6.8" height="3.2" rx="1.4" fill="${shade(SNOW?SNOWC:VIL?"#4a3424":"#2f353d",1)}"/><rect x="${(lx-2.5).toFixed(1)}" y="${(ly+1.2).toFixed(1)}" width="5" height="1.7" rx=".8" fill="${lampOn?"#ffe28a":LIT?"#2a2f38":shade("#fff3c4",1)}"/>`;
      if(lampOn) s+=`<ellipse cx="${X(...ae).toFixed(1)}" cy="${(Y(...ae)+2).toFixed(1)}" rx="28" ry="12" fill="url(#${LG})" opacity="${GL.toFixed(2)}"/>`;  // light pool on the road
      return g; };
    Object.entries(LAMPS).forEach(([k,[gx,gy,arm]])=>{ if(up[k]) add(gx-.06,gy-.06,gx+.06,gy+.06,LH,lampSvg(gx,gy,arm),{name:"pole"}); });
    // -- cables --
    const ugPts=[];      // underground runs, kept clear of trees
    const pulse=(d,k,dash="1.6 11")=>`<path class="flow" d="${d}" fill="none" stroke="${COL[k]}" stroke-width="2" stroke-linecap="round" stroke-dasharray="${dash}" style="${sync(1.4)}"/>`;
    const ug=(pts,k)=>{ // buried cable: a faint kerbside line with marker dashes; pulses run in the order of the points
      ugPts.push(pts); const d="M"+pts.map(([a,b])=>`${X(a,b).toFixed(1)},${Y(a,b).toFixed(1)}`).join(" L");
      let o=`<path d="${d}" fill="none" stroke="${NIGHTISH?"#0a0f15":"#3a4452"}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="${NIGHTISH?.8:.45}"/>`;
      if(k==="idle") o+=`<path d="${d}" fill="none" stroke="${NIGHTISH?"#56606c":"#aab3bd"}" stroke-width=".9" stroke-dasharray="3 4" opacity="${NIGHTISH?.5:.7}"/>`;
      else if(k==="dead") o+=`<path d="${d}" fill="none" stroke="${COL.dead}" stroke-width="1.4" stroke-dasharray="2 5" opacity=".9"/>`;
      else o+=glowLine(d,k)+chevrons(pts,k);
      s+=o; };
    function glowLine(d,k){ return `<path d="${d}" fill="none" stroke="${COL[k]}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity="${NIGHTISH?.2:.12}"/><path d="${d}" fill="none" stroke="${COL[k]}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" opacity="${NIGHTISH?.95:.8}"/><path class="flow" d="${d}" fill="none" stroke="#effdff" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="1.4 13" opacity=".9" style="${sync(1.4)}"/>`; }
    function chevrons(pts,k){ // "›››" on longer runs, lighting up one after another in the direction of flow
      let o=""; for(let i=0;i<pts.length-1;i++){ const x1=X(...pts[i]), y1=Y(...pts[i]), x2=X(...pts[i+1]), y2=Y(...pts[i+1]), L=Math.hypot(x2-x1,y2-y1); if(L<64) continue;
        const ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI, mx=(x1+x2)/2, my=(y1+y2)/2, ux=(x2-x1)/L, uy=(y2-y1)/L;
        for(let j=0;j<3;j++){ const cx=mx+ux*(j-1)*6, cy=my+uy*(j-1)*6;
          o+=`<path class="chv" d="M-2.2,-2.6 L1.4,0 L-2.2,2.6" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${ang.toFixed(1)})" fill="none" stroke="${COL[k]}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="animation-delay:${(j*.22-((now)%1.2)).toFixed(2)}s"/>`; } }
      return o; }
    const dot=(p,k)=>{ const on=k&&k!=="idle"&&k!=="dead"; s+=(on?`<circle cx="${X(...p).toFixed(1)}" cy="${Y(...p).toFixed(1)}" r="5" fill="${COL[k]}" opacity="${NIGHTISH?.22:.15}"/>`:"")+`<circle cx="${X(...p).toFixed(1)}" cy="${Y(...p).toFixed(1)}" r="2.3" fill="${k&&k!=="idle"?COL[k]:(NIGHTISH?"#3b4450":"#8b95a3")}" stroke="${NIGHTISH?"#05080c":"#2b3340"}" stroke-width=".8"/>`; };
    const TX=2.135, SOLT=[TX,5.98], BATT=[TX,8.5], LY=5.13, KX=6.13;   // TX: the tie runs in the gap between two panel columns   // LY: the main line, on the ground just beside the lamp bases; KX: the side-road kerb line
    // -- generation and storage tie into the main line at A --
    const solK=solarOn?(P.sun>=5?"flow":"weak"):"idle", stK=dischg?"flow":chg?"charge":"idle";
    const out=NIGHT&&(dischg||windOn);   // at night the yard (battery plus wind) feeds the city
    ug(solarOn?[SOLT,BATT]:[BATT,SOLT],solarOn?solK:out?"flow":"idle");       // panels -> battery yard by day; yard -> main line at night
    ug([SOLT,[TX,LY]],out?"flow":"idle");
    dot(SOLT,solarOn?solK:out?"flow":"idle"); dot(BATT,solarOn?solK:out?"flow":"idle");
    // wind collector: each turbine taps into a ground line that runs down the energy park and enters the battery yard from the front
    const nT=Math.min(c.turbines,7);
    if(nT>0){ const wk=windOn?(chg?"charge":"flow"):"idle", WX=.5, WY=9.42;
      ug([[WX,5.45],[WX,WY],[1.0,WY],[1.0,9.2]],wk); dot([1.0,9.2],wk);
      for(let i=0;i<nT;i++){ const ty=5.45+i*.7; ug([[.3,ty],[WX,ty]],wk); dot([WX,ty],wk); } }
    // -- main line: one continuous ground line along the south kerb, west end to east end; it does not depend on which lamps fit --
    const NODES=[.6,TX,4.62,6.38,7.6,9.48], AX=TX;
    // which way energy moves on a stretch (illustrative): out of the battery at A, in from the wind at the east end, toward A when charging
    const trunk=xa=>out?(xa<AX?["flow",true]:["flow",false]):["idle",false];   // energy leaves the yard at A and runs both ways along the main line
    for(let i=0;i<NODES.length-1;i++){ const xa=NODES[i], xb=NODES[i+1], [k,rev]=trunk(xa); ug(rev?[[xb,LY],[xa,LY]]:[[xa,LY],[xb,LY]],k); }
    // each streetlight has a small ground connection point on the line beside its base
    const lineOn=NIGHT&&supply, poleK=lineOn?(lSt==="dead"?"weak":"flow"):"idle";
    Object.entries(LAMPS).forEach(([k,[gx,gy]])=>{ if(up[k]) dot(k==="F"||k==="G"?[KX,gy]:[gx,LY],poleK); });
    // -- blocks: from pole B, across the road, up a feeder on the east side of the grid, then a line along the front of each row to every door --
    { const FX=4.72, rowK=r=>NIGHT?(rowLit(r)>=RW?"flow":rowLit(r)>0?"weak":"dead"):"idle", anyK=NIGHT?([...Array(RW).keys()].some(r=>rowLit(r)>0)?"flow":"dead"):"idle";
      ug([[LAMPS.B[0],LY],[FX,LY],[FX,rowLineY(0)]],anyK); dot([FX,LY],anyK);
      for(let r=0;r<RW;r++){ const ly=rowLineY(r), k=rowK(r), doors=[...Array(RW).keys()].map(c=>blockAt(r,c)[0]+.68*KB);
        ug([[FX,ly],[Math.min(...doors),ly]],k); dot([FX,ly],k);
        doors.forEach((dx,c)=>{ const dk=NIGHT?(c<rowLit(r)?"flow":"dead"):"idle"; ug([[dx,ly],[dx,blockAt(r,c)[1]+.9*KB]],dk); }); } }
    // -- hospital: from pole D along the kerb, across the road, up the open strip between the shops and the barn, into its east wall --
    const K0=[6.38,LY];
    if(P.has_hospital){ ug([[7.6,LY],[8.44,LY],[8.44,2.05],[8.37,2.05]],hoSt); dot([8.37,2.05],hoSt); }
    // -- side-road branch: from the main line at the corner, down the east kerb past the two southern streetlights, with a tap into the factory --
    const kerbK=fSt==="flow"||lSt==="flow"?"flow":fSt==="dead"?"dead":supply?"flow":"idle";
    ug([[KX,LY],[KX,9.35]],kerbK); dot([KX,LY],(hoSt==="flow"||kerbK==="flow")?"flow":kerbK);
    if(P.has_factory){ ug([[KX,7.72],[6.9,7.72],[6.9,7.62]],fSt); dot([6.9,7.62],fSt); }
    window.__gridCheck={lamps:Object.entries(up).filter(([,v])=>v).map(([k])=>k),overhead:(late.match(/Q/g)||[]).length};
    // keep trees off every buried run
    ugPts.forEach(pts=>{ for(let i=0;i<pts.length-1;i++){ const [a,b]=pts[i], [c2,d]=pts[i+1]; zone(Math.min(a,c2)-.18,Math.min(b,d)-.18,Math.max(a,c2)+.18,Math.max(b,d)+.18); } });
  }

  // ================= props, checked against every building, pole and cable =================
  const tc=[[1.0,10.75],[2.7,10.95],[4.2,11.05],[.35,11.2],[3.3,10.5],[7.1,11.05],[8.4,10.75],[9.25,11.3],[6.6,10.35],[1.8,10.2],[4.6,10.35],[8.0,11.2],[4.55,.4],[4.6,1.8],[4.55,3.25],[6.15,.15],[.2,9.55],[3.5,8.2],[9.0,9.55],[7.0,9.6],[1.1,9.62],[2.9,9.6],[.35,7.6],[4.15,8.0],[6.6,9.75]];
  if(!IND) tc.push([9.8,3.1],[9.62,6.1],[9.62,7.6]);
  if(!IND) tc.push([2.3,9.6],[9.6,9.6],[6.9,8.3],[6.7,6.4],[8.3,7.0]);
  if(VIL) tc.push([7.7,6.2],[7.0,7.35],[8.6,5.6],[6.5,5.5],[8.4,7.9],[6.3,3.3],[7.5,3.4]);
  tc.forEach(([gx,gy])=>place({kind:"tree",gx,gy,r:.26,h:34,samples:TREE_S,svg:()=>tree(gx,gy)}));
  if(!SNOW){ const fl=[[1.6,11.05],[3.6,11.2],[7.6,10.6],[8.9,11.0],[4.3,.9],[4.4,2.6],[3.9,9.2],[1.2,9.3],[4.3,6.2],[2.6,8.3]];
    if(!TOWN) fl.push([6.6,3.7],[8.1,3.6]);
    if(!IND) fl.push([7.2,6.8],[8.0,7.6]);
    if(VIL) fl.push([6.5,7.0],[7.6,5.6],[8.7,6.6]);
    fl.forEach(([gx,gy])=>place({kind:"flowers",gx,gy,r:.12,h:4,samples:[[0,0]],svg:()=>flowers(gx,gy)})); }
  if(LIT) [[6.95,8.5],[8.95,8.65],[8.7,9.85]].forEach(([gx,gy])=>place({kind:"parklamp",gx,gy,r:.05,h:10,samples:[[0,0],[0,-8]],svg:()=>`<circle cx="${X(gx,gy)}" cy="${Y(gx,gy)-8}" r="2.2" fill="${WARMW}"/><ellipse cx="${X(gx,gy)}" cy="${Y(gx,gy)}" rx="14" ry="6" fill="${WARMW}" opacity="${(.2*GL).toFixed(3)}"/>`}));
  if(TOWN&&!LIT){ const ppl=STORM?[[1.2,3.93],[7.2,5.07]]:[[1.2,3.93],[3.0,5.07],[4.93,1.1],[6.07,6.6]].concat(IND&&!SNOW?[[7.4,5.07],[8.6,3.93]]:[]);
    const cols=SNOW?["#c0392b","#2f6fd1","#2e7d4f","#7b3fa0"]:["#3f74c9","#e36742","#5aa53d","#9a5bd6","#f2a33a","#2b2f36"];
    ppl.forEach(([gx,gy],i)=>place({kind:"person",gx,gy,r:.05,h:12,samples:[[0,0],[0,-9]],svg:()=>{ const x=X(gx,gy), y=Y(gx,gy);
      return `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.3" fill="#000" opacity=".2"/><rect x="${x-1.7}" y="${y-7}" width="3.4" height="6.4" rx="1.5" fill="${shade(cols[i%cols.length],1)}"/><circle cx="${x}" cy="${y-8.8}" r="1.8" fill="${shade("#f1c9a5",1)}"/>`+
        (STORM?`<path d="M${x-6} ${y-10.5}Q${x} ${y-17} ${x+6} ${y-10.5}Z" fill="${shade(i?"#3f74c9":"#e36742",1)}"/><line x1="${x}" y1="${y-10.5}" x2="${x}" y2="${y-6}" stroke="#2b2f36" stroke-width=".7"/>`:"")+
        (SNOW?`<rect x="${x-2}" y="${y-7.4}" width="4" height="1.4" fill="${shade("#f2c14e",1)}"/><rect x="${x-1.9}" y="${y-11}" width="3.8" height="1.5" rx=".7" fill="${shade("#ffffff",1)}"/>`:""); }})); }

  // ================= traffic: fixed lanes, one speed, the two roads take turns through the crossing =================
  const vehicle=(kind,col,ax,dir,L)=>{ const Wd=.26, vq=(gx,gy,z)=>`${(X(gx,gy)-X(0,0)).toFixed(1)},${(Y(gx,gy)-z-Y(0,0)).toFixed(1)}`;
    const vb=(a,b,i,z0,z1,top,fr,sd)=>{ const x0=ax==="x"?a:i, y0=ax==="x"?i:a, w=ax==="x"?b-a:Wd-2*i, d=ax==="x"?Wd-2*i:b-a;
      return poly([vq(x0,y0,z1),vq(x0+w,y0,z1),vq(x0+w,y0+d,z1),vq(x0,y0+d,z1)],top)+poly([vq(x0,y0+d,z1),vq(x0+w,y0+d,z1),vq(x0+w,y0+d,z0),vq(x0,y0+d,z0)],fr)+poly([vq(x0+w,y0,z1),vq(x0+w,y0+d,z1),vq(x0+w,y0+d,z0),vq(x0+w,y0,z0)],sd); };
    const sg=(a,b)=>dir>0?[a*L,b*L]:[L-b*L,L-a*L], roof=c=>shade(SNOW?SNOWC:c,1.05), glass=mixc("#bfe6fb","#2b3647",DARK);
    let v=`<ellipse cx="${(X(ax==="x"?L/2:Wd/2,ax==="x"?Wd/2:L/2)-X(0,0)).toFixed(1)}" cy="${(Y(ax==="x"?L/2:Wd/2,ax==="x"?Wd/2:L/2)-Y(0,0)+1).toFixed(1)}" rx="${ax==="x"?16:16}" ry="5" fill="#000" opacity=".16"/>`;
    if(kind==="car"){ v+=vb(0,L,0,0,5.5,roof(col),shade(col,.82),shade(col,.68)); const [a,b]=sg(.2,.7); v+=vb(a,b,.035,5.5,9.5,roof(col),glass,glass); }
    if(kind==="bus"){ v+=vb(0,L,0,0,6,shade(col,1),shade(col,.82),shade(col,.68))+vb(0,L,0,6,9,glass,glass,glass)+vb(0,L,0,9,11,roof(col),shade(col,.82),shade(col,.68)); }
    if(kind==="truck"){ const [a,b]=sg(0,.7), [c1,c2]=sg(.73,1); v+=vb(a,b,0,0,11,roof("#f4f4f4"),shade("#e9ecef",.9),shade("#e9ecef",.75))+vb(c1,c2,.01,0,8,roof("#3f74c9"),shade("#3f74c9",.82),shade("#3f74c9",.68)); }
    if(LIT){ const fx=dir>0?L+.4:-.4, cc=Wd/2, [hx,hy]=ax==="x"?[fx,cc]:[cc,fx]; v+=`<ellipse cx="${(X(hx,hy)-X(0,0)).toFixed(1)}" cy="${(Y(hx,hy)-Y(0,0)).toFixed(1)}" rx="12" ry="5" fill="#fff1b0" opacity="${(.35*GL).toFixed(2)}"/>`; }
    return v; };
  const TC=12, SPD=1.05, LEN={car:.44,bus:.85,truck:.75};
  const fleet=[["x",1,4.12,"car","#e5383b"]];
  if(TOWN) fleet.push(["x",-1,4.62,"car","#5b8ee0"],["y",1,5.12,"car","#f2c14e"],["x",-1,4.62,"bus","#f2c14e"]);
  if(IND) fleet.push(["y",-1,5.62,"car","#7fd6a8"],["x",1,4.12,"truck","#e9ecef"]);
  if(calm()) fleet.length=0;   // SMIL is not covered by the reduced-motion CSS: no traffic then
  const WIN={x:[0,TC/2],y:[TC/2,TC]}, nextSlot={}, traffic={x:"",y:""};
  fleet.forEach(([ax,dir,lane,kind,col])=>{ const L=LEN[kind], span=(ax==="x"?NX:NY)-L, D=span/SPD, Z=ax==="x"?[4.9,6.1]:[3.9,5.1];
    // seconds into its run when the body overlaps the crossing box
    const t1=dir>0?(Z[0]-L)/SPD:(span-Z[1])/SPD, t2=dir>0?Z[1]/SPD:(span+L-Z[0])/SPD;
    const key=ax+lane, at=nextSlot[key]??WIN[ax][0]+.3; nextSlot[key]=at+(t2-t1)+.5;
    const o=at-t1, b=(((o%TC)+TC)%TC)-TC, f=D/TC;
    const p0=ax==="x"?(dir>0?[0,lane]:[span,lane]):(dir>0?[lane,0]:[lane,span]), p1=ax==="x"?(dir>0?[span,lane]:[0,lane]):(dir>0?[lane,span]:[lane,0]);
    traffic[ax]+=`<g opacity="0"><g>${vehicle(kind,col,ax,dir,L)}</g><animateMotion dur="${TC}s" begin="${b.toFixed(2)}s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${f.toFixed(4)};1" path="M${X(...p0).toFixed(1)},${Y(...p0).toFixed(1)} L${X(...p1).toFixed(1)},${Y(...p1).toFixed(1)}"/><animate attributeName="opacity" dur="${TC}s" begin="${b.toFixed(2)}s" repeatCount="indefinite" keyTimes="0;${(.4/TC).toFixed(4)};${((D-.4)/TC).toFixed(4)};${f.toFixed(4)};1" values="0;1;1;0;0"/></g>`; });

  // ================= draw: blocks around the two roads, each depth-sorted by footprint, with the traffic between them =================
  const sbox=it=>[X(it.x0,it.y1),Y(it.x0,it.y0)-it.h-2,X(it.x1,it.y0),Y(it.x1,it.y1)];
  const order=list=>{ const bx=list.map(sbox), out=[], st=list.map(()=>0), ov=(p,q)=>p[0]<q[2]&&q[0]<p[2]&&p[1]<q[3]&&q[1]<p[3];
    const idx=list.map((_,i)=>i).sort((i,j)=>(list[i].x0+list[i].y0+list[i].x1+list[i].y1)-(list[j].x0+list[j].y0+list[j].x1+list[j].y1));
    const visit=i=>{ if(st[i]) return; st[i]=1; for(const j of idx) if(j!==i&&!st[j]&&ov(bx[i],bx[j])&&behind(list[j],list[i])) visit(j); st[i]=2; out.push(list[i].svg); };
    idx.forEach(visit); return out.join(""); };
  const blk=it=>{ const n=it.y1<=4.02, so=it.y0>=4.98, w=it.x1<=5.02, e=it.x0>=5.98;
    if(n&&w) return 0; if(n&&e) return 1; if(so&&w) return 2; if(so&&e) return 3;
    const cx=(it.x0+it.x1)/2, cy=(it.y0+it.y1)/2; return cy<4.5?(cx<5.5?0:1):(cx<5.5?2:3); };
  const B=[[],[],[],[]]; items.forEach(it=>B[blk(it)].push(it));
  // north-west block, then the vertical road's traffic, north-east, the horizontal road's traffic, then the two southern blocks
  s+=order(B[0])+traffic.y+order(B[1])+traffic.x+order(B[2])+order(B[3]);
  s+=late;
  // self-check for testing: buildings must never share ground
  const issues=[]; for(let i=0;i<solids.length;i++) for(let j=i+1;j<solids.length;j++){ const a=solids[i], b=solids[j]; if(a.x0<b.x1-.001&&b.x0<a.x1-.001&&a.y0<b.y1-.001&&b.y0<a.y1-.001) issues.push(a.name+" × "+b.name); }
  window.__sceneCheck={ph,tod,issues,props:taken.map(p=>p.kind+"@"+p.gx+","+p.gy),solids:solids.length};

  // ---- weather over everything ----
  const fallLayer=(n,seed,mk,dx,cls,dur)=>{ let l=""; for(let i=0;i<n;i++){ const x=((i*137+seed*53)%1040)-180, y=(i*71+seed*29)%480; l+=mk(x,y)+mk(x-dx,y-480); }
    return `<g class="${cls}" style="animation-duration:${dur}s;${sync(dur)}">${l}</g>`; };
  if(STORM){
    [[60,120,0],[330,250,.9],[520,170,1.7],[150,300,.4],[420,110,1.3],[600,260,2.1]].forEach(([x,y,o])=>s+=`<g transform="translate(${x} ${y})"><path class="windline" d="M0 0q22 -7 44 0t44 0" fill="none" stroke="#e8eef5" stroke-width="1.4" stroke-linecap="round" style="${sync(2.6,o)}"/></g>`);
    [[90,200,.2],[380,150,1.1],[250,320,1.9],[520,230,.7]].forEach(([x,y,o])=>s+=`<g transform="translate(${x} ${y})"><ellipse class="windline" rx="2.6" ry="1.2" fill="#7fa65a" style="${sync(2.6,o)}"/></g>`);
    s+=`<rect x="-80" width="840" height="480" fill="#1b2230" opacity="${(.16*(1-DARK*.6)).toFixed(2)}"/>`;
    s+=fallLayer(140,1,(x,y)=>`<line x1="${x}" y1="${y}" x2="${x-4}" y2="${y+16}"/>`,-110,"rain",.6).replace('<g class="rain"',`<g class="rain" stroke="${NIGHTISH?"#8ea4c2":"#e3ebf5"}" stroke-width="1.1" opacity="${NIGHTISH?.4:.55}"`);
    s+=fallLayer(90,7,(x,y)=>`<line x1="${x}" y1="${y}" x2="${x-2.5}" y2="${y+10}"/>`,-110,"rain",.85).replace('<g class="rain"',`<g class="rain" stroke="${NIGHTISH?"#7b90ad":"#cfd9e6"}" stroke-width=".8" opacity="${NIGHTISH?.3:.4}"`);
    s+=`<polyline class="bolt" points="150,18 136,54 150,54 130,98 146,98 128,140" fill="none" stroke="#fff6c8" stroke-width="2.6" stroke-linejoin="round" style="animation-duration:4.5s;${sync(4.5)}"/><rect class="flash" x="-80" width="840" height="480" fill="#dfe8ff" style="animation-duration:4.5s;${sync(4.5)}"/>`;
    if(GROW===ph) s+=`<rect class="flash1" x="-80" width="840" height="480" fill="#eef3ff"/>`; }
  if(SNOW){
    s+=fallLayer(70,3,(x,y)=>`<circle cx="${x}" cy="${y}" r="${1.3+(x%3)*.4}"/>`,-40,"snowf",9).replace('<g class="snowf"','<g class="snowf" fill="#ffffff" opacity=".9"');
    s+=fallLayer(50,11,(x,y)=>`<circle cx="${x}" cy="${y}" r=".9"/>`,-40,"snowf",14).replace('<g class="snowf"','<g class="snowf" fill="#ffffff" opacity=".6"'); }
  // ---- easter eggs: only drawn, never part of the night aityx runs; each moves along with the hours of the night ----
  if(state.egg&&typeof tod==="number"){ const h=tod, EG=state.egg, lerp=(a,b,t)=>a+(b-a)*t;
    // a thing that walks from where it is at this hour to where it will be at the next one
    const mover=(p0,p1,inner,dur=1.9,cls="eggmv")=>`<g class="${cls}" style="--x0:${p0[0].toFixed(1)}px;--y0:${p0[1].toFixed(1)}px;--x1:${p1[0].toFixed(1)}px;--y1:${p1[1].toFixed(1)}px;animation-duration:${dur}s;transform:translate(${p0[0].toFixed(1)}px,${p0[1].toFixed(1)}px)">${inner}</g>`;
    const G2=(gx,gy)=>[X(gx,gy),Y(gx,gy)];
    const person=(col,k=1,head="#f1c7a0")=>`<g class="eggbob"><ellipse cx="0" cy="0" rx="${3.5*k}" ry="${1.5*k}" fill="#000" opacity=".25"/><rect x="${-2*k}" y="${-9*k}" width="${4*k}" height="${7*k}" rx="${1.5*k}" fill="${col}"/><line x1="${-1*k}" y1="${-2.5*k}" x2="${-1.5*k}" y2="0" stroke="#2b2f36" stroke-width="${1.2*k}"/><line x1="${1*k}" y1="${-2.5*k}" x2="${1.5*k}" y2="0" stroke="#2b2f36" stroke-width="${1.2*k}"/><circle cx="0" cy="${-11.5*k}" r="${2.6*k}" fill="${head}"/></g>`;
    if(EG==="money"){ // bills falling over the whole island, and a dollar sign over the town hall clock
      let l=""; for(let i=0;i<70;i++){ const x=((i*137+11*53)%1040)-180, y=(i*71+29)%480, r=(i*47)%180;
        for(const dy of [0,-480]) l+=`<g transform="translate(${x} ${y+dy}) rotate(${r})"><rect x="-6" y="-3" width="12" height="6" rx="1" fill="#7cd17c" stroke="#2f7a3a" stroke-width=".7"/><circle r="1.6" fill="none" stroke="#2f7a3a" stroke-width=".6"/></g>`; }
      s+=`<g class="snowf" style="animation-duration:7s;${sync(7)}">${l}</g>`;
      s+=`<g class="eggbob"><text x="360" y="40" text-anchor="middle" font-family="Red Hat Display,sans-serif" font-size="22" font-weight="800" fill="#7dff9a" stroke="#0a1a10" stroke-width="3" paint-order="stroke">$1,000,000,000,000</text></g>`; }
    if(EG==="lizard"){ // from the pond to the barn: it rises, walks, then breathes fire on the barn while five heroes run west
      const path=[[7.9,9.1],[8.6,7.6],[9.1,5.6],[9.3,3.9],[9.3,3.6],[9.3,3.6],[9.3,3.6]].map(([a,b])=>G2(a,b));
      const big=Math.min(1,.35+h*.4), fire=h>=3;
      const liz=`<g transform="scale(${(-big).toFixed(2)} ${big.toFixed(2)})"><ellipse cx="0" cy="0" rx="30" ry="8" fill="#000" opacity=".3"/>`+
        `<path d="M10 -10Q40 -6 48 8Q30 0 8 -2Z" fill="#3f8f4a"/>`+                                   // tail
        `<path d="M-14 0L-12 -30L12 -30L14 0Z" fill="#4fa35a"/><ellipse cx="0" cy="-38" rx="18" ry="22" fill="#4fa35a"/><ellipse cx="2" cy="-34" rx="9" ry="15" fill="#f2c27a"/>`+   // legs, body, belly
        [-30,-44,-58].map((y,i)=>`<path d="M${14-i*2} ${y}l8 -4l-3 8z" fill="#2f7a3a"/>`).join("")+     // rounded back spikes
        `<ellipse cx="-4" cy="-66" rx="14" ry="11" fill="#4fa35a"/><ellipse cx="-14" cy="-63" rx="8" ry="6" fill="#4fa35a"/><circle cx="-6" cy="-70" r="3.4" fill="#fff"/><circle cx="-7" cy="-70" r="1.6" fill="#111"/>`+
        `<path d="M-14 -40q-8 4 -10 10M10 -40q8 4 10 10" stroke="#3f8f4a" stroke-width="5" stroke-linecap="round" fill="none"/>`+
        (fire?`<path class="eggflame" d="M-20 -62Q-60 -70 -78 -40Q-56 -52 -22 -58Z" fill="#ff8a2a" opacity=".95"/><path class="eggflame" d="M-20 -62Q-50 -66 -64 -46Q-46 -54 -22 -60Z" fill="#ffd35a"/>`:"")+`</g>`;
      s+=mover(path[h],path[h+1],liz,1.9,"eggmv eggwalk");
      if(fire){ const [bx,by]=G2(9.05,1.9); [[-16,0],[0,-10],[14,-2],[-6,-22],[8,-28]].forEach(([dx,dy],i)=>s+=`<g class="eggfire" style="transform-origin:${bx+dx}px ${by+dy}px;${sync(.8,i*.17)}"><path d="M${bx+dx-7} ${by+dy}Q${bx+dx-6} ${by+dy-16} ${bx+dx} ${by+dy-26}Q${bx+dx+6} ${by+dy-16} ${bx+dx+7} ${by+dy}Z" fill="#ff7a2a"/><path d="M${bx+dx-3.5} ${by+dy}Q${bx+dx-3} ${by+dy-9} ${bx+dx} ${by+dy-15}Q${bx+dx+3} ${by+dy-9} ${bx+dx+3.5} ${by+dy}Z" fill="#ffe07a"/></g>`);
        s+=glow(9.05,1.9,70,.45,"#ff7a2a"); }
      ["#e5383b","#3f74c9","#f2c14e","#ff8fb3","#2b2f36"].forEach((col,i)=>{ const a=G2(lerp(8.6,0.6,h/6)-i*.32,4.45+(i%2)*.18), b=G2(lerp(8.6,0.6,(h+1)/6)-i*.32,4.45+(i%2)*.18);
        s+=mover(a,b,person(col,1.25,"#f6f6f6"),1.9,"eggmv eggrun"); }); }
    if(EG==="ufo"){ // the saucer comes in, beams a cow up over the barn field, and leaves with it
      const sx=[[-40,40],[560,150],[566,150],[566,150],[566,150],[600,120],[820,-20]], cy=[0,0,-30,-70,-108,-200,-200], [fx,fy]=G2(9.05,3.15);
      const saucer=`<g class="eggbob"><ellipse cx="0" cy="6" rx="34" ry="9" fill="#9aa6b5"/><ellipse cx="0" cy="3" rx="34" ry="7" fill="#c9d1da"/><ellipse cx="0" cy="-2" rx="14" ry="10" fill="#9fe3ff" opacity=".85"/>${[-24,-8,8,24].map((x,i)=>`<circle cx="${x}" cy="7" r="2" fill="${["#ff5a5a","#ffd35a","#5ad1ff","#7dff8a"][i]}"/>`).join("")}</g>`;
      s+=mover(sx[h],sx[h+1],saucer);
      if(h>=1&&h<=4){ s+=`<polygon points="${sx[h][0]-12},${sx[h][1]+12} ${sx[h][0]+12},${sx[h][1]+12} ${fx+30},${fy+6} ${fx-30},${fy+6}" fill="#c8f7ff" opacity=".28"/>`; }
      if(h<=4){ const cow=`<g><ellipse cx="0" cy="-8" rx="11" ry="6.5" fill="#ffffff"/><ellipse cx="-4" cy="-9" rx="4" ry="3" fill="#2b2f36"/><ellipse cx="5" cy="-7" rx="3" ry="2.2" fill="#2b2f36"/><circle cx="-12" cy="-12" r="4.2" fill="#ffffff"/><ellipse cx="-14" cy="-10" rx="2.4" ry="1.6" fill="#f3a7b5"/>${[-7,-3,3,7].map(x=>`<line x1="${x}" y1="-3" x2="${x}" y2="2" stroke="#2b2f36" stroke-width="1.4"/>`).join("")}</g>`;
        s+=mover([fx,fy+cy[h]],[fx,fy+cy[h+1]],cow); } }
    if(EG==="carts"){ // three shopping carts, each pushed by a resident, down the main road, over and over
      const a=G2(.3,4.62), b=G2(9.7,4.62);
      ["#e36742","#3f74c9","#f2c14e"].forEach((col,i)=>{ const cart=`<g><path d="M-14 -10h12l-2 7h-9z" fill="none" stroke="#c9d1da" stroke-width="1.6"/><circle cx="-11" cy="-1" r="1.6" fill="#2b2f36"/><circle cx="-3" cy="-1" r="1.6" fill="#2b2f36"/><line x1="-2" y1="-10" x2="2" y2="-8" stroke="#c9d1da" stroke-width="1.6"/></g><g transform="translate(5 0)">${person(col,1.2)}</g>`;
        s+=`<g class="eggmv eggrace" style="--x0:${a[0]}px;--y0:${a[1]}px;--x1:${b[0]}px;--y1:${b[1]}px;animation-duration:${(3.2+i*.35).toFixed(2)}s;animation-delay:-${(i*.9).toFixed(2)}s;transform:translate(${a[0]}px,${a[1]}px)">${cart}</g>`; }); }
    if(EG==="conga"){ // ten residents in a line down the side road, a little further each hour
      const cols=["#e36742","#3f74c9","#f2c14e","#9a5bd6","#5aa53d","#ff8fb3","#5ad1ff","#e0703a","#ffffff","#d9573f"];
      cols.forEach((col,i)=>{ const g0=.6+h*1.7-i*.42, g1=.6+(h+1)*1.7-i*.42; if(g1<.2) return;
        s+=mover(G2(5.42+(i%2)*.16,Math.max(.2,g0)),G2(5.42+(i%2)*.16,Math.max(.2,g1)),`<g class="eggconga" style="animation-delay:-${(i*.15).toFixed(2)}s">${person(col,1.15)}</g>`); }); }
    if(EG==="diamond"){ // a resident strolls the main road's south sidewalk under a spinning green diamond
      const way=[[6.4,5.3],[7.0,5.45],[7.6,5.3],[8.2,5.45],[8.8,5.3],[9.3,5.45],[8.7,5.3]].map(([a,b])=>G2(a,b));
      s+=mover(way[h],way[h+1],`${person("#3f74c9",1.4)}<g transform="translate(0 -32)"><g class="eggspin"><path d="M0 -9L5 0L0 9L-5 0Z" fill="#59e36b" stroke="#1e7a2c" stroke-width=".8"/><path d="M0 -9L5 0L0 0Z" fill="#a6ffb0"/></g></g>`); }
    if(EG==="llama"){ // a llama walks east along the main road's south kerb
      const a=G2(lerp(.4,9.6,h/6),5.3), b=G2(lerp(.4,9.6,(h+1)/6),5.3);
      const llama=`<g class="eggbob" transform="scale(1.3)"><ellipse cx="0" cy="0" rx="10" ry="3" fill="#000" opacity=".25"/>${[-6,-3,3,6].map(x=>`<line x1="${x}" y1="-8" x2="${x}" y2="0" stroke="#c8a77a" stroke-width="2"/>`).join("")}<ellipse cx="0" cy="-11" rx="10" ry="5.5" fill="#efe1c6"/><path d="M7 -13L9 -30L13 -30L11 -12Z" fill="#efe1c6"/><ellipse cx="13" cy="-31" rx="5" ry="3.2" fill="#efe1c6"/><path d="M9 -34l1 -5l2 4zM12 -34l2 -5l1 5z" fill="#d8c3a0"/><circle cx="14" cy="-32" r=".9" fill="#2b2f36"/><path d="M-10 -12q-4 2 -3 6" stroke="#efe1c6" stroke-width="2.4" fill="none"/></g>`;
      s+=mover(a,b,llama); }
    if(EG==="excalibur"){ // a hand lifts a sword out of the pond, a little more each hour, then holds it up
      const sink=[62,40,18,0,0,0,0], ex=px+6, ey=py+1, CL="ex"+fid, up=h>=2;
      const sword=`<g${up?' class="eggbob"':""}><rect x="-3.2" y="-15" width="6.4" height="16" rx="2.4" fill="#e8f0ff" stroke="#9fb4c8" stroke-width=".6"/><circle cx="0" cy="-17" r="4.2" fill="#f1c7a0"/>`+
        `<circle cx="0" cy="-11.5" r="2" fill="#f2c14e"/><rect x="-1.3" y="-25" width="2.6" height="12" fill="#7a4a2a"/><rect x="-8" y="-27.5" width="16" height="3" rx="1.2" fill="#f2c14e" stroke="#9a7420" stroke-width=".5"/>`+
        `<path d="M-2.6 -27.5L-2.6 -54L0 -60L2.6 -54L2.6 -27.5Z" fill="#eef6ff" stroke="#8fa6bd" stroke-width=".7"/><line x1="0" y1="-29" x2="0" y2="-55" stroke="#b9cadb" stroke-width=".8"/></g>`;
      s+=`<clipPath id="${CL}"><rect x="${ex-60}" y="${ey-140}" width="120" height="141"/></clipPath>`+(up?`<ellipse cx="${ex}" cy="${ey-36}" rx="34" ry="40" fill="#cfe9ff" opacity=".14"/>`:"")+
        `<g clip-path="url(#${CL})">${mover([ex,ey+sink[h]],[ex,ey+sink[h+1]],sword)}</g>`+
        [[15,5.5,.75],[25,9,.4]].map(([rx,ry,o])=>`<ellipse cx="${ex}" cy="${ey+1}" rx="${rx}" ry="${ry}" fill="none" stroke="#ffffff" stroke-width="1" opacity="${o}"/>`).join("")+
        (up?[[-9,-50],[8,-40],[-5,-30]].map(([dx,dy],i)=>`<path class="disco" style="animation-duration:1.1s;animation-delay:-${(i*.37).toFixed(2)}s" d="M${ex+dx} ${ey+dy-4}l1.2 2.8l2.8 1.2l-2.8 1.2l-1.2 2.8l-1.2 -2.8l-2.8 -1.2l2.8 -1.2z" fill="#ffffff"/>`).join(""):""); }
    if(EG==="tank"&&eggTank){ // the water tower rumbles, lifts off on a flame and leaves; a scorched patch stays until morning
      const {g:tg,x:tx,y:ty}=eggTank, off=[[0,0],[0,-5],[8,-90],[70,-230],[230,-470]];
      s+=`<ellipse cx="${tx}" cy="${ty}" rx="${h?17:16}" ry="${h?6.5:6}" fill="${h?"#2a1c14":"#000"}" opacity="${h?".45":".15"}"/>`;
      if(h<4){ const ship=tg+[-8,0,8].map(dx=>`<circle cx="${tx+dx}" cy="${ty-49}" r="2.2" fill="#9fe3ff" stroke="#3f6f8f" stroke-width=".5"/>`).join("")+
          `<g class="eggflame"><path d="M${tx-9} ${ty-39}Q${tx} ${ty-(h?2:22)} ${tx+9} ${ty-39}Z" fill="#ff8a2a"/><path d="M${tx-5} ${ty-39}Q${tx} ${ty-(h?14:28)} ${tx+5} ${ty-39}Z" fill="#ffe07a"/></g>`;
        s+=(h?`<ellipse cx="${tx}" cy="${ty}" rx="26" ry="10" fill="#ff8a2a" opacity="${h===1?".3":".12"}"/>`:"")+mover(off[h],off[h+1],h?ship:`<g class="eggbob">${ship}</g>`,h>=2?2.6:1.9); } }
    if(EG==="ducks"){ // a duck and her ducklings, west along the middle of the main road
      const duck=(k,body)=>`<g class="eggbob" transform="scale(${k})"><ellipse cx="0" cy="0" rx="5" ry="1.8" fill="#000" opacity=".25"/><ellipse cx="0" cy="-4" rx="5" ry="3.6" fill="${body}"/><path d="M4 -5l4 -3l-1 4z" fill="${body}"/><circle cx="-4.4" cy="-8" r="2.7" fill="${body}"/><path d="M-6.8 -8.4l-3.4 .9l3.2 1.3z" fill="#f29a2e"/><circle cx="-5" cy="-8.6" r=".6" fill="#111"/></g>`;
      for(let i=0;i<6;i++){ const g0=lerp(9.3,1.5,h/6)+(i?.3+i*.26:0), g1=lerp(9.3,1.5,(h+1)/6)+(i?.3+i*.26:0), gy=4.5+(i%2)*.1; if(g1>9.7) continue;
        s+=mover(G2(Math.min(9.7,g0),gy),G2(g1,gy),duck(i?.8:1.45,i?"#ffe066":"#ffffff")); } }
  }
  return s;
}
function drawPlan(){
  const P=PHASES[G.phase]; scene(G.phase,{city:G.city,tod:"day",energy:{mode:"plan"},ghost:live()&&G.state==="plan"?G.build:null,fresh:live()&&G.state==="plan"?G.build:null});
  showEgg(false); $("m-hour").textContent="Day"; $("m-bat").textContent=`cap ${G.city.capacity}`; $("m-batbar").style.width="0%"; $("m-app").textContent="100%"; $("m-appbar").style.width="100%"; $("m-appbar").style.background="var(--ok)";
}
function drawNight(ph,a,h){
  const hs=V(a,"hours")||[], hr=hs[h]; if(!hr) return;
  const P=PHASES[ph], next=V(a,"city_next")||G.city, cap=(V(a,"capacity_now")??next.capacity)||1, dusk=V(a,"dusk_battery");   // tonight's capacity: the factory's storage comes in the morning
  // energy picture of this hour, straight from aityx: battery before and after the hour, who lost power since the last hour, what the rules wanted on
  const energy={mode:"night",h,dusk,before:h===0?dusk:hs[h-1].battery,after:hr.battery,prevRows:h===0?null:rowsLitAt(a,h),lightsWanted:P.has_lights,facWanted:P.has_factory};
  $("m-bat").textContent=Math.round(hr.battery); $("m-batbar").style.width=Math.max(0,Math.min(100,hr.battery/cap*100))+"%";
  const app=Math.round(hr.approval);
  $("m-app").textContent=app+"%"; $("m-appbar").style.width=app+"%"; $("m-appbar").style.background=app>=90?"var(--ok)":app>=PASS?"var(--sun)":"var(--bad)";
  scene(ph,{city:{...next,capacity:cap},tod:h,rowsLit:rowsLitAt(a,h+1),fresh:G.build,egg:G.egg,lights:hr.lights_on,hosp:hr.hospital_on,fac:hr.factory_on,battery:hr.battery,energy},t=>{
    // the clock reads "Dusk" during the sunset that leads into 8 PM, then the step's own time
    if(t==="dusk"){ $("m-hour").textContent="Dusk"; setBanner("night","Dusk · night is falling"); return; }
    $("m-hour").textContent=HOURS[h]; showEgg(true);
    setBanner(P.has_hospital&&!hr.hospital_on?"out":"night",`${HOURS[h]} · ${hr.blocks_lit} of ${P.blocks} blocks lit${P.has_hospital?(hr.hospital_on?" · hospital on":" · HOSPITAL DARK"):""}`);
  });
}
// blocks with power in each row at a night hour (1 to 6), from aityx's lit_by_row: [row 1, row 2, ...]
function rowsLitAt(a,hour){ const out=[]; (V(a,"lit_by_row")||[]).forEach(x=>{ if(x.hour===hour) out[x.row-1]=x.lit; }); return out; }
function drawMorning(ph,a){
  // after the last night step: daylight returns; meters keep the night's final numbers from aityx
  const hrs=V(a,"hours")||[], hr=hrs[hrs.length-1]; if(!hr) return;
  scene(ph,{city:V(a,"city_next")||G.city,tod:"morning",rowsLit:rowsLitAt(a,hrs.length),fresh:G.build,lights:false,hosp:hr.hospital_on,fac:hr.factory_on,battery:hr.battery,energy:{mode:"morning",after:hr.battery,dusk:V(a,"dusk_battery")}});
  $("m-hour").textContent="Morning"; showEgg(false);
}
const WHY={};   // the call the receipt on the Why tab is of
function renderReceipt(a){
  if(CALL.res&&CALL.res.answers===a) Object.assign(WHY,CALL); else WHY.res=null;
  if(WHY.res&&JRAW.res!==WHY.res) showCall(WHY.req,WHY.res,WHY.status,WHY.recorded);   // the Code tab was on an older night: on to this one
  // results first, then the receipts grouped; every value below is read from aityx's answer, nothing is computed here
  const P=PHASES[G.phase], hs=V(a,"hours")||[], last=hs[hs.length-1]||{}, cap=V(a,"capacity_now")??(V(a,"city_next")||{}).capacity;
  const ok=V(a,"passed"), app=Math.round(V(a,"approval")), dusk=V(a,"dusk_battery");
  const tile=(lab,val,sub,cls="",wide)=>`<div class="tile ${cls}${wide?" wide":""}"><span>${lab}</span><b>${val}</b>${sub?`<small>${sub}</small>`:""}</div>`;
  const yes=v=>v===true||v===1;
  let h=`<div class="whyhead"><b>Night ${G.phase+1} · ${esc(P.name)}</b><span>${live()?"live · aityx":"recorded aityx game"}</span></div><div class="tiles">`;
  h+=tile("Outcome",ok?"Passed":"Lost",ok?"":(yes(V(a,"hospital_failed"))?"The hospital went dark.":"Approval fell below the bar."),ok?"good":"bad");
  h+=tile("Approval at dawn",`${app}%`,`Needs ${PASS}% to pass`,app>=90?"good":app>=PASS?"warn":"bad");
  h+=tile("Battery",`${Math.round(dusk)} → ${Math.round(last.battery)}`,`At dusk → left at 6 AM, of ${Math.round(cap)} capacity`,last.battery===0?"bad":"");
  h+=tile("Blocks lit at 6 AM",`${last.blocks_lit} of ${P.blocks}`,`${V(a,"dark_block_hours")} block-hours in the dark, ${P.rows} rows of ${P.rows}`,last.blocks_lit>=P.blocks?"good":last.blocks_lit>0?"warn":"bad");
  if(P.has_hospital) h+=tile("Hospital",yes(V(a,"hospital_failed"))?"Went dark":"On all night","",yes(V(a,"hospital_failed"))?"bad":"good");
  if(P.has_factory) h+=tile("Factory",`${V(a,"factory_hours")??0} of 6 hours`,`+${(V(a,"factory_hours")||0)*FACTORY_STORAGE} storage`,(V(a,"factory_hours")||0)>0?"good":"");
  h+=tile("Streetlights",`${V(a,"dark_light_hours")} dark hour${V(a,"dark_light_hours")===1?"":"s"}`,esc(((V(a,"lines")||[]).find(l=>/Streetlight/.test(l.label))||{}).why||"when they should have been on"),V(a,"dark_light_hours")?"warn":"good");
  h+=`</div><div class="rulechips"><div>Off first: <b>${esc(V(a,"off_first")||"")}</b></div></div>`;
  const lines=V(a,"lines")||[], fmt=l=>/Hospital/.test(l.label)?(!P.has_hospital?"—":l.value?"on":"dark"):/Approval/.test(l.label)?Math.round(l.value)+"%":/Factory/.test(l.label)&&!P.has_factory?"—":Math.round(l.value*10)/10;
  const grp=[["Energy",/Battery|Wind/],["The city",/Block|Streetlight|Factory|Hospital/],["Result",/Approval/]];
  const used=new Set();
  grp.forEach(([g,re])=>{ const ls=lines.filter((l,i)=>!used.has(i)&&re.test(l.label)&&used.add(i)); if(!ls.length) return;
    h+=`<div class="rgroup"><div class="mono">${g}</div><div class="receipt">${ls.map(l=>`<div class="rline"><span><span class="src">rule</span>${esc(l.label)}</span><span class="v">${fmt(l)}</span><span class="why">${esc(l.why)}</span></div>`).join("")}</div></div>`; });
  const rest=lines.filter((l,i)=>!used.has(i)); if(rest.length) h+=`<div class="rgroup"><div class="mono">More</div><div class="receipt">${rest.map(l=>`<div class="rline"><span><span class="src">rule</span>${esc(l.label)}</span><span class="v">${fmt(l)}</span><span class="why">${esc(l.why)}</span></div>`).join("")}</div></div>`;
  h+=`<details class="hours" open><summary>Hour by hour <span class="note">what aityx answered · click an hour to open it on the Code tab</span></summary><div class="inner" style="overflow-x:auto"><table class="htab"><tr><th>Time</th><th>Battery</th><th>Blocks</th><th>Lights</th>${P.has_hospital?"<th>Hospital</th>":""}${P.has_factory?"<th>Factory</th>":""}<th>Approval</th></tr>`+
    hs.map((r,i)=>`<tr data-hour="${i}" title="Open ${HOURS[i]} in the response, on the Code tab"><td><button class="hbtn" type="button">${HOURS[i]}</button></td><td>${Math.round(r.battery)}</td><td class="${r.blocks_lit<P.blocks?"off":""}">${r.blocks_lit}/${P.blocks}</td><td class="${r.lights_on?"on":"off"}">${r.lights_on?"on":"off"}</td>${P.has_hospital?`<td class="${r.hospital_on?"on":"off"}">${r.hospital_on?"on":"dark"}</td>`:""}${P.has_factory?`<td>${r.factory_on?"on":"off"}</td>`:""}<td>${Math.round(r.approval)}%</td></tr>`).join("")+`</table></div></details>`;
  $("receipt").innerHTML=h;
}
const JHOT=new Set(["answers","passed","approval","dusk_battery","capacity_now","hours","lines","city_next","hospital_failed","factory_hours","dark_block_hours","lit_by_row","dark_light_hours","decision_error","state","build","panels","capacity","turbines","rows","sun","wind","phase"]);
const JOPEN=new Set(["$","$.answers","$.state"]);
// a value written on one line: not an object or array, or one with no more than 4 entries, none of them nested
const jflat=v=>{ if(v===null||typeof v!=="object") return true; const e=Object.values(v); return e.length<=4&&e.every(x=>x===null||typeof x!=="object"); };
function jv(v,path,key){
  // syntax-coloured, collapsible JSON; small objects stay on one line; highlighted keys are the ones the city is drawn from.
  // A nested object or array carries its key in its own summary, so "key": { reads on one line, open or closed.
  if(v===null) return `<span class="jz">null</span>`;
  if(typeof v==="string") return `<span class="js">${esc(JSON.stringify(v))}</span>`;
  if(typeof v==="number") return `<span class="jn">${v}</span>`;
  if(typeof v==="boolean") return `<span class="jb">${v}</span>`;
  const arr=Array.isArray(v), ent=arr?v.map((x,i)=>[i,x]):Object.entries(v), o=arr?"[":"{", c=arr?"]":"}";
  const jk=k=>`<span class="jk">${esc(JSON.stringify(k))}</span>: `;
  if(!ent.length) return `<span class="jz">${o}${c}</span>`;
  if(jflat(v)) return `${o} `+ent.map(([k,x])=>(arr?"":jk(k))+jv(x)).join(", ")+` ${c}`;
  const open=JOPEN.has(path), row=([k,x])=>`<div class="jr${!arr&&JHOT.has(k)?" hot":""}" data-p="${esc(path+"."+k)}">${arr||!jflat(x)?"":jk(k)}${jv(x,path+"."+k,arr?undefined:k)}</div>`;
  let body;
  if(path==="$.answers"){ // the answers the city is drawn from first; the rules' fixed numbers and per-hour steps folded into one group
    const hot=ent.filter(([k])=>JHOT.has(k)), rest=ent.filter(([k])=>!JHOT.has(k));
    body=hot.map(row).join("")+(rest.length?`<details class="jmore"><summary><span class="jz">… ${rest.length} more answer${rest.length===1?"":"s"} (the rules' fixed numbers and each hour's steps)</span></summary><div>${rest.map(row).join("")}</div></details>`:""); }
  else body=ent.map(row).join("");
  return `<details data-p="${esc(path||"")}"${open?" open":""}><summary>${key===undefined?"":jk(key)}<span class="jm"></span>${o}<span class="jcount"> ${ent.length} ${arr?"item":"key"}${ent.length===1?"":"s"} ${c}</span></summary><div class="jvb2">${body}</div>${c}</details>`;
}
const JRAW={};
// recorded: the day a replayed call was recorded on aityx (nothing is sent now)
// The anchors over each box: the parts worth showing first. [label, path, what it is]
const JANCHORS={
  res:[["passed","$.answers.passed","Did the city make it to morning?"],["approval","$.answers.approval","Approval at dawn"],
    ["hours","$.answers.hours.value","Each night hour: battery, blocks lit, what was on"],["lit_by_row","$.answers.lit_by_row.value","Blocks with power in each row, each hour"],
    ["lines","$.answers.lines.value","The night line by line, with the rule behind each: the Why tab"],["city_next","$.answers.city_next","What the city keeps for the next night"],
    ["off_first","$.answers.off_first","Your list, as aityx read it"],["receipt","$.receipt","How aityx worked each answer out"]],
  req:[["state","$.state","Tonight's inputs: the weather, the city, your build"],["inputs","$.decision.inputs","The inputs the rules declare"],
    ["decisions","$.decision.decisions","The rules: every number and step of the night"],["off_first","$.decision.decisions.off_first","Your list, written into the rules"]]};
// Opens a part of the request (box "req") or response ("res") by its path, every level above it too, and brings it into view.
function jump(boxId,path){
  const box=$(boxId), el=[...box.querySelectorAll(".jr")].find(r=>r.dataset.p===path); if(!el) return false;
  for(let d=el.closest("details"); d&&box.contains(d); d=d.parentElement.closest("details")) d.open=true;   // the folded group of answers is one of them
  const own=el.querySelector(":scope>details"); if(own) own.open=true;
  document.querySelectorAll(".jr.at").forEach(r=>r.classList.remove("at")); el.classList.add("at");
  box.scrollIntoView({block:"nearest"});   // the box in the pane, then the row in the box
  box.scrollTop+=el.getBoundingClientRect().top-box.getBoundingClientRect().top-10;
  (own?own.querySelector(":scope>summary"):el).scrollIntoView({block:"nearest"});   // a pane shorter than the box: the row's first line too
  return true;
}
// again: a call shown once more for an hour of its receipt (it is not the last call made)
const CALL={};   // the last call made or replayed
function showCall(req,res,status,recorded,again){
  JRAW.req=req; JRAW.res=res; if(!again) Object.assign(CALL,{req,res,status,recorded});
  const head=recorded?["POST /v1/systemone",`recorded on aityx, ${recorded}: replayed here, nothing is sent`]
    :["POST "+endpoint(),LIVE.conn&&LIVE.conn.source==="dev"?"no Authorization: the index server adds its dev key":"Authorization: Bearer aityx_sk_… (your key is never shown)"];
  $("req").innerHTML=head.map(t=>`<div class="jc">// ${esc(t)}</div>`).join("")+jv(req,"$");
  $("res").innerHTML=`<div class="jc">// HTTP ${status}</div>`+(res==null?`<span class="jc">// no JSON body</span>`:jv(res,"$"));
  for(const id of ["req","res"]){ const box=$(id), has=new Set([...box.querySelectorAll(".jr")].map(r=>r.dataset.p));   // only the parts this call has
    $(id+"-anchors").innerHTML=JANCHORS[id].filter(([,p])=>has.has(p)).map(([t,p,what])=>`<button class="janchor" type="button" data-jump="${esc(p)}" data-jv="${id}" title="${esc(what)}">${esc(t)}</button>`).join(""); }
}
// an anchor: that part of the box, opened. An hour of the Why tab: that hour in the response of its night, on the Code tab.
document.addEventListener("click",e=>{
  const a=e.target.closest(".janchor[data-jump]"); if(a){ jump(a.dataset.jv,a.dataset.jump); return; }
  const tr=e.target.closest("tr[data-hour]"); if(!tr||!WHY.res) return;
  if(RP.timer) stopReplay();   // a replay that runs on would put the next night over the hour just opened: Play goes on from here
  if(JRAW.res!==WHY.res) showCall(WHY.req,WHY.res,WHY.status,WHY.recorded,true);   // a later night is running: back to the call this receipt is of
  showTab("dev"); jump("res","$.answers.hours.value."+tr.dataset.hour);
  if(!e.detail) $("tab-dev").focus({preventScroll:true});   // opened from the keyboard: the focus goes with it, to the tab now shown
});
document.addEventListener("click",async e=>{ const b=e.target.closest(".jvb"); if(!b) return; const box=$(b.dataset.jv);
  if(b.dataset.act==="open") box.querySelectorAll("details").forEach(d=>d.open=true);
  // collapse: the outer braces stay open, and in the response the answers too (the highlighted ones)
  if(b.dataset.act==="close") box.querySelectorAll("details").forEach(d=>d.open=d.dataset.p==="$"||(b.dataset.jv==="res"&&d.dataset.p==="$.answers"));
  if(b.dataset.act==="copy"&&JRAW[b.dataset.jv]!=null){ try{ await navigator.clipboard.writeText(JSON.stringify(JRAW[b.dataset.jv],null,2)); b.textContent="Copied ✓"; }catch(_){ b.textContent="Copy failed"; } setTimeout(()=>b.textContent="Copy",1600); } });
function note(t,cls){ const n=$("live"); n.className="note"+(cls?" "+cls:""); n.textContent=t; }
function ui(){
  const L=live(), P=PHASES[G.phase], plan=G.state==="plan"&&!G.busy;
  const cs=CONN.state, [short,long]=CONN_TEXT[cs];
  document.body.dataset.conn=cs; $("mode").dataset.conn=cs; $("mode").querySelector("span").textContent=short; $("mode").title=long;
  $("conndot").dataset.conn=cs; $("conndot").setAttribute("aria-label",short);
  $("connstat").dataset.conn=cs; $("connmsg").textContent=CONN.msg||long; $("connretry").hidden=cs==="checking"||cs==="ok";
  const lt=$("aityx-light"), tip={ok:"aityx: ready — the key works"+(LIVE.conn&&LIVE.conn.url?" with "+LIVE.conn.url:""),none:"aityx: no key — set yours here",checking:"aityx: checking the key",invalid:"aityx: key rejected — "+(CONN.msg||long),error:"aityx: not reachable — "+(CONN.msg||long)}[cs];
  lt.dataset.conn=cs; lt.title=tip; lt.setAttribute("aria-label",tip);
  $("setkey").textContent=L?"Change key":"Set your aityx key";
  $("api-where").textContent=!LIVE.conn?"Calls go to aityx once a key is set.":LIVE.conn.source==="dev"?`Calls go through the index server's dev proxy (${LIVE.conn.whose}${LIVE.conn.url?", "+LIVE.conn.url:""}).`:`Calls go to ${LIVE.conn.systemone}, with your key.`;
  $("recall").hidden=!(L&&REC_MODE);
  { const n=RUNORDER.filter(k=>!REC[k]||REC[k].rv!==RULES_V).length; $("recall").textContent=n?`Record ${n} new game${n===1?"":"s"}`:"Re-record all games"; }
  // with a working key the strip has nothing to ask or say: gone (the pill and the light say it is live),
  // unless the key is being changed
  $("keyforget").hidden=!(LIVE.conn&&LIVE.conn.source==="user")&&!userKey();
  $("keystrip").hidden=cs==="ok"&&$("recall").hidden&&!document.body.classList.contains("keychange");
  document.body.classList.toggle("locked",!L);
  $("liveplay").hidden=!L; $("replayplay").hidden=L;
  const survived=G.won.filter(Boolean).length;
  $("phases").innerHTML=`<div class="ncount"><span>NIGHT</span><b>${G.phase+1}</b></div><div class="ninfo"><b>${esc(P.name)}</b><span>${L?`Survived ${survived} · Best ${Math.max(bestNights,survived)}`:`Survived ${survived} · recorded game`}</span></div>`;
  $("ph-label").textContent=`Night ${G.phase+1}`; $("ph-title").textContent=P.name; $("ph-text").textContent=P.text;
  $("facts").innerHTML=([["Blocks",`${P.rows} × ${P.rows}`]]).concat([["Sunlight",`${P.sun}/10`],["Wind",P.wind.join(" ")],["Panels",G.city.panels],["Battery",G.city.capacity],["Turbines",G.city.turbines]]).map(([l,v])=>`<div class="fact">${l} <b>${esc(v)}</b></div>`).join("");
  { // the forecast in the Play pane: what the build is chosen on (tonight), what comes next (tomorrow), and the room left
    const N=ensurePhase(G.phase+1), chips=xs=>`<div class="facts">${xs.map(([l,v])=>`<div class="fact">${l} <b>${esc(v)}</b></div>`).join("")}</div>`;
    const night=(Q,i)=>chips([["Blocks",`${Q.rows} × ${Q.rows}`],["Sun",`${Q.sun}/10`],["Wind",Q.wind.join(" ")]].concat(Q.grew?[["New","a row and a column"]]:Q.has_hospital&&!PHASES[i-1]?.has_hospital?[["New","hospital"]]:Q.has_factory&&!PHASES[i-1]?.has_factory?[["New","factory"]]:[]).concat(Q.wind.every(w=>w===0)?[["Calm","no wind"]]:[]).concat(Q.swing?[["Gusty",`wind ±${Q.swing} an hour`]]:[]).concat(Q.party.map(([r,h])=>["Party",`row ${r} · ${HOURS[h]}`])));
    $("forecast").innerHTML=`<div class="fc"><b>Tonight · ${esc(P.name)}</b>${night(P,G.phase)}</div><div class="fc"><b>Tomorrow · night ${G.phase+2}</b>${night(N,G.phase+1)}</div>`+
      `<div class="fc"><b>Your city</b>${chips([["Panels",`${G.city.panels} of ${ROOM.panel}`],["Turbines",`${G.city.turbines} of ${ROOM.turbine}`],["Battery",G.city.capacity]])}</div>`; }
  const BICON={panel:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15l4-9h14l-4 9z" fill="#2f6fd1" stroke="#cfe6ff" stroke-width="1.2"/><path d="M10 6l-4 9M15 6l-4 9M5 10.5h14" stroke="#cfe6ff" stroke-width=".9"/><path d="M12 15v5M8 20h8" stroke="#8d96a1" stroke-width="1.6"/></svg>',
    battery:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="14" height="13" rx="2" fill="#4f8a5b"/><rect x="18" y="10" width="2.5" height="5" rx="1" fill="#c9ced6"/><rect x="6.5" y="9" width="9" height="7" rx="1" fill="#5fd38a"/></svg>',
    turbine:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.4 22l.4-12h.4l.4 12z" fill="#e8eef3"/><g fill="#e8eef3"><path d="M12 10L12.8 2h-1.6z"/><path d="M12 10l7 3.8-.8 1.4z"/><path d="M12 10l-7 3.8.8 1.4z"/></g><circle cx="12" cy="10" r="1.6" fill="#e8662f"/></svg>'};
  $("buildbar").hidden=!(L&&G.state==="plan");
  $("buildbar").setAttribute("aria-label",`Day ${G.phase+1}: ${ASK}`);   // read once: the line over the builds is for the eye
  $("buildbar").innerHTML=`<span class="bbq" aria-hidden="true"><span class="mono">Day ${G.phase+1}</span>${ASK}</span><span class="bbrow">`+Object.entries(BUILDS).map(([k,b])=>`<button class="bbtn" type="button" data-build="${k}" aria-pressed="${G.build===k}" ${plan&&hasRoom(k,G.city)?"":"disabled"} title="${esc(hasRoom(k,G.city)?b.what:"No room left: the city has "+ROOM[k])}">${BICON[k]}<span><b>${b.name}</b><small>${hasRoom(k,G.city)?b.what:`No room left (${ROOM[k]})`}</small></span></button>`).join("")+`</span>`;   // one Confirm and start the night: #go, under the city
  $("builds").innerHTML=Object.entries(BUILDS).map(([k,b])=>`<button class="build" type="button" data-build="${k}" aria-pressed="${G.build===k}" ${plan&&hasRoom(k,G.city)?"":"disabled"}><b>${b.name}</b><span>${hasRoom(k,G.city)?b.what:`No room left (${ROOM[k]})`}</span></button>`).join("");
  const items=G.rules.order.filter(i=>i!=="factory"||P.has_factory);
  $("order").innerHTML=items.map((it,i)=>`<div class="oi"><span class="n">${i+1}</span><span class="t">${label(it)}${/^row/.test(it)?` <span class="note">${P.rows} blocks${P.party.filter(([r])=>r===+it.slice(3)).map(([,h])=>` · party ${HOURS[h]}`).join("")}</span>`:""}</span><button class="button" type="button" data-up="${it}" aria-label="Move ${label(it)} up" ${!plan||i===0?"disabled":""}>↑</button><button class="button" type="button" data-down="${it}" aria-label="Move ${label(it)} down" ${!plan||i===items.length-1?"disabled":""}>↓</button></div>`).join("")+
    (P.has_hospital?`<div class="oi locked"><span class="n">🔒</span><span class="t">Hospital: served first, its power kept until morning</span></div>`:"");
  $("go").hidden=G.state!=="plan"; $("go").disabled=G.busy||!G.build; $("go").title=G.build?"":"Pick what the city builds today first"; $("go").textContent=G.busy?"aityx is running…":GO;
  $("next").hidden=G.state!=="night"||!G.timer;
  $("cont").hidden=!(L&&G.state==="won"); $("retry").hidden=true;   // Next day, in the pause after a night that was won; a lost night ends the run
  $("restart").classList.toggle("primary",G.state==="lost"); $("restart").classList.toggle("ghost",G.state!=="lost"); $("restart").textContent=G.state==="lost"?"Play again":"Start over";
  $("retry").textContent=G.state==="won"?"↺ Replay this night":"↺ Try this night again";
  ["s1","s2"].forEach(id=>$(id).classList.toggle("active",plan)); $("s3").classList.toggle("active",G.state!=="plan"||plan);
  const runEnd=r=>{ const ns=r.nights.map(x=>x.res.answers), last=ns[ns.length-1]; return {ns,n:ns.length,last,lived:last&&!V(last,"passed")?ns.length-1:ns.length}; };
  $("runs").innerHTML=RUNORDER.filter(k=>REC[k]).map(k=>{ const {lived}=runEnd(REC[k]);
    return `<button class="runcard" type="button" data-run="${k}" aria-pressed="${RP.run===k}"><b>${esc(RUNTITLE[k]||REC[k].label)}</b><span class="rc-res"><strong>${lived}</strong>night${lived===1?"":"s"}</span></button>`; }).join("")||`<span class="note">No recorded games yet. Set your aityx key here to play live.</span>`;
  { const r=REC[RP.run]; if(!r){ $("rundetail").innerHTML=""; } else {
    const {ns,n,last}=runEnd(r), ev=[], nights=f=>ns.map((a,i)=>f(a,i)?i+1:0).filter(Boolean);
    const fh=nights(a=>V(a,"factory_hours")>0); if(fh.length) ev.push(`The factory adds battery storage on night${fh.length>1?"s":""} ${fh.length>1?fh.slice(0,-1).join(", ")+" and "+fh[fh.length-1]:fh[0]}`);
    const ld=nights(a=>V(a,"dark_light_hours")>0); if(ld.length) ev.push(`Streetlights go dark on night ${ld[0]}`);
    if(last&&!V(last,"passed")) ev.push(V(last,"hospital_failed")?`Night ${n}: the hospital goes dark`:`Night ${n}: the hospital holds, but ${V(last,"dark_light_hours")>0?"the streetlights and homes go dark":"homes go dark"} (approval ${Math.round(V(last,"approval"))}%)`);
    else ev.push(`Still standing after ${n} nights`);
    $("rundetail").innerHTML=`${esc(RUNINFO[RP.run]||"")}<ul>${ev.map(e=>`<li>${esc(e)}</li>`).join("")}</ul>`; } }
  $("play").disabled=!RP.run; $("rnext").disabled=!RP.run; $("play").textContent=RP.timer?"Ⅱ Pause":"▶ Play";
}

function gameOver(n,endOfRecording){
  const d=$("win"); if(d.open) return;
  const rec=live()&&!endOfRecording&&n>G.best0;   // a record: more nights than the best when this game began
  $("win-kicker").textContent=endOfRecording?"END OF THE RECORDING":"THE CITY WENT DARK";
  $("win-title").textContent=endOfRecording?`Still standing after ${n} night${n===1?"":"s"}.`:`The city survived ${n} night${n===1?"":"s"}.`;
  $("win-score").textContent=n;
  $("win-per").hidden=true; $("win-rec").hidden=!rec;
  $("win-text").textContent=!live()?(endOfRecording?"This recorded aityx game stops here. Set your aityx key and see how far your own city gets.":"That was a real game recorded on aityx. Set your aityx key and see if your city lasts longer."):`Every night ran on aityx with your rules. ${rec?"A new record.":`Your best: ${bestNights} night${bestNights===1?"":"s"}.`} Build differently and try again.`;
  $("win-again").textContent=!live()?"Set your aityx key to play":"Play again";
  $("win-share").hidden=!live(); $("win-share").textContent="Copy my score";
  const c=$("confetti"); c.innerHTML=rec||n>=10?Array.from({length:40},(_,i)=>`<i style="left:${(i*37)%100}%;background:${["#f2c14e","#e36742","#a6d6b7","#9ab3eb"][i%4]};animation-delay:${(i%10)*.12}s"></i>`).join(""):"";
  $("win").querySelector(".lamp").textContent=endOfRecording||rec?"💡":"🌙";
  d.showModal();
}
$("win-again").onclick=()=>{ $("win").close(); if(!live()){ openKey(); return; } clearInterval(G.timer); newGame(); drawPlan(); setBanner("",""); $("result").textContent=""; note(`New city. How many nights can it thrive? ${ASK}`); ui(); showTab("play"); };
$("win-share").onclick=async()=>{ const n=G.won.filter(Boolean).length, t=`My city kept its lights on for ${n} night${n===1?"":"s"} on OUTPOST, an aityx demo.`;
  try{ await navigator.clipboard.writeText(t); $("win-share").textContent="Copied ✓"; }catch(_){ $("win-share").textContent=t; } };
$("win-close").onclick=()=>{ $("win").close(); showTab("why"); };

/* ---------- events ---------- */
$("setkey").onclick=e=>{ e.preventDefault(); openKey(); };
$("keycancel").onclick=()=>changeKey(false);
$("keyforget").onclick=forgetKey;
$("connect").onsubmit=saveKey;
$("keybtn").onclick=openKey;   // the header button (and the "Set your aityx key to play" buttons, through it)
$("aityx-light").onclick=openKey;
$("connretry").onclick=()=>checkKey();
// the demos page (another tab) saved or forgot the key: check again at once
addEventListener("storage",e=>{ if(e.key===null||e.key==="aityx.key"||e.key==="aityx.url") checkKey("again"); });
// back to this tab: check again, at most once every 30 s (each check spends a request of the user's quota)
addEventListener("focus",()=>{ if(Date.now()-lastCheck>30000) checkKey("quiet"); });
$("recall").onclick=recordAll;
$("go").onclick=()=>{ if(Date.now()-(nextDay.at||0)<700||!G.build) return;   // a click aimed at Next day, landing just after the day changed on its own
  G.start={...G.city}; startNight(); };
$("next").onclick=()=>{ clearInterval(G.timer); tick(); if(G.state==="night") G.timer=setInterval(tick,2000); };
function nextDay(){ if(G.state!=="won") return; nextDay.at=Date.now(); clearTimeout(nextDay.t); G.phase++; ensurePhase(G.phase); G.rules.order=withRows(G.rules.order,PHASES[G.phase].rows); G.state="plan"; G.a=null; G.build=null; setBanner("",""); drawPlan(); note(`Day ${G.phase+1}. ${ASK} Pick it, check your night rules, then confirm and start the night.`); ui(); }   // nothing picked: the day asks
$("cont").onclick=nextDay;
$("retry").onclick=()=>{ G.city={...G.start}; G.state="plan"; G.a=null; $("result").textContent=""; setBanner("",""); drawPlan(); note("Same night again. Change your build or your rules."); ui(); };
$("restart").onclick=()=>{ clearInterval(G.timer); newGame(); drawPlan(); setBanner("",""); $("result").textContent=""; note(`New city. How many nights can it thrive? ${ASK}`); ui(); };
$("play").onclick=()=>{ if(RP.timer){ stopReplay(); return; } const run=REC[RP.run]; if(!run) return; if(RP.phase>=run.nights.length||(RP.phase===run.nights.length-1&&RP.hour>=0&&G.state!=="night")) resetReplay(RP.run);
  const top=RP.phase===0&&RP.hour<0; if(rTick()){ RP.timer=setInterval(()=>{ if(!rTick()) stopReplay(); },2800); if(top) note(`Recorded aityx game "${run.label}" · recorded ${run.when}.`,"ok"); } ui(); };   // slower than live (2 s) so a visitor can follow the night
$("rnext").onclick=()=>{ stopReplay(); const run=REC[RP.run]; if(run&&RP.phase>=run.nights.length-1&&RP.hour>=0&&G.state!=="night") return;   // the game is over: Play starts it again
  RP.hold=0; RP.picked=true; rTick(); };
document.addEventListener("click",e=>{ const b=e.target.closest("button"); if(!b||b.disabled) return;
  if(b.dataset.build){ const box=b.closest("#buildbar,#builds"); G.build=b.dataset.build; if(G.state==="plan"&&live()) note(`Today the city builds a ${BUILDS[G.build].name.toLowerCase()}. Check your night rules, then confirm and start the night.`); ui(); if(G.state==="plan"&&live()) drawPlan();
    if(box&&document.activeElement===document.body) box.querySelector(`[data-build="${G.build}"]`)?.focus({preventScroll:true}); }   // the bar was redrawn: focus back on the pick
  if(b.dataset.up||b.dataset.down){ const o=G.rules.order, it=b.dataset.up||b.dataset.down, P=PHASES[G.phase];
    const vis=o.filter(i=>i!=="factory"||P.has_factory), i=vis.indexOf(it), j=b.dataset.up?i-1:i+1; if(j<0||j>=vis.length) return;
    [vis[i],vis[j]]=[vis[j],vis[i]]; G.rules.order=o.map(x=>x==="factory"&&!P.has_factory?x:vis.shift()); ui(); }   // a factory not built yet keeps its place
  if(b.dataset.run) resetReplay(b.dataset.run); });

drawPlan(); ui();
if(!live()) note(RUNORDER.some(k=>REC[k])?"Pick a recorded game and press Play. Every night you see is a real aityx call.":"No recorded games yet. Set your aityx key here to play live.");
checkKey();
})();
