import { adj, connects, direction, linked, pathAnchor, reachable } from './connections.mjs'
import { rooms, offered } from './rooms.mjs'
import { atlasRules, eligible, finishPlacements, lootValue, options, place, royalAtRisk, tile, totals, turnCards } from './engine.mjs'
import { buildOrder, decodeLayout, layoutBoard } from './blueprint.mjs'
import { entrance, isMatch, layoutStatus } from './target.mjs'

const readyWorth = [11, 6, 3, 1.5]
const roomWorth = 110
const [freePaths, pathCost] = [16, 5]
const [shortlist, width] = [40, 9]
const steps = Array.from({ length: 14 }, (_, n) => 0.62 ** n)

function supports(from, id) {
  if (from === 'path') return true
  if (id === 'path') return false
  return rooms[id].upgrades.includes(from) || rooms[from].upgrades.includes(id) || [from, id].includes('garrison')
}

function goalFor(board, cells) {
  const { wanted: tiles, landing, boss, home, moveBoss } = layoutStatus(board, cells)
  const wanted = buildOrder(cells) ?? tiles
  const rank = new Map(wanted.map((i, n) => [i, n]))
  const feeds = new Map(
    wanted.map((i) => [
      i,
      adj[i].filter((j) => cells[j] && cells[j] !== 'architect' && supports(cells[j], cells[i]) && connects(tile(cells[i]), tile(cells[j]), i, j)),
    ]),
  )
  const exits = new Map(
    wanted
      .filter((i) => cells[i] === 'path')
      .map((i) => [i, adj[i].reduce((mask, j) => mask | (cells[j] === 'generator' ? direction(i, j) : 0), 0)]),
  )
  const later = (i) => landing.has(i)
  return { cells, wanted, landing, later, rank, feeds, exits, boss, home, moveBoss }
}

function roadCosts(b, active, { cells, landing }) {
  const cost = new Float64Array(81).fill(Infinity)
  const queue = []
  for (const i of active) if (pathAnchor(b[i])) queue.push(i), (cost[i] = 0)
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n]
    for (const j of adj[i]) {
      if (b[j]) continue
      const next = cost[i] + (cells[j] && cells[j] !== 'path' ? 2.6 : landing.has(j) ? 1.6 : 1)
      if (next >= cost[j]) continue
      cost[j] = next
      queue.push(j)
    }
  }
  return cost
}

function reachCosts(b, active, goal) {
  const { cells, wanted, feeds, later } = goal
  const road = roadCosts(b, active, goal)
  const reach = new Float64Array(81).fill(Infinity)
  const missing = wanted.filter((i) => !b[i])
  for (const i of missing) {
    const id = cells[i]
    const near = adj[i].filter((j) => active.has(j))
    if (near.length && eligible(b, i, tile(id), near, active)) reach[i] = 0
    else if (id === 'path') reach[i] = Number.isFinite(road[i]) ? Math.max(0, road[i] - 1) : Infinity
    else for (const j of adj[i]) if (!b[j] && road[j] < reach[i]) reach[i] = road[j]
  }
  for (let moved = true; moved; ) {
    moved = false
    for (const i of missing)
      for (const j of feeds.get(i))
        if (!b[j] && !later(j) && reach[j] + 1.6 < reach[i]) {
          reach[i] = reach[j] + 1.6
          moved = true
        }
  }
  return { reach, road, missing }
}

function appraise(state, goal) {
  const { b, active } = state
  const { cells, wanted, later, boss, moveBoss } = goal
  const { reach, road, missing } = reachCosts(b, active, goal)
  const ready = {}
  const extraPaths = b.filter((c, i) => c?.id === 'path' && cells[i] !== 'path').length
  let score = -26 * state.stored - pathCost * Math.max(0, extraPaths - freePaths)
  for (const i of wanted) {
    const c = b[i]
    if (!c) continue
    if (!isMatch(cells[i], c)) score -= c.id === 'path' ? 7 : 30
    else if (!active.has(i)) score += 60
    else score += 90 + (adj[i].some((j) => cells[j] && isMatch(cells[j], b[j]) && connects(c, b[j], i, j)) ? 10 : 0)
  }
  for (const i of missing) {
    if (later(i)) continue
    if (reach[i] > 0) score += Number.isFinite(reach[i]) ? 7 * steps[Math.min(13, Math.round(reach[i]))] : -45
    else (ready[cells[i]] ??= []).push(i)
  }
  for (const found of Object.values(ready)) found.forEach((_, n) => (score += readyWorth[n] ?? 0.5))
  if (moveBoss && !active.has(boss)) {
    const gap = Math.min(...adj[boss].map((j) => (b[j] ? Infinity : road[j])))
    score += Number.isFinite(gap) ? 60 * steps[Math.min(13, Math.round(gap))] : 0
  } else if (moveBoss) score += 95
  else if (boss >= 0 && active.has(boss) && boss !== goal.home) score -= 25
  state.reach = reach
  state.road = road
  return score
}

function grow(state, card, index, i, goal, cap) {
  const b = place(state.b, i, card, cap)
  const active = reachable(b)
  if (!active.has(i) || royalAtRisk(b, active)) return null
  for (const j of state.active) if (!active.has(j)) return null
  const next = {
    b,
    active,
    remaining: state.remaining.filter((n) => n !== index),
    moves: [...state.moves, { index, i }],
    stored: state.stored + Number(!!card.source),
  }
  next.score = appraise(next, goal)
  return next
}

function targetMoves(state, cards, goal, cap) {
  const { b, active, reach, road } = state
  const { cells, later, exits, wanted } = goal
  const seen = new Set()
  const next = []
  const frontier = options(b, active)
  const needs = wanted.filter((i) => !b[i] && !later(i) && reach[i] > 0 && Number.isFinite(reach[i]))
  for (const index of state.remaining) {
    const card = cards[index]
    const key = card.id + card.mask
    if (seen.has(key)) continue
    seen.add(key)
    const spots = []
    for (const [i, near] of frontier) {
      const wants = cells[i]
      if (later(i) || (wants && wants !== card.id && card.id !== 'path')) continue
      if (wants === card.id) {
        const exit = exits.get(i) ?? 0
        if ((card.mask & exit) === exit && eligible(b, i, card, near, active)) spots.push([i, -100])
      } else if (card.id === 'path' && road[i] <= 2.6 && eligible(b, i, card, near, active)) {
        const pull = needs.reduce((sum, j) => {
          const away = Math.abs((j % 9) - (i % 9)) + Math.abs(Math.floor(j / 9) - Math.floor(i / 9))
          return sum - steps[Math.min(13, away)]
        }, goal.moveBoss && adj[i].includes(goal.boss) ? -3 : 0)
        spots.push([i, pull + (wants ? 1.5 : 0)])
      }
    }
    spots.sort((x, y) => x[1] - y[1] || (goal.rank.get(x[0]) ?? 99) - (goal.rank.get(y[0]) ?? 99))
    for (const [i] of spots.slice(0, card.id === 'path' ? 4 : 3)) {
      const grown = grow(state, card, index, i, goal, cap)
      if (grown) next.push(grown)
    }
  }
  return next
}

function looseTiles(b, active) {
  const order = new Map()
  const low = new Map()
  const cuts = new Set()
  function visit(i, parent) {
    order.set(i, order.size)
    low.set(i, order.get(i))
    let children = 0
    for (const j of linked(b, i)) {
      if (j === parent) continue
      if (order.has(j)) low.set(i, Math.min(low.get(i), order.get(j)))
      else {
        children++
        visit(j, i)
        low.set(i, Math.min(low.get(i), low.get(j)))
        if (parent >= 0 && low.get(j) >= order.get(i)) cuts.add(i)
      }
    }
    if (parent < 0 && children > 1) cuts.add(i)
  }
  visit(entrance, -1)
  return [...active].filter((i) => i !== entrance && b[i].id !== 'architect' && !cuts.has(i) && !b[i].locked)
}

function expectedLoss({ b, active }, goal) {
  const loose = looseTiles(b, active)
  const own = loose.filter((i) => isMatch(goal.cells[i], b[i])).length
  return loose.length ? (own * Math.min(loose.length, active.size / 8)) / loose.length : 0
}

function outlook(state, goal) {
  return (state.outlook ??= state.score - roomWorth * expectedLoss(state, goal))
}

function fillLayout(state, cards, goal, cap) {
  const fits = (s) => {
    const { index, i } = s.moves.at(-1)
    return !cards[index].source && cards[index].id === goal.cells[i] && s.score > state.score
  }
  const [next] = targetMoves(state, cards, goal, cap).filter(fits).sort((x, y) => outlook(y, goal) - outlook(x, goal))
  return next ? fillLayout(next, cards, goal, cap) : state
}

function addSpares(state, cards, goal, cap, rules) {
  let best = state
  const worth = (s) => outlook(s, goal) + lootValue(totals(s.b, s.active, rules)) / 40
  let value = worth(best)
  for (const index of state.remaining) {
    const card = cards[index]
    if (card.source || card.id === 'sacrifice' || card.id === 'spymaster') continue
    let pick
    for (const [i, near] of options(best.b, best.active)) {
      if (goal.cells[i] || goal.landing.has(i) || !eligible(best.b, i, card, near, best.active)) continue
      const links = near.filter((j) => connects(card, best.b[j], i, j))
      if (links.length !== 1) continue
      const next = grow(best, card, index, i, goal, cap)
      if (!next || next.score < best.score - 1) continue
      const total = worth(next)
      if (total > value && (!pick || total > pick.total)) pick = { next, total }
    }
    if (!pick) continue
    best = pick.next
    value = pick.total
  }
  return best
}

function wantsReroll(state, hand, inventory, goal, rules) {
  if (rules.skipReroll || !inventory.includes('reroll')) return false
  const left = state.remaining.filter((n) => n < hand.length).length
  if (!left) return false
  const { cells, wanted, later } = goal
  const useful = new Set(wanted.filter((i) => !state.b[i] && !later(i) && state.reach[i] === 0).map((i) => cells[i]))
  const paths = wanted.some(
    (i) => !state.b[i] && !later(i) && state.reach[i] < 3 && (state.reach[i] > 0 || cells[i] === 'path'),
  )
  const chance = 0.5 * Number(paths) + (0.5 * [...useful].filter((id) => id !== 'path').length) / (offered.length - 1)
  return 1 - (1 - chance) ** left > (left > 1 ? 0.55 : 0.7)
}

function search(board, cards, playable, goal, cap) {
  const doors = [...goal.exits].filter(([i, exit]) => exit && !board[i])
  const uses = ({ id, mask }) => (id === 'path' ? doors.filter(([, exit]) => (mask & exit) === exit).length : 0)
  const remaining = playable.slice().sort((x, y) => uses(cards[x]) - uses(cards[y]))
  let best = { b: board, active: reachable(board), remaining, moves: [], stored: 0 }
  best.score = appraise(best, goal)
  let beam = [best]
  for (let depth = 0; depth < cards.length && beam.length; depth++) {
    const seen = new Set()
    beam = beam
      .flatMap((s) => targetMoves(s, cards, goal, cap))
      .sort((x, y) => y.score - x.score)
      .filter((s) => {
        const key = s.moves.map((m) => m.i + cards[m.index].id).sort().join()
        return !seen.has(key) && seen.add(key)
      })
      .slice(0, shortlist)
      .sort((x, y) => outlook(y, goal) - outlook(x, goal))
      .slice(0, width)
    if (beam.length && outlook(beam[0], goal) > outlook(best, goal)) best = beam[0]
  }
  return best
}

export function customPlan(board, hand, inventory, cells, farm, rules) {
  const cards = turnCards(hand, inventory)
  const goal = goalFor(board, cells)
  const playable = cards.flatMap((c, i) => (offered.includes(c.id) ? [i] : []))
  let best = search(board, cards, playable, goal, rules.cap)
  const reroll = wantsReroll(best, hand, inventory, goal, rules)
  if (reroll && best.stored) {
    const drawn = playable.filter((i) => !cards[i].source)
    const held = search(board, cards, drawn, goal, rules.cap)
    if (wantsReroll(held, hand, inventory, goal, rules)) best = held
  }
  if (!reroll) best = addSpares(fillLayout(best, cards, goal, rules.cap), cards, goal, rules.cap, rules)
  const placed = best.b.slice()
  const spend = []
  for (const { index, i } of best.moves) {
    if (cards[index].source) spend.push({ n: cards[index].source - 1, i })
    placed[i] = tile(placed[i].id, placed[i].t, placed[i].mask)
  }
  const plan = {
    board: placed,
    cards,
    moves: best.moves,
    noPlacement: false,
    extension: undefined,
    skipped: best.remaining.filter((i) => i < hand.length).sort((x, y) => x - y),
    reroll,
    spend,
  }
  return reroll ? plan : finishPlacements(plan, inventory, farm, { ...rules, layout: cells })
}

export function calculateCustom(state) {
  const { cells } = decodeLayout(state.layout)
  const rules = atlasRules(state)
  if (!cells) return null
  if (!state.hand) return { board: layoutBoard(cells, rules.cap), steps: [] }
  if (state.skipReroll) rules.skipReroll = true
  return customPlan(state.board, state.hand, state.inventory, cells, state.farm, rules)
}
