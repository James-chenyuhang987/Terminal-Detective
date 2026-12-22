import { useState } from 'react';
import { useLang } from '@/lib/lang.jsx';
import Icon from '@/components/ui/Icon';
import { getLevelFromXP } from '@/game/agentProgression';
import { ATTR_MAX } from '@/game/specialtySystem';
import { getAgentById } from '@/game/agentMarket';
import { CASE_ENERGY_COST } from '@/game/playerProfile';
import { COMMAND_CONTINGENCIES, COMMAND_DOCTRINES } from '@/game/commandSystem';
import { buildLobbyPreparation } from '@/game/lobbyPreparation';
import SpecialtyAttrPanel from '../SpecialtyAttrPanel';
import AgentRadarChart from '../AgentRadarChart';
import AgentDossierPanel from '../AgentDossierPanel';
import SkillTreePanel from '../SkillTreePanel';
import { planDescription } from './CommandPlanPanel';

const CASE_ICONS = ['city', 'microscope', 'butterfly', 'snow', 'satellite', 'building', 'wave', 'infinity'];
const STATS = [['logic_power', '逻辑', 'Logic'], ['observation_focus', '观察', 'Observation'], ['hack_level', '黑客', 'Hack']];

export default function TacticalArchive({ profile, readOnly, locked, onBack, backLabel, onSettings, onAdvanced, targetCase, caseTitle,
  agents, agentDefs, primaryAgentIdx, onPrimary, selectedIdx, onSelect, specs, onChangeSpec, skillLoadout, onSkills,
  investigationVersion, skillsRevision, syncing, lore, onReplace, activeSupport, commandPlan, onPlan, preparation,
  onDeploy, onRehearsal, onGuide, toolsRef, matchForecast }) {
  const { lang } = useLang();
  const zh = lang === 'zh';
  const [view, setView] = useState('team');
  const [editing, setEditing] = useState('');
  const def = agentDefs[selectedIdx];
  const progression = profile?.agent_progression || [];
  const disabled = readOnly || locked;
  const cost = targetCase ? CASE_ENERGY_COST[targetCase.difficulty] : 0;
  const short = cost > (profile?.energy ?? 0);
  const team = view === 'team';
  const readiness = buildLobbyPreparation({ agents, specs, commandPlan, support: activeSupport, profile });
  const title = {
    team: ['TACTICAL PREPARATION', zh ? '战术编组' : 'Squad preparation', zh ? '选择主探员，配置专长与指挥方案' : 'Assign the lead, specialties and command plan'],
    skills: ['PROFESSIONAL TRAINING', zh ? '探员技能树' : 'Agent skills', zh ? '装备已解锁技能，规划专长成长' : 'Equip skills for your next investigation'],
    attrs: ['SPECIALTIES', zh ? '调整专长' : 'Specialties', zh ? '分配专长点数，调整调查能力' : 'Allocate specialty points'],
    dossier: ['PERSONNEL FILE', zh ? '探员档案' : 'Agent dossier', def.id],
    presets: ['FORMATION PRESETS', zh ? '比较预设' : 'Compare presets', caseTitle],
  }[view];
  const open = (page, slot = selectedIdx) => {
    if (locked) return;
    onSelect(slot);
    setView(page);
  };
  const name = agent => getAgentById(agent.id)?.[lang]?.name || agent.id;
  const plans = { doctrine_id: COMMAND_DOCTRINES, contingency_id: COMMAND_CONTINGENCIES };
  const status = readOnly ? (zh ? '只读' : 'Read only') : short ? (zh ? '体力不足' : 'Low energy') : locked ? (zh ? '同步中' : 'Saving') : (zh ? '可部署' : 'Ready');
  const number = targetCase?.case_id?.split('_').pop();
  return <div className="df-team td-folio" key={view}>
    <div className="df-wrap">
      <div className="df-top">
        <button className="df-back" disabled={locked} onClick={team ? onBack : () => open('team')}>← {team ? backLabel || (zh ? '侦探之家' : 'Home') : zh ? '返回战术编组' : 'Back to squad'}</button>
        <div className="df-pair">
          <span className="df-tag"><Icon name="bolt"/> {profile?.energy || 0} <Icon name="coin"/> {(profile?.gold || 0).toLocaleString()} <Icon name="gem"/> {profile?.diamonds || 0}</span>
          <button className="df-back" aria-label={zh ? '设置' : 'Settings'} onClick={onSettings}><Icon name="settings" size={19}/></button>
        </div>
      </div>
      <header className="df-title"><span>{title[0]}</span><h1>{title[1]}</h1>{title[2]}</header>
      {team ? <>
        <section className="df-card df-line df-case">
          <div className="df-profile"><span className="df-symbol"><Icon name={CASE_ICONS[Number(number)-1] || 'compass'} size={34}/></span>
            <div>{targetCase && <small>{zh ? '卷宗 ' : 'Case '}{number} · {zh ? ({ NORMAL: '普通', HARD: '困难', OMEGA: '极难' })[targetCase.difficulty] : targetCase.difficulty}</small>}
              <h2>{caseTitle}</h2></div></div>
          <div className="df-pair">
            {targetCase ? <>
              <span><Icon name="bolt"/> {cost} {zh ? '体力' : 'energy'}</span>
              <span><Icon name="search"/> {targetCase.clue_total ?? targetCase.clue_dictionary?.length} {zh ? '线索' : 'clues'}</span>
              {targetCase.scene?.zones && <span><Icon name="map"/> {Object.keys(targetCase.scene.zones).length} {zh ? '区域' : 'zones'}</span>}
            </> : <small>{zh ? '部署后选择案件' : 'Choose a case after deployment'}</small>}
            <span>{zh ? '适配度' : 'Fit'} {matchForecast}%</span>
          </div>
        </section>
        <div className="df-line df-roster-title"><h2>{zh ? '核心探员' : 'Core agents'}</h2>
          <small>{activeSupport && (zh ? '支援 ' : 'Support ') + activeSupport.id + ' · '}{agents.length} / {agentDefs.length} {zh ? '人已编组' : 'assigned'}</small></div>
        <div className="df-grid">{agents.map((agent, slot) => {
          const member = agentDefs[slot];
          const primary = slot === primaryAgentIdx;
          return <article key={member.id} className={'df-card df-stack' + (primary ? ' active' : '')}>
            <div className="df-row"><span>{zh ? '核心席位' : 'Core slot'} 0{slot+1}</span>
              <button className="df-text" disabled={locked} onClick={() => open('dossier', slot)}>{zh ? '完整档案' : 'Dossier'} ↗</button></div>
            <div className="df-profile"><span className="df-symbol"><Icon name={member.icon} size={36}/></span>
              <div className="df-grow"><h2>{name(member)}</h2><b className="df-id">{member.id}</b><small>{zh ? member.roleZh : member.role}</small></div>
              <button className="df-text" disabled={locked} onClick={() => open('skills', slot)}>{zh ? '技能树' : 'Skills'} ↗</button>
            </div>
            <p className="df-note df-grow">{zh ? member.desc : member.descEn}</p>
            <div>{STATS.map(([key, cn, en]) => <div className="df-stat" key={key}>
              <small>{zh ? cn : en}</small><div className="df-meter"><i style={{width: 100 * agent[key] / ATTR_MAX[key] + '%'}}/></div><b>{agent[key]}</b></div>)}</div>
            <div className="df-pair">
              <button className="df-btn df-grow" disabled={locked} onClick={() => open('attrs', slot)}>{zh ? '调整专长' : 'Specialties'}</button>
              <button className="df-btn df-grow" aria-pressed={primary} disabled={primary || disabled} onClick={() => onPrimary(slot)}>
                {primary ? (zh ? '✓ 主探员' : '✓ Lead') : (zh ? '设为主探员' : 'Set lead')}</button>
            </div>
          </article>;
        })}</div>
        <div className="df-dispatch">
          <section className="df-card">
            <div className="df-row"><h2>{zh ? '当前编组方案' : 'Command plan'}</h2>
              <button className="df-text" disabled={locked} onClick={() => open('presets')}>{zh ? '比较预设' : 'Compare presets'} →</button></div>
            {Object.entries(plans).map(([key, items]) => {
              const current = items.find(option => option.id === commandPlan[key]);
              return <div key={key} className="df-plan">
                <div className="df-profile"><Icon className="df-gold" name={current.icon} size={24}/>
                  <div className="df-grow"><b>{zh ? current.name : current.nameEn}</b><br/><small>{planDescription(current, zh)}</small></div>
                  <button className="df-btn" disabled={disabled} aria-expanded={editing === key} onClick={() => setEditing(editing === key ? '' : key)}>
                    {editing === key ? (zh ? '收起' : 'Close') : (zh ? '更换' : 'Change')}</button></div>
                {editing === key && <div className="df-stack">
                  {key === 'contingency_id' && <small>{zh ? '应急预案自动触发时消耗 1 CP' : 'Contingencies cost 1 CP when triggered.'}</small>}
                  {items.map(item => <button key={item.id} className="df-btn" disabled={disabled} aria-pressed={item === current}
                    onClick={() => { onPlan({ ...commandPlan, [key]: item.id }); setEditing(''); }}>
                    {zh ? item.name : item.nameEn} · {planDescription(item, zh)}</button>)}
                </div>}
              </div>;
            })}
          </section>
          <section className="df-card df-stack">
            <div className="df-row"><h2>{zh ? '部署检查' : 'Deployment'}</h2><b className={short ? '' : 'df-good'}>{status}</b></div>
            <div className="df-line"><span className="df-good">✓ {agentDefs[primaryAgentIdx].id}</span><span>{readiness.initialAP} AP · {readiness.initialCP} CP</span></div>
            <button className="df-btn primary" disabled={disabled} onClick={onDeploy}>
              <Icon name="compass"/>{zh ? '部署探员' : 'Deploy squad'}</button>
            <div className="df-line">
              <button className="df-text" onClick={onAdvanced} disabled={locked}>{zh ? '高级编组与保存' : 'Advanced & save'} ↗</button>
              <button className="df-text" disabled={locked} onClick={onRehearsal}>{zh ? '战术试演' : 'Rehearsal'}</button>
              <button className="df-text" disabled={locked} ref={toolsRef} onClick={onGuide}>{zh ? '指引' : 'Guide'}</button>
            </div>
          </section>
        </div>
      </> : view === 'presets' ? preparation : <>
        <div className="df-grid df-agent-tabs">{agentDefs.map((member, slot) => <button key={member.id} className="df-btn df-profile" disabled={locked}
          aria-pressed={slot === selectedIdx} onClick={() => onSelect(slot)}><Icon name={member.icon} size={24} />
          <span className="df-grow">{name(member)}<small>{member.id}</small></span>Lv.{getLevelFromXP(progression[slot]?.xp || 0)}</button>)}</div>
        {view === 'skills' && <>
          {(syncing || readOnly) && <p role="status">{status}</p>}
          <SkillTreePanel archive key={def.id} agentIdx={selectedIdx} progression={progression} loadout={skillLoadout} onChange={onSkills}
            disabled={disabled} investigationVersion={investigationVersion} skillsRevision={skillsRevision} />
        </>}
        {view === 'attrs' && <div className="df-training">
          <div className="df-card"><AgentRadarChart agent={agents[selectedIdx]} agentColor="#dfbf83" allAgents={agents} size={230} />
            <p>{zh ? def.desc : def.descEn}</p></div>
          <div className="df-card df-attributes"><SpecialtyAttrPanel agentIdx={selectedIdx} spec={specs[selectedIdx]} onSpecChange={onChangeSpec}
            disabled={disabled} agentColor="#dfbf83" attributeBonus={def.attribute_bonus}/></div>
        </div>}
        {view === 'dossier' && <div className="df-card df-attributes"><AgentDossierPanel key={def.id} agentIdx={selectedIdx} color="#dfbf83"
          icon={def.icon} roleZh={def.roleZh} lore={lore}/></div>}
        <nav className="df-tabs">{['attrs','skills','dossier'].map((page, i) => <button key={page} className="df-btn" disabled={locked}
          aria-pressed={view === page} onClick={() => open(page)}>{(zh ? ['调整专长','技能树','完整档案'] : ['Specialties','Skills','Dossier'])[i]}</button>)}
          <button className="df-btn" disabled={disabled} onClick={() => onReplace(selectedIdx)}>{zh ? '替换核心探员' : 'Replace agent'}</button>
        </nav>
      </>}
    </div>
  </div>;
}
