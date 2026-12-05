import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { Gateway } from '../gateway.mjs';
import { createGatewayServer } from '../server.mjs';
import { emptyPresentation, validOverlayFrame } from '../../../apps/v2-viewer/src/overlay-frame.ts';
import { liveDefaults } from '../../../apps/v2-viewer/src/live-settings.ts';

const auto='a'.repeat(32), capture='b'.repeat(32), other='c'.repeat(32);
const frame=(seq=1)=>({revision:1,seq,seconds:1,phase:1,shot:'HERO_WIDE',eye:[1,2,3],aim:[0,0,0],
  fov:50,state:{...emptyPresentation.state,atMs:100}});
test('capture priority applies to drained offline state and never interrupts or abandons LIVE',()=>{
  let stops=0, callback;
  const g=new Gateway((_,receive)=>{callback=receive;return ()=>{stops++;};});
  try {
    assert(g.attach(auto,1));
    assert(g.attach(capture,1,'capture'));
    assert(!g.attach(auto,1));
    assert(g.poll(capture,0,true));
    assert(g.connect(capture,'fixture','overlay'));
    callback({type:'connected',room:'100'});
    assert(!g.attach(other,1,'capture'));
    assert.equal(stops,0);
    assert(g.disconnect(capture));
    assert(!g.attach(other,1,'capture'));
    const entries=g.poll(capture,0,true).entries;
    assert(g.closeViewer(capture,entries.at(-1).seq));
    assert(g.attach(auto,1));
  } finally { g.release(); }
});
test('capture during Chrome LIVE waits until terminal delivery has drained',()=>{
  const g=new Gateway(()=>()=>{});
  try {
    assert(g.attach(auto,1));
    g.poll(auto,0,true);
    assert(g.connect(auto,'fixture','overlay'));
    g.connected('100','fixture');
    assert(!g.attach(capture,1,'capture'));
    g.disconnect(auto);
    assert(!g.attach(capture,1,'capture'));
    const {entries}=g.poll(auto,0,true);
    g.poll(auto,entries.at(-1).seq,true);
    assert(g.attach(capture,1,'capture'));
  } finally { g.release(); }
});
test('mirror validates authority, frame lifetime, applied revision, and never mutates delivery',async t=>{
  let now=0;
  const gateway=new Gateway(()=>()=>{});
  const server=createGatewayServer({gateway,clock:()=>now,settings:{snapshot:{revision:1,settings:liveDefaults,warning:''}}});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{ server.closeAllConnections();return new Promise(done=>server.close(done)); });
  const post=(path,data={},headers={})=>fetch('http://127.0.0.1:'+server.address().port+path,{method:'POST',
    headers:{'Content-Type':'application/json',Origin:'http://127.0.0.1:5189',...headers},body:JSON.stringify(data)});
  const mirror=async()=> (await post('/mirror')).json();
  assert.equal((await mirror()).frame,null);
  assert.equal((await post('/mirror',{}, {Origin:'http://example.invalid'})).status,403);
  assert.equal((await post('/mirror',{}, {'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await post('/mirror',{client:auto,ack:99})).status,400);
  assert.equal((await post('/attach',{client:auto,revision:1})).status,204);
  const scope=async client=>(await (await post('/poll',{client,ready:true,ack:0})).json()).presentationKey;
  const stream=await scope(auto);
  const publish=(f,client=auto,key=stream)=>post('/presentation',{client,stream:key,frame:f});
  assert.equal((await publish(frame(),other)).status,409);
  assert.equal((await publish({...frame(),extra:'x'.repeat(9000)})).status,413);
  assert.equal((await publish({...frame(),eye:[1,2]})).status,400);
  assert.equal((await publish({...frame(),revision:2})).status,409);
  assert.equal((await publish(frame())).status,204);
  assert.equal((await mirror()).frame.seq,1);
  assert.equal(gateway.acknowledged,0);
  now+=100;
  assert.equal((await publish(frame())).status,409);
  assert.equal((await publish(frame(2))).status,204);
  now+=2600;
  assert.equal((await mirror()).frame,null);
  assert.equal((await post('/attach',{client:capture,revision:1,role:'capture'})).status,204);
  const next=await scope(capture);
  assert.notEqual(next,stream);
  assert.equal((await publish(frame(3),capture)).status,409);
  assert.equal((await publish(frame(),capture,next)).status,204);
  gateway.release();
  assert.equal((await mirror()).frame,null);
});
test('room identity and frame schema exclude avatar photos and active gifts without the matching donor',()=>{
  const valid=frame();
  assert(validOverlayFrame(valid));
  valid.state={...valid.state,connected:true,roomSessionId:'demo-122',
    avatars:[{actorId:'demo-122-actor-1',seatId:'seat-1',appearanceVariant:'default',displayName:'A',revision:1,visible:true}]};
  assert(validOverlayFrame(valid));
  assert(!validOverlayFrame({...valid,state:{...valid.state,focus:null}}));
  assert(!validOverlayFrame({...valid,active:{atMs:0}}));
  valid.state.avatars[0].avatarUrl='https://example.invalid';
  assert(!validOverlayFrame(valid));
});
test('an expired primary abandons unconfirmed delivery and a new capture starts with ACK zero',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let stops=0;
  const g=new Gateway(()=>()=>{stops++;});
  try {
    assert(g.attach(capture,1,'capture'));
    g.poll(capture,0,true);
    assert(g.connect(capture,'fixture','overlay'));
    g.connected('100','fixture');
    g.push({type:'gift',phase:'final'});
    g.poll(capture,0,true);
    assert(!g.attach(auto,1));
    t.mock.timers.tick(15_001);
    assert.equal(stops,1);
    assert.equal(g.deliveryUncertain,true);
    assert(g.attach(auto,1));
    assert.deepEqual(g.poll(auto,0,true).entries,[]);
    assert.equal(g.acknowledged,0);
  } finally { g.release(); }
});
