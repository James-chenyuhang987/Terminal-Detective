import React from 'react';
import { useLang } from '@/lib/lang.jsx';
import { normalizeStoryMode } from '@/game/storyMode';

export default function StoryModeControl({ value = 'theater', disabled = false, light = false }) {
  const { lang } = useLang();
  const accent = light ? '#0b6d8a' : '#a5c8c0';
  const text = light ? '#122033' : '#e6dfcf';
  const detail = light ? '#40576c' : '#a7b8cb';
  const selected = normalizeStoryMode(value);

  return (
    <fieldset className="td-story-mode-control" disabled={disabled} style={{
      minWidth: 0, margin: 0, padding: 12, borderRadius: 10,
      border: `1px solid ${accent}55`, background: light ? '#f5f8fc' : 'rgba(3,12,23,.85)',
      color: text, fontFamily: 'monospace',
    }}>
      <legend style={{ padding: '0 6px', color: accent, fontSize: '.75rem', fontWeight: 800 }}>
        {lang === 'zh' ? '剧情呈现模式' : 'Story presentation'}
      </legend>
      <div role="status" aria-live="polite" data-mode={selected} style={{
        minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 9, padding: '12px 10px', borderRadius: 8,
        border: `1px solid ${accent}`, background: `${accent}18`, opacity: disabled ? .6 : 1,
      }}>
        <span aria-hidden="true" style={{ color: accent, fontSize: '1rem', lineHeight: 1 }}>◈</span>
        <span style={{ minWidth: 0, fontSize: '.7rem', lineHeight: 1.6, overflowWrap: 'anywhere' }}>
          <strong>{lang === 'zh' ? '3D侦探剧情模式' : '3D Detective Story'}</strong>
          <span style={{ display: 'block', color: detail, fontSize: '.6rem' }}>THEATER · 3D</span>
        </span>
      </div>
      <p style={{ margin: '10px 0 0', color: detail, fontSize: '.65rem', lineHeight: 1.7 }}>
        {lang === 'zh'
          ? '当前版本统一使用 3D 现场叙事。旧版本设置会自动迁移为 3D，不影响案件进度。'
          : 'This version uses the 3D scene presentation. Legacy settings migrate automatically and keep your case progress.'}
      </p>
    </fieldset>
  );
}
