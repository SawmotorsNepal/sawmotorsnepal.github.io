import { useEffect, useRef, useState } from 'react';
import { AFTER, STORY, type StoryScene } from '../../data/homeStory';
import { buildDotGrid, MAP_BOUNDS } from '../../data/worldRegions';
import { BRANDS, type BrandId } from '../../data/brands';
import { COMPANY } from '../../data/company';
import { follow } from '../../lib/navigate';
import { grouped } from '../../lib/text';
import { useExperienceStore } from '../../store/useExperienceStore';
import { Arrow } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { still } from './assets';
import { LoopPicture } from './LoopPicture';

/**
 * Six chapters. In the first five the live 3D stage shows through the page and follows the
 * scroll (see HomeScroll); the bands between them cover the stage while the machine changes.
 */
export function HomeStory() {
  return (
    <div className="story" id="story">
      {STORY.map((s) => (
        <Scene key={s.id} s={s} />
      ))}
      <AfterTheSale />
    </div>
  );
}

const written = (value: number, digits = 0) => (digits ? value.toFixed(digits) : grouped(Math.round(value)));

/**
 * A figure that counts up once, within a second, when it comes into view. It runs on time,
 * not on the scroll: whoever stops reading always sees the real value.
 */
function Count({ to, digits }: { to: number; digits?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || useExperienceStore.getState().reducedMotion) return;
    let frame = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 900);
        el.textContent = written(to * (1 - (1 - t) ** 3), digits);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      el.textContent = written(to, digits);
    };
  }, [to, digits]);
  return <span ref={ref}>{written(to, digits)}</span>;
}

function Scene({ s }: { s: StoryScene }) {
  return (
    <>
      {s.word && (
        <div className="curtain" data-curtain={s.id}>
          <div className="curtain__pin">
            <p className="curtain__no">
              <span className="kicker__no">Chapter {s.chapter}</span>
            </p>
            <p className="curtain__word t-display" aria-hidden="true">
              {s.word}
            </p>
          </div>
        </div>
      )}
      <section className="scene" data-scene={s.id} aria-labelledby={`scene-${s.id}`}>
        <div className="scene__pin">
          {still(`story-${s.id}`) && <img className="scene__still" src={still(`story-${s.id}`)} alt="" loading="lazy" decoding="async" />}
          <div className="scene__panel">
            <p className="kicker">
              <span className="kicker__no">Chapter {s.chapter}</span>
              <span className="kicker__text">{s.kicker}</span>
            </p>
            <h2 id={`scene-${s.id}`} className="scene__title t-display">
              {s.title}
            </h2>
            <p className="scene__text">{s.text}</p>
            {s.figures.length > 0 && (
              <dl className="scene__figures">
                {s.figures.map((f) => (
                  <div key={f.label}>
                    <dd className="t-figure">
                      <Count to={f.to} digits={f.digits} /> <small>{f.unit}</small>
                    </dd>
                    <dt>{f.label}</dt>
                  </div>
                ))}
              </dl>
            )}
            <a className="scene__link" {...follow(s.link.route)}>
              {s.link.label} <Arrow />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

const W = 1000;
const H = Math.round((W * (MAP_BOUNDS.latMax - MAP_BOUNDS.latMin)) / 360);
const px = (lon: number) => ((lon + 180) / 360) * W;
const py = (lat: number) => ((MAP_BOUNDS.latMax - lat) / (MAP_BOUNDS.latMax - MAP_BOUNDS.latMin)) * H;
const NEPAL = { x: px(84.1), y: py(28.3) };

/** Dotted world map that closes in on Nepal. Its dots are computed shortly before it is seen. */
function NepalMap() {
  const box = useRef<HTMLDivElement>(null);
  const [dots, setDots] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        setDots(
          buildDotGrid()
            .map((d) => `M${px(d.lon).toFixed(1)} ${py(d.lat).toFixed(1)}h0`)
            .join(''),
        );
      },
      { rootMargin: '200% 0px' },
    );
    const view = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    near.observe(el);
    view.observe(el);
    return () => {
      near.disconnect();
      view.disconnect();
    };
  }, []);
  return (
    <div className={`nepal ${seen ? 'is-seen' : ''}`} ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="World map with Nepal marked">
        <g className="nepal__world" style={{ transformOrigin: `${NEPAL.x}px ${NEPAL.y}px` }}>
          {dots && <path d={dots} />}
        </g>
        <g transform={`translate(${NEPAL.x} ${NEPAL.y})`} className="nepal__pin">
          <circle r="26" />
          <circle r="26" />
          <circle r="7" className="nepal__dot" />
        </g>
      </svg>
      <p className="nepal__label t-display" style={{ left: `${(NEPAL.x / W) * 100}%`, top: `${(NEPAL.y / H) * 100}%` }}>
        {COMPANY.country}
      </p>
    </div>
  );
}

function AfterTheSale() {
  return (
    <section className="after" id="after" aria-labelledby="after-title">
      <div className="after__inner">
        <div className="after__copy">
          <p className="kicker">
            <span className="kicker__no">Chapter {AFTER.chapter}</span>
            {AFTER.kicker}
          </p>
          <h2 id="after-title" className="after__title t-display">
            {AFTER.title}
          </h2>
          <p className="after__text">{AFTER.text}</p>
          <ul className="after__services">
            {COMPANY.services.map((s) => (
              <li key={s.id}>{s.name}</li>
            ))}
          </ul>
        </div>
        <NepalMap />
        <div className="doors">
          <Door brand="forma" text="Cranes, backhoe loader and soil compactor" more="See the machines" />
          <Door brand="ace" text={BRANDS.ace.headline[1]} more="See the tractors" />
        </div>
      </div>
    </section>
  );
}

function Door({ brand, text, more }: { brand: BrandId; text: string; more: string }) {
  return (
    <a className="door" {...follow({ page: 'brand', brand })}>
      <LoopPicture name={`door-${brand}`} className="door__machine" width={900} height={640} />
      <span className="door__words">
        <Logo brand={brand} />
        <span className="door__text">{text}</span>
        <span className="door__more">
          {more} <Arrow />
        </span>
      </span>
    </a>
  );
}
