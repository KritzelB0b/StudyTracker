const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('studytracker-iphone-calendar.js', 'utf8');
const URL_BASE = 'https://studytracker-api-production-7134.up.railway.app';
const link = char => URL_BASE + '/calendar/iphone/feed/' + char.repeat(43) + '.ics';

function setup() {
  const handlers = {}, timers = [];
  const els = {};
  for (const id of ['stIphoneCalendarCard', 'iphoneCalendarStatus',
      'iphoneCalendarCreate', 'iphoneCalendarRevoke', 'iphoneCalendarCopy',
      'iphoneCalendarLinkBox', 'iphoneCalendarLink']) {
    const classes = new Set();
    els[id] = {
      disabled: false, value: '', textContent: '',
      classList: {
        toggle(name, on) { on ? classes.add(name) : classes.delete(name); },
        contains(name) { return classes.has(name); },
      },
      addEventListener(type, cb) { handlers[id + ':' + type] = cb; },
      focus() {}, select() { els[id].selected = true; },
    };
  }
  const memory = {active:false, createdAt:null, issued:0, calls:[], copied:[],
    confirms: true, fail: false};
  const ctx = {
    document: {
      hidden:false,
      body:{classList:{contains:()=>false}},
      getElementById:id=>els[id],
      addEventListener:(type,cb)=>{handlers['document:'+type]=cb;},
    },
    window:{addEventListener:(type,cb)=>{handlers['window:'+type]=cb;}},
    navigator:{onLine:true,clipboard:{writeText:async text=>{memory.copied.push(text);}}},
    API:URL_BASE,cloudToken:'jwt',cloudActive:true,cloudConflict:false,
    confirm:()=>memory.confirms,
    setTimeout:(fn)=>timers.push(fn),
    cloudRequest:async (path,method='GET')=>{
      memory.calls.push(method+' '+path);
      if(memory.fail) throw Error('Offline');
      if(path!=='/calendar/iphone')throw Error('wrong endpoint');
      if(method==='POST'){
        memory.active=true;
        memory.issued++;
        memory.createdAt='2026-12-04T12:00:0'+memory.issued+'Z';
        return {active:true,created_at:memory.createdAt,url:link(String(memory.issued))};
      }
      if(method==='DELETE'){memory.active=false;memory.createdAt=null;return {active:false};}
      return {active:memory.active,created_at:memory.createdAt};
    },
  };
  vm.runInNewContext(source,ctx);
  const event=(id,type='click')=>handlers[id+':'+type]?.();
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  return {ctx,els,memory,event,flush,timers};
}

test('link is issued only on authenticated action, can be copied, rotated and revoked', async()=>{
  const x=setup();
  assert.equal(x.els.iphoneCalendarCreate.disabled, true);
  x.timers[0]();
  await x.flush();
  assert.equal(x.els.iphoneCalendarCreate.disabled, false);
  assert.equal(x.els.iphoneCalendarCreate.textContent, 'Abolink erstellen');

  await x.event('iphoneCalendarCreate');await x.flush();
  assert.equal(x.els.iphoneCalendarLink.value, link('1'));
  assert.equal(x.els.iphoneCalendarRevoke.disabled, false);
  await x.event('iphoneCalendarCopy');await x.flush();
  assert.equal(x.memory.copied[0],link('1'));
  assert.equal(x.els.iphoneCalendarCreate.textContent, 'Neuen Abolink erzeugen');

  // A normal focus/status refresh must not accidentally hide a newly-created link.
  await x.event('window','focus');await x.flush();
  assert.equal(x.els.iphoneCalendarLink.value,link('1'));

  await x.event('iphoneCalendarCreate');await x.flush();
  assert.equal(x.els.iphoneCalendarLink.value,link('2'));
  assert.equal(x.memory.issued,2);
  assert.equal(x.memory.calls.filter(x=>x==='POST /calendar/iphone').length,2);

  await x.event('iphoneCalendarRevoke');await x.flush();
  assert.equal(x.memory.active,false);
  assert.equal(x.els.iphoneCalendarLink.value,'');
  assert.equal(x.els.iphoneCalendarRevoke.disabled,true);
  assert.equal(x.memory.calls.includes('DELETE /calendar/iphone'),true);
});

test('refused confirmation, logout and rotation on another device hide stale links', async()=>{
  const x=setup();x.timers[0]();await x.flush();
  await x.event('iphoneCalendarCreate');await x.flush();
  x.memory.confirms=false;
  await x.event('iphoneCalendarCreate');await x.flush();
  assert.equal(x.memory.issued,1);
  x.memory.confirms=true;
  x.memory.createdAt='2026-12-04T12:44:00Z'; // token replaced by another device
  await x.event('window','focus');await x.flush();
  assert.equal(x.els.iphoneCalendarLink.value,'');

  x.ctx.cloudToken='';
  await x.event('document','st-cloud-credentials');await x.flush();
  assert.equal(x.els.iphoneCalendarCreate.disabled,true);
  assert.equal(x.els.iphoneCalendarLink.value,'');
});

test('unsynced data and failed API response cannot create a link', async()=>{
  const x=setup();
  x.ctx.cloudActive=false;
  x.timers[0]();await x.flush();
  await x.event('iphoneCalendarCreate');await x.flush();
  assert.equal(x.memory.issued,0);
  x.ctx.cloudActive=true;
  x.memory.fail=true;
  await x.event('window','focus');await x.flush();
  assert.equal(x.els.iphoneCalendarCreate.disabled,true);
  assert.match(x.els.iphoneCalendarStatus.textContent,/nicht geladen/);
});

test('do not store calendar capability in localStorage or public application state',()=>{
  assert.equal(/\blocalStorage\s*[.\[]/.test(source),false);
  assert.equal(source.includes('db.study'),false);
});
