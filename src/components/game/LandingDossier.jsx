import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Case_Data_Lvl_01, localizeCase } from '@/game/caseData';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import './theater/officePaper.css';

const PHOTOS = [
  { zh: '雨夜里的案发大楼', en: 'The tower in the rain' },
  { zh: '电梯厅的监控画面', en: 'Elevator lobby surveillance' },
  { zh: '47 层套房内的数据中心', en: 'Data center in the 47th-floor suite' },
  { zh: '地上散落的芯片碎片', en: 'Chip fragments on the floor' },
];

function PhotoViewer({ lang, index, turn }) {
  const zh = lang === 'zh';
  return (
    <figure className="td-office-photos">
      <div className="td-office-print" style={{
        backgroundPosition: (index % 2) * 100 + '% ' + Math.floor(index / 2) * 100 + '%',
      }} />
      <figcaption>
        <button type="button" onClick={() => turn(-1)} aria-label={zh ? '上一张' : 'Previous photo'}>←</button>
        <span aria-live="polite" aria-atomic="true">
          <small>0{index + 1} / 0{PHOTOS.length}</small>
          {PHOTOS[index][lang]}
        </span>
        <button type="button" onClick={() => turn(1)} aria-label={zh ? '下一张' : 'Next photo'}>→</button>
      </figcaption>
    </figure>
  );
}

function CaseMap({ file }) {
  const zones = file.zone_layout;
  return (
    <div className="td-office-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {file.zone_connections.map(([from, to]) => (
          <line key={from + to} x1={zones[from].x} y1={zones[from].y}
            x2={zones[to].x} y2={zones[to].y} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {Object.entries(zones).map(([id, zone]) => (
        <div key={id} className={id === file.initial_zone ? 'is-origin' : ''}
          style={{ left: zone.x + '%', top: zone.y + '%' }}>
          <strong>{zone.label}</strong>
          <small>{zone.sublabel}</small>
        </div>
      ))}
    </div>
  );
}

export default function LandingDossier({ panel, onClose }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const file = localizeCase(Case_Data_Lvl_01, lang);
  const dialog = useRef(null);
  const titleId = useId();
  const map = panel === 'map';
  const [photo, setPhoto] = useState(panel === 'photos' ? 0 : null);
  const photos = photo !== null;
  const photoLabel = zh ? '现场照片' : 'Scene photos';
  const turn = delta => setPhoto(i => (i + delta + PHOTOS.length) % PHOTOS.length);
  useLayoutEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog className="td-office-paper" aria-labelledby={titleId} ref={dialog}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (!photos || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        turn(event.key === 'ArrowRight' ? 1 : -1);
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <article>
        <button className="td-office-close" type="button" onClick={onClose} aria-label={zh ? '关闭' : 'Close'}>
          <Icon name="close" size={24} />
        </button>
        <div className="td-office-kicker">Terminal Detective &nbsp; / &nbsp; {zh ? '案件 01' : 'Case 01'}</div>
        <h2 id={titleId}>{file.title} · {photos ? photoLabel : map ? (zh ? '现场地图' : 'Scene map') : (zh ? '侦探手记' : 'Field notes')}</h2>
        {photos ? <PhotoViewer lang={lang} index={photo} turn={turn} /> : map ? <CaseMap file={file} /> : (
          <>
            <p>{file.scene.description}</p>
            <p className="td-office-memo">{zh
              ? '先去数据中心看一眼。谁最后碰过那些芯片？等拿到门禁记录，再把三个人的说法按时间排一遍。'
              : 'Start in the data center. Who last touched those chips? Once I have the access log, I can put all three accounts on a timeline.'}</p>
            <button type="button" className="td-office-attachment" onClick={() => {
              setPhoto(0);
              dialog.current.querySelector('.td-office-close').focus();
            }}>{photoLabel} × {PHOTOS.length} →</button>
          </>
        )}
        {!photos && <p className="td-office-tip">{zh
          ? '拖动调整视角，用方向键或 WASD 移动。靠近目标后，按 E 或点按互动按钮。'
          : 'Drag to look around. Move with the arrows or WASD, then press E or tap to interact.'}</p>}
      </article>
    </dialog>
  );
}
