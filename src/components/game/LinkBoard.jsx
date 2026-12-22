import React, { useState, useRef, useLayoutEffect } from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { noirColor } from '@/components/ui/palette';
import EvidenceReference, { evidenceReferenceText } from '@/components/game/investigation/EvidenceReference';
import { localizedInvestigationText } from '@/game/investigationChoices';
import HypothesisNotebook from '@/components/game/investigation/HypothesisNotebook';

// 推理连线板 — 拖拽两条已解锁线索，由受保护的确定性规则判定有效性。
const WEIGHT_COLORS = { CRITICAL: '#c77c78', HIGH: '#c19a63', MEDIUM: '#709f9a', LOW: '#9b9aae' };

export default function LinkBoard({ clues, unlockedIds, linkedPairs, onLink, isChecking, accentColor: _accentColor, relationsEnabled = false,
  draft, onDraftChange, feedback, sources = {}, expertNotes = {},
  hypotheses = [], onSaveHypothesis, onRemoveHypothesis, hypothesisStatus, nextGoal = null }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const unlocked = clues.filter(c => unlockedIds.includes(c.clue_id));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const containerRef = useRef(null);
  const nodeRefs = useRef({});
  const dragRef = useRef(null);
  const [nodeCenters, setNodeCenters] = useState({});
  const [dragFrom, setDragFrom] = useState(null);
  const [dragPos, setDragPos] = useState(null);
  const [hoverTarget, setHoverTarget] = useState(null);
  const [localDraft, setLocalDraft] = useState({ relation: 'supports', firstClue: '', secondClue: '' });
  const [localFeedback, setLocalFeedback] = useState(null);
  const [hypothesisNote, setHypothesisNote] = useState('');
  const [hypothesisSaved, setHypothesisSaved] = useState(false);
  const { relation, firstClue, secondClue } = draft || localDraft;
  const changeDraft = updates => {
    const next = { ...(draft || localDraft), ...updates };
    if (onDraftChange) onDraftChange(next);
    else setLocalDraft(next);
    setLocalFeedback(null);
    setHypothesisNote('');
    setHypothesisSaved(false);
  };
  const resultFeedback = localFeedback || feedback;
  const feedbackText = localizedInvestigationText(resultFeedback?.text, lang);
  const nextGoalText = localizedInvestigationText(nextGoal, lang);
  const feedbackFirst = unlocked.find(clue => clue.clue_id === (resultFeedback?.a || firstClue));
  const feedbackSecond = unlocked.find(clue => clue.clue_id === (resultFeedback?.b || secondClue));
  const feedbackRelation = resultFeedback?.relation || relation;
  const knownId = id => unlocked.some(clue => clue.clue_id === id);

  const submitLink = (a, b) => {
    if (isChecking || !knownId(a) || !knownId(b) || a === b) return;
    changeDraft({ firstClue: a, secondClue: b });
    const already = linkedPairs.find(p =>
      (relationsEnabled ? p.valid && p.relation_type === relation && (relation === 'precedes'
        ? p.a === a && p.b === b : (p.a === a && p.b === b) || (p.a === b && p.b === a))
        : (p.a === a && p.b === b) || (p.a === b && p.b === a)));
    if (already) {
      setLocalFeedback({ valid: already.valid, text: already.label || {
        zh: '这条关系已有记录，可在调查档案中回看。',
        en: 'This relationship is already recorded. Review it in the case journal.',
      } });
    } else {
      setLocalFeedback(null);
      onLink(a, b, ...(relationsEnabled ? [relation] : []));
    }
  };

  useLayoutEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    const measure = () => {
      const bounds = box.getBoundingClientRect();
      const next = {};
      for (const clue of clues) {
        if (!unlockedIds.includes(clue.clue_id)) continue;
        const element = nodeRefs.current[clue.clue_id];
        if (!element) continue;
        const rect = element.getBoundingClientRect();
        next[clue.clue_id] = {
          x: rect.left - bounds.left + box.scrollLeft + rect.width / 2,
          y: rect.top - bounds.top + box.scrollTop + rect.height / 2,
        };
      }
      setNodeCenters(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(box);
    Object.values(nodeRefs.current).filter(Boolean).forEach(element => observer?.observe(element));
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [clues, unlockedIds, query, filter, firstClue, secondClue, linkedPairs, lang]);

  const getCenter = clueId => nodeCenters[clueId];
  const pointerPosition = event => {
    const box = containerRef.current;
    const bounds = box.getBoundingClientRect();
    return { x: event.clientX - bounds.left + box.scrollLeft, y: event.clientY - bounds.top + box.scrollTop };
  };
  const pointerTarget = event => {
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const node = element?.closest?.('[data-clue-id]');
    const id = node?.getAttribute('data-clue-id');
    return node && containerRef.current?.contains(node) && knownId(id) ? id : null;
  };
  const clearDrag = event => {
    const active = dragRef.current;
    if (!active || (event?.pointerId != null && active.pointerId !== event.pointerId)) return;
    dragRef.current = null;
    if (active.element?.hasPointerCapture?.(active.pointerId)) active.element.releasePointerCapture(active.pointerId);
    setDragFrom(null);
    setDragPos(null);
    setHoverTarget(null);
  };

  const handlePointerDown = (e, clueId) => {
    if (isChecking || dragRef.current || e.isPrimary === false || (e.button != null && e.button !== 0)) return;
    e.preventDefault();
    dragRef.current = { clueId, pointerId: e.pointerId, element: e.currentTarget };
    e.currentTarget?.setPointerCapture?.(e.pointerId);
    setDragFrom(clueId);
    setHoverTarget(null);
    setDragPos(pointerPosition(e));
  };

  const handlePointerMove = (e) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    setDragPos(pointerPosition(e));
    const id = pointerTarget(e);
    setHoverTarget(id !== active.clueId ? id : null);
  };

  const handlePointerUp = event => {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    // Hit-test the release itself: the last move may have happened over a
    // different clue, outside this board, or before a cancelled touch gesture.
    const target = pointerTarget(event);
    clearDrag(event);
    if (target && target !== active.clueId) submitLink(active.clueId, target);
  };

  const fromCenter = dragFrom ? getCenter(dragFrom) : null;

  const confirmed = linkedPairs.filter(p => p.valid && knownId(p.a) && knownId(p.b));
  const describe = clue => evidenceReferenceText(clue, lang, sources[clue.clue_id], expertNotes[clue.clue_id]);
  const terms = query.trim().normalize('NFKC').toLowerCase().split(/\s+/);
  const visible = unlocked.filter(clue => {
    const id = clue.clue_id;
    if (filter === 'selected' && id !== firstClue && id !== secondClue) return false;
    if (filter === 'verified' && !confirmed.some(pair => pair.a === id || pair.b === id)) return false;
    const content = Object.values(describe(clue)).join(' ').normalize('NFKC').toLowerCase();
    return terms.every(word => content.includes(word));
  });
  const pick = id => {
    if (isChecking) return;
    if (id === firstClue) changeDraft({ firstClue: '' });
    else if (id === secondClue) changeDraft({ secondClue: '' });
    else if (!knownId(firstClue)) changeDraft({ firstClue: id });
    else changeDraft({ secondClue: id });
  };
  const relations = [['supports', zh ? '支持' : 'Supports'], ['contradicts', zh ? '矛盾' : 'Contradicts'], ['precedes', zh ? '先于' : 'Precedes']];

  return (
    <div className="td-link-workspace td-folio flex-1" style={{ overflowY: 'auto', minHeight: 0 }}>
      <header className="df-title"><span>EVIDENCE ANALYSIS</span><h1>{zh ? '证据连线' : 'Evidence links'}</h1>
        {zh ? '选择两条证据进行比对，或拖动图标直接核验' : 'Select two records to compare, or drag an icon to verify directly.'}
      </header>
      <div className="df-analysis">
        <section className="df-card">
          <div className="df-line"><h2>{zh ? '证据档案' : 'Evidence'}</h2><small>{visible.length} / {unlocked.length}</small></div>
          <input type="search" aria-label={zh ? '搜索已发现的证据' : 'Search discovered evidence'} placeholder={zh ? '搜索证据、来源或原文' : 'Search records or sources'}
            value={query} onChange={event => setQuery(event.target.value)} />
          <div className="df-pair">{[['all', zh ? '全部' : 'All'], ['selected', zh ? '已选' : 'Selected'], ['verified', zh ? '已核验' : 'Verified']].map(([id, label]) =>
            <button key={id} className="df-btn df-grow" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
          <div
            ref={containerRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={clearDrag}
            onLostPointerCapture={clearDrag}
            onKeyDown={event => { if (event.key === 'Escape') clearDrag(); }}
            className="df-clues" style={{ touchAction: 'pan-y' }}
          >
            {/* SVG overlay: existing links + drag line */}
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5, overflow: 'visible' }}>
              {linkedPairs.map((p, i) => {
                const a = getCenter(p.a), b = getCenter(p.b);
                if (!a || !b) return null;
                const color = p.valid ? '#8aaa91' : '#c77c78';
                return (
                  <g key={i}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                      stroke={color} strokeWidth={p.valid ? 2 : 1} strokeDasharray={p.valid ? 'none' : '4 4'}
                      opacity={0.45} />
                    <circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r={5}
                      fill="rgba(2,8,20,0.9)" stroke={color} strokeWidth={1} />
                    <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 + 2.5} textAnchor="middle" fontSize={6} fill={color}>
                      {p.valid ? '✓' : '✕'}
                    </text>
                  </g>
                );
              })}
              {dragFrom && fromCenter && dragPos && (
                <line x1={fromCenter.x} y1={fromCenter.y} x2={dragPos.x} y2={dragPos.y}
                  stroke="#709f9a" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.9} />
              )}
            </svg>

            {visible.map(clue => {
              const id = clue.clue_id;
              const slot = id === firstClue ? 'A' : id === secondClue ? 'B' : '';
              const record = describe(clue);
              return <div key={id} data-clue-id={id} className={'df-evidence-row' + (slot || hoverTarget === id || dragFrom === id ? ' active' : '')}
                ref={el => { nodeRefs.current[id] = el; }}>
                <button type="button" disabled={isChecking} className="df-handle" aria-label={(zh ? '拖动证据' : 'Drag clue') + ' · ' + record.title}
                  onPointerDown={event => handlePointerDown(event, id)} style={{ minWidth: 44, minHeight: 44, touchAction: 'none' }}
                  onClick={event => { if (event.detail === 0) pick(id); }}>
                  <Icon name={clue.visual_icon || 'file'} size={22} style={{ color: noirColor(WEIGHT_COLORS[clue.weight] || '#dfbf83') }} />
                </button>
                <button className="df-pick" disabled={isChecking} aria-pressed={!!slot} onClick={() => pick(id)}>
                  <span>{record.title}<small>{record.source || record.description}</small></span><b>{slot || '+'}</b>
                </button>
              </div>;
            })}
            {!visible.length && <p className="df-note">{zh ? '暂无符合条件的证据' : 'No matching evidence'}</p>}
          </div>
          <small>{unlocked.length < 2 ? (zh ? '至少需要 2 条已解锁线索' : 'Discover at least two clues.')
            : (zh ? '筛选保留已选材料。再点一次可移除。' : 'Filtering keeps selections. Select again to remove.')}</small>
        </section>
        <section className="df-card df-stack" data-onboarding-target="field-deduction">
          <div className="df-line"><h2>{zh ? '关系核验' : 'Check relationship'}</h2>
            <small>{zh ? '已选' : 'Selected'} {[firstClue, secondClue].filter(knownId).length} / 2</small></div>
          <div className="df-comparison">
            {[firstClue, secondClue].map((id, index) => {
              const clue = unlocked.find(entry => entry.clue_id === id);
              const label = index ? (zh ? '证据二' : 'Second clue') : (zh ? '证据一' : 'First clue');
              return <article className="df-inset" key={index}>
                <div className="df-line df-gold">{index ? 'B' : 'A'} · {label}<Icon name={clue?.visual_icon || 'file'} size={24}/></div>
                <select aria-label={label} value={clue ? id : ''} disabled={isChecking}
                  onChange={event => changeDraft({ [index ? 'secondClue' : 'firstClue']: event.target.value })}>
                  <option value="">{zh ? '请选择' : 'Choose'}</option>
                  {unlocked.map(entry => <option key={entry.clue_id} value={entry.clue_id} disabled={entry.clue_id === (index ? firstClue : secondClue)}>{describe(entry).title}</option>)}
                </select>
                {clue && <><p className="df-abstract">{describe(clue).description}</p>
                  <EvidenceReference key={id} clue={clue} sourceLabel={sources[id]} expertNote={expertNotes[id]} /></>}
              </article>;
            })}
            <button className="df-btn df-swap" disabled={isChecking || (!firstClue && !secondClue)} aria-label={zh ? '交换证据顺序' : 'Swap evidence'}
              onClick={() => changeDraft({ firstClue: secondClue, secondClue: firstClue })}>⇄</button>
          </div>
          {relationsEnabled && <div className="df-pair">{relations.map(([id, label]) => <button type="button" className="df-btn df-grow" key={id}
            disabled={isChecking} aria-pressed={relation === id} onClick={() => changeDraft({ relation: id })}>{label}</button>)}</div>}
          {relationsEnabled && <p role="note" className="df-note">{zh
            ? '核验关系不消耗 AP。同一条错误关系仅首次增加 3% 混乱，可修正；“先于”按证据一到证据二的方向核验。同一材料可能包含多个事件，请以核验结果说明的具体事件为准。'
            : 'Relations cost no AP. A wrong relation adds 3% confusion only on its first attempt and can be corrected. Precedes checks the direction from the first clue to the second. A record may contain several events; use the specific event described by the verification result.'}</p>}
          <div className="df-pair df-verify">
            <button className="df-btn" disabled={isChecking} onClick={() => changeDraft({ firstClue: '', secondClue: '' })}>{zh ? '清除选择' : 'Clear selection'}</button>
            <button className="df-btn primary" disabled={isChecking || !knownId(firstClue) || !knownId(secondClue) || firstClue === secondClue}
              onClick={() => submitLink(firstClue, secondClue)}>{zh ? '核验关系' : 'Verify relation'}</button>
          </div>
          {isChecking && <p role="status">{zh ? '规则正在验证推理链…' : 'Checking relation…'}</p>}
          {feedbackText && <div role="status" className={`td-link-feedback${resultFeedback.valid ? ' is-valid' : ''}`}>
            <strong>{resultFeedback.valid ? (zh ? '关系已记录' : 'Relationship recorded') : (zh ? '关系尚未成立' : 'Relationship not established')}</strong>
            {feedbackFirst && feedbackSecond && <p className="td-link-feedback-label"><strong>{zh ? '证据链：' : 'Evidence chain: '}</strong>{feedbackFirst.keyword} {feedbackRelation === 'precedes' ? '→' : '·'} {feedbackSecond.keyword}</p>}
            <p>{feedbackText}</p>
            {resultFeedback.valid ? <>
              <p className="td-link-feedback-label"><strong>{zh ? '已解决的问题：' : 'Resolved question: '}</strong>{zh
                ? '这两条证据现在形成了一个可用于结案报告的已确认命题。'
                : 'These two clues now form a confirmed proposition that can support the final report.'}</p>
              {nextGoalText && <p className="td-link-feedback-label"><strong>{zh ? '下一步：' : 'Next step: '}</strong>{nextGoalText}</p>}
            </> : <p className="td-link-feedback-label"><strong>{zh ? '继续调查：' : 'Keep investigating: '}</strong>{zh
              ? '核对两条证据各自证明的事实，再调整关系类型或“先于”方向；错误关系可以修正。'
              : 'Check what each clue actually establishes, then revise the relation type or the “precedes” direction; incorrect relations can be corrected.'}</p>}
          </div>}

          <h3>{zh ? '已验证的推理命题' : 'Confirmed relationships'}</h3>
          {!confirmed.length && <small>{zh ? '尚未验证关系' : 'No confirmed relationships yet.'}</small>}
          {confirmed.map((pair, index) => <button className="df-btn" key={index} disabled={isChecking}
            onClick={() => changeDraft({ firstClue: pair.a, secondClue: pair.b, relation: pair.relation_type || 'supports' })}>
            {describe(unlocked.find(c => c.clue_id === pair.a)).title} · {relations.find(([id]) => pair.relation_type === id)?.[1] || '↔'} · {describe(unlocked.find(c => c.clue_id === pair.b)).title}
          </button>)}
          {relationsEnabled && onSaveHypothesis && <>
            <div className="td-hypothesis-entry">
              <label>{zh ? '假说备注（可选）' : 'Hypothesis note (optional)'}<textarea maxLength={280} value={hypothesisNote} disabled={isChecking}
                onChange={event => { setHypothesisNote(event.target.value); setHypothesisSaved(false); }} /></label>
              <button type="button" disabled={isChecking || !knownId(firstClue) || !knownId(secondClue) || firstClue === secondClue}
                onClick={() => { onSaveHypothesis({ a: firstClue, b: secondClue, relation, note: hypothesisNote }); setHypothesisSaved(true); }}>
                {zh ? '先保存为待核实假说 · 免费' : 'Save unverified hypothesis · Free'}</button>
              <p>{zh ? '保存假说不会提交核验。点击“核验关系”才会请系统判定，并按现有规则处理错误关系。'
                : 'Saving does not submit a verification. “Verify relation” asks the system to judge it and applies the existing rules for incorrect relations.'}</p>
              {hypothesisSaved && <p role="status">{zh ? '笔记已记录；已有系统确认的关系请在调查档案回看。' : 'Note recorded. Review already confirmed relationships in the case journal.'}</p>}
            </div>
            <HypothesisNotebook items={hypotheses} clues={unlocked} disabled={isChecking} status={hypothesisStatus} lang={lang}
              onSelect={item => { changeDraft({ firstClue: item.a, secondClue: item.b, relation: item.relation }); setHypothesisNote(item.note); }}
              onRemove={onRemoveHypothesis} />
          </>}
        </section>
      </div>
    </div>
  );
}
