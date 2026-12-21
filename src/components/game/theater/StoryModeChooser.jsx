import React, { useEffect, useId, useRef } from 'react';
import { useLang } from '@/lib/lang.jsx';
import './officePaper.css';

export default function StoryModeChooser({ onConfirm, onCancel, busy = false, error = '', preview = false }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    // Native modal dialogs contain keyboard focus and make the landing page inert.
    dialog?.showModal();
    // The browser focuses the first action, which can scroll past the letter on short screens.
    if (dialog) dialog.scrollTop = 0;
    return () => {
      dialog?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="td-office-paper td-story-mode-chooser" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId}
      onKeyDown={event => {
        // A held shortcut can repeat on the newly focused "Put letter down" button.
        if (event.repeat && event.key === ' ') event.preventDefault();
      }}
      onCancel={event => { event.preventDefault(); onCancel(); }}>
      <form onSubmit={event => { event.preventDefault(); if (!busy) onConfirm('theater'); }}>
        <div className="td-office-kicker">{zh ? '密函' : 'Confidential'} &nbsp; / &nbsp; 2157 &nbsp; / &nbsp; 47F</div>
        <h2 id={titleId}>{zh ? '侦探阁下，' : 'Dear Detective,'}</h2>
        <p id={descriptionId}>{zh
          ? '雨声盖过脚步，门禁记下三个名字。\n\n今夜，维克多·赵被发现死在四十七层的数据中心。案发前一小时，这三个人都进过他的房间。\n\n随信附上地图和手记。请带上你的探员，替我还原那一小时。'
          : 'The rain swallowed the footsteps. The door log kept three names.\n\nTonight, Victor Zhao was found dead in his data center on the 47th floor. All three visitors entered his suite in the hour before his death.\n\nI’ve enclosed a map and my notes. Take your team and piece that hour back together.'}</p>
        <p className="td-office-signature">
          {zh ? '皇家侦探署' : 'Royal Detective Bureau'}
          <span aria-hidden="true">TD</span>
        </p>
        <p className="td-office-tip">{preview
          ? (zh ? '序幕预览 · 不读取或修改云端档案' : 'Prelude preview · No cloud saves are accessed.')
          : (zh ? '接受委托后读取侦探档案，可自行选案。' : 'Accept to load your detective profile and choose a case.')}</p>
        {error && <p role="alert">{error}</p>}
        <p role="status" aria-live="polite">
          {busy ? (zh ? '正在读取侦探档案…' : 'Loading detective profile…') : ''}
        </p>
        <div className="td-office-actions">
          <button type="button" onClick={onCancel}>{zh ? '放回桌面' : 'Put letter down'}</button>
          <button type="submit" disabled={busy} aria-busy={busy}>
            {zh ? (error ? '确认并重试' : '接受委托') : (error ? 'Confirm & retry' : 'Accept case')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
