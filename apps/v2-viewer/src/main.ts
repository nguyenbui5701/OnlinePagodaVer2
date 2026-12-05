import './style.css';
import {
  AgXToneMapping, Color, DirectionalLight, Group, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace,
  Box3, Mesh, Raycaster, Vector3, WebGLRenderer,
} from 'three';
import { loadSakura, parseTreeRevision, type Profile } from './asset.ts';
import { capture, createCinematicRoutes, parseCinematicSeed, type CameraPose } from './camera.ts';
import { addR18WarmFill, bindGoldEmphasis, createTwilight, liftR18Canopy, referenceViews, setupLighting } from './lighting.ts';
import { LookTimeline, lookOrder, parseLook } from './twilight.ts';
import { createSeatScene, seatPose, type ActorTarget } from './seat-scene.ts';
import { diversityEnabled } from './avatar-look.ts';
import { measureSeatContact } from './seat-contact.ts';
import { SliceCamera } from './slice-camera.ts';
import { parseScenario, SliceDriver, timing } from './slice-driver.ts';
import { AudioManager } from './audio/manager.ts';
import { readPresenceSnapshot } from '../../../packages/v2-events/src/presence.ts';
import { readAudioSnapshot } from './live-audio-settings.ts';
import { createLiveControls, updateLiveReport } from './live-controls.ts';
import { createLiveReceiver } from './live-receiver.ts';
import { createOverlayMirror } from './overlay-mirror.ts';
import { emptyPresentation, framePresentation, type OverlayFrame } from './overlay-frame.ts';
import { overlayContext } from './overlay-context.ts';
import { idleGap } from './audio/idle-blessing.ts';
import { loadIdleCorpus } from './audio/idle-corpus.ts';
import { createCommunityNames, occupancy } from './community-presentation.ts';
import { showGift, usePersistentNameplates } from './slice-overlay.ts';
import { createNameplates } from './nameplates.ts';
import { createWater } from './water.ts';
import { createAmbientFx } from './ambient-fx.ts';
import { createTrunkMist } from './trunk-mist.ts';
import { createMountainMist, mountainPockets } from './mountain-mist.ts';
import { moonAngularRadius, moonDirection, type CelestialPhase } from './celestial.ts';
import { createHeroRoutes } from './hero-camera.ts';
import { createRotationRoute, validateRotation } from './cinematic-rotation.ts';
import { createCameraClearance, meshCameraBounds } from './camera-clearance.ts';
import { planCameraBridge, RotationDirector } from './rotation-director.ts';
import { createGiftFx } from './gift-fx.ts';
import { environmentFx, fxProfiles, richAmbientProfiles } from './fx-profiles.ts';
import { blessingEnabled } from './gift-blessing.ts';
import { createBlessingCloud } from './blessing-cloud.ts';
import { createLotusBatches } from './lotus-batches.ts';
import { lushLotus, parseDensity } from './lotus-density.ts';
import { botanicalLayout, botanicalsEnabled } from './botanical-layout.ts';
import { createBotanicalScene } from './botanical-scene.ts';
import { createPresenceBubbles } from './presence-bubbles.ts';
import { loadEnvironment } from './pond-environment.ts';
import { presenceDemo } from './presence-demo.ts';

declare const __REPO_REVISION__: string;
const canvas = document.querySelector<HTMLCanvasElement>('#capture')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const diagnostics = document.querySelector<HTMLPreElement>('#diagnostics');
const overlayMode = document.body.hasAttribute('data-overlay');
const overlaySettings = overlayMode ? overlayContext.settings : undefined;
const query = overlaySettings?.query ?? new URLSearchParams(location.search);
const requestedTree = parseTreeRevision(query.get('tree'));
const requestedDensity = parseDensity(query.get('density'));
const treeLoading = `Đang tải Sakura ${requestedTree}…`;
const liveRequested = query.get('source') === 'live';
const profile: Profile = query.get('profile') === 'quality' ? 'quality' : 'eco';
const requestedView = liveRequested ? '' : query.get('view') ?? '';
const view = Object.hasOwn(referenceViews, requestedView) ? requestedView as keyof typeof referenceViews : undefined;
const comparison = view ? referenceViews[view] : undefined;
const look = parseLook(query.get('look'), !!comparison);
const timeline = new LookTimeline();
const requestedEnvironment = !comparison && query.get('environment') === 'on';
const fxEnabled = !comparison && query.get('fx') !== 'off';
const c1 = profile === 'quality' && !comparison;
const requestedMoon = query.get('celestial');
const moon: CelestialPhase | undefined = c1 && look !== 'legacy' &&
  (requestedMoon === 'crescent' || requestedMoon === 'gibbous' || requestedMoon === 'full') ? requestedMoon : undefined;
const enhancedRoots = c1 && fxEnabled && query.get('rootMist') === 'enhanced';
const requestedMountainMist = c1 && query.get('mountainMist') === 'subtle';
const fxProfile = fxProfiles[profile];
const captureWidth = view && view !== 'hero_full_9x16' ? 720 : capture.width;
const captureHeight = view && view !== 'hero_full_9x16' ? 835 : capture.height;
const requestedTime = query.has('time') ? Number(query.get('time')) : NaN;
const frozenAt = Number.isFinite(requestedTime) ? requestedTime : undefined;
const manual = query.get('inspect') === '1' && !comparison;
const scenario = liveRequested ? 'idle' : parseScenario(query.get('demo'));
const presence = !comparison && query.get('presence') === 'on';
if (presence) usePersistentNameplates();
const chatBubbles = !comparison && query.get('chatbubbles') === 'on';
const giftIcons = !comparison && query.get('gifticons') === 'on';
const enableBlessing = blessingEnabled(query.get('blessing'), liveRequested ? 'gifts' : scenario, fxEnabled);
const rings = !comparison && query.get('seats') === 'rings';
const rich = !comparison && query.get('ambience') === 'rich';
const rotationRequested = !comparison && profile === 'quality' && query.get('shots') === 'cinematic';
const hero = !comparison && (query.get('shots') === 'hero' || query.get('shots') === 'cinematic');
const crowd = rings || liveRequested || (scenario === 'community' && query.get('crowd') !== 'off');
const diversity = !comparison && diversityEnabled(crowd, query.get('diversity'));
const enableBotanicals = !comparison && botanicalsEnabled(crowd, query.get('botanicals'));
const liveOperator = liveRequested && !manual && frozenAt === undefined;
const liveAudio = !!overlaySettings && liveOperator;
const audioRequested = liveAudio || (query.get('audio') === 'on' && !manual && !comparison && !liveRequested && frozenAt === undefined);
let driver = overlaySettings ? undefined : new SliceDriver(liveOperator ? 'live' : liveRequested ? 'offline' : scenario,
  scenario === 'community' ? presenceDemo(chatBubbles, giftIcons) : [], audioRequested);
const director = new SliceCamera();
const seed = parseCinematicSeed(query.get('seed'));
if (query.get('clean') === '1') document.body.classList.add('clean');
if (liveRequested && !overlayMode) {
  document.title = 'OnlinePagoda V2 · Portrait source';
  const operatorStatus = document.querySelector<HTMLParagraphElement>('#live-status')!;
  operatorStatus.hidden = liveOperator;
  operatorStatus.textContent = 'OFFLINE · Chưa có nguồn sự kiện TikTok đã xác minh. Chỉ hiển thị cảnh 3D.';
}

const errors: string[] = [];
const report: Record<string, unknown> = {
  repoRevision: __REPO_REVISION__, requestedTreeRevision: requestedTree, profile, viewport: [captureWidth, captureHeight],
  safeMargin: capture.safeMargin, near: capture.near, far: capture.far, scenario, seed, errors, contextRestores: 0,
  ...(liveRequested && { liveStatus: 'OFFLINE', liveReason: '' }),
  ...(overlayMode && { overlayRendererReady: false }),
};
Object.assign(window, { viewerReport: report });

function show(message: string) {
  status.hidden = !message;
  status.textContent = message;
}

async function boot() {
  show(treeLoading);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: profile === 'quality' });
  } catch {
    throw new Error('WebGL 2 không khả dụng. Mở preview trên trình duyệt hỗ trợ tăng tốc đồ họa.');
  }
  const abort = new AbortController();
  const scene = new Scene();
  const camera = new PerspectiveCamera(capture.fov, captureWidth / captureHeight, capture.near, capture.far);
  let lightweightPreview = overlaySettings?.role === 'mirror';
  renderer.setPixelRatio(lightweightPreview ? .5 : 1);
  renderer.setSize(captureWidth, captureHeight, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.enabled = profile === 'quality';

  const gl = renderer.getContext();
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  report.graphics = gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  report.browser = navigator.userAgent;
  let shaderFailed = false;
  renderer.debug.onShaderError = (context, program, vertex, fragment) => {
    shaderFailed = true;
    const message = [context.getProgramInfoLog(program), context.getShaderInfoLog(vertex),
      context.getShaderInfoLog(fragment)].filter(Boolean).join('\n');
    errors.push(message || 'Shader compilation failed');
    show('Lỗi shader WebGL. Xem diagnostics.');
  };

  const environment = new Group();
  const bubbles = chatBubbles || giftIcons
    ? createPresenceBubbles(canvas.parentElement!, profile, chatBubbles, giftIcons) : undefined;
  environment.name = 'Environment';
  scene.add(environment);
  const water = comparison ? undefined : createWater(fxProfile.water, look !== 'legacy');
  let ambient: ReturnType<typeof createAmbientFx> | undefined;
  let mist: ReturnType<typeof createTrunkMist> | undefined;
  let mountainMist: ReturnType<typeof createMountainMist>;
  let pond: Awaited<ReturnType<typeof loadEnvironment>> | undefined;
  let giftFx: ReturnType<typeof createGiftFx> | undefined;
  let blessing: ReturnType<typeof createBlessingCloud> | undefined;
  if (water) environment.add(water.mesh);
  const rig = setupLighting(scene, profile, !!comparison);
  const twilight = look === 'legacy' ? undefined : createTwilight(scene, rig, moon);
  let gold: ReturnType<typeof bindGoldEmphasis> | undefined;
  let canopy: ReturnType<typeof liftR18Canopy> | undefined;
  let lotus: ReturnType<typeof createLotusBatches> | undefined;
  const warmRim = new Color('#ffd297');
  let r18Fill: ReturnType<typeof addR18WarmFill> | undefined;
  let world: import('./live-settings.ts').WorldApplied | undefined;

  let req: number | undefined;
  let lost = false;
  let disposed = false;
  let sakura: Awaited<ReturnType<typeof loadSakura>> | undefined;
  let seats: Awaited<ReturnType<typeof createSeatScene>> | undefined;
  let botanicals: Awaited<ReturnType<typeof createBotanicalScene>> | undefined;
  let communityNames: ReturnType<typeof createCommunityNames> | undefined;
  let nameplates: ReturnType<typeof createNameplates> | undefined;
  let routes: ReturnType<typeof createCinematicRoutes> | ReturnType<typeof createHeroRoutes> | ReturnType<typeof createRotationRoute> | undefined;
  let rotation: RotationDirector | undefined;
  let rotationGiftPoses: Map<string, CameraPose> | undefined;
  let start: number | undefined;
  let livePresentation: ReturnType<SliceDriver['update']> | undefined;
  let liveClock: Worker | undefined;
  let clockFallback: ReturnType<typeof setInterval> | undefined;
  let lastTick = -Infinity;
  let lastDraw = -Infinity;
  let visibleNames = 0;
  let shownFocus: { request: string; actorId: string; seatId: string } | undefined;
  let disposeLive: (() => void) | undefined;
  let overlayReceiver: ReturnType<typeof createLiveReceiver> | undefined;
  const mirror = overlaySettings && createOverlayMirror(overlaySettings.revision, () => !driver, report);
  let overlayAttached = false;
  let frameSequence = 0, viewRevision = 0;
  let cameraFrame: Pick<OverlayFrame,'eye'|'aim'|'fov'|'phase'|'shot'> | undefined;
  function reportRendererReady(ready: boolean) {
    if (!overlaySettings) return;
    report.overlayRendererReady = ready;
    if (!overlayReceiver) return;
    overlayReceiver.setRendererReady(ready);
    if (ready && !overlayAttached) {
      overlayAttached = true;
      report.appliedSettingsRevision = overlaySettings.revision;
      void overlayReceiver.attach(overlaySettings.revision);
    }
  }
  const makeAudio = () => new AudioManager(timing.focusHoldMs, () => start === undefined ? -1 : Math.floor(performance.now() - start), {
      live: liveAudio,
      prepareLive: liveAudio ? (identity, signal) => {
        if (!overlayReceiver) throw new Error('voice-session');
        return overlayReceiver.voice(identity, signal);
      } : undefined,
      idle: liveAudio ? { seed } : query.get('idlevoice') === 'on' ? { seed, gap: idleGap(query.get('idlegap')) } : undefined,
      dynamic: !liveAudio && query.get('dynamicvoice') === 'on',
      loadIdleSpeech: liveAudio || query.get('idlevoice') === 'on' ? loadIdleCorpus : undefined,
    });
  let audio = audioRequested && !overlaySettings ? makeAudio() : undefined;
  const audioAction = (action: (manager: AudioManager) => void) => {
    if (!audio) return;
    try { action(audio); }
    catch (error) {
      if (!liveAudio) throw error;
      audio.fail();
    }
  };
  // Only this callback consumes LIVE entries and audio cues. Drawing reads its latest snapshot.
  const advanceLive = (now: number) => {
    if (disposed) return;
    if (!driver) return;
    start ??= now;
    if (now - lastTick > 5000) shownFocus = undefined;
    lastTick = now;
    const next = driver.update(Math.floor(Math.max(0, now - start)), Date.now());
    livePresentation = next;
    if (next.audio) {
      const binding = shownFocus?.request === next.state.focus?.requestId ? shownFocus : undefined;
      audioAction(manager => manager.frame(next.state, next.audio!, binding,
        document.hidden || lost || now - lastDraw > 1000));
    }
    if (audio) report.audio = audio.report;
    report.liveReceipt = driver.liveReceipt;
    report.liveTickMs = next.state.atMs;
    overlayReceiver?.tick(now);
    if (overlaySettings && cameraFrame && report.overlayRendererReady) {
      const {state,active,overlay,chat} = next;
      const cleanState = state.connected ? {...state,avatars:state.avatars.map(({avatarUrl:_photo,...avatar})=>avatar)}
        : {...emptyPresentation.state, atMs:state.atMs,revision:state.revision};
      overlayReceiver?.publish({ ...cameraFrame,revision:overlaySettings.revision,seq:++frameSequence,
        seconds:(now-start)/1000,state:cleanState,
        ...(state.connected && { active,overlay,chat:chat?.seatId ? {...chat,eventId:'chat-'+chat.atMs} : undefined }) },now);
    }
  };
  const unlockAudio = (event: MouseEvent) => {
    if (!event.isTrusted || !navigator.userActivation?.isActive) return;
    if (!lost && !disposed && !shaderFailed && !gl.isContextLost()) audioAction(manager => manager.unlock());
  };
  const emergencyMute = (event: KeyboardEvent) => {
    if (event.isTrusted && event.key.toLowerCase() === 'm' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      audioAction(manager => manager.suspend('operator-key'));
    }
  };
  if (liveAudio) {
    canvas.addEventListener('click', unlockAudio);
    window.addEventListener('keydown', emergencyMute);
  }
  let last: number | undefined;
  const frameTimes: number[] = [];
  const visited = new Set<string>();
  let lastReport = -Infinity;
  const render = (now: number, review?: {
    seconds: number; draw: boolean; angle?: number; idle?: number; seatId?: string; fixed?: CameraPose;
  }) => {
    if (lost || disposed || !sakura) return;
    if (lightweightPreview && last !== undefined && now-last < 124) {
      scheduleDraw();
      return;
    }
    start ??= now;
    const mirrored = !driver ? mirror?.sample(now) : undefined;
    const seconds = mirrored?.seconds ?? review?.seconds ?? frozenAt ?? (now - start) / 1000;
    let pose: CameraPose | undefined;
    let cinematic: ReturnType<NonNullable<typeof routes>['sample']> | undefined;
    let presentation: ReturnType<SliceDriver['update']> | undefined;
    let selected: ActorTarget | undefined;
    let visibleDonorName = false;
    if (comparison) {
      camera.position.fromArray(comparison.position);
      camera.up.fromArray(comparison.up);
      camera.lookAt(...comparison.target as [number, number, number]);
      camera.fov = comparison.fov;
    } else {
      if (!seats || !routes) return;
      const atMs = Math.round(seconds * 1000);
      presentation = mirrored ? {...framePresentation(mirrored),audio:undefined} :
        livePresentation ?? (overlaySettings ? {...emptyPresentation,audio:undefined} : driver!.update(atMs));
      seats.present(presentation.state.avatars, seconds, review?.idle);
      const reviewSeat = review?.seatId ? seats.seats.get(review.seatId) : seats.preview;
      if (review?.seatId && reviewSeat) {
        for (const seat of seats.seats.values()) seat.root.visible = seat === reviewSeat;
        reviewSeat.sample(review.idle ?? seconds % 2);
      }
      if (seats.batches) {
        seats.batches.group.visible = !review?.seatId;
      }
      const actor = presentation.actor;
      const seat = actor && seats.seats.get(actor.seatId);
      selected = seat && seat.root.visible && actor ? { seat, presentation: actor } : undefined;
      const focus = selected && presentation.state.focus && {
        requestId: presentation.state.focus.requestId,
        pose: rotationGiftPoses?.get(selected.presentation.seatId) ?? seatPose(selected.seat, 0.30),
        canSee: (eye: Vector3) => {
          const head = seat!.head.getWorldPosition(new Vector3());
          return !hitsTree(eye.toArray(), head.toArray());
        },
      };
      const routeTime = mirrored?.phase ?? (rotation ? rotation.phase : director.routeSeconds(atMs, focus?.requestId));
      const controlled = !mirrored && rotation?.step(now, !document.hidden, focus);
      cinematic = routes.sample(mirrored?.phase ?? rotation?.phase ?? routeTime);
      if (twilight && look !== 'legacy') {
        const mode = presentation.state.camera.mode;
        const weights = timeline.update(atMs, rotation ? seconds : routeTime, mode === 'GIFT_TRANSITION' || mode === 'GIFT_FOCUS', look);
        const appearance = twilight.update(weights);
        renderer.toneMappingExposure = appearance.exposure;
        gold?.update(appearance.veinEmissive * (r18Fill ? 1.32 : 1));
        if (r18Fill) {
          rig.directionals[1].color.lerp(warmRim, .24);
          rig.directionals[1].intensity *= 1.12;
        }
        const baseReflection = twilight.reflection;
        const reflection = r18Fill ? {
          rose: baseReflection.rose, gold: baseReflection.gold * 1.58, streaks: baseReflection.streaks * 1.12,
        } : baseReflection;
        water?.setAppearance(twilight.deepWater, twilight.horizon, reflection);
        report.appearance = { look, weights: [...weights], order: lookOrder,
          exposure: renderer.toneMappingExposure, fog: rig.fog?.color.toArray(), fogDensity: rig.fog?.density,
          reflection: { ...reflection }, veinEmissive: appearance.veinEmissive * (r18Fill ? 1.32 : 1) };
      }
      const live = mirrored ? {position:new Vector3().fromArray(mirrored.eye),target:new Vector3().fromArray(mirrored.aim),fov:mirrored.fov}
        : controlled || director.move(atMs, cinematic, focus);
      pose = review?.fixed ?? (review?.angle !== undefined && reviewSeat ? seatPose(reviewSeat, review.angle, 5.35) : live);
      report.routeSeconds = mirrored?.phase ?? rotation?.phase ?? routeTime;
      if (rotation) {
        report.cameraPathBlocked = rotation.blocked;
        report.cameraMotion = { status: rotation.status, bridge: rotation.receipt };
      }
      camera.position.copy(pose.position);
      camera.lookAt(pose.target);
      camera.fov = pose.fov;
      water?.setTime(seconds);
      if (manual && canopy && water) {
        const lobes = water.mesh.material.uniforms.goldLobes.value as Vector3[];
        report.driftingGold = lobes.map(lobe => lobe.toArray());
      }
      visited.add(cinematic.shot);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (seats?.batches?.group.visible && (!review || review.draw)) {
      report.visibleDecorativeInstances = seats.batches.update(seats.preview.breath.scale, camera,
        diversity ? seats.preview.breath.position : undefined);
    }
    const labels = presentation ? showGift(camera, presentation, selected, presence) : undefined;
    if (overlaySettings) report.seating = driver?.presenceApplied;
    if (presentation && (communityNames || nameplates || rings)) {
      const { avatars, viewerCount } = presentation.state;
      const plates = nameplates?.update(presentation.state, camera, manual);
      visibleDonorName = plates?.names.some(name => name.actorId === selected?.presentation.actorId &&
        name.seatId === selected?.presentation.seatId) ?? false;
      const names = plates?.names ?? communityNames?.update(avatars, camera, Math.round(seconds * 1000),
        labels?.name ? selected?.presentation.actorId : undefined) ?? [];
      if (plates && manual) report.nameplates = plates.projections;
      visibleNames = names.length;
      const slots = seats?.slots && occupancy(seats.slots, avatars);
      report.community = { slots, names, viewerCount, realActors: avatars.length,
        decorativeActors: slots?.filter(slot => slot.kind === 'DECORATIVE_ANONYMOUS').length ?? 0,
        batches: seats?.batches?.count ?? 0 };
    }
    const celebration = presentation && giftFx?.update(overlaySettings ? {...presentation.state,revision:++viewRevision} : presentation.state,
      presentation.active, selected);
    if (audio && presentation?.audio && !overlaySettings) {
      const { state, audio: cues } = presentation;
      const binding = selected?.presentation;
      audioAction(manager => manager.frame(state, cues, binding));
      report.audio = audio.report;
    }
    const bubbleState = bubbles && presentation && seats && bubbles.update(presentation.state, presentation.chat,
      celebration?.gift, selected, seats.seats, camera, presentation.state.camera.mode !== 'CINEMATIC' || !!labels?.fallback);
    if (bubbleState) report.bubbles = bubbleState;
    if (blessing && presentation) report.blessing = blessing.update(presentation.state, celebration?.gift, selected);
    ambient?.update(seconds, celebration?.gift?.opacity ?? 0, !!bubbleState?.chat || !!presentation?.state.focus);
    mist?.update(seconds, !!presentation?.state.focus);
    mountainMist?.update(seconds);
    if (rich && ambient && mist) report.richAmbience = {
      localPoints: ambient.localCount, totalPoints: ambient.points.geometry.getAttribute('position').count,
      mistPoints: mist.count, mistPixelCap: mist.pixelCap, mistCenterY: [mist.minCenterY, mist.maxCenterY],
    };
    water?.setRipple(celebration?.ripple);
    if (!comparison) report.fx = { enabled: fxEnabled, ambient: ambient?.counts, ...celebration };
    let focus;
    if (selected) {
      focus = {
        actorId: selected.presentation.actorId, seatId: selected.presentation.seatId,
        requestId: presentation?.state.focus?.requestId, name: selected.presentation.displayName,
        headWorld: selected.seat.head.getWorldPosition(new Vector3()).toArray(),
        nameWorld: selected.seat.name.getWorldPosition(new Vector3()).toArray(),
        fxWorld: selected.seat.fx.getWorldPosition(new Vector3()).toArray(),
      };
    }
    Object.assign(report, {
      elapsedSeconds: seconds, shot: view ?? mirrored?.shot ?? cinematic?.shot, visited: [...visited], mode: presentation?.state.camera.mode,
      revision: presentation?.state.revision, roomSessionId: presentation?.state.roomSessionId, labels, focus,
      confirmedGiftCount: presentation?.state.confirmedGiftCount, pendingGivers: presentation?.state.camera.pendingGivers,
      position: camera.position.toArray(), target: comparison?.target ?? pose?.target.toArray(), fov: camera.fov,
      routeId: cinematic?.routeId, direction: cinematic?.direction, cycle: cinematic?.cycle, routeFallback: cinematic?.fallback,
    });
    if (review && !review.draw) return;
    if (pond?.scene) {
      report.koiVisible = pond.scene.update(seconds, camera);
      if (manual) report.pondInspection = { ...pond.scene.inspect(camera),
        ambience: ambient?.spatialCounts(camera), mist: mist?.spatialCount(camera) };
    }
    if (lotus) {
      lotus.group.visible = !review?.seatId;
      report.lotusVisible = lotus.group.visible ? lotus.update(camera) : { pad: 0, leaf: 0, bloom: 0, bud: 0 };
      if (manual) report.lotusVisibleTones = lotus.group.visible ? lotus.visiblePetalTones() : undefined;
    }
    if (botanicals) {
      botanicals.group.visible = !review?.seatId;
      if (manual || now - lastReport >= 500) {
        report.botanicalFrustum = botanicals.group.visible ? botanicals.inFrustum(camera) : [];
      }
    }
    try {
      renderer.render(scene, camera);
    } catch (error) {
      reportRendererReady(false);
      throw error;
    }
    if (driver && overlayReceiver && pose && !shaderFailed) cameraFrame = {
      eye:pose.position.toArray(),aim:pose.target.toArray(),fov:pose.fov,phase:Number(report.routeSeconds ?? 0),shot:cinematic?.shot ?? '' };
    if (driver && overlayReceiver && !document.hidden && !shaderFailed) {
      lastDraw = now;
      const intent = presentation?.state.focus;
      const head = rotation && rotation.reachedFocus && selected?.seat.head.getWorldPosition(new Vector3());
      const points = head && head.clone().project(camera);
      const donorVisible = points && presentation?.actor?.actorId === selected?.presentation.actorId &&
        Math.abs(points.x) < .92 && Math.abs(points.y) < .92 && Math.abs(points.z) < 1 &&
        (nameplates ? visibleDonorName : !hitsTree(camera.position.toArray(), head.toArray()));
      shownFocus = selected && intent && presentation?.state.camera.mode === 'GIFT_FOCUS' &&
        (!rotation || donorVisible)
        ? { actorId: selected.presentation.actorId, seatId: selected.presentation.seatId, request: intent.requestId } : undefined;
      if (rotation) report.renderedGiftFocus = shownFocus;
    }
    if (overlaySettings) reportRendererReady(!lost && !shaderFailed && !gl.isContextLost() && renderer.info.render.calls > 0);
    if (last !== undefined && now > last) {
      frameTimes.push(now - last);
      if (frameTimes.length > 120) frameTimes.shift();
    }
    last = now;
    const info = renderer.info;
    Object.assign(report, {
      renderMs: now,
      drawCalls: info.render.calls, trianglesDrawn: info.render.triangles,
      textures: info.memory.textures, geometries: info.memory.geometries, pointsDrawn: info.render.points,
      shaderPrograms: info.programs?.length,
      lights: 1 + rig.directionals.length + Number(!!r18Fill), shadowMaps: rig.directionals.filter(light => light.shadow.map).length,
    });
    if (now - lastReport >= 500) {
      lastReport = now;
      if (frameTimes.length) {
        const times = [...frameTimes].sort((a, b) => a - b);
        report.frameTiming = {
          samples: times.length, fps: 1000 * times.length / times.reduce((a, b) => a + b, 0),
          p50ms: times[Math.floor((times.length - 1) * 0.50)],
          p95ms: times[Math.floor((times.length - 1) * 0.95)],
          p99ms: times[Math.floor((times.length - 1) * 0.99)],
        };
      }
      if (diagnostics) diagnostics.textContent = JSON.stringify(report, null, 2);
    }
    if (!comparison && !manual && frozenAt === undefined) scheduleDraw();
  };
  function cancelDraw() {
    if (req !== undefined) cancelAnimationFrame(req);
    req = undefined;
  }
  function scheduleDraw() {
    if (req !== undefined || lost || disposed || (lightweightPreview && document.hidden)) return;
    req = requestAnimationFrame(now => { req = undefined; render(now); });
  }
  function setPreviewQuality(preview: boolean) {
    if (lightweightPreview === preview) return;
    lightweightPreview = preview;
    renderer.setPixelRatio(preview ? .5 : 1);
    last = undefined;
    frameTimes.length = 0;
    if (preview && document.hidden) cancelDraw();
    else scheduleDraw();
  }
  const clearPresence = (atMs = Math.round(Number(report.elapsedSeconds ?? 0) * 1000)) => {
    bubbles?.clear(atMs);
    nameplates?.clear();
    if (bubbles) report.bubbles = {};
  };
  const visibility = () => {
    rotation?.pause();
    if (document.hidden && (bubbles || presence)) clearPresence();
    if (lightweightPreview) {
      if (document.hidden) cancelDraw();
      else { last = undefined; scheduleDraw(); }
    }
  };
  if (overlaySettings || rotationRequested || bubbles || presence) document.addEventListener('visibilitychange', visibility);
  const contextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    rotation?.pause();
    reportRendererReady(false);
    if (!overlaySettings) audioAction(manager => manager.suspend('webgl-context'));
    shownFocus = undefined;
    clearPresence();
    errors.push('webglcontextlost');
    cancelDraw();
    show('Mất ngữ cảnh WebGL. Đang chờ khôi phục…');
  };
  const contextRestored = () => {
    lost = false;
    shaderFailed = false;
    report.contextRestores = Number(report.contextRestores) + 1;
    last = undefined;
    frameTimes.length = 0;
    show(sakura ? '' : treeLoading);
    if (!manual) scheduleDraw();
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', contextRestored);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    disposeLive?.();
    mirror?.dispose();
    canvas.removeEventListener('click', unlockAudio);
    window.removeEventListener('keydown', emergencyMute);
    liveClock?.terminate();
    clearInterval(clockFallback);
    audio?.dispose();
    cancelDraw();
    canvas.removeEventListener('webglcontextlost', contextLost);
    canvas.removeEventListener('webglcontextrestored', contextRestored);
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', visibility);
    canopy?.dispose();
    gold?.dispose();
    lotus?.dispose();
    r18Fill?.removeFromParent();
    r18Fill?.dispose();
    botanicals?.dispose();
    communityNames?.dispose();
    nameplates?.dispose();
    bubbles?.dispose();
    sakura?.dispose();
    seats?.dispose();
    ambient?.dispose();
    mist?.dispose();
    mountainMist?.dispose();
    pond?.scene?.dispose();
    giftFx?.dispose();
    blessing?.dispose();
    water?.dispose();
    twilight?.dispose();
    for (const light of scene.children) if (light instanceof DirectionalLight) light.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  const onPageHide = (event: PageTransitionEvent) => {
    if (event.persisted) audio?.suspend('pagehide');
    else dispose();
  };
  window.addEventListener('pagehide', onPageHide);
  import.meta.hot?.dispose(dispose);

  try {
    const asset = await loadSakura(profile, abort.signal, requestedTree);
    if (disposed) { asset.dispose(); return; }
    sakura = asset;
    environment.add(sakura.root);
    const qualityR18Lush = profile === 'quality' && asset.report.assetRevision === 'R18A' && requestedDensity === 'lush';
    Object.assign(report, { asset: sakura.report });
    if (twilight) {
      gold = bindGoldEmphasis(asset.root);
      report.goldMaterial = gold.report;
      if (asset.report.assetRevision === 'R18A' && query.get('r18light') !== 'off') {
        r18Fill = addR18WarmFill(asset.root, profile);
        report.r18Accent = { fill: r18Fill.intensity, emissive: 1.32, waterGold: 1.58, postprocess: false };
        if (qualityR18Lush && !comparison) {
          canopy = liftR18Canopy(asset.root);
          water?.enableDriftingGold();
          report.r18Canopy = canopy.report;
        }
      }
    }
    console.info(`Verified Sakura ${sakura.report.assetRevision}`, sakura.report.sha256, __REPO_REVISION__);
    if (requestedTree !== 'R16') {
      const heading = document.querySelector('aside h1');
      if (heading) heading.textContent = `Sakura ${sakura.report.assetRevision}`;
      canvas.setAttribute('aria-label', `Cảnh 3D Sakura ${sakura.report.assetRevision}`);
    }
    if (sakura.report.fallbackReason) {
      const notice = document.createElement('p');
      notice.setAttribute('role', 'status');
      notice.textContent = `Sakura ${sakura.report.assetRevision} (${profile}) · thay thế ${requestedTree}: ${sakura.report.fallbackReason}`;
      diagnostics?.before(notice);
      document.title = 'OnlinePagoda V2 · Sakura ' + sakura.report.assetRevision + ' fallback';
      console.warn(notice.textContent);
    } else if (requestedTree !== 'R16') {
      document.title = 'OnlinePagoda V2 · Sakura ' + requestedTree;
    }
    if (!comparison) {
      // Resolve the loaded tree's trunk pivot after scene attachment.
      const tree = asset.root.localToWorld(new Vector3());
      water?.tree.set(tree.x, tree.z);
      if (requestedEnvironment) {
        pond = await loadEnvironment(profile, seed, tree, abort.signal);
        if (disposed) { pond.scene?.dispose(); return; }
        if (pond.scene) {
          water?.revealSubmergedFish();
          environment.add(pond.scene.group);
          if (requestedMountainMist) {
            mountainMist = createMountainMist(pond.scene.terrain, tree, seed);
            if (mountainMist) environment.add(mountainMist.mesh);
          }
          if (manual) report.terrainBounds = mountainMist?.report.bounds ?? mountainPockets(pond.scene.terrain, tree, seed).bounds;
          report.pond = { assets: pond.scene.assets, tracks: pond.scene.tracks };
        }
      }
      const pair = await createSeatScene(abort.signal, tree, crowd ? seed : undefined, diversity ? profile : undefined, rings);
      if (disposed) { pair.dispose(); return; }
      seats = pair;
      report.seatMaterialCount = pair.materialCount;
      if (pair.diversity) report.diversity = pair.diversity;
      if (presence) nameplates = createNameplates(canvas.parentElement!, pair.seats, asset.root);
      else if (liveRequested || scenario === 'community') {
        communityNames = createCommunityNames(canvas.parentElement!, pair.seats);
      }
      scene.add(pair.group);
      pair.preview.sample(0);
      routes = hero ? createHeroRoutes(tree, seed) : createCinematicRoutes(seatPose(pair.preview, 0.16, 5.05), tree, seed);
      if (fxEnabled) {
        const budget = richAmbientProfiles[profile];
        const pondBudget = pond?.scene ? environmentFx[profile] : undefined;
        const local = rich || pondBudget;
        const pads = local ? pair.slots?.map(slot => slot.position) ??
          [...pair.seats.values()].map(seat => seat.root.position.toArray()) : [];
        ambient = createAmbientFx(tree, seed, pondBudget?.caps ?? (rich ? budget.tree : fxProfile.ambient),
          local ? { pads, each: pondBudget?.perPad ?? budget.perPad } : undefined, !!pondBudget);
        if (local || enhancedRoots) {
          mist = createTrunkMist(tree, profile, !!pondBudget, enhancedRoots);
          environment.add(mist.points);
        }
        if (pondBudget) report.pondFx = { caps: pondBudget.caps, active: ambient.totals,
          seatLocal: ambient.localCount, mist: mist?.count };
        giftFx = createGiftFx(fxProfile.giftSparks);
        environment.add(ambient.points, giftFx.cloud);
        if (enableBlessing) {
          blessing = createBlessingCloud(tree, seed, fxProfile.blessing);
          environment.add(blessing.cloud);
        }
      }
      if (c1) report.atmosphere = {
        celestial: moon ?? 'off',
        ...(moon && { moonDirection: moonDirection.toArray(), moonAngularRadius }),
        rootMist: { mode: enhancedRoots ? 'enhanced' : 'existing', total: mist?.count ?? 0,
          added: mist?.enhancedCount ?? 0, pixelCap: mist?.pixelCap ?? 0 },
        mountainMist: mountainMist?.report ?? (requestedMountainMist ?
          { reason: !requestedEnvironment ? 'B9_OFF' : !pond?.scene ? 'TERRAIN_UNAVAILABLE' : 'NO_SUPPORTED_RIDGES' } : 'off'),
      };
      // Layout sampling stays pinned to the pre-C0 hero route, even after a
      // different cinematic route is selected below.
      report.treeTarget = tree.toArray();
      report.pair = pair.report;
      report.rejectedRoutes = routes.rejected;
      if (pair.slots) {
        report.communityLayout = pair.slots;
        report.communityPadRadius = pair.padRadius;
        if (requestedDensity === 'lush' && pair.padRadius !== undefined) {
          const lowCameraSamples = Array.from({ length: 534 }, (_, i) => routes!.sample(i * .3).position)
            .filter(point => point.y < 2.3).map(point => point.toArray());
          const layout = lushLotus(profile, seed, tree.toArray(), pair.slots, pair.padRadius, lowCameraSamples, enableBotanicals,
            qualityR18Lush && look !== 'legacy');
          lotus = createLotusBatches();
          lotus.addPad(pair.preview.pad, pair.preview.actor, layout);
          environment.add(lotus.group);
          if (enableBotanicals) {
            const plants = await createBotanicalScene(profile, layout.filter(item => item.kind === 'bloom' || item.kind === 'bud'), abort.signal, lotus);
            if (disposed) { plants.dispose(); return; }
            botanicals = plants;
            report.botanicals = plants.report;
          }
          report.lotusLayout = { existingPads: pair.slots.length, batches: lotus.batchCount, lowCameraSamples, instances: layout };
        } else if (enableBotanicals && pair.padRadius !== undefined) {
          const layout = botanicalLayout(profile, seed, tree.toArray(), pair.slots, pair.padRadius);
          const plants = await createBotanicalScene(profile, layout, abort.signal);
          if (disposed) { plants.dispose(); return; }
          botanicals = plants;
          environment.add(plants.group);
          report.botanicals = plants.report;
        }
      }
      if (routes.rejected.length) console.warn('P0.9 cinematic clearance fallback', routes.rejected);
      if (rotationRequested) {
        const seatBounds = [...pair.seats.values()].map(seat => {
          const box = new Box3();
          for (const phase of [0, .25, .5, .75, 1, 1.25, 1.5, 1.75]) {
            seat.sample(phase);
            seat.root.updateWorldMatrix(true, true);
            box.union(new Box3().setFromObject(seat.root, true));
          }
          seat.sample(0);
          return { group: 'real-seat', box: box.expandByScalar(.15) };
        });
        const clearance = createCameraClearance([
          ...meshCameraBounds(asset.root, 'tree'),
          ...(pond?.scene ? meshCameraBounds(pond.scene.terrain, 'terrain') : []),
          ...seatBounds, ...(pair.batches?.cameraBounds() ?? []), ...(lotus?.cameraBounds() ?? []),
          ...(botanicals ? meshCameraBounds(botanicals.group, 'botanicals') : []),
        ]);
        const first = ((Math.imul(seed ^ (seed >>> 7), 0x45d9f3b) >>> 29) & 1) ? -1 : 1;
        const candidates = [createRotationRoute(tree, seed, first), createRotationRoute(tree, seed, first === 1 ? -1 : 1)];
        const receipts = candidates.map(candidate => {
          const route = validateRotation(candidate, clearance);
          const giftFailures: string[] = [];
          const samples = Array.from({ length: candidate.duration / 2 }, (_, index) => candidate.sample(index * 2).position);
          const poses = new Map<string, CameraPose>();
          const giftReachable = (from: Vector3, to: Vector3) => !!planCameraBridge(from, to, clearance) &&
            !!planCameraBridge(to, from, clearance);
          for (const [seatId, seat] of pair.seats) {
            const pose = [.30, -.30, .70, -.70, 1.1, -1.1, 1.50, -1.50].flatMap(angle => [0, .8, 1.6].map(lift => {
              const next = seatPose(seat, angle);
              next.position.y += lift;
              return next;
            })).find(pose => !clearance.lineIssue(pose.position, pose.position) &&
              samples.every(eye => giftReachable(eye, pose.position)) &&
              [...poses.values()].every(previous => giftReachable(previous.position, pose.position)));
            if (pose) poses.set(seatId, pose);
            else giftFailures.push(seatId);
          }
          return { ...route, giftFailures, poses };
        });
        const accepted = receipts.findIndex(receipt =>
          !receipt.collisions.length && !receipt.motionFailures.length && !receipt.giftFailures.length);
        const selectedRoute = pond?.scene && accepted >= 0 ? candidates[accepted] : undefined;
        if (selectedRoute) {
          routes = selectedRoute;
          rotationGiftPoses = receipts[accepted].poses;
          rotation = new RotationDirector(selectedRoute.sample, clearance);
        }
        report.cameraRotation = { requested: 'cinematic', effective: selectedRoute ? 'cinematic' : 'hero',
          duration: selectedRoute?.duration ?? 40, route: selectedRoute?.routeId,
          reason: selectedRoute ? undefined : !pond?.scene ? 'B9_ENVIRONMENT_UNAVAILABLE' : 'NO_VALIDATED_ROUTE',
          obstacles: clearance.overview, receipts: receipts.map(({ poses, ...receipt }) => ({ ...receipt,
            giftPoses: [...poses].map(([seat, pose]) => ({ seat, position: pose.position.toArray(),
              target: pose.target.toArray(), fov: pose.fov })) })) };
      }
    }
    world = { requestedTree, tree: asset.report.assetRevision, requestedDensity, density: lotus ? 'lush' : 'legacy',
      fallback: asset.report.failures.length > 0, failures: asset.report.failures, ...(pond && { pond: pond.status }) };
    report.world = world;
    if (!lost) show('');
    if (overlaySettings) {
      report.overlayRole = 'mirror';
      mirror?.follow(true);
    }
    if (overlaySettings && overlaySettings.role !== 'mirror') {
      overlayReceiver = createLiveReceiver({
        externalClock: true, role:overlaySettings.role,
        authority: active => {
          if (active) {
            driver = new SliceDriver('live', [], true, true);
            audio = makeAudio();
          } else {
            audio?.dispose();
            audio = undefined;
            driver = undefined;
            livePresentation = undefined;
            shownFocus = cameraFrame = undefined;
            delete report.renderedGiftFocus;
            delete report.audio;
            delete report.liveReceipt;
          }
          clearPresence(-1);
          setPreviewQuality(!active);
          report.overlayRole = active ? overlaySettings.role === 'capture' ? 'capture' : 'primary' : 'mirror';
          mirror?.follow(!active);
        },
        feed: entries => driver?.enqueueLive(entries) ?? false, sourceLost: () => driver?.loseLiveSource(),
        receipt: () => driver?.liveReceipt ?? {ack:0,failed:false},
        audioStatus: () => audio?.applied,
        worldStatus: () => world,
        presenceStatus: () => driver?.presenceApplied,
        presenceFlow: () => driver?.presenceFlow(document.hidden || performance.now() - lastDraw > 1000 ? 0 : visibleNames),
        status: state => {
          updateLiveReport(report, state);
          if (state.reason === 'MIRROR_FOLLOWING') setPreviewQuality(true);
          const presenceSettings = readPresenceSnapshot(state.poll?.presenceDesired);
          if (presenceSettings) driver?.stagePresence(presenceSettings);
          audioAction(manager => {
            manager.liveLink(!!state.poll, state.status === 'CONNECTED_NO_EVENTS' || state.status === 'EVENTS_VERIFIED');
            if (state.poll) manager.configure(readAudioSnapshot(state.poll.audioDesired));
          });
        },
      });
      disposeLive = overlayReceiver.dispose;
      advanceLive(performance.now());
      const tick = () => advanceLive(performance.now());
      const fallback = () => {
        liveClock?.terminate();
        if (!disposed) clockFallback ??= setInterval(tick, 100);
      };
      try {
        liveClock = new Worker(new URL('./live-clock-worker.ts', import.meta.url), { type: 'module' });
        liveClock.onmessage = tick;
        liveClock.onerror = fallback;
      } catch { fallback(); }
    } else if (liveOperator && !overlaySettings) {
      disposeLive = createLiveControls(report, entries => driver!.enqueueLive(entries),
        () => driver!.loseLiveSource(), () => driver!.liveReceipt);
    }
    if (manual) {
      Object.assign(window, { p08Review: {
        step: (seconds: number, draw = true, angle?: number, idle?: number, seatId?: string,
          fixed?: { position: number[]; target: number[]; fov: number }) => {
          if (!Number.isFinite(seconds) || seconds < Number(report.elapsedSeconds ?? 0)) throw new RangeError('Monotonic review clock required');
          render(performance.now(), { seconds, draw, angle, idle, seatId, fixed: fixed && {
            position: new Vector3().fromArray(fixed.position), target: new Vector3().fromArray(fixed.target), fov: fixed.fov,
          } });
          return report;
        },
        fit: (seatId = 'seat-1') => {
          const seat = seats?.seats.get(seatId);
          return seat && { ...seat.fit(), facing: seat.facing, padMatrix: seat.pad.matrixWorld.toArray() };
        },
        contact: (seatId = 'seat-1') => {
          const seat = seats?.seats.get(seatId);
          return seat && measureSeatContact(seat.actor, seat.pad, seat.seatRoot);
        },
        frame: (seatId: string) => {
          const seat = seats?.seats.get(seatId);
          if (!seat) throw new Error(`Missing seat ${seatId}`);
          const projected = new Vector3();
          let edge = 0;
          let depth = 0;
          seat.root.updateWorldMatrix(true, true);
          seat.root.traverse(node => {
            if (!(node instanceof Mesh)) return;
            const vertices = node.geometry.attributes.position;
            for (let i = 0; i < vertices.count; i++) {
              projected.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld).project(camera);
              edge = Math.max(edge, Math.abs(projected.x), Math.abs(projected.y));
              depth = Math.max(depth, Math.abs(projected.z));
            }
          });
          const origin = seat.seatRoot.getWorldPosition(new Vector3());
          const head = seat.head.getWorldPosition(new Vector3());
          const treeOccludes = [head, origin.clone().lerp(head, 0.5)].some(end =>
            hitsTree(camera.position.toArray(), end.toArray()));
          const front = new Vector3(0, 0, 1).transformDirection(seat.seatRoot.matrixWorld).setY(0);
          const fromSeat = camera.position.clone().sub(origin).setY(0);
          return { edge, depth, treeOccludes, faceAngleDeg: front.angleTo(fromSeat) * 180 / Math.PI };
        },
        treeCollisions: (points: number[][]) => points.slice(1).flatMap((end, i) =>
          hitsTree(points[i], end) ? [i + 1] : []),
        trace: () => driver!.trace,
      } });
    } else scheduleDraw();
  } catch (error) {
    if (disposed) return;
    dispose();
    throw error;
  }

  function hitsTree(start: number[], end: number[]) {
    const origin = new Vector3().fromArray(start);
    const direction = new Vector3().fromArray(end).sub(origin);
    const length = direction.length();
    return length > 1e-6 && !!sakura && new Raycaster(origin, direction.normalize(), 0, length)
      .intersectObject(sakura.root, true).length > 0;
  }
}

boot().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  errors.push(message);
  show(message);
  if (diagnostics) diagnostics.textContent = JSON.stringify(report, null, 2);
});
