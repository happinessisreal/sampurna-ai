// Run with: npm test (Node 22.18+ reads TypeScript directly)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as N from '../src/components/track/nutrition.ts'
import { FOODS, MEALS } from '../src/components/track/foods.ts'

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
