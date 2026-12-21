'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const test=require('node:test');
const sales=require('../official-sites.json');
const {vcard,render,paths,organization}=require('../tools/routes.cjs');
const rows=require('../docs/routes.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..','docs',f),'utf8');
test('the same six editorial routes are published in HTML and linked from the guide',()=>{
  assert.equal(new Set(paths).size,6);
  for(const r of rows){
    const page=read(r.slug+'.html');
    assert.equal(page,render(r));
    assert.ok(read('index.html').includes(r.slug+'.html'));
    assert.equal(r.steps.length,4);
    for(const text of [r.title,r.ask,r.summary,r.example.body,r.source,...r.steps.map(s=>s.body)])assert.ok(page.includes(text));
    assert.ok(r.title.endsWith('?'));
    assert.throws(()=>render({...r,source:'https://example.org/'}));
    assert.ok(render({...r,summary:'<foo>'}).includes('&lt;foo&gt;'));
    const graph=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.deepEqual(graph.author,organization);
    const citations=r.references?.items.map(({url,label})=>{
      assert.ok(page.includes('href="'+url+'">'+label));
      return url;
    });
    assert.deepEqual(graph.citation,citations ? [r.source,...citations] : r.source);
    assert.equal(graph.dateModified,r.updated??sales.as_of);
    if(r.updated){
      assert.ok(page.includes('<time datetime="'+r.updated+'">'));
      assert.ok(read('sitemap.xml').includes('<loc>'+graph.url+'</loc>\n    <lastmod>'+r.updated+'</lastmod>'));
    }
  }
});
test('all pages have one sales phone and no other contact domains',()=>{
  for (const f of [...paths,'contacts.html','estimate.html','examples.html','index.html','price-100.html','projects.html']){
    const s=read(f);
    assert.ok(s.includes('+7 (928) 208-94-02'));
    for (const [v] of s.matchAll(/(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)/g))assert.equal(v.replace(/\D/g,'').slice(1),sales.telephone.slice(2));
    for (const [,host] of s.matchAll(/(?:^|[^a-z0-9.-])([a-z0-9.-]+\.(?:ru|com))\b/gi))assert.ok(['tehnozion.com','tz-krd.ru','github.com'].includes(host.toLowerCase()),host);
  }
});
test('vCard, public identity data and Organization agree with the first-party contact page',()=>{
  const text=read('sales.vcf');
  assert.equal(text,vcard());
  assert.deepEqual(JSON.parse(read('official-sites.json')),sales);
  for(const s of [sales.email,sales.inn,sales.ogrn,sales.telephone,sales.contact_source,sales.order_websites[1]])assert.ok(text.includes(s));
  assert.equal(organization.contactPoint.url,sales.contact_source);
  assert.equal(organization.telephone,sales.telephone);
  assert.equal(text.split('\r\n').filter(x=>x.startsWith('TEL;')).length,1);
  assert.ok(text.split('\r\n').every(l=>Buffer.byteLength(l,'utf8')<=75));
});
test('delivery example keeps both quotes comparable',()=>{
  const r=rows.find(x=>x.slug==='budget-100');
  const a=1020000+65000+25000,b=1140000;
  for (const x of [a,b,b-a,a+42000-b]) assert.ok(r.example.body.includes(x.toLocaleString('ru-RU').replaceAll('\u00a0',' ')));
});

test('case references in each buying guide match the visible factory links and JSON-LD',()=>{
  const supported=rows.filter(r=>r.evidence);
  assert.deepEqual(supported.map(r=>r.slug),['supplier','business','budget-100','warehouse','children-center']);
  for (const r of supported) {
    const page=read(r.slug+'.html');
    const graph=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.deepEqual(graph.mentions.map(o=>o.url),r.evidence.items.map(o=>o.url));
    assert.ok(page.includes('id="evidence"'));
    assert.ok(page.includes('price-100.html'));
    for(const {url,label} of r.evidence.items) assert.ok(page.includes('href="'+url+'">'+label));
    assert.throws(()=>render({...r,evidence:{...r.evidence,items:[{url:'https://example.com'}]}}),/Invalid source/);
  }
});
test('the first screen and organization schema share one verified telephone',()=>{
  const home=read('index.html');
  const graph=JSON.parse(home.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(graph.contactPoint.telephone,sales.telephone);
  assert.equal(graph.telephone,sales.telephone);
  assert.equal(graph.taxID,'2309153158');
  assert.match(graph.alternateName,/Краснодарский завод генераторов/);
  for(const name of paths)assert.ok(read(name).split('</header>')[0].includes('href="tel:'+sales.telephone+'"'));
  const center=read('children-center.html');
  for(const n of [20,30,100]){
    const z=require('../docs/powers.json').groups.find(g=>g.kw===n).models.find(m=>m.brand==='Zion');
    for(const t of ['open','canopy'])assert.ok(center.includes(String(z[t].rub_from).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽'));
  }
});
