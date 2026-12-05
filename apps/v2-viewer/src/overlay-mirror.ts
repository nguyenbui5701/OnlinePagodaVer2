import { frameExpiry, frameInterval, validOverlayFrame, type OverlayFrame } from './overlay-frame.ts';
import { postGateway } from './live-api.ts';

export function createOverlayMirror(revision: number, ready: () => boolean, report: Record<string, unknown>) {
  const abort = new AbortController();
  let active = false, generation = 0;
  let timer: ReturnType<typeof setTimeout>;
  let stream = '', received = -Infinity;
  let latest: OverlayFrame | undefined, previous: OverlayFrame | undefined;
  const clear = () => { latest = previous = undefined; received = -Infinity; };
  async function poll(ticket: number) {
    let delay = 500;
    try {
      const result = await (await postGateway('/mirror',{},abort.signal)).json();
      if (!active || generation !== ticket) return;
      if (typeof result.stream !== 'string' || typeof result.online !== 'boolean' ||
          !Number.isSafeInteger(result.revision) || result.revision < 1 ||
          (result.frame !== null && (!validOverlayFrame(result.frame) || result.frame.revision !== result.revision))) {
        throw new Error('Invalid mirror presentation');
      }
      if (result.revision !== revision) {
        if (ready()) location.reload();
        return;
      }
      if (stream !== result.stream) { stream = result.stream; clear(); }
      const frame = result.frame as OverlayFrame | null;
      if (!frame) { clear(); report.mirrorStatus = result.online ? 'WAITING_FRAME' : 'WAITING_PRIMARY'; }
      else if (!latest || frame.seq > latest.seq) {
        previous = latest;
        latest = frame;
        received = performance.now();
        report.mirrorStatus = 'FOLLOWING';
        report.mirrorSequence = frame.seq;
      }
      if (frame || result.online) delay = document.hidden ? 500 : frameInterval;
    } catch {
      if (active && generation===ticket) report.mirrorStatus = 'LOCAL_LINK_LOST';
    } finally {
      if (active && generation===ticket) timer=setTimeout(()=>void poll(ticket),delay);
    }
  }

  return {
    follow(value: boolean) {
      if (active===value || abort.signal.aborted) return;
      active=value;
      generation++;
      clearTimeout(timer);
      clear();
      if (value) {
        report.mirrorStatus = 'WAITING_PRIMARY';
        void poll(generation);
      } else delete report.mirrorStatus;
    },
    sample(now: number): OverlayFrame | undefined {
      if (!latest || !active) return;
      if (now-received>frameExpiry) {
        report.mirrorStatus = 'STALE';
        return;
      }
      const blend = previous && previous.state.roomSessionId===latest.state.roomSessionId &&
        previous.state.camera.mode===latest.state.camera.mode ? Math.min(1, Math.max(0,(now-received)/frameInterval)) : 1;
      const lerp = (a: number,b: number) => a+(b-a)*blend;
      const vec = (from: OverlayFrame['eye'],to: OverlayFrame['eye']): OverlayFrame['eye'] =>
        [lerp(from[0],to[0]),lerp(from[1],to[1]),lerp(from[2],to[2])];
      return blend<1 && previous ? { ...latest,
        eye:vec(previous.eye,latest.eye),aim:vec(previous.aim,latest.aim),fov:lerp(previous.fov,latest.fov) } : latest;
    },
    dispose() { active=false; generation++; clearTimeout(timer); abort.abort(); clear(); },
  };
}
