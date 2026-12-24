// Run with: npm test (Node 22.18+ reads TypeScript directly)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as N from '../src/components/track/nutrition.ts'
import { FOODS, MEALS } from '../src/components/track/foods.ts'
import { TYPICAL, advisorReport, countOnce, foodsIn } from '../src/components/home/report.ts'

const person = (p) => ({ name: '', sex: 'female', age: 30, activity: 'moderate', stage: 'none', health: 'none', avoid: [], ...p })

test('energy matches the published equations', () => {
  // Woman 30, 55 kg: (8.126 × 55 + 845.6) × 1.85 = 2391
  assert.equal(N.dailyNeeds(person({ kg: 55 })).kcal, 2390)
  assert.equal(N.dailyNeeds(person({ age: 8 })).kcal, 1700)
  assert.equal(N.dailyNeeds(person({ age: 17, sex: 'male', activity: 'light' })).kcal, 2900)
  assert.equal(N.dailyNeeds(person({ kg: 55, stage: 'pregnancy_t2' })).kcal, 2680)
})

test('vitamin and mineral needs match the FAO/WHO table', () => {
  const w = N.dailyNeeds(person({}))
  assert.deepEqual([w.iron, w.zinc, w.calcium, w.vita, w.folate, w.vitc], [29, 4.9, 1000, 500, 400, 45])
  const m = N.dailyNeeds(person({ sex: 'male', age: 70 }))
  assert.deepEqual([m.iron, m.zinc, m.calcium, m.vita], [14, 7, 1300, 600])
  const l = N.dailyNeeds(person({ stage: 'breastfeeding' }))
  assert.deepEqual([l.iron, l.zinc, l.vita, l.folate, l.vitc], [15, 9.5, 850, 500, 70])
})

test('every age, sex and stage gives sensible needs', () => {
  for (let age = N.MIN_AGE; age <= N.MAX_AGE; age++)
    for (const sex of ['female', 'male'])
      for (const stage of ['none', 'pregnancy_t1', 'pregnancy_t2', 'pregnancy_t3', 'breastfeeding']) {
        const n = N.dailyNeeds(person({ age, sex, stage }))
        for (const [k, v] of Object.entries(n)) assert.ok(Number.isFinite(v) && v > 0, `${age} ${sex} ${stage} ${k} ${v}`)
        assert.ok(n.kcal >= 900 && n.kcal <= 4000)
        if (sex === 'male') assert.deepEqual(n, N.dailyNeeds(person({ age, sex })))
      }
})

test('pregnancy has no iron figure and kidney disease has no targets or suggestions', () => {
  assert.equal(N.dailyNeeds(person({ stage: 'pregnancy_t3' })).iron, undefined)
  const k = N.dailyNeeds(person({ health: 'kidney', kg: 60 }))
  assert.deepEqual(k, {})
  assert.deepEqual(N.gaps(N.emptyTotals(), k), [])
  assert.deepEqual(N.suggestFoods('protein', k, []), [])
})

test('food table is complete and energy agrees with protein, carbs and fat', () => {
  assert.equal(new Set(N.ITEMS.map((i) => i.id)).size, N.ITEMS.length)
  const ids = new Set(FOODS.map((f) => f.id))
  for (const m of MEALS) for (const [id] of m.parts) assert.ok(ids.has(id), `${m.id}: ${id}`)
  for (const f of FOODS) {
    assert.equal(f.per100.length, 11, f.id)
    const [kcal, p, c, fat] = f.per100
    assert.ok(p + c + fat <= 101, f.id)
    assert.ok(Math.abs(4 * (p + c) + 9 * fat - kcal) <= Math.max(25, kcal * 0.17), f.id)
  }
})

test('totals, week average and days', () => {
  const two = N.sumEntries([{ id: 'egg', n: 2 }, { id: 'gone', n: 1 }])
  assert.ok(Math.abs(two.protein - 12.6) < 0.1)
  const w = N.weekAverage({ '2027-01-01': [{ id: 'egg', n: 2 }], '2026-12-31': [{ id: 'egg', n: 4 }], '2026-12-20': [{ id: 'egg', n: 9 }] }, '2027-01-02')
  assert.equal(w.logged, 2)
  assert.ok(Math.abs(w.avg.protein - 18.9) < 0.1)
  assert.equal(N.shiftDay('2027-01-01', -1), '2026-12-31')
  assert.equal(N.shiftDay('2028-02-28', 1), '2028-02-29')
})

test('suggestions close the gap and leave out foods the person avoids', () => {
  const needs = N.dailyNeeds(person({}))
  assert.equal(N.gaps(N.sumEntries([{ id: 'rice', n: 3 }]), needs).includes('vitc'), true)
  assert.equal(N.suggestFoods('vitc', needs, [])[0].item.id, 'guava')
  for (const k of ['protein', 'iron', 'calcium', 'zinc'])
    for (const s of N.suggestFoods(k, needs, ['soy', 'milk', 'egg', 'fish', 'peanut'], 9))
      assert.ok(!s.item.avoid.length, `${k}: ${s.item.id}`)
})

const scanOf = (kind, ...ids) => ({ kind, items: ids.map((id) => ({ id, name_en: 'x', name_bn: 'x' })) })

test('a photo never counts the same rice or dal twice', () => {
  const same = (ids, want) => assert.deepEqual(countOnce(ids), want, ids.join())
  same(['rice', 'cucumber', 'lal_shak', 'm_cholar_dal_bhat'], ['cucumber', 'lal_shak', 'm_cholar_dal_bhat'])
  same(['rice', 'lentils', 'm_khichuri', 'egg'], ['m_khichuri', 'egg'])
  same(['m_cholar_dal_bhat', 'm_khichuri'], ['m_khichuri'])
  same(['m_fish_bhat', 'm_egg_bhat'], ['m_fish_bhat', 'egg'])
  same(['m_dal_bhat', 'm_thin_dal'], ['m_dal_bhat'])
  // Real extras stay: a full bhorta beside the few potatoes in a curry, and ruti beside rice.
  same(['m_fish_bhat', 'm_alu_bhorta', 'm_dal_ruti'], ['m_fish_bhat', 'm_alu_bhorta', 'm_dal_ruti'])
  same(['rice', 'rui', 'm_thin_dal', 'potato'], ['rice', 'rui', 'm_thin_dal', 'potato'])
  for (const a of MEALS)
    for (const b of MEALS) {
      const rice = countOnce(['rice', a.id, b.id]).filter((id) => id === 'rice' || MEALS.find((m) => m.id === id)?.parts.some(([f]) => f === 'rice'))
      assert.equal(rice.length, 1, `${a.id} ${b.id}`)
    }
  // A menu is a list to choose from, so its dishes all stay.
  assert.deepEqual(foodsIn(scanOf('menu', 'm_fish_bhat', 'm_egg_bhat', null, 'gone')), ['m_fish_bhat', 'm_egg_bhat'])
})

test('the advisor is told the same figures as the report shows', () => {
  const r = advisorReport(scanOf('meal', 'rice', 'm_khichuri', 'cucumber'), TYPICAL)
  assert.deepEqual(r.foods, ['m_khichuri', 'cucumber'])
  const totals = N.sumEntries(r.foods.map((id) => ({ id, n: 1 })))
  const needs = N.dailyNeeds(TYPICAL)
  assert.equal(r.need_pct.iron, Math.round((totals.iron / needs.iron) * 100))
  assert.deepEqual(r.low, N.gaps(totals, needs))
  assert.equal(advisorReport(scanOf('other'), TYPICAL), undefined)
  assert.deepEqual(advisorReport(scanOf('meal', 'rice'), { ...TYPICAL, health: 'kidney' }), { foods: ['rice'], need_pct: {}, low: [] })
})
