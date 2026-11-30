import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const perf = JSON.parse(read('./perf.json'));
const compare = JSON.parse(read('./compare.json'));
const motion = JSON.parse(read('./video.json'));
const live = read('./quick-cinematic.jsonl').trim().split('\n').map(line=>JSON.parse(line));
const gift = live.find(item=>item.event==='root-mist-gift');
for (const receipt of [motion,compare,perf]) {
  assert.deepEqual(receipt.errors,[]);
  assert.equal(receipt.execution,compare.execution);
}
assert.equal(live.at(-1).event,'complete');
assert.equal(live.at(-1).revision,compare.execution);
assert.equal(gift.shown.actorId,gift.focus.actorId);
assert.equal(gift.shown.seatId,gift.focus.seatId);
assert.equal(gift.shown.request,gift.focus.requestId);
assert(gift.names.some(name=>name.name==='A' && name.actorId===gift.shown.actorId && name.seatId===gift.shown.seatId));
assert.equal(gift.ack,gift.sequence);
assert.equal(gift.atmosphere.rootMist.added,12);
assert(Number(motion.results.video.duration)>15);
assert(motion.results.trace.length>100 && motion.results.trace.every((item,i,rows)=>!i || item.phase>=rows[i-1].phase));

const range = values => [Math.min(...values),Math.max(...values)];
function stats(windows) {
  const frames=windows.flatMap(window=>window.samples);
  const time=frames.map(row=>row.ms).sort((a,b)=>a-b);
  assert(time.length>=100 && time.every(ms=>Number.isFinite(ms)&&ms>0));
  const quantile=p=>time[Math.floor((time.length-1)*p)];
  const total=key=>windows.reduce((sum,window)=>sum+window[key],0);
  return {frames:frames.length,p50:quantile(.5),p95:quantile(.95),p99:quantile(.99),
    calls:range(frames.map(row=>row.calls)),triangles:range(frames.map(row=>row.triangles)),
    points:range(frames.map(row=>row.points)),heapBytes:range(windows.map(window=>window.heapBytes)),
    rendererBusyPercent:100*total('threadTaskMs')/total('wallMs')};
}
const before=perf.results.reviewed,after=perf.results.refined;
assert.equal(before.length,4);
assert.equal(after.length,4);
const baseline=stats(before),candidate=stats(after);
const byShot=Object.fromEntries(['HERO_WIDE','UNDER_TREE_GOLD'].map(shot=>[shot,{
  reviewed:stats(before.filter(item=>item.shot===shot)),refined:stats(after.filter(item=>item.shot===shot)),
  comparedDrawCounts:['reviewed','refined'].map(key=>{
    const {calls,triangles,points}=compare.results[key][shot];
    return {calls,triangles,points};
  }),
}]));
console.log(JSON.stringify({execution:compare.execution,graphics:perf.graphics,
  baseline,candidate,p95Delta:candidate.p95-baseline.p95,p95Tolerance:3,
  withinBudget:candidate.p95-baseline.p95<=3,byShot,
  video:motion.results.video,videoSamples:motion.results.trace.length,gift},null,2));
