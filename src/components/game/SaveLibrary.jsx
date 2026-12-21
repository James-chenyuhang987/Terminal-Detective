import React, { useId, useRef, useState } from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { groupLibrarySaves } from '@/game/saveLibrary';
import BureauBadge from './office/BureauBadge.jsx';
import './saveLibrary.css';

const COPY = {
  zh: {
    bureau: '皇家侦探署', title: '案件存档', game: '终端神探', index: '存档索引',
    newGame: '新建调查', refresh: '刷新存档', back: '返回首页',
    resumes: '可继续调查', history: '已结束', current: '当前调查', capacity: '可继续',
    full: '可继续调查已达存档上限。',
    cost: '继续存档不会再次收取开案费用。', newCost: '新建调查按案件所示消耗开案体力。',
    cloud: '调查进度自动保存至当前账号。离开前请等待行动完成，未确认的行动需先同步。',
    preview: '示例存档 · 仅供预览', previewFooter: '预览不会修改你的真实存档。',
    readOnly: '当前为只读状态，可以查看保存库；恢复调查或新建调查前，请先连接可操作的账号会话。',
    unsupported: '当前服务端版本尚未启用多档存档。请刷新或稍后再试；已有调查进度不会被覆盖。',
    search: '搜索案件或区域', noMatches: '没有找到匹配的存档', clearSearch: '清除搜索',
    emptyTitle: '你的第一份调查档案，等待开启',
    emptyBody: '新建一段调查后，你的进度会保存在这里。',
    loading: '正在读取调查存档…', retry: '重试',
    failed: '操作未完成，请稍后重试。', updating: '正在处理…',
    record: '调查进度记录', file: '调查档案', closedRecord: '归档记录',
    clues: '已获证据', turns: '调查回合', ap: '剩余 AP', location: '当前位置', saved: '最近保存',
    grade: '结案评级', finishedHint: '结案历史仅供查看。重新调查请新建案件。',
    noActive: '暂无可继续的调查',
    photo: '案发大楼外景', photoLabel: '现场照片', cover: '案卷封面',
    unavailable: '暂时无法读取档案',
  },
  en: {
    bureau: 'Royal Detective Bureau', title: 'Save Library', game: 'Terminal Detective', index: 'Case index',
    newGame: 'New investigation', refresh: 'Refresh saves', back: 'Back to Home',
    resumes: 'Resumable cases', history: 'Finished', current: 'Current investigation', capacity: 'Resumable',
    full: 'The save library is at capacity.',
    cost: 'Resuming a save never charges the case entry cost again.', newCost: 'New investigations use the displayed case cost.',
    cloud: 'Progress saves automatically to this account. Wait for actions to finish and sync before leaving.',
    preview: 'Sample saves · Preview only', previewFooter: 'The preview does not change your saved investigations.',
    readOnly: 'This session is read-only. Connect an active account session before resuming or starting an investigation.',
    unsupported: 'The current server has not enabled multiple saves yet. Refresh later; your existing progress will not be overwritten.',
    search: 'Search cases or locations', noMatches: 'No saves match your search', clearSearch: 'Clear search',
    emptyTitle: 'Your first case file is waiting',
    emptyBody: 'Start an investigation and your progress will be saved here.',
    loading: 'Loading saved investigations…', retry: 'Retry',
    failed: 'The action did not finish. Please retry.', updating: 'Working…',
    record: 'Investigation record', file: 'Case file', closedRecord: 'Archived record',
    clues: 'Evidence found', turns: 'Turns', ap: 'AP remaining', location: 'Current location', saved: 'Last saved',
    grade: 'Case grade', finishedHint: 'Finished records are read-only. Start a new investigation to replay a case.',
    noActive: 'No investigation to resume',
    photo: 'The tower in the rain', photoLabel: 'Scene photo', cover: 'Case file cover',
    unavailable: 'Case records unavailable',
  },
};

const CASE_COVER_ICONS = {
  Lvl_02: 'microscope', Lvl_03: 'butterfly', Lvl_04: 'snow', Lvl_05: 'satellite',
  Lvl_06: 'building', Lvl_07: 'wave', Lvl_08: 'infinity',
};

function FolderIcon() {
  return <svg className="td-save-folder-icon" viewBox="0 0 36 32" fill="none" stroke="currentColor"
    strokeWidth="1.5" aria-hidden="true"><path d="M3 10V4h12l3 3h15v3M1.5 11h33v19h-33Z" /></svg>;
}

function CaseIndexRow({ entry, copy, selected, disabled, detailId, onSelect }) {
  const { view } = entry;
  const date = <time dateTime={view.savedIso}>{view.savedDate}</time>;
  return (
    <li className={'td-save-index-entry' + (view.current ? ' is-current' : '')}>
      <button type="button" className="td-save-index-row" aria-pressed={selected} aria-controls={detailId}
        disabled={disabled} onClick={event => onSelect(entry, event)}>
        <FolderIcon />
        <span className="td-save-index-name">
          <strong>{view.title}</strong>
          {date}
        </span>
        <span className="td-save-index-state">
          {view.grade && !view.resumable
            ? <span>{copy.grade} <b>{view.grade}</b></span>
            : <span className={view.active ? 'is-active' : ''}>{view.statusLabel}</span>}
          {view.current && <small>{copy.current}</small>}
        </span>
      </button>
    </li>
  );
}

function CaseIndexSection({ title, entries, copy, selected, disabled, detailId, onSelect, empty }) {
  return (
    <section className="td-save-section" aria-label={title}>
      <div className="td-save-section-heading"><h3>{title}</h3><span>{String(entries.length).padStart(2, '0')}</span></div>
      {entries.length ? (
        <ul className="td-save-list">{entries.map((entry, index) => (
          <CaseIndexRow key={entry.view.id || `unidentified-file-${index}`} entry={entry} copy={copy}
            selected={entry === selected} disabled={disabled} detailId={detailId} onSelect={onSelect} />
        ))}</ul>
      ) : <p className="td-save-index-empty">{empty}</p>}
    </section>
  );
}

function CaseCover({ view, copy }) {
  // Only Neon Blood has the public opening photographs. Other cases retain
  // a bureau file cover instead of implying that unrelated photos are evidence.
  const hasPhoto = view.caseId === 'Lvl_01';
  return (
    <figure className={'td-save-photo-card' + (hasPhoto ? '' : ' is-file-cover')}>
      {hasPhoto
        ? <div className="td-save-photo" role="img" aria-label={copy.photo} />
        : <div className="td-save-file-cover" aria-hidden="true">
          <Icon name={CASE_COVER_ICONS[view.caseId] || 'file'} size="4em" />
          <span>{view.caseId.replace('_', '-').toUpperCase()}</span>
        </div>}
      <figcaption><span>{hasPhoto ? copy.photo : view.title}</span><small>{hasPhoto ? copy.photoLabel : copy.cover}</small></figcaption>
    </figure>
  );
}

function CaseDetails({ entry, copy, disabled, onResume }) {
  const { view, save } = entry;
  return (
    <article className="td-save-paper" aria-labelledby="td-save-case-title">
      <div className="td-save-paper-meta"><span>{copy.record}</span><span>CASE FILE{view.caseId && ' / ' + view.caseId.replace('_', '-').toUpperCase()}</span></div>
      <div className="td-save-case-heading">
        <div>
          <h2 id="td-save-case-title">{view.title}</h2>
          {view.subtitle && <p className="td-save-case-subtitle">{view.subtitle}</p>}
        </div>
        <div className={'td-save-stamp' + (view.resumable ? '' : ' is-finished')}>{view.statusLabel}</div>
      </div>
      <div className="td-save-case-content">
        <CaseCover view={view} copy={copy} />
        <div className="td-save-case-facts">
          <dl className="td-save-facts">
            <div className="td-save-location"><dt>{copy.location}</dt><dd>{view.zone}</dd></div>
            <div><dt>{copy.turns}</dt><dd>{String(view.turns).padStart(2, '0')}</dd></div>
            <div><dt>{copy.ap}</dt><dd>{view.ap}</dd></div>
            {view.grade && <div className="td-save-grade"><dt>{copy.grade}</dt><dd>{view.grade}</dd></div>}
          </dl>
          <div className="td-save-evidence">
            <div><span>{copy.clues}</span><strong>{view.clueCount}<small> / {view.clueTotal || '—'}</small></strong></div>
            <progress max={100} value={view.cluePercent}
              aria-label={`${view.title} · ${copy.clues}: ${view.clueCount}${view.clueTotal ? ` / ${view.clueTotal}` : ''}`} />
          </div>
        </div>
      </div>
      <div className="td-save-card-footer">
        <div className="td-save-date"><span>{copy.saved}</span><time dateTime={view.savedIso}>{view.savedDate}</time></div>
        {view.resumable && (
          <button type="button" className="td-save-button is-resume" disabled={disabled}
            onClick={() => onResume(save)} aria-label={`${view.actionLabel} · ${view.title}`}>
            {view.actionLabel}<span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      <p className="td-save-paper-note">{view.resumable ? copy.cost : copy.finishedHint}</p>
    </article>
  );
}

function EmptyDetails({ copy, searching, loading, unavailable, onClear }) {
  const title = searching ? copy.noMatches : loading ? copy.loading : unavailable ? copy.unavailable : copy.emptyTitle;
  return (
    <article className="td-save-paper td-save-empty" aria-labelledby="td-save-case-title">
      <div className="td-save-paper-meta"><span>{copy.record}</span><span>CASE FILE</span></div>
      <div className="td-save-empty-message">
        <FolderIcon />
        <h2 id="td-save-case-title">{title}</h2>
        {searching ? <button type="button" className="td-save-button is-paper" onClick={onClear}>{copy.clearSearch}</button>
          : !loading && !unavailable && <p>{copy.emptyBody}</p>}
      </div>
      <p className="td-save-paper-note">{copy.cost} {copy.newCost}</p>
    </article>
  );
}

export default function SaveLibrary({ saves = [], currentRunId = null, loading = false, busy = false, error = '',
  readOnly = false, preview = false, supported = true, limit = 20, onResume, onNewGame, onRefresh, onBack }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const copy = COPY[zh ? 'zh' : 'en'];
  const [query, setQuery] = useState('');
  const [selectedSave, setSelectedSave] = useState(null);
  const [acting, setActing] = useState(false);
  const [localError, setLocalError] = useState('');
  const actionRef = useRef(false);
  const detailRef = useRef(null);
  const searchId = useId();
  const detailId = useId();
  const groups = groupLibrarySaves(saves, lang, currentRunId, query);
  const allGroups = groupLibrarySaves(saves, lang, currentRunId);
  const total = allGroups.resumable.length + allGroups.finished.length;
  const entries = [...groups.resumable, ...groups.finished];
  const selected = entries.find(({ save, view }) => view.id ? view.id === selectedSave?.id : save === selectedSave) || entries[0];
  const locked = busy || acting || loading;
  const capacity = Number.isSafeInteger(limit) && limit > 0 ? limit : 20;
  const full = allGroups.resumable.length >= capacity;
  const cannotStart = locked || readOnly || preview || !supported || full || !onNewGame;
  const cannotResume = locked || readOnly || preview || !supported || !onResume;
  const visibleError = error || localError;

  const invoke = async (callback, value) => {
    if (actionRef.current || locked || typeof callback !== 'function') return;
    actionRef.current = true;
    setActing(true);
    setLocalError('');
    try { await callback(value); }
    catch { setLocalError(copy.failed); }
    finally { actionRef.current = false; setActing(false); }
  };
  const chooseRecord = (entry, event) => {
    setSelectedSave(entry.save);
    // A touched row on a narrow screen should reveal its file without making
    // keyboard users lose their place in the index.
    if (event.detail > 0 && window.matchMedia('(max-width: 840px)').matches) {
      detailRef.current?.scrollIntoView({ block: 'start' });
    }
  };
  const resume = save => {
    if (!cannotResume) void invoke(onResume, save);
  };
  const searching = Boolean(query.trim()) && entries.length === 0;
  const sectionProps = { copy, selected, disabled: acting, detailId, onSelect: chooseRecord };
  const tab = selected?.view.current ? copy.current : selected && !selected.view.resumable ? copy.closedRecord : copy.file;

  return (
    <main className="td-save-library" lang={zh ? 'zh-CN' : 'en'} aria-labelledby="td-save-library-title" aria-busy={locked}>
      <div className="td-save-library-inner">
        <nav className="td-save-navigation" aria-label={copy.title}>
          <BureauBadge label={copy.bureau} className="td-save-bureau" />
          <button type="button" className="td-save-button is-back" onClick={() => void invoke(onBack)}
            disabled={locked || !onBack}><span aria-hidden="true">←</span>{copy.back}</button>
        </nav>
        <header className="td-save-header">
          <h1 id="td-save-library-title">{copy.title}</h1>
          {zh && <p lang="en">CASE ARCHIVE</p>}
          {preview && <span className="td-save-preview">{copy.preview}</span>}
        </header>
        <div className="td-save-workspace">
          {((readOnly && !preview) || !supported || visibleError || loading || (full && !preview)) && (
            <div className="td-save-messages">
              {readOnly && !preview && <p className="td-save-notice" role="status"><Icon name="lock" />{copy.readOnly}</p>}
              {!supported && <p className="td-save-notice" role="status"><Icon name="warning" />{copy.unsupported}</p>}
              {visibleError && <div className="td-save-error" role="alert"><span>{visibleError}</span>
                <button type="button" className="td-save-button" disabled={locked || !onRefresh || preview} onClick={() => void invoke(onRefresh)}>{copy.retry}</button></div>}
              {loading && <p className="td-save-notice" role="status">{copy.loading}</p>}
              {full && !readOnly && !preview && <p className="td-save-notice" role="status">{copy.full}</p>}
            </div>
          )}
          {acting && <p className="td-save-sr-only" role="status">{copy.updating}</p>}
          <div className="td-save-layout">
            <aside className="td-save-index" aria-labelledby="td-save-index-title">
              <div className="td-save-index-heading">
                <h2 id="td-save-index-title">{copy.index}</h2>
                <span>{copy.capacity} <b>{allGroups.resumable.length}</b> / {capacity}</span>
              </div>
              {total > 0 && (
                <div className="td-save-search">
                  <Icon name="search" size={18} />
                  <label className="td-save-sr-only" htmlFor={searchId}>{copy.search}</label>
                  <input id={searchId} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={copy.search} />
                  {query && <button type="button" className="td-save-search-clear" onClick={() => setQuery('')}
                    aria-label={copy.clearSearch}><Icon name="close" size={16} /></button>}
                </div>
              )}
              <div className="td-save-index-scroll">
                {searching
                  ? <p className="td-save-index-empty">{copy.noMatches}</p>
                  : <CaseIndexSection {...sectionProps} title={copy.resumes} entries={groups.resumable} empty={loading ? copy.loading : copy.noActive} />}
                {groups.finished.length > 0 && <CaseIndexSection {...sectionProps} title={copy.history} entries={groups.finished} empty="" />}
              </div>
              <div className="td-save-index-actions">
                <button type="button" className="td-save-button is-primary" disabled={cannotStart} onClick={() => void invoke(onNewGame)}>
                  <span aria-hidden="true">＋</span>{copy.newGame}</button>
                <button type="button" className="td-save-button is-refresh" disabled={locked || !onRefresh || preview} onClick={() => void invoke(onRefresh)}>
                  <Icon name="refresh" />{copy.refresh}</button>
              </div>
            </aside>
            <section className="td-save-dossier" id={detailId} aria-labelledby="td-save-case-title" ref={detailRef}>
              <div className="td-save-dossier-tab">{tab}</div>
              {selected ? <CaseDetails entry={selected} copy={copy} disabled={cannotResume} onResume={resume} />
                : <EmptyDetails copy={copy} searching={searching} loading={busy || loading}
                  unavailable={!supported || Boolean(visibleError)} onClear={() => setQuery('')} />}
            </section>
          </div>
        </div>
        <footer className="td-save-footer">
          <p><Icon name={preview || readOnly ? 'lock' : 'shield'} size={19} />{preview ? copy.previewFooter : copy.cloud}</p>
          <div className="td-save-wordmark" role="img" aria-label={copy.game} />
        </footer>
      </div>
    </main>
  );
}
