export const CHANNELS = ["In person", "Phone", "Email"];
export const TOPICS = ["Course enrolment", "Academic advising", "Deadlines & forms", "Timetable & scheduling", "Program requirements", "Transfer credits", "Other"];
export const CHANNEL_COLORS = ["#388b80", "#476d9d", "#b88a43"];
export const STORAGE_KEY = "fyeo-stats-demo-v1";

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
export function offsetDate(n, base = new Date()) {
  const d = new Date(base); d.setDate(d.getDate()+n); return localDate(d);
}
export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value+"T12:00:00");
  return !Number.isNaN(d.valueOf()) && localDate(d) === value;
}
export function validateEntry(entry, today = localDate()) {
  if (!validDate(entry.date) || entry.date > today) throw Error("Choose a valid date that is not in the future.");
  if (!CHANNELS.includes(entry.channel)) throw Error("Choose a contact channel.");
  if (!Array.isArray(entry.topics) || !entry.topics.length || entry.topics.some(t=>!TOPICS.includes(t)) || new Set(entry.topics).size!==entry.topics.length) throw Error("Select at least one valid inquiry topic.");
  return {date:entry.date,channel:entry.channel,topics:[...entry.topics]};
}
export function seedRecords(today = new Date()) {
  let state = 741;
  const random = () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const rows = [];
  const maxDay = 19;
  for(let day=maxDay;day>=0;day--) {
    const date = offsetDate(-day,today);
    const weekday = new Date(date+"T12:00:00").getDay();
    const n = weekday===0||weekday===6? 2+Math.floor(random()*3) : 16+Math.floor(random()*15);
    for(let j=0;j<n;j++){
      const channel=CHANNELS[random()<.56?0:random()<.55?1:2];
      const topic=TOPICS[Math.floor(random()*TOPICS.length)];
      const other=random()<.24 ? TOPICS[Math.floor(random()*TOPICS.length)] : topic;
      rows.push({id:`DEMO-${date.replaceAll("-","")}-${String(j+1).padStart(2,"0")}`,date,channel,topics:[...new Set([topic,other])],created_at:`${date}T${String(9+Math.floor(j/4)).padStart(2,"0")}:00:00`,sync_status:"demo"});
    }
  }
  return rows;
}
export function periodStart(period, today = new Date()) {
  if(period==="last7") return offsetDate(-6,today);
  if(period==="week") return offsetDate(-((today.getDay()+6)%7),today);
  if(period==="month") return localDate(new Date(today.getFullYear(),today.getMonth(),1));
  return null;
}
export function filtered(rows,period,channel="",search="",today=new Date()) {
  const start=periodStart(period,today),end=localDate(today),q=search.trim().toLowerCase();
  return rows.filter(r=>(!start||r.date>=start)&&r.date<=end&&(!channel||r.channel===channel)&&(!q||r.topics.some(t=>t.toLowerCase().includes(q)))).sort((a,b)=>b.date.localeCompare(a.date)||b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
}
export function summarize(rows) {
  const channels=Object.fromEntries(CHANNELS.map(k=>[k,0])),topics=Object.fromEntries(TOPICS.map(k=>[k,0])),daily={};
  for(const r of rows) {
    channels[r.channel]++;daily[r.date]=(daily[r.date]||0)+1;
    for(const t of r.topics)topics[t]++;
  }
  return {total:rows.length,channels,topics,topicTotal:Object.values(topics).reduce((a,b)=>a+b,0),daily};
}
export function activityBuckets(rows,period,today=new Date()) {
  const end=localDate(today);
  let start=periodStart(period,today)||(rows.length? rows.reduce((a,r)=>r.date<a?r.date:a,rows[0].date):end);
  const daily=summarize(rows).daily;
  const dates=[]; let d=new Date(start+"T12:00:00");
  while(localDate(d)<=end){dates.push(localDate(d));d.setDate(d.getDate()+1);}
  const size=Math.max(1,Math.ceil(dates.length/10));
  return Array.from({length:Math.ceil(dates.length/size)},(_,i)=>{
    const group=dates.slice(i*size,(i+1)*size),first=group[0],last=group.at(-1);
    const format=x=>new Date(x+"T12:00:00").toLocaleDateString("en-CA",{month:"short",day:"numeric"});
    return {label:size===1?format(first):format(first),title:group.length===1?format(first):`${format(first)} – ${format(last)}`,count:group.reduce((a,x)=>a+(daily[x]||0),0)};
  });
}
export function csv(rows) {
  const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
  return [["Interaction ID","Inquiry date","Channel","Topics"],...rows.map(r=>[r.id,r.date,r.channel,r.topics.join("; ")])].map(r=>r.map(quote).join(",")).join("\r\n")+"\r\n";
}
export class DemoStore {
  constructor(storage){this.storage=storage;}
  async list(){
    const raw=this.storage.getItem(STORAGE_KEY);
    if(raw) {try{const data=JSON.parse(raw);if(Array.isArray(data))return data;}catch{}}
    const rows=seedRecords();this.storage.setItem(STORAGE_KEY,JSON.stringify(rows));return rows;
  }
  async add(entry){
    const x=validateEntry(entry),rows=await this.list(),id="LOCAL-"+crypto.randomUUID();
    const r={...x,id,created_at:new Date().toISOString(),sync_status:"demo"};
    this.storage.setItem(STORAGE_KEY,JSON.stringify([...rows,r])); return r;
  }
  async reset(){this.storage.removeItem(STORAGE_KEY);return this.list();}
  async health(){return {sheets_enabled:false,mode:"demo"};}
}
export class ApiStore {
  async request(path,options={}) {
    const r=await fetch("/api/"+path,{...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
    if(!r.ok){let message="The server could not complete the request.";try{const body=await r.json();if(typeof body.detail==="string") message=body.detail;else if(Array.isArray(body.detail))message=body.detail.map(x=>x.msg).join("; ");}catch{}throw Error(message);}
    return r.json();
  }
  async list(){return (await this.request("interactions")).records;}
  async add(entry){return this.request("interactions",{method:"POST",body:JSON.stringify(validateEntry(entry))});}
  async health(){return this.request("health");}
  async sync(){return this.request("sync",{method:"POST"});}
}
