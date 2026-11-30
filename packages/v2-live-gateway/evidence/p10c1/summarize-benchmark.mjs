import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync(new URL('./benchmark.json',import.meta.url),'utf8'));
assert.deepEqual(raw.errors,[]);
const quantile = (values,p) => values.sort((a,b)=>a-b)[Math.floor((values.length-1)*p)];
const range = values => [Math.min(...values),Math.max(...values)];
const summarize = windows => {
  const frames=windows.flatMap(window=>window.samples);
  const times=frames.map(frame=>frame.dt);
  assert(frames.length>100 && times.every(t=>Number.isFinite(t)&&t>0));
  return {
    frames:frames.length, p50:quantile(times,.50),p95:quantile(times,.95),p99:quantile(times,.99),
    drawCalls:range(frames.map(frame=>frame.calls)), triangles:range(frames.map(frame=>frame.triangles)),
    points:range(frames.map(frame=>frame.points)), textures:range(frames.map(frame=>frame.textures)),
    geometries:range(frames.map(frame=>frame.geometries)), programs:range(frames.map(frame=>frame.shaders)),
    rendererThreadBusyPercent:100*windows.reduce((t,window)=>t+window.rendererTaskMs,0) /
      windows.reduce((t,window)=>t+window.rendererTimeMs,0),
    jsHeapBytes:range(windows.map(window=>window.heapBytes)),
  };
};
const a=raw.runs.baseline.bench.flat(), b=raw.runs['all-on'].bench.flat();
assert.equal(a.length,b.length);
const baseline=summarize(a), candidate=summarize(b);
const p95Delta=candidate.p95-baseline.p95;
const tolerance=Math.max(3,baseline.p95*.10);
const perPose=a.slice(0,a.length/2).map(({phase}) => {
  const before=summarize(a.filter(sample=>sample.phase===phase));
  const after=summarize(b.filter(sample=>sample.phase===phase));
  const baselinePose=raw.runs.baseline.series.find(shot=>shot.time===phase).report;
  const candidatePose=raw.runs['all-on'].series.find(shot=>shot.time===phase).report;
  const fixedDelta={calls:candidatePose.draw-baselinePose.draw,tris:candidatePose.tris-baselinePose.tris,
    points:candidatePose.points-baselinePose.points};
  assert.deepEqual(fixedDelta,{calls:1,tris:8,points:12});
  return {phase,before,after,fixedDelta};
});
console.log(JSON.stringify({base:raw.baseline,execution:raw.execution,browser:raw.browser,gpu:raw.base.graphics,
  baseline,candidate,p95Delta,p95Tolerance:tolerance,p95WithinBudget:p95Delta<=tolerance,perPose},null,2));
