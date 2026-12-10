import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wholeDiskName, parseDiskstats, perCoreUsage } from '../src/metrics.mjs'

/* ---------------- wholeDiskName ---------------- */

test('wholeDiskName：整盘名保持不变（可带 /dev/ 前缀）', () => {
  assert.equal(wholeDiskName('sda'), 'sda')
  assert.equal(wholeDiskName('/dev/sda'), 'sda')
  assert.equal(wholeDiskName('nvme0n1'), 'nvme0n1')
  assert.equal(wholeDiskName('mmcblk0'), 'mmcblk0')
})

test('wholeDiskName：分区名归并到整盘', () => {
  assert.equal(wholeDiskName('sda1'), 'sda')
  assert.equal(wholeDiskName('nvme0n1p2'), 'nvme0n1')
  assert.equal(wholeDiskName('mmcblk0p1'), 'mmcblk0')
})

test('wholeDiskName：虚拟/无法识别 -> null', () => {
  assert.equal(wholeDiskName('loop0'), null)
  assert.equal(wholeDiskName('dm-0'), null)
  assert.equal(wholeDiskName(''), null)
  assert.equal(wholeDiskName(null), null)
})

/* ---------------- parseDiskstats ---------------- */

const LINE = (name, reads, readSec, writes, writeSec, ioMs) =>
  `   8       0 ${name} ${reads} 0 ${readSec} 0 ${writes} 0 ${writeSec} 0 0 ${ioMs} 0`

test('parseDiskstats：解析整盘字段', () => {
  const text = LINE('sda', 100, 2000, 50, 1000, 300)
  const rec = parseDiskstats(text, 'sda')
  assert.deepEqual(rec, { name: 'sda', reads: 100, readSectors: 2000, writes: 50, writeSectors: 1000, ioMs: 300 })
})

test('parseDiskstats：优先 preferred，否则退回首块整盘', () => {
  const text = [LINE('sda', 1, 2, 3, 4, 5), LINE('nvme0n1', 9, 8, 7, 6, 5)].join('\n')
  assert.equal(parseDiskstats(text, 'nvme0n1').name, 'nvme0n1')
  assert.equal(parseDiskstats(text, 'not-exist').name, 'sda')
})

test('parseDiskstats：忽略分区行、空输入返回 null', () => {
  const text = [LINE('sda1', 1, 2, 3, 4, 5), LINE('sda', 1, 2, 3, 4, 5)].join('\n')
  assert.equal(parseDiskstats(text, null).name, 'sda')
  assert.equal(parseDiskstats('', null), null)
})

/* ---------------- perCoreUsage ---------------- */

test('perCoreUsage：基于两次采样增量', () => {
  const prev = [{ total: 50, idle: 25 }]
  const cur = [{ total: 100, idle: 50 }]
  assert.deepEqual(perCoreUsage(cur, prev), [50])
})

test('perCoreUsage：无前值 -> 0；多核逐一计算', () => {
  assert.deepEqual(perCoreUsage([{ total: 100, idle: 50 }], null), [0])
  const out = perCoreUsage(
    [{ total: 100, idle: 100 }, { total: 100, idle: 0 }],
    [{ total: 0, idle: 0 }, { total: 0, idle: 0 }]
  )
  assert.deepEqual(out, [0, 100])
})
