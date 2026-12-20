import React from 'react';
import { useLang } from '@/lib/lang.jsx';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';

const COPY = {
  zh: {
    eyebrow: 'TERMINAL DETECTIVE · HOME DIRECTION LAB',
    title: '四种首页场景方向',
    subtitle: '每个方案都由可运动的空间、人物和灯光组成。开始调查被放进场景里，不再依赖信封检查提示。',
    hint: '候选方案只展示视觉与动效，不会修改案件进度。',
    choose: '首页候选',
    live: 'LIVE SCENE',
    scene: '动态场景',
  },
  en: {
    eyebrow: 'TERMINAL DETECTIVE · HOME DIRECTION LAB',
    title: 'FOUR HOME SCENE DIRECTIONS',
    subtitle: 'Every direction is built from moving space, character and light. Start investigation lives inside the scene without an envelope prompt.',
    hint: 'These candidates show presentation only and never change case progress.',
    choose: 'HOME CANDIDATES',
    live: 'LIVE SCENE',
    scene: 'DYNAMIC SCENE',
  },
};

const STYLES = [
  {
    id: 'desk', number: '01', accent: '#d8aa60', name: '案发现场桌面', en: 'FORENSIC DESK', type: '暖灯 · 案件夹 · 人物入场', typeEn: 'WARM LAMP · CASE FOLDER · WALK-IN',
    desc: '侦探从窗边走到桌前，台灯随着呼吸明暗变化。案件夹本身就是开始调查入口。',
    descEn: 'The detective walks from the window to the desk while the lamp breathes. The case folder becomes the investigation entry.',
    entry: '打开案件夹', entryEn: 'OPEN CASE FOLDER',
  },
  {
    id: 'wall', number: '02', accent: '#c47b67', name: '侦探档案墙', en: 'CASEBOARD WALL', type: '照片 · 红线 · 关系图', typeEn: 'PHOTOS · RED THREAD · LINKS',
    desc: '照片、指纹和红线构成一个会呼吸的案件关系图。侦探走近中央档案卡，调查从墙面展开。',
    descEn: 'Photos, fingerprints and red thread form a breathing case map. The detective approaches the central dossier card to begin.',
    entry: '解锁档案', entryEn: 'UNLOCK DOSSIER',
  },
  {
    id: 'street', number: '03', accent: '#8eb7b5', name: '雨夜街角观察点', en: 'RAIN OBSERVATION POST', type: '路灯 · 雨幕 · 封锁线', typeEn: 'STREETLIGHT · RAIN · CORDON',
    desc: '风衣侦探在雨幕中缓慢移动，路灯和远处车灯扫过湿地。进入现场牌就是开始调查。',
    descEn: 'A trench-coat detective moves through rain as streetlight and passing headlights sweep the wet ground. The scene sign starts the case.',
    entry: '进入现场', entryEn: 'ENTER SCENE',
  },
  {
    id: 'lab', number: '04', accent: '#9c9ce2', name: '证据实验台', en: 'EVIDENCE LAB', type: '紫外灯 · 扫描 · 时间轴', typeEn: 'UV LIGHT · SCAN · TIMELINE',
    desc: '手部调整放大镜，紫外灯从冷蓝变为紫色，扫描光沿证据卡移动。启动重建嵌在控制台里。',
    descEn: 'A hand adjusts the magnifier as UV light shifts from blue to violet. A scan travels across the evidence card and launches reconstruction.',
    entry: '启动案件重建', entryEn: 'START RECONSTRUCTION',
  },
];

function SceneElements({ id }) {
  if (id === 'desk') {
    return <>
      <div className="td-home-style-desk-wall" />
      <div className="td-home-style-desk-window"><i /><i /><i /></div>
      <div className="td-home-style-desk-shelf"><b /><b /><b /><b /></div>
      <div className="td-home-style-desk-surface"><i /><b /><em /></div>
      <div className="td-home-style-desk-lamp"><i /><b /></div>
      <div className="td-home-style-desk-folder"><span>CASE 07</span><i /><b /><em /></div>
      <div className="td-home-style-character td-home-style-character-desk"><i /><b /><span /><em /></div>
      <div className="td-home-style-desk-clues"><span>FINGERPRINT</span><span>23:47</span><span>SEAL A-2</span></div>
    </>;
  }
  if (id === 'wall') {
    return <>
      <div className="td-home-style-wall-grid" />
      <div className="td-home-style-board-pin td-home-style-board-pin-a" /><div className="td-home-style-board-pin td-home-style-board-pin-b" /><div className="td-home-style-board-pin td-home-style-board-pin-c" />
      <div className="td-home-style-photo td-home-style-photo-a"><i /><b /><span>WITNESS</span></div>
      <div className="td-home-style-photo td-home-style-photo-b"><i /><b /><span>LOCATION</span></div>
      <div className="td-home-style-photo td-home-style-photo-c"><i /><b /><span>OBJECT 07</span></div>
      <div className="td-home-style-thread td-home-style-thread-a" /><div className="td-home-style-thread td-home-style-thread-b" /><div className="td-home-style-thread td-home-style-thread-c" />
      <div className="td-home-style-dossier"><small>ACTIVE CASE</small><strong>07 / RAIN LETTER</strong><span>CONNECTING EVIDENCE</span><i /></div>
      <div className="td-home-style-character td-home-style-character-wall"><i /><b /><span /><em /></div>
      <div className="td-home-style-wall-stamp">EVIDENCE MAP<br /><b>LIVE</b></div>
    </>;
  }
  if (id === 'street') {
    return <>
      <div className="td-home-style-street-sky" /><div className="td-home-style-street-building td-home-style-street-building-a" /><div className="td-home-style-street-building td-home-style-street-building-b" />
      <div className="td-home-style-street-neon"><span>07</span><b>CASE</b></div>
      <div className="td-home-style-street-lamp"><i /><b /><span /></div>
      <div className="td-home-style-street-ground"><i /><i /><i /></div>
      <div className="td-home-style-street-cordon"><span /><span /><span /></div>
      <div className="td-home-style-character td-home-style-character-street"><i /><b /><span /><em /></div>
      <div className="td-home-style-street-entry"><small>CRIME SCENE</small><strong>ENTER</strong><i /></div>
      <div className="td-home-style-street-data"><span>WIND 03</span><span>RAIN 78%</span><span>GRID 45-07</span></div>
    </>;
  }
  return <>
    <div className="td-home-style-lab-wall" /><div className="td-home-style-lab-grid" />
    <div className="td-home-style-lab-tray"><i /><b /><span /><em /></div>
    <div className="td-home-style-lab-card"><small>EVIDENCE A-2</small><strong>FIBER TRACE</strong><i /><i /><i /><span>23:47:12</span></div>
    <div className="td-home-style-lab-lamp"><i /><b /><span /></div>
    <div className="td-home-style-character td-home-style-character-lab"><i /><b /><span /><em /></div>
    <div className="td-home-style-lab-scan" /><div className="td-home-style-lab-timeline"><i /><i /><i /><i /><span>00:12</span><span>23:47</span><span>04:05</span></div>
    <div className="td-home-style-lab-console"><small>RECONSTRUCTION CONTROL</small><strong>READY</strong><b>▶</b></div>
  </>;
}

function HomeStyleScene({ style, copy, reducedMotion }) {
  const sceneStyle = /** @type {any} */ ({ '--home-accent': style.accent });
  return (
    <div className={`td-home-style-scene td-home-style-${style.id}`} style={sceneStyle} data-motion-reduced={reducedMotion}>
      <div className="td-home-style-world"><SceneElements id={style.id} /></div>
      <div className="td-home-style-rain" aria-hidden="true" />
      <div className="td-home-style-light" aria-hidden="true" />
      <div className="td-home-style-vignette" aria-hidden="true" />
      <div className="td-home-style-scene-hud"><span><i />{copy.live}</span><b>{style.number}</b></div>
      <div className="td-home-style-entry" aria-hidden="true"><small>{copy.scene}</small><strong>{copy.lang === 'zh' ? style.entry : style.entryEn}</strong><i>↗</i></div>
    </div>
  );
}

function StyleCard({ style, copy, lang, reducedMotion }) {
  const cardStyle = /** @type {any} */ ({ '--home-accent': style.accent });
  return <article className="td-home-style-card" style={cardStyle}>
    <HomeStyleScene style={style} copy={{ ...copy, lang }} reducedMotion={reducedMotion} />
    <div className="td-home-style-card-copy"><div className="td-home-style-card-heading"><span>{style.number}</span><div><h2>{lang === 'zh' ? style.name : style.en}</h2><small>{lang === 'zh' ? style.type : style.typeEn}</small></div></div><p>{lang === 'zh' ? style.desc : style.descEn}</p><span className="td-home-style-card-tag">{lang === 'zh' ? style.entry : style.entryEn}</span></div>
  </article>;
}

export default function HomeStyleShowcase() {
  const { lang, setLang } = useLang();
  const { reducedMotion } = usePresentationMotion();
  const copy = { ...(COPY[lang] || COPY.zh), lang };
  return <main className="td-home-style-showcase">
    <header className="td-home-style-header"><div><span>{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.subtitle}</p></div><button type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中'}</button></header>
    <div className="td-home-style-divider"><span>{copy.choose}</span><i /><small>{copy.hint}</small></div>
    <section className="td-home-style-grid">{STYLES.map(style => <StyleCard key={style.id} style={style} copy={copy} lang={lang} reducedMotion={reducedMotion} />)}</section>
  </main>;
}

