import React from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '@/lib/lang.jsx';

export default function RunPresentationControls({ active, theaterMode, onHome, onSettings }) {
  const { lang } = useLang();
  if (!active) return null;
  return createPortal(<nav className="td-run-presentation-controls" data-field={theaterMode} aria-label={lang === 'zh' ? '调查呈现控制（不消耗资源）' : 'Presentation controls (no resource cost)'}>
    <button type="button" onClick={onHome}>{lang === 'zh' ? '⌂ 主页 / 暂存' : '⌂ Home / suspend'}</button>
    <button type="button" onClick={onSettings}>{lang === 'zh' ? '设置' : 'Settings'}</button>
  </nav>, document.body);
}
