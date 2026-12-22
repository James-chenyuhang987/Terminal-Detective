import React, { useEffect, useRef, useState } from 'react';
import { ALL_CASES } from '@/game/caseData';
import { CASE_ENERGY_COST, CASE_GOLD_REWARD, FIRST_CLEAR_DIAMONDS } from '@/game/playerProfile';
import { useLang } from '@/lib/lang.jsx';
import Icon, { IconText } from '@/components/ui/Icon';
import { noirColor } from '@/components/ui/palette';

const DIFFICULTY_CONFIG = {
  NORMAL: { label: 'NORMAL', color: '#8aaa91', stars: 1 },
  HARD:   { label: 'HARD',   color: '#c19a63', stars: 2 },
  OMEGA:  { label: 'OMEGA',  color: '#c77c78', stars: 3 },
};

const CASE_COVER_ICONS = ['🏙️', '🔬', '🦋', '🧊', '🛰️', '🏛️', '🌊', '♾️'];

export default function CaseSelect({ onSelect, onPlan, onBack, onResume = () => {}, onAbandonRun = null, returnToHome = false, preferredCaseId = null, profile, readOnly = false, activeRun = null, abandonBusy = false, abandonError = '', newSave = false, onOpenSaves = null }) {
  const { lang, t } = useLang();
  const [selected, setSelected] = useState(preferredCaseId);
  const [startingId, setStartingId] = useState(null);
  const [error, setError] = useState('');
  const [runBlocked, setRunBlocked] = useState(Boolean(activeRun));
  const startingRef = useRef(false);
  const currentCase = ALL_CASES.find(item => item.case_id === activeRun?.case_id);
  const targetCase = ALL_CASES.find(item => item.case_id === selected);
  const caseTitle = (caseData) => lang === 'en' ? (caseData?.en?.title || caseData?.title) : caseData?.title;

  useEffect(() => { setError(''); }, [readOnly]);
  useEffect(() => { setRunBlocked(Boolean(activeRun)); }, [activeRun]);

  const handleStart = async (caseData) => {
    if (startingRef.current || readOnly) return;
    if (runBlocked) {
      setSelected(caseData.case_id);
      setError(lang === 'zh' ? '当前调查仍在进行中。请继续当前调查，或先结束它再选择新的案件。' : 'An investigation is still in progress. Resume it or end it before choosing a new case.');
      return;
    }
    const energyCost = CASE_ENERGY_COST[caseData.difficulty] || 10;
    if ((profile?.energy || 0) < energyCost) {
      setError(lang === 'zh' ? `体力不足，需要 ${energyCost} 点体力。请返回侦探之家补给。` : `Not enough energy. This case requires ${energyCost}.`);
      return;
    }
    startingRef.current = true;
    setStartingId(caseData.case_id);
    setSelected(caseData.case_id);
    setError('');
    try {
      const result = await onSelect(caseData);
      if (result?.error) {
        startingRef.current = false;
        setStartingId(null);
        if (result.error === 'cancelled') return;
        if (result.error === 'active_run_exists') {
          setRunBlocked(true);
          setError(lang === 'zh' ? '云端还有未结束的调查，请先处理当前调查后再进入所选案件。' : 'A cloud investigation is still open. Resolve it before entering the selected case.');
          return;
        }
        setSelected(preferredCaseId);
        const saveErrors = {
          save_library_full: lang === 'zh' ? '保存库已满。请先从保存库继续并结算已有调查。' : 'Your save library is full. Resume and settle an existing investigation first.',
          selection_changed: lang === 'zh' ? '调查已保存，但当前选择已改变。请从进度保存库选择要继续的存档。' : 'The investigation was saved, but the selection changed. Choose your save from the library.',
          readonly: lang === 'zh' ? '档案当前为只读，请先恢复同步。' : 'The profile is read-only. Restore sync first.',
        };
        setError(saveErrors[result.error] || (result.error === 'insufficient_energy'
          ? (lang === 'zh' ? `体力不足，需要 ${result.cost} 点体力。请返回侦探之家补给。` : `Not enough energy. This case requires ${result.cost}.`)
          : (lang === 'zh' ? '无法开始案件，请稍后重试。' : 'Unable to start the case. Please retry.')));
      }
    } catch {
      startingRef.current = false;
      setStartingId(null);
      setSelected(preferredCaseId);
      setError(lang === 'zh' ? '调查未能开始，请先恢复档案同步后重试。' : 'The investigation could not start. Restore profile sync before retrying.');
    }
  };

  const handleAbandon = async () => {
    if (abandonBusy || !onAbandonRun) return;
    const released = await onAbandonRun();
    if (released) {
      setRunBlocked(false);
      setError('');
    }
  };

  // Get localised fields for a case
  const loc = (c, field) => (lang === 'en' && c.en && c.en[field] !== undefined) ? c.en[field] : c[field];

  return (
    <div className="td-case-select td-page-shell td-case-file-entry">
      <button type="button" onClick={onBack} disabled={abandonBusy || Boolean(startingId)}
        className="td-case-back td-ui-button td-button-ghost td-button-compact self-start">
        <IconText text={returnToHome ? t.backToHome : t.backToLobby} />
      </button>

      <header className="td-case-header text-center">
        <small className="td-case-entry-kicker"><IconText text={t.selectInvestigation} /></small>
        <h1><IconText text={t.caseArchiveTitle} /></h1>
        <p><IconText text={t.caseArchiveSubtitle} /></p>
        <div className="td-case-wallet"><span><Icon name="bolt" label={lang === 'zh' ? '体力' : 'Energy'} /> {profile?.energy || 0}</span><span><Icon name="coin" label={lang === 'zh' ? '金币' : 'Gold'} /> {(profile?.gold || 0).toLocaleString('en-US')}</span><span><Icon name="gem" label={lang === 'zh' ? '钻石' : 'Diamonds'} /> {(profile?.diamonds || 0).toLocaleString('en-US')}</span></div>
      </header>

      {newSave && <section className="td-case-run-guard" aria-label={lang === 'zh' ? '新建调查存档' : 'New investigation save'}>
        <div><strong>{lang === 'zh' ? '开始一段新的调查' : 'START A NEW INVESTIGATION'}</strong>
          <p>{lang === 'zh' ? '选择案件后，按所示体力消耗创建独立存档。已有调查继续保存在进度保存库，恢复不重复扣费。' : 'Selecting a case creates a separate save at its displayed energy cost. Existing investigations stay in the library and resume without another entry charge.'}</p></div>
        {onOpenSaves && <button type="button" className="td-ui-button" disabled={Boolean(startingId)} onClick={onOpenSaves}><Icon name="archive" /> {lang === 'zh' ? '进度保存库' : 'SAVE LIBRARY'}</button>}
      </section>}

      {runBlocked && <section className="td-case-run-guard" role="alert" aria-label={lang === 'zh' ? '当前调查已暂存' : 'Investigation in progress'}>
        <div>
          <strong>{lang === 'zh' ? '当前调查已暂存' : 'INVESTIGATION IN PROGRESS'}</strong>
          {currentCase && <p>{lang === 'zh' ? '当前案件：' : 'Current case: '}{caseTitle(currentCase)}</p>}
          {targetCase && targetCase.case_id !== currentCase?.case_id && <p>{lang === 'zh' ? '准备切换到：' : 'Selected case: '}{caseTitle(targetCase)}</p>}
          <p>{lang === 'zh' ? '新案件不会覆盖当前进度。继续原调查，或明确结束当前调查后再选择新的案件。' : 'A new case will not overwrite your saved progress. Resume the current investigation, or explicitly end it before selecting another case.'}</p>
          <p>{lang === 'zh' ? '结束会放弃当前调查，已消耗的体力与道具不会返还；新案件按所示消耗另行开案。' : 'Ending abandons the current investigation. Spent energy and items are not refunded; a new case uses its displayed cost.'}</p>
        </div>
        <div className="td-case-run-guard-actions">
          <button type="button" className="td-ui-button td-button-gold" onClick={onResume} disabled={abandonBusy || Boolean(startingId)}>
            {lang === 'zh' ? '继续当前调查' : 'RESUME CURRENT CASE'}
          </button>
          <button type="button" className="td-ui-button td-button-danger" onClick={() => void handleAbandon()} disabled={abandonBusy || Boolean(startingId) || readOnly || !onAbandonRun}>
            {abandonBusy ? (lang === 'zh' ? '正在结束…' : 'ENDING…') : (lang === 'zh' ? '结束并选择新案件' : 'END AND SELECT ANOTHER')}
          </button>
        </div>
        {abandonError && <p className="td-case-run-guard-error">{abandonError}</p>}
      </section>}
      {error && <div role="alert" className="td-status-banner is-error td-case-error">{error}</div>}
      <div className="td-case-content td-scroll-region" role="region" aria-label={t.caseArchiveTitle} tabIndex={0}>
      <div className="td-case-grid grid grid-cols-1 md:grid-cols-3 gap-5 w-full max-w-4xl">
        {ALL_CASES.map((c, i) => {
          const difficulty = DIFFICULTY_CONFIG[c.difficulty] || DIFFICULTY_CONFIG.NORMAL;
          const difficultyColor = noirColor(difficulty.color);
          const isSel   = selected === c.case_id;
          const title   = loc(c, 'title');
          const subtitle = loc(c, 'subtitle');
          const setting = loc(c, 'setting');
          const energyCost = CASE_ENERGY_COST[c.difficulty] || 10;
          const firstClear = !profile?.solved_cases?.includes(c.case_id);
          const hasEnergy = (profile?.energy || 0) >= energyCost;
          const canStart = !readOnly && !runBlocked && hasEnergy;
          const isStarting = startingId !== null;

          return (
            <div
              className={`td-ui-card td-case-card ${isSel ? 'is-selected' : ''} ${!canStart ? 'is-disabled' : ''}`}
              key={c.case_id}
              onClick={() => void handleStart(c)}
              style={{ cursor: isStarting ? 'wait' : canStart ? 'pointer' : 'not-allowed' }}
            >
              <div className="td-case-file-meta"><span>{lang === 'zh' ? '卷宗' : 'CASE'} {String(i + 1).padStart(2, '0')}</span>
                <span style={{ color: difficultyColor }}>{lang === 'zh' ? ({ NORMAL: '普通', HARD: '困难', OMEGA: '极难' })[difficulty.label] : difficulty.label}
                  <span aria-hidden="true">{Array.from({ length: difficulty.stars }, (_, star) => <Icon key={star} name="star" size={12} />)}</span>
                </span>
              </div>
              <div className="td-case-file-title"><div aria-hidden="true" className="td-case-cover-icon" style={{ color: difficultyColor }}><Icon name={CASE_COVER_ICONS[i]} size={38} /></div>
                <div><h2><IconText text={title} /></h2><p><IconText text={subtitle} /></p></div>
              </div>
              <p className="td-case-setting"><IconText text={setting} /></p>
              <div className="td-case-stats">
                <span><Icon name="search" /> {c.clue_dictionary.length} {t.clueStat}</span>
                <span><Icon name="user" /> {c.npcs.length} {t.npcStat}</span>
                <span><Icon name="map" /> {Object.keys(c.scene.zones).length} {t.zoneStat}</span>
              </div>

              <div className="td-case-economy">
                <span><small>{lang === 'zh' ? '调查消耗' : 'COST'}</small><b style={{ color: canStart ? '#c5a66f' : '#dda29a' }}><Icon name="bolt" /> {energyCost}</b></span>
                <span><small>{lang === 'zh' ? '评级金币' : 'RANK GOLD'}</small><b><Icon name="coin" /> {CASE_GOLD_REWARD.D}–{CASE_GOLD_REWARD.S}</b></span>
                <span><small>{lang === 'zh' ? '首通奖励' : 'FIRST CLEAR'}</small><b>{firstClear ? <><Icon name="gem" /> {FIRST_CLEAR_DIAMONDS[c.difficulty] || 0}</> : <Icon name="check" label={lang === 'zh' ? '已领取' : 'Claimed'} />}</b></span>
              </div>

              <button
                className="td-ui-button td-case-start-button"
                onClick={event => {
                  event.stopPropagation();
                  void handleStart(c);
                }}
                disabled={!canStart || isStarting}
              >
                <IconText text={startingId === c.case_id
                  ? t.loadingCase
                  : readOnly
                    ? (lang === 'zh' ? '等待档案恢复' : 'AWAITING PROFILE RECOVERY')
                  : runBlocked
                    ? (lang === 'zh' ? '请先处理当前调查' : 'RESOLVE CURRENT CASE FIRST')
                  : canStart
                    ? t.startCase
                    : (lang === 'zh' ? '体力不足' : 'LOW ENERGY')} />
              </button>
              <button
                type="button"
                className="td-ui-button td-case-plan-button"
                disabled={isStarting || runBlocked}
                onClick={event => {
                  event.stopPropagation();
                  if (!runBlocked) onPlan?.(c.case_id);
                }}
              >
                <Icon name="compass" /> {lang === 'zh' ? '战术编组' : 'TACTICAL PLAN'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="td-case-entry-footer">
        <IconText text={t.caseArchiveFooter.replace('{count}', String(ALL_CASES.length))} />
      </div>
      </div>
    </div>
  );
}
