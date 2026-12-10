import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSkillCall, parseLiveEvent } from '../src/live-signals.mjs'

/* ---------------- parseSkillCall ---------------- */

test('parseSkillCall：Skill 工具取 name，view/manage 区分', () => {
  assert.deepEqual(parseSkillCall('skill', { name: 'deploy' }), { name: 'deploy', action: 'view' })
  assert.deepEqual(parseSkillCall('skill_view', { skill: 'deploy' }), { name: 'deploy', action: 'view' })
  assert.deepEqual(parseSkillCall('skill_manage', { name: 'deploy' }), { name: 'deploy', action: 'manage' })
})

test('parseSkillCall：从 SKILL.md 路径识别（非 Skill 工具）', () => {
  assert.deepEqual(
    parseSkillCall('Read', { file_path: '/home/u/skills/review/SKILL.md' }),
    { name: 'review', action: 'view' }
  )
  // 工具名含 delete/write 等动词 -> manage
  assert.deepEqual(
    parseSkillCall('file_write', { path: '/x/skills/build/SKILL.md' }),
    { name: 'build', action: 'manage' }
  )
})

test('parseSkillCall：字符串 JSON 参数', () => {
  assert.deepEqual(parseSkillCall('skill', '{"name":"x"}'), { name: 'x', action: 'view' })
})

test('parseSkillCall：无法识别时返回 null', () => {
  assert.equal(parseSkillCall('Bash', { command: 'ls' }), null)
  assert.equal(parseSkillCall('skill', { name: '' }), null)
  assert.equal(parseSkillCall('skill', 'not-json'), null)
  assert.equal(parseSkillCall('skill', ['a']), null)
})

/* ---------------- parseLiveEvent ---------------- */

test('parseLiveEvent：thinking/message delta', () => {
  assert.deepEqual(parseLiveEvent({ event: 'reasoning.delta', delta: 'x' }), { kind: 'delta', channel: 'reasoning', text: 'x' })
  assert.deepEqual(parseLiveEvent({ event: 'message.delta', delta: 'y' }), { kind: 'delta', channel: 'text', text: 'y' })
})

test('parseLiveEvent：tool 事件三态 + callId + skill', () => {
  const started = parseLiveEvent({ event: 'tool.started', tool_name: 'skill', args: { name: 'deploy' }, tool_call_id: 'c1' })
  assert.equal(started.kind, 'tool')
  assert.equal(started.state, 'running')
  assert.equal(started.name, 'skill')
  assert.equal(started.callId, 'c1')
  assert.deepEqual(started.skill, { name: 'deploy', action: 'view' })

  assert.equal(parseLiveEvent({ event: 'tool.completed', tool_name: 'Bash' }).state, 'done')
  assert.equal(parseLiveEvent({ event: 'tool.failed', tool_name: 'Bash' }).state, 'error')
})

test('parseLiveEvent：run 开始/结束', () => {
  assert.deepEqual(parseLiveEvent({ event: 'run.started' }), { kind: 'run', working: true })
  assert.deepEqual(parseLiveEvent({ event: 'run.completed' }), { kind: 'run', working: false })
  assert.deepEqual(parseLiveEvent({ event: 'run.stopped' }), { kind: 'run', working: false })
})

test('parseLiveEvent：plan.updated 有 plan 才返回', () => {
  const plan = { plan: [], execution_state: 'running' }
  assert.deepEqual(parseLiveEvent({ event: 'plan.updated', task_plan: plan }), { kind: 'plan', plan })
  assert.equal(parseLiveEvent({ event: 'plan.updated' }), null)
})

test('parseLiveEvent：resumed 读取 working 与 plans', () => {
  const ev = parseLiveEvent({ event: 'resumed', isWorking: true, taskPlans: [{ a: 1 }] })
  assert.equal(ev.kind, 'resume')
  assert.equal(ev.working, true)
  assert.equal(ev.plans.length, 1)
  assert.deepEqual(parseLiveEvent({ event: 'resumed' }), { kind: 'resume', working: false, plans: [] })
})

test('parseLiveEvent：未知事件/空输入 -> null', () => {
  assert.equal(parseLiveEvent(null), null)
  assert.equal(parseLiveEvent({}), null)
  assert.equal(parseLiveEvent({ event: 'whatever' }), null)
})
