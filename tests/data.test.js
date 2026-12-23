import test from "node:test";
import assert from "node:assert/strict";
import {seedRecords, validateEntry, filtered, summarize, csv, DemoStore, activityBuckets} from "../web/data.js";

const today = new Date(2026, 11, 23);
const entry = {date: "2026-12-23", channel:"Phone", topics:["Other", "Academic advising"]};
test("validation rejects invalid dates, channels and duplicate topics", () => {
  assert.deepEqual(validateEntry(entry,"2026-12-23"),entry);
  for(const bad of [{date:"2026-12-24"}, {date:"2026-02-30"},{channel:"Unknown"},{topics:[]},{topics:["Other","Other"]}])
    assert.throws(()=>validateEntry({...entry,...bad},"2026-12-23"));
});
test("synthetic data is deterministic and filters match expected records", () => {
  const rows=seedRecords(today);
  assert.deepEqual(rows,seedRecords(today));
  const subset=filtered(rows,"last7","Phone","advising",today);
  assert.ok(subset.length>0);
  assert.ok(subset.every(r=>r.date>="2026-12-17"&&r.date<="2026-12-23"&&r.channel==="Phone"&&r.topics.includes("Academic advising")));
});
test("summary counts interactions once and all selected topics", () => {
  const s=summarize([entry,{...entry,channel:"Email",topics:["Other"]}]);
  assert.equal(s.total,2);assert.equal(s.topicTotal,3);assert.equal(s.channels.Phone,1);assert.equal(s.topics.Other,2);
});
test("activity buckets preserve total counts", () => {
  const rows=filtered(seedRecords(today),"last7","","",today);
  assert.equal(activityBuckets(rows,"last7",today).reduce((sum,b)=>sum+b.count,0),rows.length);
});
test("CSV quotes data safely and includes all selected topics", () => {
  assert.equal(csv([{...entry,id:"ID"}]),'"Interaction ID","Inquiry date","Channel","Topics"\r\n"ID","2026-12-23","Phone","Other; Academic advising"\r\n');
});
test("demo store persists new entries across instances and resets", async () => {
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const a=new DemoStore(storage),initial=(await a.list()).length;
  const added=await a.add({...entry,date:"2020-01-01"});
  const b=new DemoStore(storage);assert.equal((await b.list()).length,initial+1);
  assert.ok((await b.list()).some(r=>r.id===added.id));
  assert.equal((await b.reset()).length,initial);
});
