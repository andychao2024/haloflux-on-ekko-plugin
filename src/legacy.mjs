/**
 * 把插件快照映射成 docker 版 /stats 的结构，供原版 ai-link.js 直接渲染。
 * 字段名与原服务端保持一致；拿不到的历史统计用 null，让界面显示 “—”。
 */
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null)
const sec = (ms, now = Date.now()) => (ms ? Math.max(0, Math.round((now - ms) / 1000)) : null)

export function buildLegacyStats(snap, host, version) {
  const now = Date.now()
  const usage = snap.usage || {}
  const today = usage.today || {}
  const totals = usage.totals || {}
  const rate = snap.rate || {}
  const agents = Array.isArray(snap.agents) ? snap.agents : []
  const streams = Array.isArray(snap.streams) ? snap.streams : []
  const plans = (snap.taskPlan && Array.isArray(snap.taskPlan.plans)) ? snap.taskPlan.plans : []
  const tools = Array.isArray(snap.tools) ? snap.tools : []
  const backfillTools = Array.isArray(snap.backfillTools) ? snap.backfillTools : []
  // 多取一些：页面按用户设置的条数（默认 8，上限 15）自行裁剪。
  const recentTools = tools.concat(backfillTools)
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .slice(0, 15)
  // Studio 的会话列表通常不填 tool_call_count；至少让计数与“最近 8 条”一致，
  // 避免 KPI 永远显示 0。
  const toolCallsTotal = Math.max(
    num((snap.totals || {}).toolCalls) || 0,
    num(snap.toolCount) || 0,
    recentTools.length
  )
  const events = Array.isArray(snap.events) ? snap.events : []
  const motion = snap.motion || { lastEventAt: 0, pendingSec: null, jobsRunning: 0 }
  const lastEventAt = Math.max(motion.lastEventAt || 0, events[0] ? events[0].at : 0)
  const topAgent = agents[0] || {}
  const topStream = streams[0] || {}
  const current = snap.current || {}
  const primary = plans[0] || null
  const running = plans.filter((p) => p.state === 'running')
  const active = agents.filter((a) => a.active)

  return {
    cpu: num(host.cpu),
    cpuCores: Array.isArray(host.cpuCores) ? host.cpuCores : [],
    cpuName: host.cpuName || 'CPU',
    ram: num(host.ram),
    ramDetail: host.ramDetail || null,
    gpu: host.gpu || null,
    disk: host.disk ? Object.assign({ available: true }, host.disk) : null,
    net: host.net || null,
    uptimeSec: num(host.uptimeSec),
    link: { source: 'studio-plugin' },
    activeSessions: Array.isArray(snap.activeSessions) ? snap.activeSessions : [],
    recentSessions: Array.isArray(snap.recentSessions) ? snap.recentSessions : [],
    server: {
      version,
      cores: Array.isArray(host.cpuCores) ? host.cpuCores.length : 0,
      source: 'ekko-studio-plugin'
    },
    ai: {
      source: 'ekko-studio',
      build: 'plugin',
      sessionId: current.id || topStream.sessionId || null,
      sessionTitle: current.title || topStream.title || topAgent.agent || null,
      agent: topAgent.agent || null,
      model: current.model || topAgent.model || topStream.model || null,
      provider: current.provider || topAgent.provider || null,
      tokensPerSec: num(rate.tokensPerSec),
      outputTokensPerSec: num(rate.outputPerSec),
      cacheHitRate: num(rate.cacheHit),
      contextTokens: snap.context ? snap.context.tokens : null,
      contextLimit: snap.context ? snap.context.limit : null,
      tokensTotal: num((snap.totals || {}).tokens) ?? num(totals.tokens),
      todayTokens: num(today.tokens),
      inputTokens: num((snap.totals || {}).input) ?? num(totals.input),
      outputTokens: num((snap.totals || {}).output) ?? num(totals.output),
      cacheReadTokens: num((snap.totals || {}).cacheRead) ?? num(totals.cacheRead),
      activeAgents: active.length,
      agents: agents.map((a) => ({
        agent: a.agent,
        profile: a.profile,
        sessions: a.sessions,
        openSessions: a.sessions,
        archivedSessions: 0,
        activeSessions: a.active ? a.sessions : 0,
        running: a.active ? 1 : 0,
        tokensTotal: a.tokens,
        messages: a.messages,
        toolCalls: Math.max(num(a.toolCalls) || 0, recentTools.filter((t) => t.agent === a.agent).length),
        model: a.model || null,
        provider: a.provider || null,
        title: null,
        lastActive: a.lastActive,
        active: !!a.active
      })),
      sessions: snap.sessions ? snap.sessions.total : null,
      toolCalls: toolCallsTotal,
      messages: num((snap.totals || {}).messages) ?? agents.reduce((n, a) => n + (a.messages || 0), 0),
      recentTools: recentTools.map((t) => {
        const item = {
          agent: t.agent,
          name: t.name,
          arg: t.arg,
          state: t.state,
          at: t.at,
          ageSec: sec(t.at, now)
        }
        if (!item.arg) delete item.arg
        return item
      }),
      toolSource: 'studio-db',
      toolAgents: [...new Set(recentTools.map((t) => t.agent).filter(Boolean))],
      recentCalls: null,
      currentSkill: snap.skills && snap.skills.current
        ? (() => {
            const c = snap.skills.current
            const at = Number(c.at) || null
            const ageSec = at ? Math.max(0, Math.round((now - at) / 1000)) : null
            // 60 秒内刚调用过视为「使用中」；实时信号(live)优先。
            const active = c.live === true || (ageSec !== null && ageSec <= 60)
            return { name: c.name, agent: c.agent || null, action: c.action || null, at, ageSec, active }
          })()
        : null,
      skills: (snap.skills && Array.isArray(snap.skills.top) ? snap.skills.top : []).map((s) => ({
        name: s.skill || s.name,
        count: s.total_count || s.count || 0,
        lastAt: s.last_used_at ? Number(s.last_used_at) * 1000 : null
      })),
      daily: (usage.daily || []).map((d) => ({ date: d.date, tokens: d.tokens, sessions: 0 })),
      streams: streams.map((s) => {
        const item = {
          agent: s.agent,
          profile: s.profile,
          text: s.text,
          kind: s.kind,
          state: s.state,
          working: s.working,
          pendingSec: null,
          ageSec: s.ageSec,
          sessionId: s.sessionId,
          title: s.title,
          ts: s.ts
        }
        // 可选字段不能是 undefined：SDK 会拒绝整份 JSON
        if (s.workKind) item.workKind = s.workKind
        if (typeof s.workSec === 'number') item.workSec = s.workSec
        return item
      }),
      pendingAgents: [],
      pendingSec: motion.pendingSec,
      planActive: running.length > 0,
      planAgeSec: running[0] ? running[0].ageSec : null,
      taskPlan: primary ? {
        agent: primary.agent,
        title: primary.title,
        state: primary.state,
        sessionActive: primary.sessionActive,
        done: primary.done,
        total: primary.total,
        steps: primary.steps,
        ageSec: primary.ageSec,
        plans
      } : { plans },
      lastEvent: events[0] ? events[0].type : null,
      lastEventAgeSec: lastEventAt ? sec(lastEventAt, now) : null,
      turns: null,
      steps: null,
      jobsRunning: motion.jobsRunning
    }
  }
}
