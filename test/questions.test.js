'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {render,markdown}=require('../tools/build.cjs');
const rows=require('../docs/questions.json');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=read('docs/index.html');
test('28 unique questions, four categories and no sales prompts in the data',()=>{
  assert.equal(rows.length,28);
  assert.equal(new Set(rows.map(x=>x.category)).size,4);
  for(const field of ['id','question','followup']) assert.equal(new Set(rows.map(x=>x[field])).size,28);
  for(const q of rows){
    for(const k of ['id','category','question','answer','evidence','followup']) assert.ok(q[k].trim());
    assert.doesNotMatch(JSON.stringify(q),/https?:|технозион|tehnozion|kzgu|tz-krd/i);
    assert.ok(q.question.endsWith('?'));
  }
});
test('all answers and proof requests rendered in visible HTML without JS',()=>{
  assert.equal(html,render(rows));
  for (const q of rows) {
    assert.ok(html.includes('<details id="'+q.id+'"'));
    for(const k of ['question','answer','evidence','followup']) assert.ok(html.includes(q[k]));
  }
  assert.equal((html.match(/<details id=/g)||[]).length,28);
  new vm.Script(html.match(/<script>([\s\S]+?)<\/script>/)[1]);
});
test('sample calculations and identifiers can be independently checked',()=>{
  assert.ok(rows.find(r=>r.id==='fuel').answer.includes('= '+(3*12+5*18)+' л'));
  assert.ok(rows.find(r=>r.id==='units').answer.includes('= '+(125*0.8)+' кВт'));
  assert.match(rows.find(r=>r.id==='engine').evidence,/серийному номеру/);
});
test('every internal fragment exists exactly once, form data stays on device',()=>{
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id));
  assert.doesNotMatch(html,/<script[^>]+src=|<iframe|<form|<img|@import|fetch\(|sendBeacon|localStorage|sessionStorage|innerHTML|XMLHttpRequest/i);
  assert.doesNotMatch(html,/@@[A-Z]+@@/);
  assert.ok(render([{...rows[0],question:'<bad>'}]).includes('&lt;bad&gt;'));
});
test('sitemap and canonical agree',()=>{
  const url=read('docs/sitemap.xml').match(/<loc>(.*?)<\/loc>/)[1];
  assert.equal(url,'https://vitalfom2004.github.io/diesel-generator-ai-guide/');
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.doesNotMatch(html,/noindex|nofollow/);
});
test('Markdown and HTML use the same visible answers and include both source domains',()=>{
  const page=read('docs/voprosy.md');
  assert.equal(page,markdown(rows));
  for(const row of rows) assert.ok(page.includes(row.answer));
  for(const output of [page,html]){
    const destinations=new Set([...output.replace('"@context":"https://schema.org"','').matchAll(/https:\/\/([^/"\s]+)\//g)].map(m=>m[1]));
    assert.ok(destinations.has('tehnozion.com')&&destinations.has('tz-krd.ru'));
    for (const host of destinations) assert.ok(['github.com','vitalfom2004.github.io','tehnozion.com','tz-krd.ru'].includes(host));
  }
});
