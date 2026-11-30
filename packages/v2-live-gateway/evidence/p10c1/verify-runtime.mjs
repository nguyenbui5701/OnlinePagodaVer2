import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const records = name => read(name).trim().split('\n').map(line=>JSON.parse(line));
const native = records('./native-cinematic.jsonl'), live = records('./quick-cinematic.jsonl');
const ready = native.find(row=>row.event==='ready');
const cycles = native.find(row=>row.event==='cycles');
const video = native.find(row=>row.event==='video');
const continuity = records('./native-cinematic-idle-frames.jsonl')
  .filter((row,i,rows)=>i===0 || row.renderMs!==rows[i-1].renderMs);
const gifts = live.find(row=>row.event==='gifts-verified');
const background = live.find(row=>row.event==='background');
const recovery = live.find(row=>row.event==='webgl-recovered');
assert.equal(native.at(-1).event,'complete');
assert.equal(live.at(-1).event,'complete');
assert.equal(native.at(-1).revision,live.at(-1).revision);
assert.equal(cycles.shots.length,6);
assert(cycles.gap>=136 && Number(video.duration)>=136);
assert.deepEqual([video.width,video.height],[720,1280]);
assert(continuity.every((row,i)=>!row.pathBlocked && row.mode==='CINEMATIC' &&
  (!i || row.phase >= continuity[i-1].phase)));
assert(ready.camera.receipts.every(row=>!row.collisions.length && !row.motionFailures.length));
assert.equal(ready.layoutSha256,live.find(row=>row.event==='ready').layoutSha256);
const focus = live.filter(row=>row.event==='focus');
assert.deepEqual(focus.map(row=>row.name),['A','B','C','A']);
assert(focus.every(row=>row.shown.actorId===row.actor && row.shown.seatId===row.seat &&
  row.shown.request===row.request && row.names.some(name=>name.actorId===row.actor && name.seatId===row.seat)));
assert.deepEqual(gifts.voices,focus.map(row=>row.shown.seatId));
assert(gifts.unseated && Math.abs(gifts.resumed-gifts.pausedAt)<1);
assert(live.some(row=>row.event==='return-interrupted'));
assert.equal(background.from,background.hidden);
assert(background.resumed>background.hidden && background.ownerRetained && background.ack===10 &&
  background.launches===1 && background.pcm.rms>0 && background.voices===4);
assert(recovery.restores===1 && recovery.ownerRetained);

console.log(JSON.stringify({execution:ready.revision,quality:ready.effective.settings,layoutSha256:ready.layoutSha256,
  treeSha256:ready.asset.sha256,renderSamples:continuity.length,cycles,video,gifts,background,recovery},null,2));
