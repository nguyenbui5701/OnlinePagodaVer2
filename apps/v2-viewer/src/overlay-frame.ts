import type { ChatCue, Effect, Snapshot } from '../../../packages/v2-events/src/protocol.ts';

type Gift = Extract<Effect,{type:'giftFx'}>;
type Vec3 = [number,number,number];
export type OverlayFrame = {
  revision: number; seq: number; seconds: number; phase: number; shot: string;
  eye: Vec3; aim: Vec3; fov: number; state: Snapshot; active?: Gift; overlay?: Gift; chat?: ChatCue;
};
export const frameBytes = 8192;
export const frameInterval = 100;
export const frameExpiry = 2500;
export const emptyPresentation = {
  actor:undefined,active:undefined,overlay:undefined,chat:undefined,
  state: { version:'0.2.0',roomSessionId:'',revision:0,atMs:0,connected:false,viewerCount:0,confirmedGiftCount:0,
    avatars:[],camera:{mode:'CINEMATIC',pendingGivers:0} } satisfies Snapshot,
};

const natural = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const finite = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const text = (value: unknown,max: number) => typeof value === 'string' && value.length <= max && !/[<>\p{Cc}\p{Bidi_Control}]/u.test(value);
const id = (value: unknown) => typeof value === 'string' && /^[\w.:-]{1,128}$/.test(value);
const seat = (value: unknown) => value === 'seat-1' || value === 'seat-2' || value === 'seat-3';
function keys(value: unknown, required: string, optional = '') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const needed = required.split(' '), allowed = needed.concat(optional ? optional.split(' ') : []);
  return needed.every(key=>Object.hasOwn(value,key)) && Object.keys(value).every(key=>allowed.includes(key));
}
const xyz = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(n=>finite(n,-1000,1000));
const confirmation = (x: unknown) => x === 'observed' || x === 'confirmed';

export function validOverlayFrame(value: unknown): value is OverlayFrame {
  const f = value as OverlayFrame;
  if (!keys(f,'revision seq seconds phase shot eye aim fov state','active overlay chat') ||
      !natural(f.revision) || f.revision<1 || !natural(f.seq) || f.seq<1 || !finite(f.seconds,0,1e8) ||
      !finite(f.phase,0,1e8) || !text(f.shot,48) || !xyz(f.eye) || !xyz(f.aim) ||
      !finite(f.fov,8,100)) return false;
  const s=f.state;
  if (!keys(s,'version roomSessionId revision atMs connected viewerCount confirmedGiftCount avatars camera','focus') ||
      s.version!=='0.2.0' || typeof s.roomSessionId!=='string' || !(s.roomSessionId==='' || /^demo-(?:0|[1-9]\d{0,16})$/.test(s.roomSessionId)) ||
      !natural(s.revision) || !natural(s.atMs) || typeof s.connected!=='boolean' ||
      !natural(s.viewerCount) || !natural(s.confirmedGiftCount) || !Array.isArray(s.avatars) || s.avatars.length>3 ||
      !keys(s.camera,'mode pendingGivers','activeRequestId activeActorId cinematicShotId') ||
      !['CINEMATIC','GIFT_TRANSITION','GIFT_FOCUS','CINE_RETURN','MANUAL'].includes(s.camera.mode) ||
      !natural(s.camera.pendingGivers) || s.camera.pendingGivers>256 ||
      (s.camera.cinematicShotId!==undefined && !text(s.camera.cinematicShotId,48))) return false;
  if (!s.avatars.every(a=>keys(a,'actorId seatId displayName appearanceVariant visible revision') &&
      id(a.actorId) && seat(a.seatId) && text(a.displayName,512) && text(a.appearanceVariant,80) &&
      typeof a.visible==='boolean' && natural(a.revision)) ||
      new Set(s.avatars.map(a=>a.seatId)).size!==s.avatars.length ||
      new Set(s.avatars.map(a=>a.actorId)).size!==s.avatars.length) return false;
  if (!s.connected && (s.avatars.length || s.focus || f.active || f.overlay || f.chat)) return false;
  const focus=s.focus;
  if (focus !== undefined && (!keys(focus,'requestId roomSessionId actorId giftId giftCount confirmation firstSeenAtMs expiresAtMs') ||
      !id(focus.requestId) || focus.roomSessionId!==s.roomSessionId || !s.avatars.some(a=>a.visible && a.actorId===focus.actorId) ||
      !text(focus.giftId,100) || !natural(focus.giftCount) || !confirmation(focus.confirmation) ||
      !natural(focus.firstSeenAtMs) || !natural(focus.expiresAtMs))) return false;
  if (s.camera.activeActorId!==focus?.actorId || s.camera.activeRequestId!==focus?.requestId) return false;
  for (const [gift,dedicated] of [[f.active,true],[f.overlay,false]] as const) {
    if (gift!==undefined && (!keys(gift,'type atMs requestId displayName giftId confirmation giftCount anchor dedicatedFocus','actorId') ||
        gift.type!=='giftFx' || !natural(gift.atMs) || gift.atMs>s.atMs || !id(gift.requestId) || !text(gift.displayName,512) ||
        !text(gift.giftId,100) || !confirmation(gift.confirmation) || !natural(gift.giftCount) ||
        gift.dedicatedFocus!==dedicated || gift.anchor!==(dedicated?'giftFx':'overlay') ||
        (gift.actorId!==undefined && !id(gift.actorId)) ||
        (dedicated && (!focus || gift.requestId!==focus.requestId || gift.actorId!==focus.actorId)))) return false;
  }
  const chat=f.chat;
  return chat===undefined || (keys(chat,'type roomSessionId eventId atMs displayName sanitizedText graphemes actorId seatId') &&
    chat.type==='chatCue' && chat.roomSessionId===s.roomSessionId && id(chat.eventId) &&
    natural(chat.atMs) && chat.atMs<=s.atMs && text(chat.displayName,512) && text(chat.sanitizedText,1024) &&
    natural(chat.graphemes) && chat.graphemes<=120 && s.avatars.some(a=>a.visible && a.actorId===chat.actorId && a.seatId===chat.seatId));
}

export function framePresentation(frame: OverlayFrame) {
  const {state,active,overlay,chat}=frame;
  return {state,active,overlay,chat,actor:state.avatars.find(a=>a.visible && a.actorId===state.focus?.actorId)};
}
