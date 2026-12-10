import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toolArg, parseToolMessages } from '../src/tool-history.mjs'

test('toolArg：优先取白名单键', () => {
  assert.equal(toolArg({ command: 'ls -la /etc' }), 'ls -la /etc')
  assert.equal(toolArg({ file_path: '/a/b.txt' }), '/a/b.txt')
})

test('toolArg：折叠空白并截断到 160', () => {
  assert.equal(toolArg({ command: '  a\n\t b   c ' }), 'a b c')
  assert.equal(toolArg({ command: 'x'.repeat(300) }).length, 160)
})

test('toolArg：非对象/空输入返回空串', () => {
  assert.equal(toolArg(null), '')
  assert.equal(toolArg(undefined), '')
  assert.equal(toolArg('str'), '')
})

test('toolArg：敏感字段不泄露', () => {
  assert.equal(toolArg({ api_token: 'sk-SECRET', password: 'hunter2' }), '')
  assert.equal(toolArg({ api_token: 'sk-SECRET', filename: 'report.pdf' }), 'report.pdf')
})

test('parseToolMessages：assistant 调用 + tool 结果 -> done', () => {
  const now = 1_000_000_000_000
  const ts = now / 1000
  const messages = [
    { role: 'assistant', timestamp: ts, tool_calls: [{ id: '1', function: { name: 'Read', arguments: '{"file_path":"/x"}' } }] },
    { role: 'tool', timestamp: ts, tool_call_id: '1', content: 'file contents' }
  ]
  const out = parseToolMessages(messages, 8, now)
  assert.equal(out.length, 1)
  assert.equal(out[0].name, 'Read')
  assert.equal(out[0].arg, '/x')
  assert.equal(out[0].state, 'done')
})

test('parseToolMessages：Error 前缀 -> error', () => {
  const now = 1_000_000_000_000
  const messages = [
    { role: 'assistant', timestamp: now / 1000, tool_calls: [{ id: '2', function: { name: 'Bash', arguments: '{"command":"false"}' } }] },
    { role: 'tool', timestamp: now / 1000, tool_call_id: '2', content: 'Error: boom' }
  ]
  assert.equal(parseToolMessages(messages, 8, now)[0].state, 'error')
})

test('parseToolMessages：无结果按时间窗判 running/idle', () => {
  const now = 1_000_000_000_000
  const recent = [{ role: 'assistant', timestamp: now / 1000 - 60, tool_calls: [{ id: 'r', function: { name: 'X', arguments: '{}' } }] }]
  const old = [{ role: 'assistant', timestamp: now / 1000 - 3600, tool_calls: [{ id: 'o', function: { name: 'Y', arguments: '{}' } }] }]
  assert.equal(parseToolMessages(recent, 8, now)[0].state, 'running')
  assert.equal(parseToolMessages(old, 8, now)[0].state, 'idle')
})

test('parseToolMessages：遵守 limit', () => {
  const now = 1_000_000_000_000
  const msgs = []
  for (let i = 0; i < 20; i++) {
    msgs.push({ role: 'assistant', timestamp: now / 1000 - i, tool_calls: [{ id: 'c' + i, function: { name: 'T' + i, arguments: '{}' } }] })
  }
  assert.equal(parseToolMessages(msgs, 5, now).length, 5)
})
