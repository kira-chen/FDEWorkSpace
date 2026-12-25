import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../src/api/seed.js'
import { convert } from '../src/api/convert.js'
import { scaffold } from '../src/api/template.js'
import { previewDefinition, previewValues, previewDraft } from '../src/api/preview.js'
import { demoCases } from '../src/api/evaluation.js'
test('联合站场景分开登记、独立核实和授权关闭，维修回报不能误作关闭', async () => {
  const db = seed(),
    c = db.candidates.find((x) => x.positionName === '联合站故障整改跟踪员')
  convert(db, c)
  const scene = scaffold(db.scenes[0], c),
    page = scene.app.pages[0]
  assert.equal(scene.flows.length, 3)
  const def = previewDefinition(scene, page)
  assert.equal(def.kind, 'repair')
  const draft = await previewDraft(page, def, previewValues(def))
  assert.match(draft.suggestion, /关闭授权/)
  assert.match(demoCases(scene.skills[0].name)[0].expected, /待核实/)
})
