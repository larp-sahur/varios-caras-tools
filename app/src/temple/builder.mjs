import { rooms } from './rooms.mjs'
import { coord, displayedTotals, labels } from './engine.mjs'
import { hint } from './hints.mjs'
import { glyph, icon, roman, tileArt } from './icons.mjs'
import { entrance } from './target.mjs'
import {
  blank,
  decodeLayout,
  encodeLayout,
  layoutBoard,
  openTiles,
  putRoom,
  roomsIn,
  takeRoom,
} from './blueprint.mjs'

const draftKey = 'temple-solver-layout-v1'
const button = (action, text, cls = '', attr = '') =>
  `<button type="button" data-build="${action}" class="${cls}" ${attr}>${text}</button>`
const tool = (action, image, label, disabled) =>
  button(action, icon(image), 'tool', `title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}`)
const title = ({ id, t }) => rooms[id].name + (rooms[id].max > 1 ? ' ' + roman[t] : '')
const count = (n) => n + (n === 1 ? ' room' : ' rooms')

function savedDraft() {
  try {
    return decodeLayout(localStorage.getItem(draftKey)).cells ?? blank()
  } catch {
    return blank()
  }
}

export function createBuilder({ root, modal, dialog, notify, update, percent, frame, palette, rules, use }) {
  let cells = savedDraft()
  let pick = 'path'
  let drawn = []
  let editing
  let latest = entrance
  let copied
  const past = []
  const later = []
  const choice = (id, action) =>
    button(
      action + ':' + id,
      '<b hidden></b>' + glyph(id) + '<span>' + rooms[id].name + '</span>',
      '',
      `aria-label="${rooms[id].name}" title="${rooms[id].description}"`,
    )
  root.innerHTML = frame('Layout board', 'Layout bonuses')
  const part = (selector) => root.querySelector(selector)
  part('.controls').innerHTML = `<div class="content">
    <h2>Build a Layout</h2>
    <div class="palette"><div class="row"></div><div class="picker">${palette.map((id) => choice(id, 'pick')).join('')}</div></div>
    <div class="layoutCode"><div class="row"><strong>Layout code</strong>${button('copy', '', 'small')}</div><code></code></div>
    <div class="cta">${button('use', icon('check') + ' Use this layout', 'primary')}</div>
  </div>`
  const tiles = part('.grid').getElementsByClassName('cell')

  function paint(next) {
    if (!drawn.length) {
      part('.grid').insertAdjacentHTML('beforeend', next.join(''))
      tiles[entrance].tabIndex = 0
    } else
      next.forEach((html, i) => {
        if (html === drawn[i]) return
        const { tabIndex } = tiles[i]
        const focused = tiles[i] === document.activeElement
        tiles[i].outerHTML = html
        tiles[i].tabIndex = tabIndex
        if (focused) tiles[i].focus({ preventScroll: true })
      })
    drawn = next
  }

  function drawTile(board, i, open) {
    const c = board[i]
    const label = coord(i) + ' · ' + (c ? title(c) : open ? rooms[pick].name + ' fits here' : 'Empty')
    const kind = c ? 'filled' + (c.id === 'path' ? ' road' : '') : open ? 'open' : ''
    return button(
      'tile:' + i,
      c ? tileArt(board, i, i === entrance ? c.mask : 0) : '',
      'cell ' + kind,
      `aria-label="${label}" title="${label}" tabindex="-1"`,
    )
  }

  function drawPalette() {
    const placed = (id) => cells.filter((c, i) => c === id && i !== entrance).length
    for (const option of part('.picker').children) {
      const id = option.dataset.build.split(':')[1]
      const badge = option.firstElementChild
      badge.hidden = !placed(id)
      badge.textContent = placed(id)
      option.classList.toggle('active', id === pick)
      option.classList.toggle('unavailable', !openTiles(cells, id).size)
      option.setAttribute('aria-pressed', id === pick)
    }
    const total = roomsIn(cells).length
    const note = openTiles(cells, pick).size
      ? (['Tap a green tile', 'Tap a room to change it'][total] ?? '')
      : pick === 'sacrifice' && cells.includes(pick)
        ? 'One per temple'
        : 'No tile fits yet'
    const { name, description } = rooms[pick]
    const detail = pick === 'architect' ? 'Optional. Mark where you want him to end up.' : description
    update(part('.palette .row'), `<strong>${hint(name, detail)}</strong><span>${note}</span>`)
  }

  function draw() {
    const board = layoutBoard(cells, rules().cap)
    const open = openTiles(cells, pick)
    const total = roomsIn(cells).length
    const mods = displayedTotals(board, undefined, rules())
    const bonuses = Object.keys(labels)
      .filter((k) => mods[k])
      .map((k) => `<div><dt>${labels[k]}</dt><dd>${percent(mods[k])}</dd></div>`)
    paint(board.map((_, i) => drawTile(board, i, open.has(i))))
    update(
      part('.maphead'),
      `<div class="maptop"><h2>Your layout</h2><div class="tools">${tool('undo', 'undo', 'Undo', !past.length)}${tool('redo', 'redo', 'Redo', !later.length)}${tool('reset', 'reset', 'Clear layout', !cells.some((id, i) => id && i !== entrance))}</div></div>`,
    )
    const zoomed = part('.viewport').classList.contains('enlarged')
    update(
      part('.mapfoot'),
      `${button('zoom', icon(zoomed ? 'minus' : 'plus') + (zoomed ? 'Fit board' : 'Zoom in'), 'small', `aria-pressed="${zoomed}"`)}<span>${count(total)}</span>`,
    )
    update(
      part('.summary'),
      bonuses.length
        ? `<h3>${hint('Bonuses', 'The three highest tiers of each room type count in full. We estimate half the bonus for the fourth copy, a quarter for the fifth and so on.')}</h3><dl class="bonuses">${bonuses.join('')}</dl>`
        : '',
    )
    drawPalette()
    drawCode(total)
  }

  function drawCode(total) {
    clearTimeout(copied)
    part('code').textContent = total ? encodeLayout(cells) : 'Place a room to get your code.'
    part('code').classList.toggle('empty', !total)
    part('[data-build="copy"]').innerHTML = icon('copy') + ' Copy'
    part('[data-build="copy"]').disabled = part('[data-build="use"]').disabled = !total
  }

  function change(next) {
    past.push(cells)
    if (past.length > 300) past.shift()
    later.length = 0
    show(next)
  }
  function show(next) {
    cells = next
    try {
      localStorage.setItem(draftKey, encodeLayout(cells))
    } catch {
      notify('Couldn’t save your draft. Copy the code to keep it.')
    }
    draw()
  }
  function step(forward) {
    const [from, to] = forward ? [later, past] : [past, later]
    if (!from.length) return
    to.push(cells)
    show(from.pop())
  }

  function put(i, id) {
    const { cells: next, error } = putRoom(cells, i, id)
    if (error) return notify(error)
    latest = i
    if (next !== cells) change(next)
    follow(1, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
  }
  function remove(i) {
    change(takeRoom(cells, i).cells)
  }
  function inspect(i) {
    const { dropped } = takeRoom(cells, i)
    const c = layoutBoard(cells, rules().cap)[i]
    const swaps = palette.filter((id) => id !== cells[i] && id !== 'architect' && putRoom(cells, i, id).cells)
    editing = i
    dialog(
      coord(i) + ' · ' + title(c),
      `<div class="room-info">${glyph(c.id)}<p>${rooms[c.id].description}</p></div>
      ${swaps.length ? `<h3>Replace with</h3><div class="picker">${swaps.map((id) => choice(id, 'swap')).join('')}</div>` : ''}
      ${dropped.length ? `<p class="warning">Removing it also clears ${dropped.map(coord).join(', ')}.</p>` : ''}
      ${button('remove', icon('erase') + ' Remove', 'secondary')}`,
    )
  }
  function tap(i) {
    if (i === entrance) return notify('The entrance stays where it is.')
    if (cells[i]) return inspect(i)
    put(i, pick)
  }
  function quickRemove(i) {
    if (i === entrance || !cells[i]) return
    if (takeRoom(cells, i).dropped.length) return inspect(i)
    remove(i)
  }

  async function copy() {
    const code = part('code')
    try {
      await navigator.clipboard.writeText(code.textContent)
    } catch {
      getSelection().selectAllChildren(code)
      if (!document.execCommand('copy')) return notify('Select the code and copy it.')
    }
    part('[data-build="copy"]').innerHTML = icon('check') + ' Copied'
    clearTimeout(copied)
    copied = setTimeout(() => (part('[data-build="copy"]').innerHTML = icon('copy') + ' Copy'), 2000)
  }

  function follow(margin, behavior) {
    const box = part('.viewport')
    const [view, tile] = [box, tiles[latest]].map((el) => el.getBoundingClientRect())
    const shift = (side, size) => {
      const space = Math.min(margin * tile[size], (view[size] - tile[size]) / 2)
      const before = tile[side] - view[side] - space
      const after = before + tile[size] - view[size] + 2 * space
      return before < 0 ? before : Math.max(0, after)
    }
    box.scrollBy({ left: shift('left', 'width'), top: shift('top', 'height'), behavior })
  }
  function zoom() {
    if (part('.viewport').classList.toggle('enlarged')) follow(Infinity, 'auto')
    draw()
  }

  function act(event) {
    const hit = event.target.closest('[data-build]')
    if (!hit || hit.disabled) return
    const [action, value] = hit.dataset.build.split(':')
    switch (action) {
      case 'tile':
        return tap(Number(value))
      case 'pick':
        pick = value
        return draw()
      case 'swap':
      case 'remove': {
        modal.close()
        return action === 'swap' ? put(editing, value) : remove(editing)
      }
      case 'undo':
      case 'redo':
        return step(action === 'redo')
      case 'reset':
        change(blank())
        return notify('Layout cleared. Undo brings it back.')
      case 'zoom':
        return zoom()
      case 'copy':
        return copy()
      case 'use':
        return use(cells)
    }
  }
  root.addEventListener('click', act)
  modal.addEventListener('click', act)
  part('.grid').addEventListener('contextmenu', (event) => {
    const tile = event.target.closest('.filled')
    if (!tile || event.pointerType === 'touch') return
    event.preventDefault()
    quickRemove([...tiles].indexOf(tile))
  })
  part('.grid').addEventListener('keydown', (event) => {
    if (!['Delete', 'Backspace'].includes(event.key)) return
    event.preventDefault()
    quickRemove([...tiles].indexOf(event.target))
  })

  return {
    show() {
      draw()
      if (!matchMedia('(max-width: 800px)').matches) return
      const hidden = part('.palette').getBoundingClientRect().bottom - innerHeight
      scrollBy(0, Math.max(0, Math.min(hidden, part('.map').getBoundingClientRect().top - 8)))
    },
    step,
    load(code) {
      const { cells: next, error } = decodeLayout(code)
      if (error) return notify(error)
      if (encodeLayout(next) !== encodeLayout(cells)) change(next)
    },
  }
}
