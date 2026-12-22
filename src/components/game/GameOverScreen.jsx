import Icon from '@/components/ui/Icon';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  getLevelFromXP, getXPToNextLevel, LEVEL_XP_TABLE, MAX_LEVEL,
} from '@/game/agentProgression';
import { CASE_GOLD_REWARD, FIRST_CLEAR_DIAMONDS, DETECTIVE_LEVEL_CAP, XP_PER_LEVEL, normalizeAgentProgression } from '@/game/playerProfile';
import { useProfile } from '@/lib/ProfileContext.jsx';
import CaseReconstruction from '@/components/game/investigation/CaseReconstruction.jsx';
import { agentAdvancementSummary } from '@/game/settlementPresentation.js';
import { useLang } from '@/lib/lang.jsx';
import { normalizeCaseScore } from '@/game/caseEvaluation';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';
import { useSettings } from '@/lib/settings.jsx';

// ── XP formula ────────────────────────────────────────────────────────────────
const SCORE_TITLES = {
  S: '至尊侦探', A: '精英探员', B: '资深调查官', C: '合格调查员', D: '见习侦探',
};
const SCORE_TITLES_EN = {
  S: 'MASTER DETECTIVE', A: 'ELITE AGENT', B: 'SENIOR INVESTIGATOR', C: 'QUALIFIED INVESTIGATOR', D: 'DETECTIVE TRAINEE',
};

// ── Particle burst on level up ────────────────────────────────────────────────
function LevelUpParticles({ color, trigger }) {
  const { motionEnabled } = usePresentationMotion();
  const { settings } = useSettings();
  const canvasRef = useRef(null);
  const particles = useRef([]);

  useEffect(() => {
    if (!trigger || !canvasRef.current || !motionEnabled || !settings.particles) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    particles.current = Array.from({ length: 28 }, () => ({
      x: canvas.width / 2, y: canvas.height / 2,
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 0.5) * 10 - 3,
      life: 1, decay: 0.025 + Math.random() * 0.02,
      r: 2 + Math.random() * 4,
    }));
    let raf;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.current.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.3; p.life -= p.decay;
        if (p.life <= 0) return;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = color + Math.floor(p.life * 255).toString(16).padStart(2, '00');
        ctx.shadowBlur = 8; ctx.shadowColor = color; ctx.fill();
      });
      particles.current = particles.current.filter(p => p.life > 0);
      if (particles.current.length > 0) raf = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ctx.clearRect(0, 0, canvas.width, canvas.height); };
  }, [trigger, motionEnabled, color, settings.particles]);

  return <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 10 }} />;
}

// ── Animated number counter ───────────────────────────────────────────────────
function Counter({ target, duration = 1200, color = '#709f9a', suffix = '' }) {
  const { motionEnabled } = usePresentationMotion();
  const [val, setVal] = useState(motionEnabled ? 0 : target);
  const finished = useRef(false);
  useEffect(() => {
    if (!motionEnabled || finished.current) { setVal(target); finished.current = true; return; }
    let start = null;
    let frameId = 0;
    const step = (ts) => {
      if (!start) start = ts;
      const pct = Math.min((ts - start) / duration, 1);
      setVal(Math.round((1 - Math.pow(1 - pct, 3)) * target));
      if (pct < 1) frameId = requestAnimationFrame(step);
      else finished.current = true;
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration, motionEnabled]);
  return <span style={{ color, fontFamily: 'monospace', fontWeight: 900 }}>{val >= 0 ? '+' : ''}{val}{suffix}</span>;
}

// ── XP Bar ────────────────────────────────────────────────────────────────────
function XPBar({ oldXP, newXP, color, agentIdx, agentName, agentIcon, delay = 0, onLevelUp = null }) {
  const { lang } = useLang();
  const { motionEnabled } = usePresentationMotion();
  const reported = useRef(new Set());
  const completedTarget = useRef(null);
  const notifyRef = useRef(onLevelUp);
  notifyRef.current = onLevelUp;
  const [displayed, setDisplayed] = useState(motionEnabled ? oldXP : newXP);
  const [flash, setFlash] = useState(false);
  const [particleTrigger, setParticleTrigger] = useState(0);
  const [visible, setVisible] = useState(false);
  const [levelUps, setLevelUps] = useState([]);

  useEffect(() => {
    if (!motionEnabled) { setVisible(true); return; }
    if (visible) return;
    const t = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(t);
  }, [delay, motionEnabled, visible]);

  useEffect(() => {
    if (!visible) return;
    let frameId = 0;
    const crossings = [];
    for (let lvl = 1; lvl <= MAX_LEVEL; lvl++) {
      if (LEVEL_XP_TABLE[lvl] > oldXP && LEVEL_XP_TABLE[lvl] <= newXP) crossings.push(lvl);
    }
    setLevelUps(crossings);
    const finish = () => {
      completedTarget.current = newXP;
      setDisplayed(newXP);
      setFlash(true);
      if (motionEnabled && crossings.some(lvl => !reported.current.has(lvl))) setParticleTrigger(t => t + 1);
      crossings.forEach((lvl, idx) => {
        if (reported.current.has(lvl)) return;
        reported.current.add(lvl);
        notifyRef.current?.({ fromLevel: idx === 0 ? getLevelFromXP(oldXP) : crossings[idx - 1], toLevel: lvl, agentIdx });
      });
    };
    if (!motionEnabled || completedTarget.current === newXP) { finish(); return; }

    const startTimer = setTimeout(() => {
      let start = null;
      const dur = 2200;
      const step = (ts) => {
        if (!start) start = ts;
        const pct = Math.min((ts - start) / dur, 1);
        setDisplayed(Math.round(oldXP + (1 - Math.pow(1 - pct, 4)) * (newXP - oldXP)));
        if (pct < 1) frameId = requestAnimationFrame(step);
        else finish();
      };
      frameId = requestAnimationFrame(step);
    }, 300);
    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(frameId);
    };
  }, [visible, oldXP, newXP, motionEnabled, agentIdx]);

  const level = getLevelFromXP(displayed);
  const { current, needed, pct } = getXPToNextLevel(displayed);
  const isMax = level >= MAX_LEVEL;
  const didLevelUp = levelUps.length > 0;
  const finalLevel = getLevelFromXP(newXP);

  return (
    <div style={{ opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateX(-12px)', transition: 'all 0.4s ease', marginBottom: 20, position: 'relative' }}>
      <LevelUpParticles color={color} trigger={particleTrigger} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <div style={{
          width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
          border: `2px solid ${color}`,
          background: didLevelUp && flash ? `${color}40` : `${color}15`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'monospace', fontWeight: 900, fontSize: '0.85rem', color,
          boxShadow: flash ? `0 0 0 3px ${color}20` : 'none',
          transition: 'all 0.6s ease',
          animation: didLevelUp && flash ? 'badge-pulse 1s ease-in-out 2' : 'none',
        }}>
          {level}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 14 }}><Icon name={agentIcon} /></span>
              <span style={{ color, fontSize: '0.72rem', fontFamily: 'monospace', fontWeight: 700 }}>{agentName}</span>
              {didLevelUp && flash && (
                <span style={{ fontSize: 13, color: '#fff', fontFamily: 'monospace', background: color, borderRadius: 4, padding: '1px 6px', fontWeight: 900, animation: 'level-badge-in 0.4s cubic-bezier(.22,1,.36,1) both' }}>
                  Lv.{getLevelFromXP(oldXP)} → Lv.{finalLevel}
                </span>
              )}
            </div>
            <span style={{ color: 'var(--muted)', fontSize: 13, fontFamily: 'monospace' }}>
              {isMax ? 'MAX LEVEL' : `${current} / ${needed} XP`}
            </span>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', position: 'relative' }}>
            <div style={{ height: '100%', width: '100%', transformOrigin: 'left', transform: `scaleX(${isMax ? 1 : pct / 100})`, background: `linear-gradient(to right, ${color}80, ${color})`, transition: 'transform 0.08s linear', borderRadius: 4 }}/>
            {!isMax && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.25),transparent)', transform: `translateX(${pct - 100}%)`, transition: 'transform 0.08s linear', pointerEvents: 'none' }}/>}
          </div>
        </div>
      </div>
      {flash && newXP > oldXP && (
        <div style={{ marginLeft: 48, marginBottom: 4, fontSize: 13, fontFamily: 'monospace', color, animation: 'fade-in-up 0.4s ease both' }}>
          +{newXP - oldXP} XP {lang === 'zh' ? '获得' : 'EARNED'}
        </div>
      )}
    </div>
  );
}

function XPSourceRow({ label, val, color, icon, delay, sublabel }) {
  const { motionEnabled } = usePresentationMotion();
  const [visible, setVisible] = useState(!motionEnabled);
  const [counted, setCounted] = useState(!motionEnabled);
  useEffect(() => {
    if (!motionEnabled) { setVisible(true); setCounted(true); return; }
    const t1 = setTimeout(() => setVisible(true), delay);
    const t2 = setTimeout(() => setCounted(true), delay + 300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [delay, motionEnabled]);
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '7px 10px', marginBottom: 4, borderRadius: 8,
      background: visible ? `${color}08` : 'transparent',
      border: `1px solid ${visible ? color + '25' : 'transparent'}`,
      opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateX(-10px)',
      transition: 'all 0.35s ease',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 14 }}><Icon name={icon} /></span>
        <div>
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontFamily: 'monospace' }}>{label}</div>
          {sublabel && <div style={{ color: 'var(--muted)', fontSize: 13, fontFamily: 'monospace' }}>{sublabel}</div>}
        </div>
      </div>
      <div style={{ color: val < 0 ? '#c77c78' : color, fontWeight: 900, fontSize: '0.78rem', fontFamily: 'monospace', textShadow: 'none', minWidth: 60, textAlign: 'right' }}>
        {counted ? <Counter target={val} color={val < 0 ? '#c77c78' : color} suffix=" XP" duration={900} /> : `${val >= 0 ? '+' : ''}${val} XP`}
      </div>
    </div>
  );
}

// ── Main GameOverScreen ───────────────────────────────────────────────────────
const AGENT_NAMES  = ['隼目', '破心', '幽灵'];
const AGENT_ICONS  = ['👁️', '🔥', '💻'];
const AGENT_COLORS = ['#709f9a', '#c77c78', '#9b9aae'];

export default function GameOverScreen({ judgeResult, gameState, caseData, investigation = null, onReturnToLobby, onReturnToLanding, onSettlement }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const { profile } = useProfile();
  const { motionEnabled } = usePresentationMotion();
  const [xpGain, setXpGain] = useState(null);
  const [oldProg] = useState(() => normalizeAgentProgression(profile?.agent_progression));
  const [oldDetective] = useState(() => ({ level: profile?.level || 1, xp: profile?.xp || 0 }));
  const [newProg, setNewProg] = useState(null);
  const [settledDetective, setSettledDetective] = useState(null);
  const [phase, setPhase] = useState('summary');
  const settlementSentRef = useRef(false);
  const [settlementStatus, setSettlementStatus] = useState('saving');

  useEffect(() => {
    if (!motionEnabled) { setPhase('xp'); return; }
    const t = setTimeout(() => setPhase('xp'), 1400);
    return () => clearTimeout(t);
  }, [motionEnabled]);

  const syncSettlement = useCallback(async () => {
    if (settlementSentRef.current) return;
    settlementSentRef.current = true;
    setSettlementStatus('saving');
    try {
      const result = await onSettlement?.();
      const breakdown = result?.result?.xp_breakdown || result?.xp_breakdown;
      if (result?.error || result?.result?.error || result?.pending || !result?.profile
        || !breakdown || !Number.isFinite(breakdown.total)) throw new Error('UNCONFIRMED_SETTLEMENT');
      setXpGain(breakdown);
      setNewProg(normalizeAgentProgression(result.profile.agent_progression));
      setSettledDetective(result?.profile ? {
        level: result.profile.level,
        xp: result.profile.xp,
        firstClear: (result.result || result).firstClear === true,
        difficulty: (result.result || result).summary?.difficulty,
      } : null);
      setSettlementStatus('saved');
    } catch {
      settlementSentRef.current = false;
      setSettlementStatus('error');
    }
  }, [onSettlement]);

  useEffect(() => { void syncSettlement(); }, [syncSettlement]);

  const advancements = agentAdvancementSummary(oldProg, newProg);
  const score = normalizeCaseScore(judgeResult?.score);
  const isPassed = judgeResult?.is_passed === true;
  const scoreTitle = zh ? (SCORE_TITLES[score] || '见习侦探') : (SCORE_TITLES_EN[score] || 'DETECTIVE TRAINEE');
  const mainColor = isPassed ? '#8aaa91' : '#c77c78';
  const settlementCanLeave = settlementStatus === 'saved';

  const BONUS_ROWS = xpGain ? [
    { label: zh ? `案件评分 · ${score} 级` : `CASE RANK · ${score}`, sublabel: scoreTitle, val: xpGain.base, color: { S: '#8aaa91', A: '#709f9a', B: '#c19a63', C: '#c19a63', D: '#c77c78' }[score] || '#888', icon: { S: '🏆', A: '⭐', B: '🔰', C: '📋', D: '📝' }[score] || '📋' },
    { label: `${zh ? '线索收集' : 'CLUES COLLECTED'} · ${gameState.unlocked_clues?.length || 0}/${caseData?.clue_dictionary?.length || 0}`, sublabel: `${zh ? '完成度' : 'COMPLETION'} ${Math.round(((gameState.unlocked_clues?.length || 0) / (caseData?.clue_dictionary?.length || 1)) * 100)}%${isPassed ? '' : (zh ? ' · 过程经验减半' : ' · PROCESS XP AT 50%')}`, val: xpGain.clueBonus, color: '#9b9aae', icon: '🔍' },
    { label: `${zh ? 'AP 效率 · 剩余' : 'AP EFFICIENCY · REMAINING'} ${gameState.action_points_left || 0}${zh ? ' 点' : ''}`, sublabel: zh ? '结合调查完成度计算，上限 60 XP' : 'Weighted by investigation progress, maximum 60 XP', val: xpGain.apBonus, color: '#c19a63', icon: '⚡' },
    { label: `${zh ? '混乱控制 · 最终' : 'CONFUSION CONTROL · FINAL'} ${gameState.confusion_score || 0}%`, sublabel: zh ? '结合调查完成度计算（满分 45 XP）' : 'Weighted by investigation progress (maximum 45 XP)', val: xpGain.confusionBonus, color: '#8aaa91', icon: '🧠' },
    { label: zh ? '无系统崩溃' : 'NO SYSTEM CRASH', sublabel: zh ? '按云端记录的崩溃次数结算' : 'Based on the cloud-recorded crash count', val: xpGain.noBSoD, color: '#9b9aae', icon: '🛡️' },
    ...(xpGain.outcomeAdjustment < 0 ? [{ label: zh ? '未结案经验调整' : 'UNSOLVED CASE ADJUSTMENT', sublabel: zh ? '报告未通过，但已保留调查过程经验' : 'The report was rejected, but process XP is retained', val: xpGain.outcomeAdjustment, color: '#c77c78', icon: '📝' }] : []),
  ] : [];

  const dimensions = Array.isArray(judgeResult?.evidence_review?.dimensions) ? judgeResult.evidence_review.dimensions : [];
  const reviewLabels = zh
    ? { opportunity: '机会', method: '手段', motive: '动机', timeline: '时间线' }
    : { opportunity: 'Opportunity', method: 'Method', motive: 'Motive', timeline: 'Timeline' };
  const firstReward = isPassed && settledDetective?.firstClear && FIRST_CLEAR_DIAMONDS[settledDetective.difficulty || caseData?.difficulty];
  const clueTotal = caseData?.clue_dictionary?.length || 0;
  const metrics = [
    [zh ? '证据发现' : 'Clues', (gameState.unlocked_clues?.length || 0) + (clueTotal ? ' / ' + clueTotal : '')],
    [zh ? '剩余 AP' : 'AP left', gameState.action_points_left || 0],
    [zh ? '调查回合' : 'Turns', gameState.turn_count || 0],
    [zh ? '最终混乱' : 'Final confusion', (gameState.confusion_score || 0) + '%'],
  ];
  return (
    <div className="td-game-over td-page-shell td-folio">
      <div className="df-wrap">
        <div className="df-top"><small>{caseData?.case_id}　{new Date().toLocaleDateString(zh ? 'zh-CN' : 'en-US')}</small>
          <div role="status" className="df-tag">
            {settlementCanLeave ? <span className="df-good"><Icon name="check"/> {zh ? '已同步至云端' : 'Saved to cloud'}</span>
              : settlementStatus === 'error' ? <><span>{zh ? '结算未确认，重试不会重复发奖' : 'Unconfirmed. Safe to retry.'}</span>
                <button className="df-btn" onClick={() => void syncSettlement()}>{zh ? '重试' : 'Retry'}</button></>
                : (zh ? '正在同步调查结算…' : 'Syncing settlement…')}
          </div>
        </div>
        <header className="df-title"><span>{isPassed ? 'CASE CLOSED' : 'CASE UNSOLVED'}</span>
          <h1>{zh ? '结案卷宗' : 'Case dossier'}</h1>{caseData?.title} {caseData?.subtitle}
        </header>
        <div className="df-results">
          <article className="df-card df-stack">
            <div className="df-row">{zh ? '最终评价' : 'Assessment'}<b style={{color: mainColor}}>
              {isPassed ? (zh ? '调查成功' : 'Solved') : (zh ? '调查失败' : 'Unsolved')}</b></div>
            <div className="df-profile df-verdict">
              <div className="df-stamp" style={{color: isPassed ? 'var(--gold)' : 'var(--bad)'}}>{zh ? '最终评级' : 'GRADE'}<b>{score}</b></div>
              <div className="df-stack"><h2>{scoreTitle}</h2><p>{judgeResult?.critique}</p>
                <small>{isPassed ? (zh ? 'C 级为基础结案门槛，效率与证据完整度可提高评级和经验。' : 'Grade C closes a case. Efficiency and evidence completeness improve rank and XP.')
                  : (zh ? '核心结论仍不正确，本局调查过程经验会保留。' : 'The core conclusion is incorrect. Investigation XP is retained.')}</small></div>
            </div>
            <div className="df-metrics">{metrics.map(([label, value]) => <div className="df-inset" key={label}><small>{label}</small><b>{value}</b></div>)}</div>
            {!!dimensions.length && <><h2>{zh ? '推理报告复核' : 'Report review'}</h2>
              <div className="df-metrics">{dimensions.filter(item => reviewLabels[item.dimension]).map(item => <div className="df-inset" key={item.dimension}>
                {reviewLabels[item.dimension]}<br/><small>{item.used_evidence_ids?.some(id => gameState.unlocked_clues?.includes(id)) ? (zh ? '✓ 证据支持' : '✓ Supported') : (zh ? '待补证' : 'Needs evidence')}</small>
              </div>)}</div></>}
            <details className="df-review"><summary>{zh ? '查看完整案件重建' : 'Review case reconstruction'}</summary>
              <CaseReconstruction gameState={gameState} investigation={investigation} judgeResult={judgeResult} npcs={caseData?.npcs} zones={caseData?.scene?.zones} />
            </details>
          </article>
          <aside className="df-stack">
            <div className="df-card df-stack">
              <h2>{zh ? '本案奖励' : 'Case rewards'}</h2>
              {!settlementCanLeave ? <p>{zh ? '等待云端确认' : 'Awaiting cloud confirmation'}</p> : <>
                {isPassed && <div className="df-reward"><Icon name="coin" size={25}/>{zh ? '评级金币' : 'Rank gold'}<b>+{CASE_GOLD_REWARD?.[score]}</b></div>}
                {!!firstReward && <div className="df-reward"><Icon name="gem" size={25}/>{zh ? '首通奖励' : 'First clear'}<b>+{firstReward}</b></div>}
                <div className="df-reward"><Icon name="trophy" size={25}/>{zh ? '调查经验' : 'Experience'}<b>+{xpGain.total} XP</b></div>
              </>}
            </div>
            <div className="df-card df-stack">
              <h2>{zh ? '调查记录' : 'Investigation records'}</h2>
              {/* XP breakdown */}
              <details className="df-review"><summary>{zh ? '经验值结算明细' : 'XP breakdown'}</summary>
                {BONUS_ROWS.map((r, i) => (
                  <XPSourceRow key={i} label={r.label} val={r.val} color={r.color} icon={r.icon} delay={400 + i * 180} sublabel={r.sublabel} />
                ))}
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: 10, paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.72rem', fontWeight: 700, fontFamily: 'monospace' }}>{zh ? '本局总计获得' : 'TOTAL EARNED'}</span>
                  <span style={{ color: '#8aaa91', fontSize: '1.2rem', fontWeight: 900, fontFamily: 'monospace', textShadow: 'none' }}>
                    {!xpGain ? (zh ? '等待云端确认' : 'AWAITING CLOUD') : phase !== 'summary' ? <Counter target={xpGain.total} suffix=" XP" color="#8aaa91" duration={1200} /> : `+${xpGain.total} XP`}
                  </span>
                </div>
              </details>
              {phase === 'xp' && settledDetective && (
                <details className="df-review"><summary>{zh ? '侦探成长' : 'Detective progress'} · Lv.{settledDetective.level}</summary>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', alignItems: 'center', gap: 13 }}>
                    <div style={{ width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', border: '1px solid rgba(197, 166, 111,.72)', background: 'rgba(197, 166, 111,.1)', color: '#c5a66f', fontWeight: 900, boxShadow: '0 0 18px rgba(197, 166, 111,.2)' }}>{settledDetective.level}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: settledDetective.level > oldDetective.level ? '#e1d0ac' : '#a5c8c0', fontSize: 13, fontWeight: 900, letterSpacing: '.1em' }}>
                        {settledDetective.level > oldDetective.level
                          ? (zh ? `侦探等级提升 · LV.${settledDetective.level}` : `DETECTIVE LEVEL UP · LV.${settledDetective.level}`)
                          : (zh ? `侦探成长 · LV.${settledDetective.level}` : `DETECTIVE PROGRESS · LV.${settledDetective.level}`)}
                      </div>
                      <div style={{ height: 6, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,.08)', marginTop: 8 }}>
                        <div style={{ width: `${settledDetective.level >= DETECTIVE_LEVEL_CAP ? 100 : Math.min(100, settledDetective.xp / XP_PER_LEVEL * 100)}%`, height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#709f9a,#a5c8c0,#e1d0ac)', boxShadow: '0 0 12px rgba(112, 159, 154,.5)' }} />
                      </div>
                      <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 5 }}>
                        {settledDetective.level >= DETECTIVE_LEVEL_CAP ? 'MAX' : `${settledDetective.xp}/${XP_PER_LEVEL} XP`}
                      </div>
                    </div>
                    <div style={{ color: '#8aaa91', fontWeight: 900, fontSize: '.75rem', whiteSpace: 'nowrap' }}>+{xpGain.total} XP</div>
                  </div>
                  {settledDetective.level > oldDetective.level && <div style={{ marginTop: 10, paddingTop: 9, borderTop: '1px solid rgba(197, 166, 111,.15)', color: 'rgba(244,220,167,.68)', fontSize: 13 }}>{zh ? '新的等级奖励已解锁，可在首页“等级之路”领取。' : 'A new reward is ready on the Level Road at Home.'}</div>}
                </details>
              )}
              {phase === 'xp' && newProg && (
                <details className="df-review" open={advancements.length > 0}><summary>{zh ? '探员晋升档案' : 'Agent advancement'}</summary>
                  {AGENT_NAMES.map((name, i) => (
                    <XPBar
                      key={i} agentIdx={i} agentName={zh ? name : ['NEXUS-01', 'AURORA-09', 'CIPHER-47'][i]}
                      agentIcon={AGENT_ICONS[i]} color={AGENT_COLORS[i]}
                      oldXP={oldProg[i]?.xp || 0} newXP={newProg[i]?.xp || 0}
                      delay={i * 350}
                    />
                  ))}
                  {advancements.length > 0 && <details className="td-advancement-summary">
                    <summary>{zh ? `${advancements.length} 名探员晋升 · 查看新技能` : `${advancements.length} agents advanced · view new skills`}</summary>
                    {advancements.map(item => <article key={item.agentIdx}>
                      <h3>{zh ? AGENT_NAMES[item.agentIdx] : ['NEXUS-01', 'AURORA-09', 'CIPHER-47'][item.agentIdx]} · Lv.{item.fromLevel} → Lv.{item.toLevel}</h3>
                      {item.newSkills.length > 0 ? <ul>{item.newSkills.map(skill => <li key={skill.id}><strong>{zh ? skill.name : skill.nameEn}</strong> · {zh ? skill.desc : skill.descEn}</li>)}</ul>
                        : <p>{zh ? '属性成长已记入探员档案。' : 'Progress has been recorded in the agent file.'}</p>}
                    </article>)}
                  </details>}
                </details>
              )}
            </div>
          </aside>
        </div>
        <div className="df-pair df-return">
          <button className="df-btn" onClick={onReturnToLanding} disabled={!settlementCanLeave}><Icon name="archive" />{zh ? '返回侦探之家' : 'Return home'}</button>
          <button className="df-btn primary" onClick={onReturnToLobby} disabled={!settlementCanLeave}><Icon name="compass" />{zh ? '重新配置编队' : 'Reconfigure squad'}</button>
        </div>
      </div>

      <style>{`
        @keyframes go-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        @keyframes level-badge-in { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }
        @keyframes fade-in-up { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
        @keyframes badge-pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.18)} }
      `}</style>
    </div>
  );
}
