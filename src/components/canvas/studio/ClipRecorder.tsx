import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { DirectionalLight, Mesh, ShadowMaterial } from 'three';
import { ALL_FORMA, type ModelId, type ProductId } from '../../../data/machines';
import { STORY } from '../../../data/homeStory';
import shapes from '../../../assets/stage/shapes.json';
import { formaRoute, pathOf, tractorRoute, type Route } from '../../../data/routes';
import { ALL_TRACTORS, type DriveType, type TractorModelId } from '../../../data/tractors';
import { framing } from '../../../lib/freeArea';
import { play, stage, wake, type Joints, type StudioView } from '../../../lib/stage';
import { lerp } from '../../../lib/tracks';
import { transient, useExperienceStore, type AttachmentState } from '../../../store/useExperienceStore';
import { activeRig } from '../batch/RigBatch';
import { isSmall, mp4, standardColours, type Sample } from './mp4';

/**
 * Development tool. Open the dev server with `#record`: it plays the machines on the real
 * stage, frame by frame, and downloads
 *   - the pictures of the front page, still and loop: groups, doors, services → src/assets/home/
 *   - a still per scene of the story                                          → src/assets/home/
 *   - one preview picture per machine page, for shared links                  → public/og/
 *   - a small cut-out per machine for the search and the lists               → src/assets/thumbs/
 *   - one picture per machine that fills the stage of a phone while it loads  → src/assets/stage/
 *     (with shapes.json, their proportions)
 * Run it again after a change to a machine, the lights or the camera. `#record:group|og-ace`
 * records only the files whose names match.
 */

const FPS = 30;
/** Pictures that are drawn before the first one is kept. */
const RUN_IN = 90;
/**
 * Quantizer of a loop: lower is finer and larger. All pictures build on the first, so that one
 * is finer. The last half second climbs up to the same quality step by step; otherwise detail
 * such as the lugs of a tyre would snap back into place whenever the loop starts again.
 */
const QUALITY = 32;
const FIRST_FINER = 7;
const CLIMB = 15;
/** Colours of the front page (theme.css), painted behind the machines. */
const GOLD = '#fdb91f';
const NAVY = '#0d0757';
const ORANGE = '#f68b1f';
/** Colour of the brand doors (.door in home.css) and the light on the wall behind their machine. */
const DOOR = '#1a1f24';
const LIGHT = '#5a6570';
/** Chapter coordinate at which the engine turns its crankshaft four times in five seconds. */
const ENGINE_AT = 1.41407;

interface Subject {
  product: ProductId;
  model?: ModelId;
  drive?: DriveType;
  fitted?: Partial<AttachmentState>;
  /** Stretch of the machine's chapters, played forth and back once per loop. */
  rig: readonly [from: number, to: number];
  /** Joints with a movement of their own over the loop, 0 … 1. It has to end as it begins. */
  joints?: Joints;
  /** Fixed place on those tracks, for stills. */
  at?: number;
  /** Metres that the machine drives on the spot during the loop. */
  drives?: number;
}
interface File {
  name: string;
  width: number;
  height: number;
  seconds?: number;
  /** Quantizer in place of QUALITY. Rolling tyres hide a coarser one and need it: they change everywhere. */
  quality?: number;
  type: 'webp' | 'jpg';
}
/** A machine in the dark studio, placed by the choreographed camera. */
interface StudioJob extends File, Subject {
  camera: readonly [from: number, to: number];
  /** Where the machine may stand, as shares of the view: x0, x1, y0, y1. */
  area: readonly [number, number, number, number];
  /** The picture shows this many times that view: the same machine with more studio around it. */
  beyond?: number;
  /** Without the studio around it: the picture stays transparent. */
  cut?: true;
  /** Takes the camera of a machine's own page. The front page's keeps room for what it plays. */
  page?: 'machine';
}
/** Machines cut out of the studio and set one in front of the other, the rear one first. */
export interface CutoutJob extends File {
  /** Colour behind them; without one the picture stays transparent. */
  ground?: string;
  /** Pool of light in the middle of the ground. It has faded out at the edge of the picture. */
  light?: string;
  /** The last pictures of the loop fade into the ones that came before its first. */
  fade?: number;
  layers: readonly (Subject & {
    view: StudioView;
    /** The engine bay is built, for a look under the hood. */
    engine?: boolean;
    /** Share of the loop by which its movement runs behind the others'. */
    lag?: number;
  })[];
}
type Job = StudioJob | CutoutJob;

/**
 * Every machine on the front page works. Loops of 7.5 s leave a wheel time for whole half turns
 * at walking pace, and the hook for three swings; shorter ones are for machines that stand.
 */
const LOOP = { seconds: 7.5, type: 'webp' } as const;
const SHORT = { seconds: 5, type: 'webp' } as const;
const from = (turn: number, rise: number, x: number, y: number, metre: number, at: StudioView['at'] = [0, 0, 0]): StudioView => ({ turn, rise, fov: 24, at, x, y, metre });
/** On no chapter's move: painted, with every joint at rest. */
const REST = [0.8, 0.8] as const;
/** A tractor that follows its front wheels in a gentle bend to the left and to the right. */
const WEAVE: Joints = { steer: [[0, 0.35], [0.5, -0.35], [1, 0.35]], yaw: [[-0.25, -8], [0.25, 8], [0.75, -8], [1.25, 8]] };

/**
 * The two groups of the hero. FORMA looks to the right and ACE to the left, so both face the
 * company between them. In every position of their joints the two machines of a group stay
 * clear of each other, and of the outer 9 % of the picture on the company's side, because
 * that part can reach over the company's words. HERO in data/homeStory.ts says where each
 * machine can be clicked.
 */
const GROUP = { ...LOOP, width: 960, height: 1200, ground: GOLD } as const;
const GROUPS: readonly CutoutJob[] = [
  {
    ...GROUP,
    name: 'group-forma',
    layers: [
      {
        product: 'crane',
        model: 'fc21',
        rig: REST,
        // Boom up, hook down to the load and back, boom down
        joints: { luff: [[0, 26], [0.34, 41], [0.64, 41], [0.98, 26]], rope: [[0.26, 1.2], [0.47, 3.1], [0.53, 3.1], [0.74, 1.2]], sway: [[0, 1.5]] },
        view: from(42, 12, 0.4, 0.538, 0.0694),
      },
      {
        product: 'fbl',
        rig: REST,
        // Bucket up, tipped out, level again, down
        joints: { loaderLift: [[0.04, -27], [0.36, 15], [0.66, 15], [0.98, -27]], loaderBucket: [[0.04, 42], [0.36, 34], [0.5, -18], [0.64, 22], [0.98, 42]] },
        lag: 0.3,
        view: from(42, 12, 0.4, 0.927, 0.101),
      },
    ],
  },
  {
    ...GROUP,
    name: 'group-ace',
    quality: 33,
    layers: [
      { product: 'ace50', model: 'di350', drive: '2wd', rig: REST, joints: WEAVE, drives: 6.2, lag: 0.4, view: from(-42, 12, 0.6, 0.36, 0.141) },
      { product: 'ace98', model: 'ace9000', rig: REST, joints: WEAVE, drives: 7.3, view: from(-42, 12, 0.515, 0.895, 0.1743) },
    ],
  },
];
/** The same two groups for phones: a third of the data, and easier to play. Only the films are used. */
const SMALL_GROUPS: readonly CutoutJob[] = GROUPS.map((g) => ({ ...g, name: `${g.name}-small`, width: 640, height: 800 }));
/** Single machines: in their own pool of light for the two brand doors, on colour for the four services. */
const single = (name: string, size: Omit<CutoutJob, 'name' | 'layers'>, layer: CutoutJob['layers'][number]): CutoutJob => ({ name, ...size, layers: [layer] });
const AT_DOOR = { ...LOOP, width: 900, height: 640, ground: DOOR, light: LIGHT } as const;
const SERVICE = { width: 720, height: 480 } as const;
const CUTOUTS: readonly CutoutJob[] = [
  single('door-forma', AT_DOOR, { product: 'fsd', rig: REST, joints: { steer: [[0, 11], [0.5, -11], [1, 11]] }, drives: 7.3, view: from(-40, 12, 0.54, 0.86, 0.226) }),
  single('door-ace', AT_DOOR, { product: 'ace98', model: 'ace100', rig: REST, joints: WEAVE, drives: 7.3, view: from(-42, 12, 0.52, 0.87, 0.25) }),
  single('service-sales', { ...LOOP, ...SERVICE, ground: GOLD, quality: 34 }, { product: 'ace26', model: 'veer3000', rig: REST, joints: WEAVE, drives: 7.05, view: from(38, 10, 0.48, 0.84, 0.45) }),
  // The crankshaft makes four whole turns, two cycles of every cylinder; what flows fades over.
  single('service-parts', { ...SHORT, ...SERVICE, ground: NAVY, fade: 14 }, { product: 'ace75', model: 'ace6500', rig: [ENGINE_AT, ENGINE_AT], engine: true, view: from(70, 16, 0.53, 0.56, 0.5, [0.9, 1.15, 0]) }),
  single('service-service', { ...SHORT, ...SERVICE, ground: NAVY, fade: 14 }, { product: 'fbl', rig: [1.1, 1.148], joints: { loaderLift: [[0, -16], [0.5, 14], [1, -16]], loaderBucket: [[0, 40], [0.5, 12], [1, 40]] }, view: from(60, 10, 0.5, 0.5, 0.155, [0, 1.6, 0]) }),
  single('service-rental', { ...SHORT, ...SERVICE, ground: ORANGE }, { product: 'crane', model: 'fc15', rig: REST, joints: { luff: [[0, 13], [0.5, 37], [1, 13]], rope: [[0, 1.2], [0.5, 3], [1, 1.2]], sway: [[0, 1.5]] }, view: from(42, 10, 0.4, 0.86, 0.113) }),
];
const SCENES: readonly StudioJob[] = STORY.map(({ id, stage: s }) => {
  const at = 0.45;
  const cf = lerp(s.from, s.to, at);
  const camera = s.camera ? lerp(s.camera[0], s.camera[1], at) : cf;
  return { name: `story-${id}`, product: s.product, model: s.model, fitted: s.fitted, joints: s.joints, at, width: 1440, height: 900, rig: [cf, cf], camera: [camera, camera], area: [0.4, 0.965, 0.1, 0.94], type: 'webp' };
});
const PREVIEW = { width: 1200, height: 630, rig: [0.8, 0.8], camera: [0.6, 0.6], area: [0.06, 0.94, 0.08, 0.92], type: 'jpg' } as const;
const slug = (path: string) => path.split('/').filter(Boolean).join('-');
const PREVIEWS: readonly StudioJob[] = [...ALL_FORMA.map(formaRoute), ...ALL_TRACTORS.map((m) => tractorRoute(m.id))]
  .filter((r): r is Extract<Route, { page: 'product' }> => r.page === 'product')
  .map((r) => ({ ...PREVIEW, name: `og-${slug(pathOf(r))}`, product: r.id, model: r.model }));

/**
 * Opening shot of Chapter 1 for the stage of phones and portrait tablets (StagePicture.tsx): the
 * machine as the live camera frames it on a common phone (measureWindow in freeArea.ts), and a
 * third more studio on every side. The page cuts it to the shape of its own stage, so that the
 * machine stands where the live one will. Sizes and shares also stand in global.css (.stage-picture).
 */
const STAGE = { width: 1280, height: 900, rig: REST, camera: [0, 0], area: [0.035, 0.965, 0.04, 0.96], beyond: 4 / 3, page: 'machine', type: 'webp' } as const;
const STAGES: readonly StudioJob[] = PREVIEWS.map(({ name, product, model }): StudioJob => ({ ...STAGE, name: name.replace('og-', 'stage-'), product, model }));

/** Small cut-outs, shown on a light ground. */
const THUMB = { width: 264, height: 176, rig: REST, camera: [0, 0], area: [0.03, 0.97, 0.05, 0.95], page: 'machine', cut: true, type: 'webp' } as const;
const THUMBS: readonly StudioJob[] = PREVIEWS.map(({ name, product, model }): StudioJob => ({ ...THUMB, name: name.replace('og-', 'thumb-'), product, model }));

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Files for whoever opened the page: downloads, and a list a script can read. */
function hand(name: string, blob: Blob) {
  const list = ((window as unknown as { __recorded?: Record<string, Blob> }).__recorded ??= {});
  list[name] = blob;
  if (navigator.webdriver || location.hash.includes('silent')) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
}

export default function ClipRecorder() {
  const get = useThree((s) => s.get);

  useEffect(() => {
    let alive = true;
    let time = get().clock.elapsedTime; // the stage's clock must never run backwards
    const picture = document.createElement('canvas');
    const ctx = picture.getContext('2d')!;
    const tick = () => {
      stage.covered = false; // the page in front of the stage does not matter here
      wake();
      get().advance((time += 1 / FPS));
    };
    const toBlob = (type: string, quality: number) => new Promise<Blob>((r) => picture.toBlob((b) => r(b!), type, quality));

    /** Studio walls and floor on or off. A cut-out keeps its shadows; on gold and orange they are warm. */
    const setStudio = (on: boolean, warm = false) => {
      const { scene } = get();
      for (const name of ['backdrop', 'floor']) scene.getObjectByName(name)!.visible = on;
      studioColour ??= scene.background;
      scene.background = on ? studioColour : null;
      ((scene.getObjectByName('shadow') as Mesh).material as ShadowMaterial).color.set(warm ? '#3d1a00' : '#000000');
    };
    let studioColour: ReturnType<typeof get>['scene']['background'] | undefined;
    /** The key light stands on the machine's right. Seen from the left, it has to change sides. */
    const lightFrom = (side: 1 | -1) =>
      get().scene.traverse((node) => {
        const light = node as DirectionalLight;
        if (!light.isDirectionalLight) return;
        light.userData.z ??= light.position.z;
        light.position.z = (light.userData.z as number) * side;
      });

    const prepare = async (subject: Subject, size: File, engine = false) => {
      const s = useExperienceStore.getState();
      s.stageMachine(subject.product, subject.model, subject.fitted);
      if (subject.drive && subject.model) s.setTractor(subject.model as TractorModelId, subject.drive);
      if (engine) s.buildEngine();
      stage.fixedRatio = 2; // drawn twice as large, then scaled down
      get().setSize(size.width, size.height);
      // The rig of another machine may still have to load, and the paint to compile.
      for (let i = 0; alive && (i < 12 || !activeRig.current || !stage.painted); i++) {
        await pause(80);
        tick();
      }
      get().gl.shadowMap.needsUpdate = true;
      transient.resetRequested = true;
      const { drives = 0, joints } = subject;
      play.joints = drives && size.seconds ? { ...joints, speed: [[0, drives / size.seconds]] } : (joints ?? null);
      play.loop = drives;
    };
    const pose = (subject: Subject, share: number, camera?: StudioJob['camera']) => {
      const p = 0.5 - 0.5 * Math.cos(share * Math.PI * 2);
      transient.cf = lerp(subject.rig[0], subject.rig[1], p);
      play.at = subject.at ?? share - Math.floor(share);
      stage.cameraCf = camera ? lerp(camera[0], camera[1], p) : transient.cf;
      tick();
    };
    const shoot = (job: File) => ctx.drawImage(get().gl.domElement, 0, 0, job.width, job.height);

    /** Draws picture `i` of a job onto `picture`. */
    type Draw = (i: number) => Promise<void> | void;

    /** The stretch of the loop before picture `first`, unrecorded: every damped joint and the camera settle into it. */
    const settle = async (draw: (i: number) => void, frames: number, first = 0) => {
      for (let i = first - RUN_IN; alive && i < first; i++) {
        draw(frames ? i : 0);
        if (i % 30 === 0) await pause(0);
      }
    };

    /** Colour and light behind a finished cut-out. */
    const paintGround = ({ ground, light, width, height }: CutoutJob) => {
      if (!ground) return;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      if (light) {
        ctx.translate(width / 2, height / 2);
        ctx.scale(width / 2, height / 2);
        const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) pool.addColorStop(t, light + Math.round(255 * (1 - t * t) ** 2).toString(16).padStart(2, '0'));
        ctx.fillStyle = pool;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.resetTransform();
      }
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    const studio = async (job: StudioJob, frames: number): Promise<Draw> => {
      setStudio(!job.cut);
      lightFrom(1);
      stage.view = null;
      stage.aids = job.name.startsWith('story-');
      const beyond = job.beyond ?? 1;
      const [x0, x1, y0, y1] = job.area.map((share) => 0.5 + (share - 0.5) / beyond);
      framing.beyond = beyond;
      framing.fixed = { x0: x0 * job.width, x1: x1 * job.width, y0: y0 * job.height, y1: y1 * job.height };
      useExperienceStore.setState({ page: job.page ?? 'home' });
      await prepare(job, job);
      const at = (i: number) => pose(job, frames ? i / frames : 0, job.camera);
      await settle(at, frames);
      return (i) => {
        at(i);
        if (job.cut) ctx.clearRect(0, 0, job.width, job.height);
        shoot(job);
      };
    };

    const cutout = async (job: CutoutJob, frames: number): Promise<Draw> => {
      setStudio(false, job.ground === GOLD || job.ground === ORANGE);
      stage.aids = false;
      // The rear machines are drawn first and kept as pictures; the front one is drawn live.
      let behind: Blob[] = [];
      for (const [k, layer] of job.layers.entries()) {
        stage.view = layer.view;
        lightFrom(layer.view.turn < 0 ? -1 : 1);
        await prepare(layer, job, layer.engine);
        const at = (i: number) => pose(layer, (frames ? i / frames : 0) - (layer.lag ?? 0));
        const last = k === job.layers.length - 1;
        const fade = last && frames ? (job.fade ?? 0) : 0;
        await settle(at, frames, -fade);
        const below = behind;
        const compose = async (i: number) => {
          ctx.clearRect(0, 0, job.width, job.height);
          if (below[i]) {
            const bitmap = await createImageBitmap(below[i]);
            ctx.drawImage(bitmap, 0, 0);
            bitmap.close();
          }
          at(i);
          shoot(job);
        };
        if (last) {
          const before: ImageBitmap[] = [];
          const finish = async (i: number) => {
            await compose(i);
            paintGround(job);
          };
          for (let i = -fade; alive && i < 0; i++) {
            await finish(i);
            before.push(await createImageBitmap(picture));
          }
          return async (i) => {
            await finish(i);
            const n = i - (frames - fade);
            if (!fade || n < 0) return;
            ctx.globalAlpha = (n + 1) / (fade + 1);
            ctx.drawImage(before[n], 0, 0);
            ctx.globalAlpha = 1;
          };
        }
        const pictures: Blob[] = [];
        for (let i = 0; alive && i < (frames || 1); i++) {
          await compose(i);
          pictures.push(await toBlob('image/webp', 0.96));
        }
        behind = pictures;
      }
      throw new Error(`${job.name} has no layers`);
    };

    const proportions: Record<string, number> = { ...shapes };
    const record = async (job: Job) => {
      const frames = (job.seconds ?? 0) * FPS;
      picture.width = job.width;
      picture.height = job.height;
      ctx.imageSmoothingQuality = 'high';
      const draw = 'layers' in job ? await cutout(job, frames) : await studio(job, frames);
      await draw(0);
      if (job.name.startsWith('stage-')) {
        proportions[job.name] = Math.round(framing.shape * 1000) / 1000;
        hand('shapes.json', new Blob([`${JSON.stringify(proportions, null, 2)}\n`], { type: 'application/json' }));
      }
      hand(`${job.name}.${job.type}`, await toBlob(job.type === 'webp' ? 'image/webp' : 'image/jpeg', job.type === 'webp' ? 0.82 : 0.84));
      if (!frames) return;

      const samples: Sample[] = [];
      let config: Uint8Array | undefined;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          const d = meta?.decoderConfig?.description;
          if (d && !config) config = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer) : new Uint8Array(d as ArrayBuffer);
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          samples.push({ data, key: chunk.type === 'key' });
        },
        error: (e) => console.error(e),
      });
      // Constant quality where Chrome offers it: at a fixed data rate the first picture turns blotchy in the dark.
      const format = { codec: 'avc1.640020', width: job.width, height: job.height, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } } as const;
      const even: VideoEncoderConfig = { ...format, bitrateMode: 'quantizer' };
      const steady = (await VideoEncoder.isConfigSupported(even)).supported;
      encoder.configure(steady ? even : { ...format, bitrate: 900_000 });
      const quality = (i: number) => {
        const finer = i === 0 ? 1 : Math.max(0, (i + 1 + CLIMB - frames) / CLIMB);
        return steady ? { avc: { quantizer: Math.round((job.quality ?? QUALITY) - FIRST_FINER * finer) } } : {};
      };
      for (let i = 0; alive && i < frames; i++) {
        if (i) await draw(i); // the first one is the still
        const when = { timestamp: (i * 1e6) / FPS, duration: 1e6 / FPS };
        const frame = isSmall(job.height)
          ? new VideoFrame(standardColours(ctx.getImageData(0, 0, job.width, job.height)), { ...when, format: 'I420', codedWidth: job.width, codedHeight: job.height, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'smpte170m', fullRange: false } })
          : new VideoFrame(picture, { ...when, alpha: 'discard' });
        encoder.encode(frame, { keyFrame: i === 0, ...quality(i) } as VideoEncoderEncodeOptions);
        frame.close();
        while (encoder.encodeQueueSize > 4) await pause(5);
      }
      await encoder.flush();
      encoder.close();
      hand(`${job.name}.mp4`, new Blob([mp4({ width: job.width, height: job.height, fps: FPS, config: config!, samples })], { type: 'video/mp4' }));
    };

    const run = async () => {
      await pause(50); // React's development mode mounts twice; only the second one records
      if (!alive) return;
      get().setFrameloop('never');
      time = get().clock.elapsedTime;
      // For scripts that try out a camera before it is written down here.
      const jobs: readonly Job[] = [...GROUPS, ...SMALL_GROUPS, ...CUTOUTS, ...SCENES, ...PREVIEWS, ...STAGES, ...THUMBS];
      Object.assign(window, { __record: record, __jobs: jobs });
      const wanted = new RegExp(decodeURIComponent(location.hash).split(':')[1] ?? '');
      for (const job of jobs.filter((j) => wanted.test(j.name))) {
        if (alive) await record(job);
      }
      document.documentElement.dataset.recorded = 'done';
    };
    void run();
    return () => {
      alive = false;
    };
  }, [get]);

  return null;
}
