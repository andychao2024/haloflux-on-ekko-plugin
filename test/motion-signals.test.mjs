import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyMotionSignals } from '../src/motion-signals.mjs'

const NOW = 1_700_000_000_000

test('无任何信号 -> 空闲', () => {
  const ai = {}
  const out = applyMotionSignals(ai, { now: NOW })
  assert.equal(out.jobsRunning, 0)
  assert.equal(out.pendingSec, null)
  assert.equal(out.lastEventAgeSec, 999)
  assert.equal(out.lastEvent, '待命')
})

test('活跃 liveSlot -> 工作中', () => {
  const ai = {}
  const out = applyMotionSignals(ai, { now: NOW, liveSlots: [{ working: true, ts: NOW - 3000 }] })
  assert.equal(out.jobsRunning, 1)
  assert.equal(out.lastEvent, '运行中')
  assert.equal(out.lastEventAgeSec, 3)
})

test('liveSlot 超过 10 分钟保鲜 -> 不算工作', () => {
  const ai = {}
  const out = applyMotionSignals(ai, { now: NOW, liveSlots: [{ working: true, ts: NOW - 11 * 60 * 1000 }] })
  assert.equal(out.jobsRunning, 0)
})

test('pendingSessions 新鲜才算工作，过期忽略', () => {
  const fresh = applyMotionSignals({}, { now: NOW, pendingSessions: [{ working: true, at: NOW - 5000 }] })
  assert.equal(fresh.jobsRunning, 1)
  const stale = applyMotionSignals({}, { now: NOW, pendingSessions: [{ working: true, at: NOW - 200 * 1000 }] })
  assert.equal(stale.jobsRunning, 0)
})

test('会话 last_active 只在 60 秒宽限内算“刚活动”', () => {
  const recent = applyMotionSignals({}, { now: NOW, sessions: [{ lastActive: Math.floor(NOW / 1000) - 10 }] })
  assert.ok(recent.lastEventAgeSec <= 10)
  const old = applyMotionSignals({}, { now: NOW, sessions: [{ lastActive: Math.floor(NOW / 1000) - 300 }] })
  assert.equal(old.lastEventAgeSec, 999)
})

test('running 计划新鲜 -> planActive=true', () => {
  const ai = { taskPlan: { plans: [{ state: 'running', ageSec: 5 }] } }
  const out = applyMotionSignals(ai, { now: NOW, liveSlots: [{ working: true, ts: NOW - 1000 }] })
  assert.equal(out.planActive, true)
  assert.equal(out.planAgeSec, 5)
})

test('running 计划但无工作信号且过期 -> planActive=false', () => {
  const ai = { taskPlan: { plans: [{ state: 'running', ageSec: 900 }] } }
  const out = applyMotionSignals(ai, { now: NOW })
  assert.equal(out.planActive, false)
})

test('有 plans 但无 running -> planActive=false', () => {
  const ai = { taskPlan: { plans: [{ state: 'ended', ageSec: 5 }] } }
  const out = applyMotionSignals(ai, { now: NOW })
  assert.equal(out.planActive, false)
  assert.equal(out.planAgeSec, null)
})

test('非对象 ai 原样返回', () => {
  assert.equal(applyMotionSignals(null, { now: NOW }), null)
})
