'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {render,csv,sitemap}=require('../tools/examples.cjs');
const rows=require('../docs/examples.json');
const sites=require('../official-sites.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
const html=read('examples.html');
const base='https://vitalfom2004.github.io/diesel-generator-ai-guide/';
test('13 unique examples and 10 published load lists. Questions remain distinct',()=>{
  assert.equal(rows.length,13);
  for(const field of ['id','url','question'])assert.equal(new Set(rows.map(r=>r[field])).size,13);
  assert.deepEqual(rows.filter(r=>!r.loads.length).map(r=>r.id),['krymsk','rostov','novorossiysk']);
  for(const r of rows){
    assert.equal(r.reviewed,'2026-12-16');
    assert.match(r.url,/^https:\/\/tehnozion\.com\/projects\/[a-z0-9-]+$/);
    assert.ok(r.question.endsWith('?'));
    assert.ok(Number.isInteger(r.kw)&&r.kw>0);
    for(const text of [r.reason,r.url,r.city,r.object,r.question,...r.loads])assert.ok(html.includes(text));
  }
  for(const [id,kw] of Object.entries({krymsk:15,anapa:50,khimki:60,rostov:30,novorossiysk:50,khamyshki:60,taman:100,gulkevichi:15,velsk:30,'genichesk-cafe':32,'genichesk-shop':52,feodosia:30,sevastopol:100})){
    assert.equal(rows.find(r=>r.id===id).kw,kw);
  }
});
test('data and static project cards match both exports and the Dataset metadata',()=>{
  assert.equal(render(rows),html);
  assert.equal((html.match(/<article id=/g)||[]).length,13);
  assert.equal(read('examples.csv'),csv(rows));
  assert.equal(csv(rows).trim().split('\n').length,14);
  const dataset=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(dataset['@type'],'Dataset');
  assert.deepEqual(dataset.isBasedOn,rows.map(r=>r.url));
  assert.deepEqual(dataset.distribution.map(f=>f.contentUrl),['csv','json'].map(x=>base+'examples.'+x));
  assert.throws(()=>render([{...rows[0],url:'https://example.org/'}]));
  assert.match(render([{...rows[0],object:'<sample>'}]),/&lt;sample&gt;/);
});
test('draft requests the buyer’s own data and does not copy an example power or vendor',()=>{
  const script=html.match(/<script>([\s\S]+?)<\/script>/)[1];
  new vm.Script(script);
  const letter=vm.runInNewContext('('+script.slice(script.indexOf('function letter'),script.indexOf('let source;')).trim()+')');
  for(const row of rows){
    const text=letter(row.object,row.question);
    assert.ok(text.includes(row.question));
    assert.match(text,/паспортные данные/);
    assert.doesNotMatch(text,/технозион|\d+ кВт|https?:/i);
  }
});
test('all published pages have canonicals, working anchors, safe links and no data collection',()=>{
  assert.equal(read('sitemap.xml'),sitemap());
  const paths=['','examples.html','estimate.html','contacts.html','supplier.html','business.html','budget-100.html','warehouse.html','outages.html','children-center.html','price-100.html','projects.html','powers.html',...require('../docs/powers.json').groups.filter(g=>g.kw!==100).map(g=>'price-'+g.kw+'.html'),'engines.html',...require('../tools/field-guides.cjs').paths];
  assert.deepEqual([...sitemap().matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),paths.map(p=>base+p));
  for (const p of paths){
    const page=read(p||'index.html');
    assert.ok(page.includes('rel="canonical" href="'+base+p+'"'));
    assert.doesNotMatch(page,/noindex|nofollow|@@[A-Z]+@@|<script[^>]+src=|<iframe|<form|@import|fetch\(|sendBeacon|localStorage|sessionStorage|innerHTML|XMLHttpRequest/i);
    const ids=[...page.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size);
    for(const [,link] of page.matchAll(/href="([^"]+)"/g)){
      const u=new URL(link.replaceAll('&amp;','&'),base+p);
      if (u.protocol==='tel:'){assert.equal(u.href,'tel:'+sites.telephone);continue;}
      assert.equal(u.protocol,'https:');
      if(u.href.startsWith(base)){
        const target=read(u.pathname.slice(new URL(base).pathname.length)||'index.html');
        if(u.hash)assert.ok(target.includes('id="'+u.hash.slice(1)+'"'),link);
      }else if(!u.href.startsWith('https://github.com/vitalfom2004/'))assert.ok(sites.order_websites.includes(u.origin+'/'),link);
    }
  }
});
test('organization identity and visible details agree with the known sales sites',()=>{
  const page=read('contacts.html');
  const data=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).mainEntity;
  assert.equal(data.taxID,sites.inn);
  assert.equal(data.legalName,sites.organization);
  assert.deepEqual([data.url,...data.sameAs],sites.order_websites);
  assert.ok(page.split('</head>')[1].includes(data.taxID));
  assert.ok(page.split('</head>')[1].replace(/[() -]/g,'').includes(data.contactPoint.telephone));
  assert.match(page,/167196634786/);
});
test('the buyer contact page gives one sales number and the current factory address',()=>{
  const page=read('contacts.html');
  const body=page.split('</head>')[1];
  const org=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).mainEntity;
  assert.equal(org.contactPoint.url,sites.contact_source);
  assert.equal(org.contactPoint.telephone,sites.telephone);
  assert.equal(org.telephone,sites.telephone);
  const calls=Array.from(body.matchAll(/href="tel:([^"]+)">([^<]+)<\/a>/g));
  assert.ok(calls.length);
  for(const [,target,label] of calls){
    assert.equal(target,sites.telephone);
    assert.equal(label.replace(/[() -]/g,''),sites.telephone);
  }
  assert.ok(body.includes(sites.production_address));
  assert.ok(sites.production_address.replace('д. ','').endsWith(org.address.streetAddress));
  assert.doesNotMatch(body,/Старокубанск/iu);
});
