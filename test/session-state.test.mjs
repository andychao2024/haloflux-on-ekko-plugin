import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messagesWorking } from '../src/session-state.mjs'

test('空/非数组 -> false', () => {
  assert.equal(messagesWorking([]), false)
  assert.equal(messagesWorking(null), false)
})

test('最后一条是 user/tool -> 仍在工作', () => {
  assert.equal(messagesWorking([{ role: 'user' }]), true)
  assert.equal(messagesWorking([{ role: 'tool', content: 'r' }]), true)
})

test('最后一条是普通 assistant -> 结束', () => {
  assert.equal(messagesWorking([{ role: 'assistant', content: 'done' }]), false)
})

test('assistant 携带未返回 tool_calls -> 工作', () => {
  assert.equal(messagesWorking([{ role: 'assistant', tool_calls: [{ id: '1' }] }]), true)
  assert.equal(messagesWorking([{ role: 'assistant', tool_calls: [] }]), false)
})

test('tool_calls 为 JSON 字符串也识别', () => {
  assert.equal(messagesWorking([{ role: 'assistant', tool_calls: '[{"id":"1"}]' }]), true)
  assert.equal(messagesWorking([{ role: 'assistant', tool_calls: '[]' }]), false)
  assert.equal(messagesWorking([{ role: 'assistant', tool_calls: 'not-json' }]), false)
})
