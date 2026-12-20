import React, { useEffect, useRef, useState } from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';
import LandingDetectiveModel from '@/components/game/LandingDetectiveModel.jsx';

const CASE_COPY = {
  zh: {
    caseNo: '案件 07', title: '雨夜来信', subtitle: '现场重建已就绪', live: '现场记录 · 雨势增强', clue: '线索', clueCount: '2/6', note: '手记', map: '地图', launchLabel: '案件档案已锁定', launchAction: '开始调查', launchHint: '选择案件 · 独立存档 · 自动保存', resume: '进度保存库 · 继续游玩', brand: 'TERMINAL DETECTIVE', secure: '安全连接', status: '调查终端在线', timeLabel: '本地时间',
  },
  en: {
    caseNo: 'CASE 07', title: 'LETTER IN THE RAIN', subtitle: 'Scene reconstruction ready', live: 'FIELD LOG · RAIN INTENSIFYING', clue: 'CLUES', clueCount: '2/6', note: 'NOTES', map: 'MAP', launchLabel: 'CASE FILE LOCKED', launchAction: 'START INVESTIGATION', launchHint: 'CHOOSE A CASE · SEPARATE SAVE · AUTO SAVE', resume: 'SAVE LIBRARY · CONTINUE', brand: 'TERMINAL DETECTIVE', secure: 'SECURE LINK', status: 'INVESTIGATION ONLINE', timeLabel: 'LOCAL TIME',
  },
};

function RainOverlay() {
  const canvasRef = useRef(null);
  const { motionEnabled } = usePresentationMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let drops = [];
    let raf = 0;
    let last = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.max(90, Math.floor(width / 10));
      drops = Array.from({ length: count }, () => ({ x: Math.random() * width, y: Math.random() * height, length: 8 + Math.random() * 18, speed: 430 + Math.random() * 260, opacity: 0.08 + Math.random() * 0.18 }));
    };

    const draw = (time) => {
      const delta = Math.min(0.04, (time - last) / 1000 || 0.016);
      last = time;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      drops.forEach((drop) => {
        drop.y += drop.speed * delta;
        drop.x -= drop.speed * delta * 0.06;
        if (drop.y > height + 30) {
          drop.y = -drop.length;
          drop.x = Math.random() * width;
        }
        ctx.strokeStyle = `rgba(205, 220, 225, ${drop.opacity})`;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - 2, drop.y + drop.length);
        ctx.stroke();
      });
      raf = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    if (motionEnabled) raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [motionEnabled]);

  return <canvas className="td-cinematic-rain" ref={canvasRef} aria-hidden="true" />;
}

function LiveClock({ label }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const value = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return <div className="td-cinematic-clock" aria-label={`${label} ${value}`}><Icon name="clock" size={24} /><span>{value}</span></div>;
}

function LanguageButton() {
  const { lang, setLang } = useLang();
  return <button className="td-cinematic-lang" type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中'}</button>;
}

function LandingWorld() {
  return (
    <div className="td-cinematic-backdrop" aria-hidden="true">
      <div className="td-cinematic-wall" />
      <div className="td-cinematic-window"><i /><b /><span /><em /></div>
      <div className="td-cinematic-city"><i /><i /><i /><i /><i /></div>
      <div className="td-cinematic-desk"><span className="td-cinematic-desk-edge" /><span className="td-cinematic-desk-leg td-cinematic-desk-leg-a" /><span className="td-cinematic-desk-leg td-cinematic-desk-leg-b" /></div>
      <div className="td-cinematic-lamp"><i /><b /><span /></div>
      <div className="td-cinematic-paper td-cinematic-paper-b"><i /><b /><span /></div>
      <div className="td-cinematic-letter">
        <span className="td-cinematic-letter-header">TERMINAL DETECTIVE · CASE 07</span>
        <strong className="td-cinematic-letter-title">RAIN LETTER</strong>
        <i className="td-cinematic-letter-line td-cinematic-letter-line-a" />
        <i className="td-cinematic-letter-line td-cinematic-letter-line-b" />
        <i className="td-cinematic-letter-line td-cinematic-letter-line-c" />
        <b className="td-cinematic-letter-seal">TD</b>
        <em className="td-cinematic-letter-glint" />
      </div>
      <div className="td-cinematic-magnifier"><i /><b /></div>
      <div className="td-cinematic-character">
        <svg className="td-cinematic-character-art" viewBox="0 0 320 520" role="img" aria-label="侦探人物">
          <defs>
            <linearGradient id="td-coat-main" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#384952" /><stop offset=".42" stopColor="#111a20" /><stop offset="1" stopColor="#05090c" /></linearGradient>
            <linearGradient id="td-coat-edge" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#d2a76c" stopOpacity=".72" /><stop offset=".35" stopColor="#6e5035" stopOpacity=".24" /><stop offset="1" stopColor="#080d11" stopOpacity="0" /></linearGradient>
            <linearGradient id="td-face-light" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d9a27b" /><stop offset=".52" stopColor="#855d50" /><stop offset="1" stopColor="#2e252a" /></linearGradient>
            <linearGradient id="td-hair-wet" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2b3a43" /><stop offset=".35" stopColor="#0a1117" /><stop offset="1" stopColor="#020407" /></linearGradient>
            <linearGradient id="td-leather" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#9b6940" /><stop offset=".38" stopColor="#3e281d" /><stop offset="1" stopColor="#130f10" /></linearGradient>
            <filter id="td-character-soft-shadow" x="-30%" y="-20%" width="170%" height="160%"><feGaussianBlur stdDeviation="4" /></filter>
          </defs>
          <ellipse className="td-cinematic-character-aura" cx="148" cy="248" rx="128" ry="230" />
          <ellipse className="td-cinematic-character-ground" cx="145" cy="494" rx="130" ry="17" filter="url(#td-character-soft-shadow)" />
          <g className="td-character-backpack">
            <path d="M38 279c-26 23-36 79-22 145 5 22 16 37 34 42l48-12-4-183c-20-7-39-5-56 8Z" fill="url(#td-leather)" stroke="#c3935d" strokeOpacity=".46" strokeWidth="3" />
            <path d="M28 326c17-14 40-18 64-11M30 385c16-10 36-11 58-5" fill="none" stroke="#d0a06c" strokeOpacity=".36" strokeWidth="3" />
            <path d="M29 298c20-9 39-8 57 3" fill="none" stroke="#1c1517" strokeWidth="10" />
            <circle cx="47" cy="425" r="6" fill="#d1a26a" fillOpacity=".52" />
          </g>
          <g className="td-character-body-rig">
            <path d="M99 211c18-22 39-34 66-35 31-1 60 16 78 43l47 239H62l38-247Z" fill="url(#td-coat-main)" stroke="#92714d" strokeOpacity=".5" strokeWidth="3" />
            <path d="M102 225c17 58 18 137 11 226M236 220c-19 60-17 142-7 232" fill="none" stroke="url(#td-coat-edge)" strokeWidth="5" />
            <path d="M130 190 164 278l37-87 28 16-36 95h-55l-38-98 30-14Z" fill="#0b1217" stroke="#d0a36c" strokeOpacity=".46" strokeWidth="3" />
            <path d="m164 278 4 174M201 278l-31 174" fill="none" stroke="#b38758" strokeOpacity=".52" strokeWidth="3" />
            <path d="M122 344c35 15 68 15 106 0M117 385c41 13 77 14 116 0" fill="none" stroke="#d1a66c" strokeOpacity=".17" strokeWidth="2" />
            <circle cx="173" cy="312" r="6" fill="#d0a16b" fillOpacity=".7" /><circle cx="175" cy="353" r="6" fill="#d0a16b" fillOpacity=".58" /><circle cx="177" cy="394" r="6" fill="#d0a16b" fillOpacity=".48" />
          </g>
          <path className="td-character-strap" d="M65 137c43 46 82 100 119 164" fill="none" stroke="#b47e4f" strokeWidth="16" strokeLinecap="round" /><path d="M64 136c43 46 82 100 119 164" fill="none" stroke="#e0b478" strokeOpacity=".33" strokeWidth="3" />
          <rect x="129" y="235" width="37" height="20" rx="4" fill="#d2a36a" fillOpacity=".44" stroke="#efc789" strokeOpacity=".52" strokeWidth="2" transform="rotate(38 129 235)" />
          <g className="td-character-arm td-character-arm-left"><path d="M105 225c-32 23-55 70-63 120l41 13c19-43 34-78 64-101l-12-31c-12-8-20-8-30-1Z" fill="url(#td-coat-main)" stroke="#bb8a57" strokeOpacity=".42" strokeWidth="3" /></g>
          <g className="td-character-arm td-character-arm-right"><path d="M224 235c31 17 54 56 72 93l-35 23c-25-33-47-57-74-74l4-34c11-12 21-15 33-8Z" fill="url(#td-coat-main)" stroke="#c39862" strokeOpacity=".5" strokeWidth="3" /><path d="M257 319c19 12 42 21 61 32-7 15-18 24-32 29-18-10-35-20-51-34l22-27Z" fill="url(#td-face-light)" stroke="#e0b18a" strokeOpacity=".6" strokeWidth="2" /><path d="M273 342c17 5 28 11 42 20M267 349c13 9 24 17 35 27M261 356c10 10 19 18 29 27" fill="none" stroke="#f1c4a0" strokeOpacity=".72" strokeWidth="3" strokeLinecap="round" /></g>
          <g className="td-character-head">
            <path d="M128 113c-5-31 10-60 38-73 31-15 73-6 91 21 10 15 11 34 5 50l18 11-15 9 8 13-16 7c-4 25-26 42-54 43-31 1-57-17-66-43-4-12-6-25-9-38Z" fill="url(#td-face-light)" stroke="#e1b18b" strokeOpacity=".56" strokeWidth="3" />
            <path d="M118 108c-9-31 5-68 35-85 31-18 79-9 101 20-18-5-36-3-51 4-27 12-42 31-48 59-5 24-16 31-37 25Z" fill="url(#td-hair-wet)" />
            <path d="M124 91c17-31 46-51 88-45M132 66c21-27 54-40 86-28M145 51c17-23 42-31 68-21M163 42c13-16 32-23 50-17M184 38c10-11 24-16 38-11" fill="none" stroke="#8a9da3" strokeOpacity=".46" strokeWidth="5" strokeLinecap="round" />
            <path d="M147 115c11-6 23-5 33 1M188 111c10-5 21-2 28 5" fill="none" stroke="#35272b" strokeWidth="4" strokeLinecap="round" />
            <path d="M153 110c7-3 15-3 22 0M193 106c7-2 14 0 19 3" fill="none" stroke="#d7a074" strokeOpacity=".5" strokeWidth="2" />
            <path d="M169 126c-3 13-4 23 1 32l12 4" fill="none" stroke="#86574e" strokeWidth="3" strokeLinecap="round" />
            <path d="M172 158c10 5 20 4 29-2" fill="none" stroke="#6d3d3d" strokeOpacity=".86" strokeWidth="3" strokeLinecap="round" />
            <path d="M132 151c17 26 47 37 77 26" fill="none" stroke="#59363a" strokeOpacity=".62" strokeWidth="4" />
            <circle cx="159" cy="121" r="3" fill="#d8ece6" fillOpacity=".72" /><circle cx="207" cy="116" r="3" fill="#d8ece6" fillOpacity=".72" />
            <path d="M226 126c8 3 15 6 20 9-7 3-13 5-19 5" fill="none" stroke="#e0ab83" strokeOpacity=".72" strokeWidth="2" />
          </g>
          <path className="td-character-collar" d="M122 190c24 15 46 22 66 22 24 0 47-8 68-24l-17-26c-17 15-33 22-50 23-22 1-39-7-55-24l-12 29Z" fill="#0b1116" stroke="#d0a46e" strokeOpacity=".35" strokeWidth="3" />
        </svg>
      </div>
      <div className="td-cinematic-character-3d"><LandingDetectiveModel /></div>
      <div className="td-cinematic-evidence"><span>07</span><i /><b /><em /></div>
      <div className="td-cinematic-window-rain" />
      <div className="td-cinematic-light" />
      <div className="td-cinematic-vignette" />
    </div>
  );
}

function LaunchPanel({ busy, error, onClick, onOpenSaves, copy }) {
  return (
    <div className="td-cinematic-launch">
      <div className="td-cinematic-launch-copy"><span>{copy.launchLabel}</span><strong>{copy.launchAction}</strong><small>{busy ? 'SYNCING CASE FILE…' : copy.launchHint}</small></div>
      <button className="td-cinematic-start td-landing-start" type="button" onClick={onClick} disabled={busy} aria-busy={busy}><span aria-hidden="true">{busy ? '◌' : '◆'}</span><b>{busy ? 'CONNECTING…' : copy.launchAction}</b><i aria-hidden="true">↗</i></button>
      {onOpenSaves && <button className="td-cinematic-save" type="button" onClick={onOpenSaves} disabled={busy}><Icon name="archive" size={15} /> {copy.resume}</button>}
      {error && <p className="td-cinematic-error td-landing-start-error" role="alert">{error}</p>}
    </div>
  );
}

export default function GameLanding({ busy = false, error = '', onStart, onOpenSaves = null }) {
  const { lang } = useLang();
  const { reducedMotion, foreground } = usePresentationMotion();
  const copy = CASE_COPY[lang] || CASE_COPY.zh;

  return (
    <div className="td-page-shell td-landing" data-motion-reduced={reducedMotion} data-motion-paused={!foreground}>
      <main className="td-cinematic-home" data-motion-reduced={reducedMotion} data-motion-paused={!foreground}>
      <LandingWorld /><RainOverlay /><div className="td-cinematic-grain" aria-hidden="true" />
      <header className="td-cinematic-header"><div className="td-cinematic-brand"><span className="td-cinematic-brand-mark">TD</span><span>{copy.brand}</span></div><div className="td-cinematic-header-status"><span className="td-cinematic-online"><i />{copy.status}</span><span className="td-cinematic-secure"><Icon name="shield" size={13} />{copy.secure}</span><LanguageButton /></div></header>
      <section className="td-cinematic-case" aria-label={copy.title}><div className="td-cinematic-case-mark" aria-hidden="true"><span>TD</span></div><div className="td-cinematic-case-copy"><small>{copy.caseNo}</small><h1 aria-label="Terminal Detective">{copy.title}</h1><p>{copy.subtitle}</p></div></section>
      <div className="td-cinematic-live"><i />{copy.live}</div><LiveClock label={copy.timeLabel} />
      <div className="td-cinematic-clues"><Icon name="folder" size={27} /><span>{copy.clue}</span><b>{copy.clueCount}</b></div><div className="td-cinematic-utility"><span><Icon name="file" size={24} />{copy.note}</span><em /> <span><Icon name="map" size={26} />{copy.map}</span></div>
      <LaunchPanel busy={busy} error={error} onClick={onStart} onOpenSaves={onOpenSaves} copy={copy} />
      </main>
      <div className="td-legacy-landing-compat" aria-hidden="true">
        <span className="td-landing-gold-edge"><span className="td-gold-flow-text td-landing-gold-title">TERMINAL</span></span>
        <span className="td-landing-gold-edge"><span className="td-gold-flow-text td-landing-gold-title is-second">DETECTIVE</span></span>
        <span className="td-landing-gold-edge">霓虹血迹案件调查终端</span>
        <span className="td-landing-gold-edge">NEON BLOOD CASE INVESTIGATION TERMINAL</span>
        <span className="td-detective-identity td-landing-gold-edge">首席现场侦探</span>
        <span className="td-landing-gold-edge">案件档案</span>
        <span className="td-landing-gold-edge">系统情报</span>
      </div>
    </div>
  );
}
