import React, { useEffect, useId, useRef } from 'react';
import { useLang } from '@/lib/lang.jsx';
import StoryModeControl from '@/components/game/theater/StoryModeControl';

export default function StoryModeChooser({ onConfirm, onCancel, busy = false, error = '' }) {
  const { lang } = useLang();
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    // Native modal dialogs contain keyboard focus and make the landing page inert.
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="td-story-mode-chooser" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); onCancel(); }}
      style={{
        width: 'min(560px, calc(100vw - 28px))', maxHeight: 'calc(100dvh - 32px)',
        margin: 'auto', padding: 'clamp(16px, 4vw, 28px)', overflowY: 'auto',
        border: '1px solid #c5a66f80', borderRadius: 16, color: '#e6dfcf',
        background: 'linear-gradient(155deg, #102333, #040a14)',
        boxShadow: '0 24px 90px #000b', fontFamily: 'monospace',
      }}>
      <form onSubmit={event => { event.preventDefault(); if (!busy) onConfirm('theater'); }}>
        <div style={{ color: '#a5c8c0', fontSize: '.65rem', letterSpacing: '.15em' }}>TERMINAL DETECTIVE · 3D STORY</div>
        <h2 id={titleId} style={{ margin: '12px 0', fontSize: 'clamp(1.2rem, 4vw, 1.6rem)' }}>
          {lang === 'zh' ? '确认你的侦探体验' : 'Confirm your detective experience'}
        </h2>
        <p id={descriptionId} style={{ color: '#b3c4d6', lineHeight: 1.8, fontSize: '.75rem', margin: '0 0 20px' }}>
          {lang === 'zh'
            ? '本版本统一使用 3D 场景叙事。确认后读取档案、注册身份并进入案件现场，旧设置会自动迁移。'
            : 'This version uses the 3D story scene. Confirm before loading your profile, registering or entering Home. Legacy presentation settings migrate automatically.'}
        </p>
        <StoryModeControl disabled={busy} />
        {error && <p role="alert" style={{ color: '#dda29a', fontSize: '.75rem', lineHeight: 1.7 }}>{error}</p>}
        <p role="status" aria-live="polite" style={{ minHeight: 22, margin: '12px 0', color: '#a5c8c0', fontSize: '.7rem' }}>
          {busy ? (lang === 'zh' ? '正在读取侦探档案…' : 'Loading detective profile…') : ''}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="td-ui-button" onClick={onCancel} style={{
            flex: 1, minHeight: 44, padding: 12, border: '1px solid #7aacc566', borderRadius: 8,
            background: 'transparent', color: '#c4d6e7', cursor: 'pointer',
          }}>{lang === 'zh' ? '取消 / 返回' : 'Cancel / Back'}</button>
          <button type="submit" className="td-ui-button td-button-primary" disabled={busy} aria-busy={busy} style={{
            flex: 1, minHeight: 44, padding: 12, borderRadius: 8,
            cursor: busy ? 'wait' : 'pointer', opacity: busy ? .6 : 1,
          }}>{lang === 'zh' ? (error ? '确认并重试' : '进入 3D 剧情') : (error ? 'Confirm & retry' : 'Enter 3D story')}</button>
        </div>
      </form>
      <style>{`.td-story-mode-chooser::backdrop{background:rgba(0,4,12,.84);backdrop-filter:blur(6px)}.td-story-mode-chooser :focus-visible,.td-story-mode-control :focus-visible{outline:3px solid #c5a66f;outline-offset:4px}`}</style>
    </dialog>
  );
}
