// Run with: npm test. The nutritionist's chart: needs filled per food, checks, and the frozen copy.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFAULT_PLAN, readPlan } from '../src/components/consumer/household.ts'
import { averageDay, buildMenu } from '../src/components/consumer/weekMenu.ts'
import { buildChart, checksFor, foodTable } from '../src/components/nutritionist/chart.ts'

const { foods, dishes15: dishes } = JSON.parse(readFileSync(new URL('./fixtures/dishes.json', import.meta.url), 'utf8'))
const plan = (p) => ({ ...DEFAULT_PLAN, members: [{ kind: 'adult', kg: 60 }], budget: 700, ...p })
const menu = (p) => buildMenu(plan(p), dishes, foods)

test('the food table adds up to what the menu gives', () => {
  for (const p of [{}, { members: [{ kind: 'adult' }, { kind: 'child' }], budget: 1200 }, { days: 30, budget: 3000 }]) {
    const m = menu(p)
    const people = plan(p).members.length
    const each = plan(p).members.map((_, i) => foodTable(plan(p), m, foods, i))
    const avg = averageDay(plan(p), m, foods)
    for (const k of ['protein', 'iron', 'kcal'])
      assert.ok(Math.abs(each.reduce((s, t) => s + t.total[k], 0) / people - avg[k]) < 1e-6, k)
  }
  assert.equal(foodTable(plan(), menu(), foods, 0).needs.protein, 48)
  assert.equal(foodTable(plan({ condition: 'anaemia' }), menu({ condition: 'anaemia' }), foods, 0).needs.iron, 21)
})

test('daily foods are always kept, are paid for, and give way to an allergy', () => {
  const base = menu({ budget: 250 })
  const m = menu({ budget: 250, daily: { milk: 200, egg_farm: 50 } })
  assert.equal(m.rows.find((r) => r.id === 'milk').grams, 1400)
  assert.ok(m.cost > base.minCost && m.minCost > base.minCost + 100)
  assert.equal(menu({ daily: { egg_farm: 50 }, avoidAllergens: ['egg'] }).extras.egg_farm, undefined)
  assert.equal(menu({ daily: { milk: 200 }, excludeIds: ['milk'] }).extras.milk, undefined)
  assert.equal(menu({ daily: { no_such_food: 200 } }).extras.no_such_food, undefined)
  // Asked for by hand, so the money left does not add more of it.
  assert.equal(menu({ budget: 2000, daily: { fruit: 60 } }).extras.fruit, 60)
})

test('checks point at a kidney limit, a missing weight and the budget', () => {
  const over = plan({ condition: 'kidney', eggMeals: 14 })
  assert.equal(checksFor(over, buildMenu(over, dishes, foods), foods)[0].level, 'danger')
  const ok = checksFor(plan(), menu(), foods)
  assert.ok(ok.every((c) => c.level !== 'danger') && ok.some((c) => c.en.startsWith('Costs ৳')))
  const noKg = plan({ members: [{ kind: 'adult' }], budget: 100 })
  const texts = checksFor(noKg, buildMenu(noKg, dishes, foods), foods).filter((c) => c.level === 'warn').map((c) => c.en).join('\n')
  assert.match(texts, /no weight given/)
  assert.match(texts, /over the budget/)
})

test('low iron with anaemia comes first and cannot be missed', () => {
  const people = [{ kind: 'adult' }, { kind: 'adult' }, { kind: 'child' }, { kind: 'child' }]
  const p = plan({ members: people, condition: 'anaemia', budget: 1000 })
  const checks = checksFor(p, buildMenu(p, dishes, foods), foods)
  assert.match(checks[0].en, /has anaemia: iron is only \d+% of the raised need/)
  const share = Number(checks[0].en.match(/(\d+)%/)[1])
  assert.equal(checks[0].level, share < 60 ? 'danger' : 'warn')
  assert.equal(checks.filter((c) => /no weight given/.test(c.en)).length, 1)
  const rich = plan({ members: people, condition: 'anaemia', budget: 5000, daily: { soy_tvp: 150 } })
  assert.ok(checksFor(rich, buildMenu(rich, dishes, foods), foods).some((c) => c.level === 'ok' && /iron meets the raised need/.test(c.en)))
  assert.ok(checksFor(plan(), menu(), foods).every((c) => !/anaemia/.test(c.en)))
})

test('an approved chart holds everything the client needs, without the prices or notes of the live plan', () => {
  const p = plan({ members: [{ kind: 'adult', name: 'Rina' }], daily: { milk: 200 } })
  const m = buildMenu(p, dishes, foods)
  const c = JSON.parse(JSON.stringify(buildChart(p, m, foods)))
  assert.equal(c.week.length, 7)
  for (const id of c.week.flat()) assert.ok(c.dishes[id].items.some(([f]) => f === 'white_rice' || f === 'wheat_atta'), id)
  assert.equal(c.people[0].en, 'Rina')
  assert.ok(c.daily.some(([id]) => id === 'milk'))
  // Cooking every dish as written uses what the shopping list says.
  const used = {}
  c.week.forEach((day) => day.forEach((id) => c.dishes[id].items.forEach(([f, g]) => (used[f] = (used[f] ?? 0) + g))))
  c.daily.forEach(([f, g]) => (used[f] = (used[f] ?? 0) + g * 7))
  for (const r of c.rows) assert.ok(Math.abs(used[r.id] - r.grams) < 2, `${r.id} ${used[r.id]} ${r.grams}`)
})

test('a sent-in plan cannot break the desk', () => {
  for (const raw of [null, 'x', 5, [], { members: 'no', days: 1e9, budget: 'a', swaps: null, myPrices: [1], daily: { milk: 'x' } }, { members: [null, { kind: 'alien' }], mealsPerDay: 99, excludeIds: [1, 'soy'], condition: 'odd', fishMeals: 'x' }]) {
    const p = readPlan(raw)
    assert.ok(p.members.length >= 1 && p.days <= 60 && p.mealsPerDay <= 3 && p.condition === 'none')
    assert.ok(buildMenu(p, dishes, foods).cost > 0)
  }
})
