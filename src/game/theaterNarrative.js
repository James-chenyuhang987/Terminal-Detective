import { getCaseNarrativeProfile } from './caseNarrativeLibrary.js';
import { localizeCase } from './caseData.js';

const WORLD = {
  zh: {
    title: '灯下开卷',
    text: '你把信纸摊在灯下。窗外，整座城的霓虹都淌在雨里。\n\n刚入行那年，老探长给了你一本手记。扉页上只有一句话。\n\n「每个人都记得那一夜。试着问问他们，钟响了几次。」\n\n你翻开新的一页，给每份口供都留了一栏空白，等现场的证据来填。今晚，从哪一卷查起？',
  },
  en: {
    title: 'By Lamplight',
    text: 'You spread the letter beneath the lamp. Outside, the city’s neon runs in the rain.\n\nOn your first day, the old inspector gave you a notebook. Inside the cover, a single line.\n\n“Everyone remembers that night. Ask them how many times the clock struck.”\n\nYou turn the page and leave a blank column beside each statement. The evidence will fill it in. Which file will you open tonight?',
  },
};

const CHAPTERS = {
  opening: {
    zh: { title: '第一幕 · 记录声音', text: '对话暂时停下，终端留下了一份新的回答。有人愿意继续说下去，不代表说法已经得到证明。\n\n把这段口供留在记录里。下一步，寻找能够独立核验它的痕迹，而不是急着替沉默补上答案。' },
    en: { title: 'Act I · A voice on record', text: 'The conversation pauses. A new answer remains on the terminal. A willingness to speak is not proof that an account is true.\n\nKeep this testimony in the record. Next, look for a trace that can test it independently, rather than rushing to fill the silence with an answer.' },
  },
  pursuit: {
    zh: { title: '第二幕 · 两份记录之间', text: '又一段有效的问答结束了。回到现场，已记录的口供与手中的证据仍是不同的东西。\n\n先检查它们能否对上同一段时间，再看还有什么没有得到解释。追问给出了方向；核验才决定这条路能走多远。' },
    en: { title: 'Act II · Between two records', text: 'Another productive exchange ends. Back at the scene, recorded testimony and secured evidence are still different things.\n\nTest whether they fit the same stretch of time, then look for what remains unexplained. A question offers a direction; verification decides how far that path can go.' },
  },
  convergence: {
    zh: { title: '第三幕 · 留给核验的空白', text: '回答已经记下，调查也积累了更多材料。此刻最需要的不是一个更动听的故事，而是一次更严格的复核。\n\n逐项检查时间、行动与证据之间的连接。无法解释的空白可以继续保留；结论不该比已经证实的事实走得更远。' },
    en: { title: 'Act III · Room for verification', text: 'The answer is recorded, and the investigation has gathered more material. What matters now is not a more persuasive story, but a stricter check.\n\nReview the connections between times, actions and evidence. An unexplained gap may remain open; a conclusion should never reach further than the facts that support it.' },
  },
};

export function worldNarrative(lang = 'zh') {
  return WORLD[lang === 'en' ? 'en' : 'zh'];
}

export function caseBriefingNarrative(caseData, lang = 'zh') {
  const language = lang === 'en' ? 'en' : 'zh';
  const publicCase = localizeCase(caseData, language);
  const profile = getCaseNarrativeProfile(caseData.case_id, language);
  const controls = language === 'en'
    ? 'In the scene: WASD / arrows move, drag to orbit, E or Contacts to talk. Movement is free; investigations and questions keep their usual resource costs. Statements are claims, not proof. Continue or Skip confirms case entry and its normal energy cost; Back home cancels without starting.'
    : '进入现场后：WASD / 方向键移动，拖动视角，E 或联络人列表交谈。移动不消耗资源；调查与提问仍按原规则消耗。口供不是已证实的事实。继续或跳过即确认开始案件并支付原有体力费用；返回主页则取消，不开始案件。';
  const staging = caseData.case_id !== 'Lvl_01' && (language === 'en'
    ? 'This case uses generic scene staging; its characters, evidence and rules remain case-specific.'
    : '本案件使用通用场景布置；案件人物、证据与规则仍来自原案。');
  return {
    title: `${language === 'en' ? 'Case briefing' : '案件简报'} · ${publicCase.title}`,
    text: [profile.prologue, publicCase.scene?.description, profile.question, staging, controls].filter(Boolean).join('\n\n'),
  };
}

// Match the existing public observation chapters; never infer a stage from hidden truth.
export function theaterNarrativeStage(state, caseData, investigation = null) {
  const story = investigation?.story || state.investigation?.story;
  if (story) return Object.hasOwn(CHAPTERS, story.stage) ? story.stage : 'opening';
  const count = state.unlocked_clues?.length || 0;
  if ((Number(state.turn_count) || 0) <= 1 || count === 0) return 'opening';
  return count / Math.max(1, caseData.clue_dictionary?.length || 0) >= 0.55 ? 'convergence' : 'pursuit';
}

export function createTheaterNarrativeState(runId) {
  return { runId, seen: [], queue: [] };
}

export function successfulInterviewEvent({ runId, dialogueId, theaterAtQuestion, result, stage }) {
  if (!theaterAtQuestion || !result || result.repeated === true || result.error
    || typeof result.response !== 'string' || !result.response.trim()
    || !(Number(result.cooperationChange) > 0)
    || Number(result.consequence?.confusionIncrease) > 0 || !CHAPTERS[stage]) return null;
  return { type: 'answer', runId, dialogueId, stage };
}

/**
 * @param {{runId: string, seen: string[], queue: Array<{id: string, stage: string, dialogueId: number, released: boolean}>}} state
 * @param {{type: string, runId: string, stage?: string, dialogueId?: number, id?: string} | null} event
 */
export function theaterNarrativeReducer(state, event) {
  if (!event || event.runId !== state.runId) return state;
  if (event.type === 'answer') {
    if (!CHAPTERS[event.stage] || state.seen.includes(event.stage)) return state;
    return {
      ...state,
      seen: [...state.seen, event.stage],
      queue: [...state.queue, { id: `${state.runId}:${event.stage}`, stage: event.stage, dialogueId: event.dialogueId, released: false }],
    };
  }
  if (event.type === 'close') {
    return { ...state, queue: state.queue.map(item => item.dialogueId === event.dialogueId ? { ...item, released: true } : item) };
  }
  if (event.type === 'complete' && state.queue[0]?.id === event.id) {
    return { ...state, queue: state.queue.slice(1) };
  }
  return state;
}

export function currentTheaterNarrative(state, lang = 'zh') {
  const entry = state.queue[0];
  if (!entry?.released) return null;
  return { ...entry, ...CHAPTERS[entry.stage][lang === 'en' ? 'en' : 'zh'] };
}

export function canPresentTheaterNarrative({ theaterMode, presentationActive, selectedNPC, reportMode, isProcessing,
  isFinalizing, crisisPending, crisis, decisionCards, actionCinematic, cinematic, showBSoD, showGameOver,
  showSettings, showOnboarding, showCommandConsole, mobileToolsOpen, isLinkChecking }) {
  return Boolean(theaterMode && presentationActive && !selectedNPC && !reportMode && !isProcessing
    && !isFinalizing && !crisisPending && !crisis && !decisionCards && !actionCinematic && !cinematic
    && !showBSoD && !showGameOver && !showSettings && !showOnboarding && !showCommandConsole
    && !mobileToolsOpen && !isLinkChecking);
}
