import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';
import OfficeStage from './office/OfficeStage.jsx';
import './gameLanding.css';

const LandingDossier = lazy(() => import('./LandingDossier.jsx'));

const OPEN_LETTER_MS = 1640;

const COPY = {
  zh: {
    chapter: '序幕', title: '终端神探', episode: '雨落四十七层', address: '侦探亲启',
    start: '开始调查', photos: '现场照片', loading: '读取中…', saves: '案件存档', notes: '手记', map: '地图',
    bureau: '皇家侦探署', time: '本地时间', language: 'Switch to English',
    objects: { map: '证据板 · 现场地图', notes: '指纹终端 · 侦探手记', photos: '查看现场照片' },
  },
  en: {
    chapter: 'Prelude', title: 'Terminal Detective', episode: 'Rain on the 47th Floor', address: 'Private',
    start: 'Start investigation', photos: 'Scene photos', loading: 'Loading…', saves: 'Saved cases', notes: 'Notes', map: 'Map',
    bureau: 'Royal Detective Bureau', time: 'Local time', language: '切换到中文',
    objects: { map: 'Evidence board · Scene map', notes: 'Fingerprint scanner · Field notes', photos: 'View scene photos' },
  },
};

function BureauBadge({ label }) {
  return (
    <p className="td-office-bureau">
      <svg viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">
        <circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M12 15 15 7.8q.5-1.3 2-.9l4 1 3.3-.8q1.3-.4 1.8 1l2 6.9q-8-1.3-16 0Z" />
        <path d="M6 18q14-4.2 28 0-12 2.8-28 0Zm8.2 2.4h11.6l-1.1 4-4.7 4.3-4.7-4.3Z" />
        <path d="m8.5 30.4 5.4-3.1-3.2-4.7 3.1.9L19 34l-10.5-3.6Zm23 0-5.4-3.1 3.2-4.7-3.1.9L21 34l10.5-3.6Z" />
      </svg>
      <span>{label}</span>
    </p>
  );
}

function LiveClock({ label }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const sync = () => {
      window.clearTimeout(timer);
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(sync, 1000 - current.getMilliseconds());
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  const h = now.getHours(), m = now.getMinutes(), s = now.getSeconds();
  const value = [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
  return (
    <time className="td-office-clock" dateTime={value} aria-label={label + ' ' + value}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="14.5" />
        <path d="M16 16V9" transform={'rotate(' + (h * 30 + m / 2) + ' 16 16)'} />
        <path d="M16 16V5" transform={'rotate(' + (m * 6 + s / 10) + ' 16 16)'} />
        <path d="M16 19V4" stroke="#f2bc70" strokeWidth="1" transform={'rotate(' + s * 6 + ' 16 16)'} />
      </svg>
      <span>{value.slice(0, 5)}<small>{value.slice(5)}</small></span>
    </time>
  );
}

function Letter({ busy, onStart, copy, covered, onFocus }) {
  useEffect(() => {
    if (busy || covered) return undefined;
    const inspect = event => {
      if (event.defaultPrevented) return;
      const space = event.key === ' ' || event.code === 'Space' || event.key === 'Spacebar';
      if (!space && event.key !== 'e' && event.key !== 'E') return;
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || (space && event.shiftKey)) {
        // A focused button would otherwise send a native click on Space release.
        if (space && event.target?.matches?.('.td-office-letter')) event.preventDefault();
        return;
      }
      if (document.querySelector('dialog[open]') ||
        event.target?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]')) return;
      // Space belongs to the focused control when tabbing through the office.
      if (space && event.target?.closest?.('button:not(.td-office-letter),a[href],summary,[role="button"]')) return;
      event.preventDefault();
      if (!event.repeat) onStart();
    };
    window.addEventListener('keydown', inspect);
    return () => window.removeEventListener('keydown', inspect);
  }, [busy, covered, onStart]);

  return (
    <button className="td-office-letter" type="button" onClick={onStart} disabled={busy}
      onPointerEnter={() => onFocus(true)} onPointerLeave={() => onFocus(false)}
      onFocus={() => onFocus(true)} onBlur={() => onFocus(false)}
      aria-label={copy.start + ' · ' + copy.address} aria-busy={busy} aria-keyshortcuts="Space E" aria-haspopup="dialog">
      <span className="td-office-seal" aria-hidden="true" />
      <span className="td-office-prompt">
        <span className="td-office-keys" aria-hidden="true"><kbd>Space</kbd>/<kbd>E</kbd></span>
        {busy ? copy.loading : copy.start}
      </span>
    </button>
  );
}

export default function GameLanding({ busy = false, error = '', onStart, onOpenSaves = null, obscured = false, narrating = false }) {
  const { lang, setLang } = useLang();
  const { reducedMotion, foreground, motionEnabled } = usePresentationMotion();
  const [panel, setPanel] = useState(null);
  const [ready, setReady] = useState(null);
  const [focus, setFocus] = useState(false);
  const [opening, setOpening] = useState(false);
  const copy = COPY[lang];
  const covered = Boolean(panel || obscured);
  const inspect = () => {
    if (opening || covered || busy || narrating) return;
    if (ready && motionEnabled) setOpening(true);
    else onStart();
  };

  useEffect(() => {
    if (!opening) return undefined;
    const finish = window.setTimeout(() => {
      setOpening(false);
      setFocus(false);
      if (!covered && !busy) onStart();
    }, motionEnabled ? OPEN_LETTER_MS : 0);
    return () => window.clearTimeout(finish);
  }, [opening, covered, busy, motionEnabled, onStart]);
  return (
    <main className="td-page-shell td-landing td-office" lang={lang === 'zh' ? 'zh-CN' : 'en'}
      aria-label="Terminal Detective" data-narrating={narrating} data-motion-reduced={reducedMotion} data-motion-paused={!foreground || covered}>
      <header className="td-office-header">
        <div className="td-office-bar">
          <BureauBadge label={copy.bureau} />
          <LiveClock label={copy.time} />
        </div>
        <div className="td-office-heading">
          <h1><span className="td-sr-only">{copy.title}</span></h1>
          <p className="td-office-episode">
            <span>{copy.chapter}</span>
            {copy.episode}
          </p>
        </div>
      </header>
      <div className="td-office-scene" data-ready={ready} data-opening={opening || obscured}>
        <OfficeStage play={motionEnabled && !covered} reduced={reducedMotion}
          address={copy.address} focus={focus} openingMs={opening ? OPEN_LETTER_MS : 0} onReady={setReady} />
        <Letter busy={busy} covered={covered || narrating} onStart={inspect} copy={copy} onFocus={setFocus} />
        {ready && ['map', 'notes', 'photos'].map(item => (
          <button key={item} type="button" aria-label={copy.objects[item]} aria-haspopup="dialog"
            disabled={opening || busy} onClick={() => setPanel(item)}
            className={'td-office-object is-' + item}>
            <span>{copy[item]}</span>
          </button>
        ))}
      </div>
      {error && <p className="td-landing-start-error" role="alert">{error}</p>}
      <footer className="td-office-tools">
        {onOpenSaves && (
          <button type="button" className="td-office-saves" onClick={onOpenSaves} disabled={busy || opening}>
            <svg viewBox="0 0 36 32" aria-hidden="true"><path d="M3 10V4h12l3 3h15v3M1.5 11h33v19h-33Z" /></svg>
            {copy.saves}
          </button>
        )}
        <button type="button" aria-haspopup="dialog" disabled={opening} onClick={() => setPanel('notes')}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path d="m3 28 11-25 20 3-11 25-20-3q-3 4 1 5l21 2 10-23-3-1M15 9l10 1.5M14 12l5 .8" />
          </svg>
          {copy.notes}
        </button>
        <button type="button" aria-haspopup="dialog" disabled={opening} onClick={() => setPanel('map')}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <path d="m9 11-7 3v20l8-4 11 4 13-4V9l-5 2M25 9c0 5-7 12-7 12S11 14 11 9a7 7 0 0 1 14 0Z" />
          </svg>
          {copy.map}
        </button>
        <button className="td-office-language" type="button" aria-label={copy.language}
          onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中'}</button>
      </footer>
      {panel && (
        <Suspense fallback={<span className="td-office-loading" role="status"><Icon name="clock" /> {copy.loading}</span>}>
          <LandingDossier panel={panel} onClose={() => setPanel(null)} />
        </Suspense>
      )}
    </main>
  );
}
