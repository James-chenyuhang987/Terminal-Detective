import React from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';

const COPY = {
  zh: {
    eyebrow: 'TERMINAL DETECTIVE · OPENING ANIMATION LAB',
    title: '四种开场动效方向',
    subtitle: '同一案发现场，四种镜头语言。先观察四种方向，再决定最终版本。',
    hint: '预览仅展示开场表现，不会修改案件进度或调查逻辑。',
    choose: '候选方案',
    live: '实时预览',
  },
  en: {
    eyebrow: 'TERMINAL DETECTIVE · OPENING ANIMATION LAB',
    title: 'FOUR OPENING DIRECTIONS',
    subtitle: 'One crime scene, four visual languages. Review the four directions before choosing the next version.',
    hint: 'This preview changes presentation only. Case progress and investigation rules stay untouched.',
    choose: 'CANDIDATE',
    live: 'LIVE PREVIEW',
  },
};

const VARIANTS = [
  {
    id: 'dolly', number: '01', name: '镜头推进', en: 'DOLLY IN', type: '电影镜头', accent: '#e7bd6e',
    desc: '镜头从窗边缓慢靠近信封，焦点在手与蜡封之间呼吸。',
    descEn: 'A slow dolly moves from the window toward the sealed letter, breathing focus between hand and wax.',
  },
  {
    id: 'breath', number: '02', name: '人物呼吸', en: 'LIVING PORTRAIT', type: '人物表现', accent: '#b9d4d1',
    desc: '侦探肩背、手腕和灯光同步起伏，让静止画面像正在呼吸。',
    descEn: 'Shoulders, wrist and lamp light share one restrained rhythm, giving the detective a living presence.',
  },
  {
    id: 'reveal', number: '03', name: '线索显影', en: 'EVIDENCE REVEAL', type: '线索叙事', accent: '#e6a35f',
    desc: '一道扫描光掠过桌面，信封、蜡封和案件编号依次显影。',
    descEn: 'A scanning beam crosses the desk and reveals the envelope, wax seal and case number in sequence.',
  },
  {
    id: 'terminal', number: '04', name: '终端入侵', en: 'TERMINAL BREACH', type: '赛博调查', accent: '#76c8c1',
    desc: '雨幕后叠入幽灵行者式终端干扰，案件信息像被破解一样出现。',
    descEn: 'Ghostrunner-like terminal interference cuts through the rain as the case data is decrypted.',
  },
];

function VariantScene({ variant, liveLabel }) {
  const { reducedMotion } = usePresentationMotion();
  const sceneStyle = /** @type {any} */ ({ '--variant-accent': variant.accent });
  return (
    <div className={`td-opening-scene td-opening-scene-${variant.id}`} style={sceneStyle} data-motion-reduced={reducedMotion}>
      <div className="td-opening-art" aria-hidden="true">
        <div className="td-opening-wall" />
        <div className="td-opening-window"><i /><i /><i /></div>
        <div className="td-opening-city"><i /><i /><i /><i /></div>
        <div className="td-opening-desk"><i /><b /><span /></div>
        <div className="td-opening-lamp"><i /><b /></div>
        <div className="td-opening-character"><i /><b /><span /><em /></div>
        <div className="td-opening-envelope"><small>CASE 07</small><i /><b /><span /></div>
        <div className="td-opening-seal" />
      </div>
      <div className="td-opening-color-wash" aria-hidden="true" />
      <div className="td-opening-rain" aria-hidden="true" />
      <div className="td-opening-lamp-glow" aria-hidden="true" />
      <div className="td-opening-focus" aria-hidden="true" />
      <div className="td-opening-scan" aria-hidden="true" />
      <div className="td-opening-terminal-noise" aria-hidden="true" />
      <div className="td-opening-mini-hud"><span><i />{liveLabel}</span><b>{variant.number}</b></div>
      {variant.id === 'terminal' && <div className="td-opening-code" aria-hidden="true"><span>CASE_CHANNEL // 07</span><span>SEAL_STATUS: UNKNOWN</span><span>TRACE: WINDOW_23:47</span></div>}
      {variant.id === 'reveal' && <div className="td-opening-reveal-copy" aria-hidden="true"><span>01</span><span>02</span><span>03</span></div>}
    </div>
  );
}

function VariantCard({ variant, copy, lang }) {
  return (
    <article className={`td-opening-card td-opening-card-${variant.id}`}>
      <VariantScene variant={variant} liveLabel={copy.live} />
      <div className="td-opening-card-copy">
        <div className="td-opening-card-heading"><span className="td-opening-number">{variant.number}</span><div><h2>{lang === 'zh' ? variant.name : variant.en}</h2><small>{lang === 'zh' ? variant.en : variant.type}</small></div><Icon name="play" size={16} /></div>
        <p>{lang === 'zh' ? variant.desc : variant.descEn}</p>
        <span className="td-opening-card-type">{lang === 'zh' ? variant.type : variant.name}</span>
      </div>
    </article>
  );
}

export default function OpeningVariantShowcase() {
  const { lang, setLang } = useLang();
  const copy = COPY[lang] || COPY.zh;
  return (
    <main className="td-opening-showcase">
      <header className="td-opening-header"><div><span className="td-opening-eyebrow">{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.subtitle}</p></div><button className="td-opening-lang" type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中'}</button></header>
      <div className="td-opening-divider"><span>{copy.choose}</span><i /><small>{copy.hint}</small></div>
      <section className="td-opening-grid">{VARIANTS.map(variant => <VariantCard key={variant.id} variant={variant} copy={copy} lang={lang} />)}</section>
    </main>
  );
}
