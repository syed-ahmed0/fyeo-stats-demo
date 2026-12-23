import {CHANNELS,TOPICS,CHANNEL_COLORS,localDate,filtered,summarize,activityBuckets,csv,validateEntry,DemoStore,ApiStore} from "./data.js";
const $=id=>document.getElementById(id), mode=new URLSearchParams(location.search).get("mode")==="api"?"api":"demo";
const storage=mode==="api"?new ApiStore():new DemoStore(localStorage);
let rows=[],health={sheets_enabled:false},page=0,toastTimer;
const titles={dashboard:"Overview",log:"Log inquiry",records:"Records",sheets:"Sheets & export"};
const fmt=n=>new Intl.NumberFormat("en-CA").format(n);
function el(name,cls,text){const e=document.createElement(name);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function toast(message){$("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,4500);}
function go(view){location.hash=view;}
function route(){
  const v=Object.hasOwn(titles,location.hash.slice(1))?location.hash.slice(1):"dashboard";
  for(const name of Object.keys(titles)) $("view-"+name).hidden=name!==v;
  document.querySelectorAll(".nav-link").forEach(a=>{const active=a.dataset.view===v;a.classList.toggle("active",active);if(active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
  $("crumb").textContent=titles[v]; if(v==="records")renderRecords();if(v==="sheets")renderSheets();if(v==="log")renderToday();
}
function legend(target,summary){
  target.replaceChildren(...CHANNELS.map((k,i)=>{const line=el("div","legend-line"),left=el("span"),dot=el("i","legend-dot");dot.style.background=CHANNEL_COLORS[i];left.append(dot,document.createTextNode(k));line.append(left,el("strong","",fmt(summary.channels[k])+(summary.total?` · ${Math.round(summary.channels[k]/summary.total*100)}%`:"")));return line;}));
}
function renderDashboard(){
  const period=$("period").value,records=filtered(rows,period),s=summarize(records);
  $("metric-total").textContent=fmt(s.total);
  $("metric-in-person").textContent=fmt(s.channels["In person"]);
  $("metric-phone").textContent=fmt(s.channels.Phone);
  $("metric-email").textContent=fmt(s.channels.Email);
  const buckets=activityBuckets(records,period),max=Math.max(1,...buckets.map(b=>b.count));
  $("activity-caption").textContent=buckets.length>0&&buckets.some(b=>b.title.includes("–"))?"Grouped daily totals":"Daily counts";
  const graph=$("activity-chart");
  graph.setAttribute("aria-label",buckets.map(b=>`${b.title}: ${b.count} interactions`).join("; "));
  graph.replaceChildren(...buckets.map(b=>{const col=el("div","chart-column"),frame=el("div","bar-frame"),bar=el("div","bar");bar.style.height=(b.count/max*85)+"%";bar.title=`${b.title}: ${b.count}`;frame.append(el("strong","",fmt(b.count)),bar);col.append(frame,el("small","",b.label));return col;}));
  $("donut-total").textContent=fmt(s.total);
  let pct=0; const colors=CHANNELS.map((k,i)=>{const start=pct;pct+=s.total?s.channels[k]/s.total*100:0;return `${CHANNEL_COLORS[i]} ${start}% ${pct}%`;});
  $("donut").style.background=s.total?"conic-gradient("+colors.join(",")+")":"#e9efef";
  $("donut").setAttribute("aria-label",CHANNELS.map(k=>`${k}: ${s.channels[k]}`).join(", "));
  legend($("channel-legend"),s);$("topic-total").textContent=fmt(s.topicTotal)+" topics";
  const ranked=Object.entries(s.topics).sort((a,b)=>b[1]-a[1]),top=Math.max(1,ranked[0][1]);
  $("categories-chart").replaceChildren(...ranked.map(([k,n])=>{const a=el("div","category-row"),label=el("div","category-label"),track=el("div","category-track"),fill=el("div","category-fill");label.append(el("span","",k),el("strong","",fmt(n)));fill.style.width=(n/top*100)+"%";track.append(fill);a.append(label,track);return a;}));
  const recent=records.slice(0,6);
  $("recent-list").replaceChildren(...(recent.length?recent.map(r=>{const line=el("div","recent-row"),time=el("time","",r.date.slice(5));time.dateTime=r.date;line.append(el("span","recent-channel",r.channel),el("span","topic-label",r.topics.join(" · ")),time);return line;}):[el("p","empty","No interactions within this period.")]));
}
function renderToday(){const s=summarize(rows.filter(r=>r.date===localDate()));$("today-total").textContent=fmt(s.total);legend($("today-channels"),s);}
function recordRows(){return filtered(rows,$("record-period").value,$("record-channel").value,$("search").value);}
function renderRecords(){
  const matched=recordRows(),pageCount=Math.max(1,Math.ceil(matched.length/12));page=Math.max(0,Math.min(page,pageCount-1));
  $("record-count").textContent=`${fmt(matched.length)} matching interactions`;
  $("records-body").replaceChildren(...matched.slice(page*12,page*12+12).map(r=>{const tr=el("tr");for(const val of [r.date,r.channel,r.topics.join(" · "),r.id]) tr.append(el("td","",val));return tr;}));
  $("records-empty").hidden=matched.length!==0;$("prev-page").disabled=page===0;$("next-page").disabled=page>=pageCount-1;$("page-label").textContent=`Page ${page+1} of ${pageCount}`;
}
function sheetRows(){return filtered(rows,$("sheet-period").value);}
function renderSheets(){
  const selected=sheetRows();
  $("sheet-body").replaceChildren(...selected.slice(0,12).map((r,i)=>{const tr=el("tr");for(const v of [i+1,r.id,r.date,r.channel,r.topics.join("; ")])tr.append(el("td","",String(v)));return tr;}));
  $("sheet-caption").textContent=`Showing ${Math.min(12,selected.length)} of ${fmt(selected.length)} rows. CSV export includes every matching row.`;
  if(mode==="api"){
    const pending=rows.filter(r=>r.sync_status==="pending").length;
    $("sync-description").textContent=health.sheets_enabled?"Saved interactions are submitted to the configured spreadsheet. Records remain in SQLite if synchronization fails.":"This local API has no spreadsheet credentials configured. CSV export remains available.";
    $("sync-status").textContent=health.sheets_enabled?`${pending} pending records`:"Integration not configured";
    $("sync-button").hidden=!health.sheets_enabled;$("reset-demo").hidden=true;
  }
}
function renderAll(){renderDashboard();renderToday();renderRecords();renderSheets();}
function resetForm(){
  $("entry-form").reset();$("entry-date").value=localDate();$("entry-date").max=localDate();$("form-error").hidden=true;
}
function download(data){
  const url=URL.createObjectURL(new Blob([csv(data)],{type:"text/csv;charset=utf-8;"})),a=el("a");a.href=url;a.download="inquiry-desk-"+localDate()+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);toast(`Exported ${data.length} interaction${data.length===1?"":"s"}.`);
}
function bind(){
  for(const t of TOPICS){const label=el("label"),input=el("input");input.type="checkbox";input.name="topics";input.value=t;label.append(input,document.createTextNode(t));$("topic-options").append(label);}
  $("entry-form").addEventListener("submit",async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget),error=$("form-error"),save=$("save-entry");error.hidden=true;save.disabled=true;save.textContent="Saving…";
    try{const entry=validateEntry({date:f.get("date"),channel:f.get("channel"),topics:f.getAll("topics")});const saved=await storage.add(entry);rows=await storage.list();resetForm();renderAll();toast(mode==="api"&&health.sheets_enabled&&saved.sync_status!=="synced"?"Saved locally; spreadsheet sync is pending.":"Interaction saved. Statistics updated.");}
    catch(ex){error.textContent=ex.message;error.hidden=false;}
    finally{save.disabled=false;save.textContent="Save interaction";}
  });
  $("clear-entry").addEventListener("click",resetForm);
  for(const id of ["top-log","records-log"])$(id).addEventListener("click",()=>go("log"));
  $("period").addEventListener("change",renderDashboard);
  for(const id of ["search","record-channel","record-period"])$(id).addEventListener(id==="search"?"input":"change",()=>{page=0;renderRecords();});
  $("sheet-period").addEventListener("change",renderSheets);
  $("prev-page").onclick=()=>{page--;renderRecords();};$("next-page").onclick=()=>{page++;renderRecords();};
  $("records-export").onclick=()=>download(recordRows());$("sheet-export").onclick=()=>download(sheetRows());
  $("reset-demo").onclick=async()=>{if(mode==="demo"&&confirm("Replace all local demo entries with fictional sample records?")){rows=await storage.reset();page=0;renderAll();toast("Fictional demo data reset.");}};
  $("sync-button").onclick=async()=>{const b=$("sync-button");b.disabled=true;try{const result=await storage.sync();rows=await storage.list();renderAll();toast(`${result.synced} records synchronized.`);}catch(ex){toast("Sync unavailable: "+ex.message);}finally{b.disabled=false;}};
  window.addEventListener("hashchange",route);
}
async function init(){bind();resetForm();route();
  try{health=await storage.health();rows=await storage.list();if(mode==="api"){$("mode-label").textContent="Local API workspace";$("mode-detail").textContent="SQLite · anonymous records";}renderAll();}
  catch(e){toast("Unable to load data: "+e.message);}
}
init();
