#!/usr/bin/env node
/**
 * 客户端必须是单文件：Studio 以 blob/inline module 加载 client.mjs，
 * 相对 import 会报 “base scheme isn't hierarchical”。这里把舞台 HTML
 * 直接内联成常量，生成最终的 client.mjs。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// page-html.mjs 是构建中间产物、不纳入版本库：必须先跑 build-page 生成。
if (!existsSync(join(root, 'page-html.mjs'))) {
  console.error('缺少 page-html.mjs（构建中间产物，不入库）。请先执行：node scripts/build-page.mjs')
  process.exit(1)
}
const src = readFileSync(join(root, 'src-client/client.src.mjs'), 'utf8')
// 会话历史解析器与单元测试共用同一份源码，这里去掉 export 后内联进单文件客户端
const toolHistory = readFileSync(join(root, 'src/tool-history.mjs'), 'utf8')
  .replace(/^export function parseToolMessages/m, 'function parseToolMessages')
const sessionState = readFileSync(join(root, 'src/session-state.mjs'), 'utf8')
  .replace(/^export function messagesWorking/m, 'function messagesWorking')
const motionSignals = readFileSync(join(root, 'src/motion-signals.mjs'), 'utf8')
  .replace(/^export function applyMotionSignals/m, 'function applyMotionSignals')
const page = readFileSync(join(root, 'page-html.mjs'), 'utf8')
function extractConst(name) {
  const marker = `export const ${name} = `
  const start = page.indexOf(marker)
  if (start < 0) throw new Error(`page-html.mjs 缺少 ${name}`)
  const rest = page.slice(start + marker.length)
  // 值一直延伸到下一个 'export const' 之前
  const end = rest.indexOf('\nexport const ')
  const raw = (end < 0 ? rest : rest.slice(0, end)).trim()
  return JSON.parse(raw)
}
const html = extractConst('PAGE_HTML')
const mobilePatch = extractConst('PAGE_MOBILE_PATCH')

const out = '/* 由 scripts/build-client.mjs 生成，勿手改。源码：src-client/client.src.mjs */\n' +
  'const PAGE_HTML = ' + JSON.stringify(html) + '\n' +
  'const PAGE_MOBILE_PATCH = ' + JSON.stringify(mobilePatch) + '\n' +
  src + '\n' + toolHistory + '\n' + sessionState + '\n' + motionSignals
writeFileSync(join(root, 'client.mjs'), out)
console.log('client.mjs', out.length, 'bytes')
