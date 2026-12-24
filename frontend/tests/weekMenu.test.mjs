// Run with: npm test. fixtures/dishes.json is a saved answer of POST /api/dishes (15 g protein) and GET /api/ingredients.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFAULT_PLAN, readPlan } from '../src/components/consumer/household.ts'
import { animalCounts, averageDay, buildMenu, sidesOf } from '../src/components/consumer/weekMenu.ts'

const { foods, dishes15: dishes, noSoya15 } = JSON.parse(readFileSync(new URL('./fixtures/dishes.json', import.meta.url), 'utf8'))
const plan = (p) => ({ ...DEFAULT_PLAN, members: [{ kind: 'adult' }], budget: 700, ...p })
const menu = (p) => buildMenu(plan(p), dishes, foods)

test('a bigger budget buys a better week, and never goes over', () => {
  const costs = [350, 500, 700, 1000].map((budget) => {
    const m = menu({ budget })
    assert.ok(m.cost <= budget, `${m.cost} > ${budget}`)
    // Above about ৳700 for one person there is nothing more worth adding: the rest is theirs to keep.
    assert.ok(m.cost >= Math.min(budget, 700) * 0.9, `৳${budget} only uses ৳${Math.round(m.cost)}`)
    return m.cost
  })
  for (let i = 1; i < costs.length; i++) assert.ok(costs[i] > costs[i - 1] + 25, costs.join(' '))
  const a = animalCounts(menu({ budget: 700 }))
  assert.ok(a.fish >= 2 && a.egg >= 2, JSON.stringify(a))
})

test('the shopping list is exactly the menu', () => {
  for (const p of [{}, { budget: 1000 }, { days: 30, budget: 3000 }, { mealsPerDay: 3 }, { days: 3 }, { fishMeals: 14 }]) {
    const m = menu(p)
    const want = {}
    m.week.forEach((day, d) =>
      day.forEach((dish) => {
        for (const i of dish.score.items) want[i.id] = (want[i.id] ?? 0) + i.grams * m.repeats[d]
        for (const [id, g] of sidesOf(plan(p), dish)) want[id] = (want[id] ?? 0) + g * m.repeats[d]
      })
    )
    for (const [id, g] of Object.entries(m.extras)) want[id] = (want[id] ?? 0) + g * plan(p).days
    assert.deepEqual(m.rows.map((r) => r.id).sort(), Object.keys(want).sort())
    for (const r of m.rows) assert.ok(Math.abs(r.grams - want[r.id]) < 1e-6, r.id)
    assert.equal(m.repeats.reduce((a, b) => a + b), plan(p).days)
  }
})

test('fish twice a day is possible, and is on the menu and the list', () => {
  const m = menu({ fishMeals: 14 })
  assert.equal(animalCounts(m).fish, 14)
  const fish = m.rows.find((r) => r.id === 'fish_pangas_rohu')
  assert.equal(fish.meals, 14)
  assert.ok(Math.abs(fish.grams - 14 * 60) < 1)
  assert.equal(animalCounts(menu({ fishMeals: 7 })).fish, 7)
  assert.ok(menu({ fishMeals: 7 }).week.every((day) => day.some((d) => d.kind === 'fish')))
})

test('choices are respected', () => {
  assert.deepEqual(animalCounts(menu({ budget: 5000, fishMeals: 0, eggMeals: 0, chickenMeals: 0 })), { fish: 0, chicken: 0, egg: 0 })
  assert.equal(menu({ budget: 5000, avoidAllergens: ['milk'] }).extras.milk, undefined)
  const m = menu({ swaps: { '2-1': 'chicken_curry', '0-0': 'gone' }, chickenMeals: 0 })
  assert.equal(m.week[2][1].id, 'chicken_curry')
  assert.equal(animalCounts(m).chicken, 1)
})

test('no plain rice beside ruti, no dish twice in a day, breakfast is breakfast food', () => {
  const m = menu({ mealsPerDay: 3, budget: 900 })
  for (const day of m.week) {
    assert.equal(new Set(day.map((d) => d.id)).size, 3)
    assert.ok(!['fish', 'chicken'].includes(day[0].kind))
    for (const d of day) if (d.id.includes('ruti')) assert.equal(sidesOf(plan({}), d)[0][0], 'wheat_atta')
  }
})

test('kidney plans get nothing extra on their own', () => {
  const m = menu({ condition: 'kidney', budget: 5000 })
  assert.deepEqual(animalCounts(m), { fish: 0, chicken: 0, egg: 0 })
  assert.ok(!Object.keys(m.extras).length && m.week.flat().every((d) => d.staple === 'white_rice'))
})

test('too little money gives the few cheapest dishes in turn and says what they cost', () => {
  const m = menu({ budget: 100 })
  assert.ok(m.cost > 100 && m.cost < m.minCost * 1.25, `${m.cost} ${m.minCost}`)
  assert.ok(new Set(m.week.flat().map((d) => d.id)).size >= 3)
  assert.equal(buildMenu(plan({}), [], foods), null)
})

test('a tight week or no soya still has variety, and says nothing false about complete protein', () => {
  const ids = (m) => m.week.flat().map((d) => d.id)
  for (const budget of [100, 250, 300, 330, 360, 500])
    for (const list of [dishes, noSoya15]) {
      const m = buildMenu(plan({ budget }), list, foods)
      const most = Math.max(...ids(m).map((id) => ids(m).filter((x) => x === id).length))
      assert.ok(new Set(ids(m)).size >= 3 && most <= 5, `${budget}: ${ids(m)}`)
      for (const day of m.week) assert.notEqual(day[0].id, day[1].id)
    }
  // The nearly complete dishes are cheaper, but "the least a complete-protein plan costs" ignores them.
  const m = buildMenu(plan({ budget: 100 }), noSoya15, foods)
  assert.ok(noSoya15.some((d) => d.kind === 'plant' && !d.score.is_complete_protein) && m.cost < m.minCost)
})

test('old saved plans still open', () => {
  const p = readPlan({ budget: 500, eggsPerWeek: 0, fishPerWeek: 3 })
  assert.deepEqual([p.budget, p.eggMeals, p.fishMeals, p.swaps], [500, null, 3, {}])
  assert.ok(!('fishPerWeek' in p))
  assert.ok(averageDay(p, buildMenu(p, dishes, foods), foods).protein > 20)
})
