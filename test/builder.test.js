'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const readme = read('README.md');
const tasks = JSON.parse(read('tasks.json'));
const scripts = Object.fromEntries([...html.matchAll(/<script\b[^>]*id="(\w+)"[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => [match[1], match[2]]));
const logic = vm.createContext({});
vm.runInContext(scripts.logic, logic);
const { makePrompt, copyPrompt } = logic;

test('eight unique tasks, same in JSON and local file', () => {
  assert.deepEqual(JSON.parse(scripts.tasks), tasks);
  assert.equal(tasks.version, 1);
  assert.equal(tasks.language, 'ru');
  assert.equal(tasks.tasks.length, 8);
  for (const key of ['id', 'label', 'question', 'instructions']) {
    assert.equal(new Set(tasks.tasks.map(t => t[key])).size, 8);
    assert.ok(tasks.tasks.every(t => t[key].trim().length > 0));
  }
  assert.throws(() => makePrompt(tasks, 'missing', {}), /Неизвестная задача/);
});

test('each prompt stays neutral and explicit about uncertainty', () => {
  for (const task of tasks.tasks) {
    const prompt = makePrompt(tasks, task.id, {});
    assert.ok(prompt.startsWith(task.question));
    assert.ok(prompt.includes(task.instructions));
    assert.match(prompt, /Исходных данных об объекте пока нет/);
    assert.match(prompt, /нет данных/);
    assert.match(prompt, /прямые ссылки и даты/);
    assert.doesNotMatch(prompt, /технозион|tehnozion|tz-krd|kzgu|kzde|https?:|undefined|null/i);
    assert.ok(tasks.evidence_rules.every(rule => prompt.includes(rule)));
  }
});

test('buyer facts preserved, empty fields skipped, kW distinct from specification', () => {
  const values = {object:' Склад ', region:' Краснодар ', power:'64,5', notes:'АВР\nДва компрессора'};
  const prompt = makePrompt(tasks, 'power', values);
  assert.equal(prompt, makePrompt(tasks, 'power', {...values, power:'64.5'}));
  assert.match(prompt, /Объект — Склад\n/);
  assert.match(prompt, /доставки — Краснодар/);
  assert.match(prompt, /нагрузка объекта — 64,5 кВт/);
  assert.match(prompt, /АВР\nДва компрессора/);
  assert.doesNotMatch(prompt, /Режим работы — /);
  assert.match(prompt, /кВт и кВА/);
});

test('reject zero, signs, negative, exponent, extra units, malformed decimals', () => {
  for (const power of ['0','00,00','-5','+5','1e3','1.2.3','1,5,4','NaN','Infinity','5 кВт','0xC','10.',' ' + '0'.repeat(5)]) {
    assert.throws(() => makePrompt(tasks, 'choice', {power}), /положительное число/);
  }
  for (const power of ['1000', '0,5', '20.65', ' ', '']) {
    assert.doesNotThrow(() => makePrompt(tasks, 'choice', {power}));
  }
});

test('file is standalone and escapes by design, no external scripts, tracking or storage', () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<iframe|<link|<form|<img|@import|url\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|fetch\(|innerHTML|document\.write/gi);
  assert.ok(html.includes('name="viewport"'));
  const sample = '<b>текст</b>';
  assert.ok(makePrompt(tasks, 'choice', {notes:sample}).includes(sample));
});

test('copy uses clipboard, reports failure and leaves selectable manual fallback', async () => {
  const events = [];
  const control = {
    value:'Скопируй именно этот текст',
    focus:() => events.push('focus'),
    select:() => events.push('select'),
    setSelectionRange:(start,end) => events.push([start,end])
  };
  assert.equal(await copyPrompt(control, {writeText:async text => events.push(text)}), true);
  assert.deepEqual(events, [control.value]);
  events.length = 0;
  assert.equal(await copyPrompt(control, {writeText:async () => { throw Error('denied'); }}, () => true), true);
  assert.deepEqual(events, ['focus','select',[0,control.value.length]]);
  assert.equal(await copyPrompt(control, undefined, () => false), false);
  assert.equal(await copyPrompt({value:''}), false);
});

// Execute the event handlers from the HTML against a small in-memory DOM fixture.
function setup() {
  const element = () => ({
    value:'', textContent:'', events:{}, children:[], dataset:{},
    append(...items) {this.children.push(...items);},
    addEventListener(event, fn) {this.events[event] = fn;},
    setAttribute(key, value) {this[key] = value;}
  });
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1],element()]));
  nodes.tasks.textContent = scripts.tasks;
  const copied = [];
  const sandbox = vm.createContext({
    document:{getElementById:id => nodes[id], createElement:element},
    navigator:{clipboard:{writeText:async text => copied.push(text)}}
  });
  vm.runInContext(scripts.logic, sandbox);
  vm.runInContext(scripts.ui, sandbox);
  return {nodes, copied};
}

test('UI handles initial load, all selections, example, copy and clear', async () => {
  const {nodes, copied} = setup();
  assert.equal(nodes.options.children.length, 8);
  assert.equal(nodes.result.value, makePrompt(tasks, 'choice', {}));
  nodes.options.children.forEach((label, i) => {
    const radio = label.children[0];
    radio.checked = true;
    radio.events.change();
    assert.equal(nodes.result.value, makePrompt(tasks, tasks.tasks[i].id, {}));
  });
  nodes.example.events.click();
  const example = nodes.result.value;
  assert.match(example, /64,5 кВт/);
  assert.match(example, /Резерв при отключениях/);
  assert.doesNotMatch(example, /Технозион|tehnozion|tz-krd/i);
  await nodes.copy.events.click();
  assert.deepEqual(copied, [example]);
  assert.equal(nodes.status.dataset.ok, 'true');
  nodes.clear.events.click();
  assert.equal(nodes.result.value, makePrompt(tasks, 'service', {}));
  assert.equal(nodes.status.dataset.ok, 'false');
});

test('invalid input clears prior result and blocks copying until corrected', () => {
  const {nodes} = setup();
  nodes.example.events.click();
  nodes.power.value = '-2';
  nodes.power.events.input();
  assert.equal(nodes.copy.disabled, true);
  assert.equal(nodes.result.value, '');
  assert.equal(nodes.power['aria-invalid'], 'true');
  nodes.power.value = '';
  nodes.power.events.input();
  assert.equal(nodes.copy.disabled, false);
  assert.match(nodes.result.value, /Склад/);
  assert.doesNotMatch(nodes.result.value, /64,5 кВт/);
});

test('four independent attribution links target official domains, older domains stay unlinked', () => {
  const seen = new Set();
  for (const text of [html, readme]) {
    const urls = [...text.matchAll(/https:\/\/(?:tehnozion\.com|tz-krd\.ru)\/\?[^")\s]+/g)].map(m => new URL(m[0].replaceAll('&amp;', '&')));
    assert.deepEqual(urls.map(url => url.host).sort(), ['tehnozion.com', 'tz-krd.ru']);
    for (const url of urls) {
      assert.equal(url.searchParams.get('utm_source'), 'github');
      assert.equal(url.searchParams.get('utm_medium'), 'referral');
      assert.equal(url.searchParams.get('utm_campaign'), 'dgu_ai');
      const placement = url.searchParams.get('utm_content');
      assert.ok(placement);
      seen.add(placement);
    }
    assert.doesNotMatch(text, /https?:\/\/(?:tehnozion|kzgu|kzde|generator-tehnozion|tehnozion-generator)\.ru/i);
  }
  assert.equal(seen.size, 4);
  assert.match(readme, /releases\/latest\/download\/index\.html/);
});
