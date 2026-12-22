import { useEffect, useId, useRef, useState } from 'react';
import NPCStatement from '@/components/game/theater/NPCStatement';
import { useLang } from '@/lib/lang.jsx';
import { EmotionBadge } from '@/components/game/InterrogationHints';
import AgentStaminaMeter from '@/components/game/AgentStaminaMeter';
import { AGENT_STAMINA_INVESTIGATION_COST, AGENT_STAMINA_RECOVERY_PER_TURN, canAgentInvestigate } from '@/game/agentStamina';
import { getRejectedReportPenalty } from '@/game/caseEvaluation';
import Icon, { IconText } from '@/components/ui/Icon';
import { noirColor } from '@/components/ui/palette';
import { REPORT_DIMENSIONS, reportEvidenceIds, localizedInvestigationText } from '@/game/investigationChoices.js';
import EvidenceReference from './EvidenceReference';
import InterviewHistory from './InterviewHistory.jsx';
import EvidenceReportReview, { EvidenceRoleDisclosure } from './EvidenceReportExplanation.jsx';

export function TerminalLine({ line, accentColor }) {
  const colors = {
    default: '#c0c0d0', phase: accentColor, observe: '#709f9a', thought: '#9b9aae',
    action: '#8aaa91', narration: '#e0e0f0', clue_desc: '#9b9aae', success: '#8aaa91',
    error: '#c77c78', warning: '#c19a63', trap: '#c19a63', system: '#9b9aae', divider: '#ffffff15',
  };
  return (
    <div className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: noirColor(colors[line.type] || colors.default), fontFamily: 'monospace' }}>
      <IconText text={line.text} />
    </div>
  );
}

export function NPCDialogBox({ npc, dialogue, packs, executorId, onExecutorChange, onQuestion, onClose, isProcessing, accentColor: legacyAccentColor, emotion, team = [], error = null, storyMotion = false, presentationActive = true, investigationVersion = 1, actionPoints = 0, investigation = null, knownClues = [] }) {
  const { t, lang } = useLang();
  const accentColor = noirColor(legacyAccentColor);
  const zh = lang === 'zh';
  const strategies = investigationVersion === 2 && investigation?.interview_revision === 1;
  const questionEffectId = useId();
  const ref = useRef(null);
  const initialDialogueLength = useRef(dialogue.length);
  const [revealedThrough, setRevealedThrough] = useState({ npcId: '', index: -1 });
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [dialogue]);

  const activePack = packs?.[executorId];
  const activeAgent = team.find(agent => agent.agent_id === executorId);
  // Manual investigations use the authority's per-question quote, including skill discounts.
  const canQuestion = Boolean(activeAgent) && (investigationVersion === 2
    ? activePack?.questions?.some(question => question.available && actionPoints >= question.ap_cost)
    : canAgentInvestigate(activeAgent.stamina));

  return (
    <div className={`border-t p-3${storyMotion ? ' td-npc-story' : ''}${investigationVersion === 2 ? ' td-npc-v2' : ''}`} style={{ borderColor: `${accentColor}30`, backgroundColor: 'rgba(0,0,0,0.6)' }}>
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs font-bold flex items-center gap-2" style={{ color: accentColor }}>
          <span><Icon name={npc.avatar} /> <IconText text={t.interrogating} />: {npc.name} · {npc.role}</span>
          <EmotionBadge level={emotion?.level} />
        </div>
        <button type="button" onClick={onClose} className="text-xs opacity-40 hover:opacity-80" style={{ color: accentColor }} aria-label={t.close || 'Close'}><Icon name="close" size={16} /></button>
      </div>
      <div ref={ref} className="max-h-32 overflow-y-auto space-y-1 mb-2">
        {dialogue.map((entry, index) => (
          <div key={`${npc.npc_id}-${entry.role}-${index}`} className="text-xs" style={{
            color: entry.role === 'agent' ? '#8aaa91' : entry.role === 'npc' ? '#c19a63' : '#9b9aae',
            fontStyle: entry.role === 'system' ? 'italic' : 'normal',
          }}>
            {entry.role === 'agent' ? '> AGENT: ' : entry.role === 'npc' ? <><Icon name={npc.avatar} /> {entry.name}: </> : ''}
            {storyMotion && entry.role !== 'agent'
              ? <NPCStatement text={entry.text} lang={lang} animate={entry.role === 'npc' && index >= initialDialogueLength.current} active={presentationActive}
                showAll={revealedThrough.npcId === npc.npc_id && index <= revealedThrough.index} />
              : entry.role === 'agent' ? entry.text : <IconText text={entry.text} />}
          </div>
        ))}
      </div>
      {storyMotion && <button type="button" className="td-npc-reveal"
        onClick={() => setRevealedThrough({ npcId: npc.npc_id, index: dialogue.length - 1 })}>
        {zh ? '显示全文' : 'Show all'}
      </button>}
      {strategies && <InterviewHistory records={investigation.interview_records?.[npc.npc_id]}
        testimonies={investigation.testimony_records?.[npc.npc_id]} stage={investigation.testimony_stages?.[npc.npc_id] || 0}
        lang={lang} clueLabels={Object.fromEntries(knownClues.map(clue => [clue.clue_id, clue.keyword]))} />}
      <div className="td-interrogation-agent-tabs">
        {team.slice(0, 3).map(agent => {
          const pack = packs?.[agent.agent_id];
          const ready = investigationVersion === 2
            ? pack?.questions?.some(question => question.available && actionPoints >= question.ap_cost)
            : canAgentInvestigate(agent.stamina);
          return <button type="button" key={agent.agent_id} disabled={isProcessing || !pack || !ready}
            className={executorId === agent.agent_id ? 'is-active' : ''}
            aria-pressed={executorId === agent.agent_id}
            onClick={() => onExecutorChange(agent.agent_id)}>
            <strong>{agent.agent_id}</strong>
            <small>{pack ? investigationVersion === 2 ? (zh ? '核对证据 · 选择策略' : 'CHECK EVIDENCE · CHOOSE STRATEGY') : `${pack.expertise}% · ${pack.confidence === 'high' ? (zh ? '高置信' : 'HIGH') : pack.confidence === 'medium' ? (zh ? '中置信' : 'MED') : (zh ? '低置信' : 'LOW')}` : (zh ? '加载中' : 'LOADING')}</small>
            <AgentStaminaMeter stamina={agent.stamina} language={lang} compact />
          </button>;
        })}
      </div>
      <div className={`td-npc-stamina-note ${canQuestion ? '' : 'is-depleted'}`} role={canQuestion ? 'note' : 'alert'}>
        {strategies ? (zh ? '了解背景免费，不推进回合或恢复体力。明确追问固定一段说法，所付 1 AP 抵扣同阶段证据对峙；体力、回合与混乱按选项报价。对峙由系统匹配已发现的证据，保存原话与补充；复查不重复收费。'
          : 'Background is free and neither advances time nor restores stamina. A direct question records an account; its 1 AP covers the confrontation at that stage. Stamina, turns and confusion follow each quote. The system matches acquired evidence and preserves the account and follow-up; reviews are free.')
          : investigationVersion === 2 ? (zh ? `温和询问和明确追问可获得解释，但不保证推进关键证词；匹配证据可稳定推进证词。新提问基础费用为 1 AP，以选项报价为准；紧急节流可抵扣费用，仍推进一回合。每回合全队先恢复 ${AGENT_STAMINA_RECOVERY_PER_TURN}% 体力（上限 100%），执行者再按报价扣除体力（基础 ${AGENT_STAMINA_INVESTIGATION_COST}%，专长可减免）。已完成证词免费复查，不消耗或恢复体力。` : `Gentle and direct questions provide explanations but do not guarantee progress on key testimony; matching evidence reliably advances testimony. New questions have a base cost of 1 AP; use the quoted price, which Emergency Throttle can reduce, and still advance a turn; the team first recovers ${AGENT_STAMINA_RECOVERY_PER_TURN}% stamina (up to 100%), then the investigator pays the quoted stamina cost (base ${AGENT_STAMINA_INVESTIGATION_COST}%, reduced by applicable skills). Completed testimony is free to review, without stamina cost or recovery.`) : canQuestion
          ? (zh ? `本次提问消耗 ${AGENT_STAMINA_INVESTIGATION_COST}% 体力，不触发回合恢复。` : `THIS QUESTION COSTS ${AGENT_STAMINA_INVESTIGATION_COST}% STAMINA WITHOUT TURN RECOVERY.`)
          : (zh ? '该探员体力不足 10%，请更换探员或返回行动界面整备。' : 'THIS AGENT HAS LESS THAN 10% STAMINA. SWITCH AGENTS OR RECOVER FROM THE ACTION SCREEN.')}
      </div>
      {error && <div className="td-interrogation-error">{error}</div>}
      <div className="td-interrogation-questions" data-onboarding-target="interrogation-questions">
        {(activePack?.questions || []).map((question, index) => (
          <button type="button" key={question.questionId} disabled={isProcessing || (investigationVersion === 2 ? !activeAgent || !question.available || actionPoints < question.ap_cost : !canQuestion)}
            onClick={() => onQuestion(question)} className={question.repeated ? 'is-repeated' : ''}
            aria-describedby={strategies && question.effect ? `${questionEffectId}-${index}` : undefined}
            aria-label={`${question.text} · ${investigationVersion === 2 ? `${question.ap_cost} AP · ` : ''}${zh ? '体力' : 'Stamina'} −${investigationVersion === 2 ? question.stamina_cost : AGENT_STAMINA_INVESTIGATION_COST}%`}>
            <header><span><Icon name={question.repeated ? 'refresh' : question.tone === 'evidence' ? 'paperclip' : 'chat'} /> <IconText text={question.text} /></span>{investigationVersion === 1 && <strong>{question.estimatedAlignment}%</strong>}</header>
            {investigationVersion === 1 && <div><i><b style={{ width: `${question.estimatedAlignment}%` }} /></i></div>}
            {strategies && question.effect && <small id={`${questionEffectId}-${index}`} className="td-interview-option-effect">{question.effect}
              {question.turn_cost > 0 && (zh ? ` 推进 ${question.turn_cost} 回合。` : ` Advances ${question.turn_cost} turn.`)}
              {question.confusion_cost > 0 && (zh ? ` 混乱 +${question.confusion_cost}。` : ` Confusion +${question.confusion_cost}.`)}
            </small>}
            {investigationVersion === 2 && question.skill_stamina_discount > 0 && <small>{zh
              ? `专长减免 ${question.skill_stamina_discount}% 体力，已计入报价。`
              : `Skill saves ${question.skill_stamina_discount}% stamina, already included in the quote.`}</small>}
            <footer><span>{investigationVersion === 2 ? (zh ? '对照已发现证据选择询问策略' : 'Choose a strategy using discovered evidence') : <>{zh ? '探员预估 · ' : 'AGENT ESTIMATE · '}{question.confidence === 'high' ? (zh ? '高置信' : 'HIGH') : question.confidence === 'medium' ? (zh ? '中置信' : 'MEDIUM') : (zh ? '低置信' : 'LOW')}</>}</span><code>{investigationVersion === 2 ? `${question.ap_cost} AP · STA -${question.stamina_cost}%` : `${question.focusAttribute} · STA -${AGENT_STAMINA_INVESTIGATION_COST}%`}</code></footer>
          </button>
        ))}
        {!activePack && <div className="td-interrogation-loading">{zh ? '正在校验可用问题…' : 'VALIDATING AVAILABLE QUESTIONS…'}</div>}
      </div>
    </div>
  );
}

export function StructuredReportPanel({ options, value, onChange, onSubmit, onCancel, isProcessing, judgeResult, error = null,
  investigationVersion = 1, actionPoints = 0, knownClues = [], evidenceSources = {}, expertNotes = {}, draftStatus }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const grouped = investigationVersion === 2;
  const fields = [
    { key: 'conclusionId', label: zh ? '核心结论' : 'Core conclusion', short: zh ? '机会' : 'Opportunity', choices: options?.conclusions || [] },
    { key: 'methodId', label: zh ? '作案方式 / 事件性质' : 'Method / event nature', short: zh ? '手段' : 'Method', choices: options?.methods || [] },
    { key: 'motiveId', label: zh ? '动机' : 'Motive', short: zh ? '动机' : 'Motive', choices: options?.motives || [] },
    { key: 'timelineId', label: zh ? '关键时间线' : 'Key timeline', short: zh ? '时间线' : 'Timeline', choices: options?.timelines || [] },
  ];
  const attachments = index => grouped
    ? value.evidenceByDimension?.[REPORT_DIMENSIONS[index]] || []
    : value.evidenceIds || [];
  const availableEvidence = options?.availableEvidence || [];
  const evidenceById = new Map(knownClues.map(clue => [clue.clue_id, clue]));
  const evidenceRoles = new Map(grouped && Array.isArray(options?.evidence_roles)
    ? options.evidence_roles.map(entry => [entry.clue_id, entry]) : []);
  const choiceLabel = field => field.choices.find(choice => choice.id === value[field.key])?.label;
  const done = fields.map((field, index) => Boolean(value[field.key]) && (!grouped || attachments(index).length > 0));
  const firstIncomplete = done.indexOf(false);
  const complete = firstIncomplete === -1 && (grouped || attachments(0).length > 0);
  const [step, setStep] = useState(() => firstIncomplete === -1 ? fields.length : firstIncomplete);
  const [evidenceQuery, setEvidenceQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const headingId = useId();
  const reportBodyRef = useRef(null);
  const review = step === fields.length;
  const field = fields[step];
  const dimension = REPORT_DIMENSIONS[step];
  const showEvidence = grouped ? !review : review;
  const selected = attachments(step);
  const blocked = isProcessing || judgeResult?.is_passed === true;
  const changeStep = index => {
    setStep(index);
    setEvidenceQuery('');
    setFilter('all');
    if (reportBodyRef.current) reportBodyRef.current.scrollTop = 0;
  };
  const otherSteps = id => grouped ? REPORT_DIMENSIONS.flatMap((key, index) =>
    key !== dimension && value.evidenceByDimension?.[key]?.includes(id) ? [fields[index].short] : []) : [];
  const recordText = (clue, key) => localizedInvestigationText((lang === 'en' && clue?.[key + '_en']) || clue?.[key], lang);
  const query = evidenceQuery.normalize('NFKC').trim().toLocaleLowerCase();
  const visibleEvidence = availableEvidence.filter(item => {
    const clue = evidenceById.get(item.id);
    const matches = [item.label, recordText(clue, 'description'), localizedInvestigationText(evidenceSources[item.id], lang),
      localizedInvestigationText(expertNotes[item.id], lang)]
      .filter(Boolean).join(' ').normalize('NFKC').toLocaleLowerCase().includes(query);
    return matches && (filter === 'all' || (filter === 'selected' ? selected.includes(item.id) : otherSteps(item.id).length > 0));
  });
  const toggleEvidence = id => {
    if (blocked || !availableEvidence.some(item => item.id === id)) return;
    const next = selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id];
    if (grouped) {
      const evidenceByDimension = { ...value.evidenceByDimension, [dimension]: next };
      onChange({ ...value, evidenceByDimension, evidenceIds: reportEvidenceIds(evidenceByDimension) });
    } else if (next.length <= 4) onChange({ ...value, evidenceIds: next });
  };
  const missing = grouped ? (judgeResult?.missing_dimensions || []).filter(key => REPORT_DIMENSIONS.includes(key)) : [];
  const rejectionPenalty = getRejectedReportPenalty({ action_points_left: actionPoints });
  const policy = grouped && options?.report_policy?.balance_revision === 2 ? options.report_policy : null;
  const laterPenalty = policy?.evidence_rejection_penalty_after_correction || policy?.evidence_rejection_penalty || rejectionPenalty;
  const penaltyText = penalty => zh
    ? `${penalty.apLoss} AP、信誉 −${penalty.reputationLoss}、混乱 +${penalty.confusionIncrease}%`
    : `${penalty.apLoss} AP, reputation −${penalty.reputationLoss}, confusion +${penalty.confusionIncrease}%`;
  const rejectionCost = penaltyText(policy?.conclusion_rejection_penalty || rejectionPenalty);

  return <section className="td-structured-report td-report-workbench" data-onboarding-target="structured-report" aria-label={zh ? '结案推理工作台' : 'Case report workbench'}>
    <header>
      <div><small>{zh ? '调查档案 / 结案报告' : 'CASE FILE / FINAL REPORT'}</small><h3>{zh ? '重建案情' : 'Reconstruct the case'}</h3></div>
      <button type="button" onClick={onCancel} aria-label={zh ? '关闭结案报告' : 'Close case report'}><Icon name="close" size={18} /></button>
    </header>
    <div className="td-report-status">
      <span>{judgeResult?.is_passed ? (zh ? '已结案' : 'Case closed') : (zh ? '待提交草稿' : 'Draft awaiting submission')}</span>
      <span role="status">{draftStatus === 'memory'
        ? (zh ? '仅暂存于当前页面，刷新可能丢失' : 'Kept on this page. A refresh may lose it.')
        : draftStatus === 'saved' ? (zh ? '已自动保存于本机浏览器 · 可恢复' : 'Autosaved in this browser · recoverable')
          : draftStatus === 'empty' ? (zh ? '编辑时自动保存于本机' : 'Edits autosave in this browser') : null}</span>
      {judgeResult && !judgeResult.is_passed && <span className="td-report-status-rejected">{zh ? '上次提交未通过' : 'Last submission rejected'}</span>}
      <strong>AP {actionPoints}</strong>
    </div>
    {!options ? <>{error && <div className="td-report-error" role="alert">{error}</div>}<p className="td-report-loading">{zh ? '正在读取合法报告选项…' : 'Loading report options…'}</p></> : <>
      <nav className="td-report-steps" aria-label={zh ? '推理步骤' : 'Reasoning steps'}>
        {fields.map((item, index) => <button key={item.key} type="button" aria-current={step === index ? 'step' : undefined}
          onClick={() => changeStep(index)}><span aria-hidden="true">{index + 1}</span><strong>{item.short}</strong><small>{done[index] ? (zh ? '✓ 已填写' : '✓ Filled') : (zh ? '待填写' : 'Incomplete')}</small></button>)}
        <button type="button" aria-current={review ? 'step' : undefined} onClick={() => changeStep(fields.length)}><span aria-hidden="true">5</span><strong>{zh ? '复核提交' : 'Review'}</strong><small>{done.filter(Boolean).length}/4</small></button>
      </nav>
      <div ref={reportBodyRef} className="td-report-body">
        {error && <div className="td-report-error" role="alert"><Icon name="warning" /> {error}</div>}
        {judgeResult && <section className={`td-report-verdict${judgeResult.is_passed ? ' is-passed' : ''}`} role="status">
          <strong>{judgeResult.is_passed ? (zh ? '报告通过 · 已结案' : 'Report accepted · Case closed') : (zh ? '上次提交未通过 · 草稿可继续修改' : 'Last submission rejected · Draft is editable')}</strong>
          <p>{judgeResult.critique}</p>
          {judgeResult.wrong_outcome && <p>{judgeResult.wrong_outcome}</p>}
          {judgeResult.penalty && <p>{zh ? '本次驳回代价 ' : 'Rejection cost '}{penaltyText(judgeResult.penalty)}</p>}
          {missing.length > 0 && <div className="td-report-revise"><span>{zh ? '请复核这些环节' : 'Revisit these dimensions'}</span>{missing.map(key => {
            const index = REPORT_DIMENSIONS.indexOf(key);
            return <button type="button" key={key} onClick={() => changeStep(index)}>{fields[index].short} →</button>;
          })}</div>}
          {!judgeResult.is_passed && <p>{zh ? '核对结论与证据原文，必要时返回现场补充材料，再提交复核。' : 'Review conclusions and original records, return to the scene for more evidence if needed, and resubmit.'}</p>}
          {grouped && judgeResult.evidence_review && <details><summary>{zh ? '查看上次提交的证据审查' : 'Review the last submitted evidence'}</summary>
            <EvidenceReportReview review={judgeResult.evidence_review} knownClues={knownClues} lang={lang} isPassed={judgeResult.is_passed === true}
              sources={evidenceSources} expertNotes={expertNotes} /></details>}
        </section>}
        {grouped && <details className="td-report-cost"><summary>{policy?.evidence_correction_available
          ? (zh ? '免费补正剩余 1 次' : 'Free correction remaining: 1')
          : policy ? (zh ? '免费补正剩余 0 次' : 'Free correction remaining: 0') : (zh ? '提交代价' : 'Submission costs')} · {zh ? '结论驳回 ' : 'Incorrect conclusions: '}{rejectionCost}</summary>
          <p>{zh ? '通过：不消耗 AP。' : 'Accepted: no AP cost.'} {policy && (zh
            ? `四项结论均正确、仅附件不足时首次免费补正。额度用完后，仅附件不足的驳回代价：${penaltyText(laterPenalty)}。`
            : `The first revision is free when all four conclusions are correct and only attachments are insufficient. After this allowance, an attachment-only rejection costs ${penaltyText(laterPenalty)}.`)}
            {zh ? `结论错误的驳回：${rejectionCost}。首次错误指控还可能额外损失 4 信誉或增加 3% 混乱。`
              : `Rejected: ${rejectionCost} for incorrect conclusions. First unsupported accusations can additionally cost 4 reputation or add 3% confusion.`}</p>
        </details>}
        {!review && <div className={`td-report-workspace${showEvidence ? '' : ' is-legacy'}`}>
          <div className="td-report-claim" aria-labelledby={headingId}>
            <header><small>{zh ? `推理 ${step + 1} / 4` : `REASONING ${step + 1} / 4`}</small><h4 id={headingId}>{field.label}</h4></header>
            {grouped && options.dimension_guidance?.[dimension] && <p className="td-report-guidance">{options.dimension_guidance[dimension]}</p>}
            <div className="td-report-choices" role="group" aria-label={field.label}>
              {field.choices.map(choice => <button type="button" key={choice.id} aria-pressed={value[field.key] === choice.id} disabled={blocked}
                onClick={() => onChange({ ...value, [field.key]: choice.id })}><span aria-hidden="true">{value[field.key] === choice.id ? '✓' : '○'}</span>{choice.label}</button>)}
              {!field.choices.length && <p>{zh ? '暂无可用结论' : 'No conclusions available'}</p>}
            </div>
          </div>
          {showEvidence && <div className="td-report-attachments">
            <header><h4>{zh ? '本环节已附证据' : 'Evidence attached to this step'}</h4><b>{selected.length}</b></header>
            {selected.length ? <ul>{selected.map(id => {
              const item = availableEvidence.find(entry => entry.id === id);
              return <li key={id}><span>{item?.label || id}</span><button type="button" disabled={blocked || !item}
                aria-label={`${zh ? '移除' : 'Remove'} · ${item?.label || id}`} onClick={() => toggleEvidence(id)}>×</button></li>;
            })}</ul> : <p>{zh ? '从证据档案中附上支持本环节的材料。' : 'Attach supporting records from the evidence archive.'}</p>}
          </div>}
        </div>}
        {review && <section className="td-report-review" aria-labelledby={headingId}>
          <h4 id={headingId}>{zh ? '提交前复核' : 'Review before submitting'}</h4>
          <p>{complete ? (zh ? '所需字段已填写，可以提交系统校验。' : 'Required fields are filled. Submit for validation.')
            : (zh ? '请补齐下列未填写的结论或证据。' : 'Complete the missing conclusions or attachments.')}</p>
          {fields.map((item, index) => <article key={item.key}><div><small>{item.label} · {done[index] ? (zh ? '已填写' : 'Filled') : (zh ? '待补齐' : 'Incomplete')}</small>
            <p>{choiceLabel(item) || (zh ? '尚未选择结论' : 'No conclusion selected')}</p>
            {grouped && <p>{attachments(index).length ? availableEvidence.filter(record => attachments(index).includes(record.id)).map(record => record.label).join(zh ? '、' : ', ')
              : (zh ? '尚未附证据' : 'No evidence attached')}</p>}</div>
            <button type="button" onClick={() => changeStep(index)}>{zh ? '修改' : 'Edit'}</button></article>)}
          {grouped ? <p>{zh ? '四项结论和各环节证据成立可结案。专属核验、排除替代解释及独立旁证可提升评价。' : 'Support all four conclusions to close the case. Reconstruction, exclusion of alternatives and corroboration improve the grade.'}</p>
            : <p>{zh ? '支持证据（选择 2–4 条可获得更高评价）。事实贴近度只用于战术选择；最终评价由案件规则和提交的证据共同决定。' : 'Supporting evidence (select 2–4 for a stronger grade). Alignment guides tactics; case rules and submitted evidence determine the final grade.'}</p>}
        </section>}
        {showEvidence && <section className="td-report-bank" aria-label={zh ? '已发现证据档案' : 'Discovered evidence archive'}>
          <header><h4>{zh ? '证据档案' : 'Evidence archive'}</h4><span>{grouped ? availableEvidence.length : `${selected.length}/4`}</span></header>
          <label className="td-report-evidence-search">{zh ? '查找已发现证据' : 'Find discovered evidence'}
            <input type="search" value={evidenceQuery} onChange={event => setEvidenceQuery(event.target.value)} placeholder={zh ? '名称、原文或来源' : 'Name, record or source'} /></label>
          <div className="td-report-filters" role="group" aria-label={zh ? '筛选证据' : 'Filter evidence'}>
            {(grouped ? ['all', 'selected', 'reused'] : ['all', 'selected']).map(key => <button key={key} type="button"
              aria-pressed={filter === key} onClick={() => setFilter(key)}>{(zh ? { all: '全部', selected: '本环节已附', reused: '其他环节已附' }
                : { all: 'All', selected: 'Attached here', reused: 'Attached elsewhere' })[key]}</button>)}
          </div>
          {evidenceRoles.size > 0 && <p className="td-report-role-note">{zh ? '展开材料作用，核对其与本环节的关系。用途不等于证据链已完整。' : 'Expand material roles to review this dimension. A role does not mean the support chain is complete.'}</p>}
          <div className="td-report-records">{visibleEvidence.map(item => {
            const attached = selected.includes(item.id);
            const clue = evidenceById.get(item.id);
            const uses = otherSteps(item.id);
            const source = localizedInvestigationText(evidenceSources[item.id], lang);
            return <div key={item.id} className="td-report-evidence-record" data-attached={attached}>
              <header><strong>{item.label}</strong><button type="button" aria-pressed={attached} disabled={blocked || (!grouped && !attached && selected.length >= 4)}
                aria-label={`${attached ? (zh ? '移除' : 'Remove') : (zh ? '附上' : 'Attach')} · ${item.label}`} onClick={() => toggleEvidence(item.id)}>{attached ? (zh ? '✓ 已附' : '✓ Attached') : (zh ? '+ 附上' : '+ Attach')}</button></header>
              {source && <small className="td-report-source">{zh ? '来源 ' : 'Source '}{source}</small>}
              {clue && <p className="td-report-excerpt">{recordText(clue, 'description')}</p>}
              {uses.length > 0 && <small className="td-report-reused">{zh ? '亦用于 ' : 'Also used in '}{uses.join(zh ? '、' : ', ')}</small>}
              <EvidenceReference compact clue={clue} sourceLabel={evidenceSources[item.id]} expertNote={expertNotes[item.id]} />
              {grouped && <EvidenceRoleDisclosure compact entry={evidenceRoles.get(item.id)} dimension={dimension} label={item.label} lang={lang} />}
            </div>;
          })}</div>
          {!visibleEvidence.length && <p>{availableEvidence.length ? (zh ? '没有匹配记录，可更换筛选或清空搜索。' : 'No matching records. Change the filter or clear the search.')
            : (zh ? '尚未发现可附证据，请返回现场调查。' : 'No evidence discovered. Return to the scene to investigate.')}</p>}
        </section>}
      </div>
      <footer>
        <div><strong>{zh ? `已填写 ${done.filter(Boolean).length}/4 环节` : `${done.filter(Boolean).length}/4 steps filled`}</strong>
          <small>{grouped ? (zh ? `通过 0 AP · 结论驳回 ${(policy?.conclusion_rejection_penalty || rejectionPenalty).apLoss} AP` : `Accepted 0 AP · Incorrect conclusions cost ${(policy?.conclusion_rejection_penalty || rejectionPenalty).apLoss} AP`) : null}</small></div>
        <button type="button" disabled={step === 0} onClick={() => changeStep(step - 1)}>{zh ? '上一步' : 'Back'}</button>
        {review ? <button type="button" disabled={blocked || !complete} onClick={onSubmit}>{isProcessing ? (zh ? '校验中…' : 'Validating…') : (zh ? '提交结案报告' : 'Submit case report')}</button>
          : <button type="button" onClick={() => changeStep(step + 1)}>{step === fields.length - 1 ? (zh ? '复核报告 →' : 'Review report →') : (zh ? '下一步 →' : 'Next →')}</button>}
      </footer>
    </>}
  </section>;
}
