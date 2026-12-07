// pushplay runtime v38 — replaced by `update-runtime`; don't edit, extend from game.js.
//
// A vertical menu that works the same with a controller, a keyboard, a mouse and touch:
//   d-pad / stick / arrows / WASD move, A / Space / Enter choose, B / Backspace / right-click
//   and the menu button (Start / Esc) go back, hovering highlights, clicking or tapping chooses.
// Use it for every menu (title, pause, game over, settings) so no player gets stuck.
//
//   const pause = createMenu([{ id: 'resume', label: 'Resume' }, { id: 'quit', label: 'Quit to title' }])
//   const choice = pause.update(input, dt)   // each frame: 'resume', 'quit', 'back' or null
//   pause.draw(ctx)
//
// Value items change with left/right (stick, d-pad, arrows, LB/RB, the ‹ › arrows, or tapping
// the left/right half of the row) and call item.onChange?.(value):
//   { id: 'music', label: 'Music', type: 'toggle', value: true }
//   { id: 'volume', label: 'Volume', type: 'range', value: 0.8, min: 0, max: 1, step: 0.1, format: (v) => `${Math.round(v * 100)}%` }
//   { id: 'size', label: 'Text size', type: 'choice', value: 1, options: [{ value: 1, label: 'Normal' }, { value: 1.5, label: 'Large' }] }
// Read them back with menu.value('music').
//
// Inside the launcher, a pause menu (any menu with a 'resume' item) also ends with "Quit to
// library", so players can always find the way back to their games. It quits through the
// launcher; the game never sees the choice. Outside the launcher it isn't added. Opt out (or in,
// for a pause menu without 'resume') with createMenu(items, { quitToLibrary: false | true }).
//
// Two looks. style: 'console' is the kit's standard (ui.js draws the screens around it): square,
// left-aligned rows; the focused row is raised and marked by a straight accent bar, with the
// button that does it (`verb`, default 'Select') beside it. Rows never change size or place when
// the focus moves: what the focused item has to add, its `description` and `chips`
// (['60 SEC', { text: 'BEST 340', accent: true }]), shows in one fixed place under the rows
// (menu.detailRect()). `secondary: true` items (Settings, Quit to library) sit smaller under a rule. direction: 'row' lays the items out as buttons side by
// side (a results screen: Play again, Choose a level); left/right move between them, and an item
// with `button: 'b'` shows B, which the menu returns as 'back'. Draw it with menu.draw(ctx, { ui }).
// Without style, the classic look: centred rounded buttons, menu.draw(ctx, font).

const VALUE_TYPES = new Set(['toggle', 'range', 'choice'])
export const QUIT_TO_LIBRARY = 'quit-to-library'

/**
 * items: [{ id, label, disabled?, type?, value?, ... }]. Options: center x and top y of the menu in
 * game coordinates, item width and height, gap between items, wrap (default true) and colors.
 */
export function createMenu(items, options = {}) {
  const consoleStyle = options.style === 'console'
  const o = {
    x: 640,
    y: 420,
    width: consoleStyle ? 470 : 420,
    height: 64,
    gap: 14,
    wrap: true,
    accent: '#ffb547',
    text: '#eef0f5',
    idle: 'rgba(255,255,255,0.08)',
    direction: 'column',
    padX: 30,
    scale: 1,
    minText: 0,
    ...options
  }
  const row = o.direction === 'row'
  /** How far Quit to library moved the menu up, kept when the game moves it with place(). */
  let lift = 0
  const launcher = globalThis.pushplay
  // Pause menus (they have 'resume') and title menus (they have 'play') get it unless told otherwise.
  if (!row && (o.quitToLibrary ?? items.some((i) => i.id === 'resume' || i.id === 'play')) && typeof launcher?.quit === 'function') {
    items.push({ id: QUIT_TO_LIBRARY, label: 'Quit to library', secondary: true })
    // Half a row higher, so the longer menu stays centred where the game put it (the classic look).
    if (!consoleStyle) {
      lift = (o.height + o.gap) / 2
      o.y -= lift
    }
  }
  /** Quit to library goes straight to the launcher. */
  const choose = (id) => {
    if (id !== QUIT_TO_LIBRARY) return id
    launcher.quit()
    return null
  }
  let selected = Math.max(0, items.findIndex((i) => !i.disabled))
  let hovered = -1

  // The console look's sizes, in game px: text scales with the Text size setting (o.scale, from
  // ui.scale when drawn) and never drops under o.minText.
  const sz = (v) => Math.max(o.minText, Math.round(v * o.scale))
  /** Console rows: height of item i. The same whether it is focused or not, so nothing moves. */
  const consoleHeight = (i) => {
    const it = items[i]
    if (row) return Math.max(sz(21) * 2.9, 56)
    if (it.secondary) return Math.max(sz(22) * 2.2, 44) + (i > 0 && !items[i - 1].secondary ? 21 : 0)
    return Math.max(sz(28) * 2.1, 52)
  }
  /** A description under the rows wraps to this many lines at most. */
  const DETAIL_LINES = 2
  const DETAIL_GAP = 18
  const detailLineHeight = () => sz(19) * 1.4
  const chipHeight = () => sz(15) + 12
  /**
   * The place under the rows where the focused item's description and chips show. Its size
   * depends on what the menu's items could show, never on which one is focused: room for a
   * description if any item has one, and for a row of chips if any has those.
   */
  const detailHeight = () => {
    if (!consoleStyle || row) return 0
    const lines = items.some((it) => it.description) ? DETAIL_LINES * detailLineHeight() : 0
    const chips = items.some((it) => it.chips?.length) ? chipHeight() + 12 : 0
    return lines || chips ? DETAIL_GAP + lines + chips : 0
  }
  const rowsHeight = () => {
    if (!consoleStyle) return items.length * (o.height + o.gap) - (items.length ? o.gap : 0)
    if (row) return stacked() ? items.length * (consoleHeight(0) + 20) - 20 : consoleHeight(0)
    return items.reduce((sum, _, i) => sum + consoleHeight(i), 0)
  }
  const detailRect = () => ({ x: o.x, y: o.y + (consoleStyle ? rowsHeight() : 0), w: o.width, h: detailHeight() })
  /** Console row-direction buttons: their widths, measured when drawn (estimated before). */
  const buttonWidths = []
  /** Row buttons that don't fit side by side in o.width stack, full width (a phone held upright). */
  const stacked = () => items.reduce((sum, _, j) => sum + (buttonWidths[j] ?? estimate(j)) + 20, -20) > o.width
  const consoleRect = (i) => {
    if (row) {
      if (stacked()) return { x: o.x, y: o.y + i * (consoleHeight(i) + 20), w: o.width, h: consoleHeight(i) }
      let x = o.x
      for (let j = 0; j < i; j++) x += (buttonWidths[j] ?? estimate(j)) + 20
      return { x, y: o.y, w: buttonWidths[i] ?? estimate(i), h: consoleHeight(i) }
    }
    let y = o.y
    for (let j = 0; j < i; j++) y += consoleHeight(j)
    const it = items[i]
    const rule = it.secondary && i > 0 && !items[i - 1].secondary ? 21 : 0
    return { x: o.x, y: y + rule, w: o.width, h: consoleHeight(i) - rule }
  }
  const estimate = (i) => sz(21) * 0.6 * String(items[i].label).length + sz(21) * 4
  const rect = (i) => (consoleStyle ? consoleRect(i) : { x: o.x - o.width / 2, y: o.y + i * (o.height + o.gap), w: o.width, h: o.height })
  const hit = (p, i) => {
    const r = rect(i)
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
  }
  const move = (dir) => {
    for (let n = 1; n <= items.length; n++) {
      const i = selected + dir * n
      if (!o.wrap && (i < 0 || i >= items.length)) return
      const j = ((i % items.length) + items.length) % items.length
      if (!items[j].disabled) return (selected = j)
    }
  }
  const round = (v, step) => Number((Math.round(v / step) * step).toFixed(6))
  /** Change a value item by dir (-1/1). Returns true when it's a value item. */
  const change = (item, dir) => {
    if (!VALUE_TYPES.has(item.type) || item.disabled) return false
    const old = item.value
    if (item.type === 'toggle') item.value = !item.value
    else if (item.type === 'range') {
      const step = item.step ?? 0.1
      item.value = Math.max(item.min ?? 0, Math.min(item.max ?? 1, round((item.value ?? 0) + dir * step, step)))
    } else if (item.type === 'choice') {
      const n = item.options.length
      const i = item.options.findIndex((opt) => opt.value === item.value)
      item.value = item.options[(((i < 0 ? 0 : i) + dir) % n + n) % n].value
    }
    if (item.value !== old) item.onChange?.(item.value)
    return true
  }
  const display = (item) => {
    if (item.type === 'toggle') return item.value ? 'On' : 'Off'
    if (item.type === 'range') return item.format ? item.format(item.value) : String(item.value)
    if (item.type === 'choice') return item.options.find((opt) => opt.value === item.value)?.label ?? String(item.value)
    return ''
  }

  /** The console look: see the header. */
  function drawConsole(ctx, ui) {
    const t = ui.theme
    o.scale = ui.scale
    o.minText = ui.minText
    ctx.save()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    if (row) {
      items.forEach((it, i) => {
        const on = i === selected
        ctx.font = ui.font('body', on ? 600 : 500, 21)
        const button = it.button ?? (on ? 'a' : null)
        const glyphW = button && (ui.glyph(ctx, button, -9999, -9999) || 0)
        buttonWidths[i] = Math.ceil(ctx.measureText(it.label).width + (glyphW ? glyphW + 14 : 0) + 48)
        const r = rect(i)
        ctx.globalAlpha = it.disabled ? 0.4 : 1
        if (on) {
          // The launcher's focus: a ring of accent outside a gap of ground, and a soft glow under it.
          ctx.shadowColor = hexToRgba(t.accent, 0.38)
          ctx.shadowBlur = 14
          ctx.shadowOffsetY = 4
          ctx.fillStyle = t.accent
          ctx.beginPath()
          ctx.roundRect(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 20)
          ctx.fill()
          ctx.shadowColor = 'transparent'
          ctx.fillStyle = t.ground
          ctx.beginPath()
          ctx.roundRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8, 16)
          ctx.fill()
        }
        ctx.fillStyle = on ? t.accent : t.raised
        ctx.beginPath()
        ctx.roundRect(r.x, r.y, r.w, r.h, 12)
        ctx.fill()
        if (i === hovered && !on) {
          ctx.strokeStyle = t.lineStrong
          ctx.lineWidth = 2
          ctx.stroke()
        }
        let x = r.x + 20
        if (glyphW) {
          ctx.save()
          const gw = drawGlyph(ctx, ui, button, x, r.y + r.h / 2, on ? t.onAccent : t.line, on ? t.accent : t.text)
          ctx.restore()
          x += gw + 14
        } else x += 8
        ctx.font = ui.font('body', on ? 600 : 500, 21)
        ctx.fillStyle = on ? t.onAccent : t.text
        ctx.fillText(it.label, x, r.y + r.h / 2 + 1)
        ctx.globalAlpha = 1
      })
      ctx.restore()
      return
    }
    items.forEach((it, i) => {
      const r = rect(i)
      const on = i === selected
      ctx.globalAlpha = it.disabled ? 0.4 : 1
      if (it.secondary && i > 0 && !items[i - 1].secondary) {
        ctx.fillStyle = t.line
        ctx.fillRect(r.x + o.padX, r.y - 11, r.w - o.padX * 2, 1)
      }
      if (on) {
        ctx.shadowColor = 'rgba(0,0,0,0.55)'
        ctx.shadowBlur = 30
        ctx.shadowOffsetY = 10
        ctx.fillStyle = t.raised
        ctx.fillRect(r.x, r.y, r.w, r.h)
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = t.accent
        ctx.fillRect(r.x, r.y, 4, r.h)
      } else if (i === hovered) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)'
        ctx.fillRect(r.x, r.y, r.w, r.h)
      }
      const x = r.x + o.padX
      const right = r.x + r.w - Math.max(24, o.padX - 6)
      // One size of label whether focused or not: the focus changes the row's look, never its shape.
      const cy = r.y + r.h / 2 + 1
      ctx.font = it.secondary ? ui.font('body', 500, 22) : ui.font('display', on ? 700 : 600, 28)
      ctx.fillStyle = on ? t.text : it.secondary ? t.muted : t.text2
      ctx.fillText(it.label, x, cy)
      if (on) drawAction(ctx, ui, it, right, cy)
      if (VALUE_TYPES.has(it.type)) {
        ctx.font = ui.font('body', 500, 20)
        const v = display(it)
        ctx.textAlign = 'right'
        ctx.fillStyle = t.muted
        ctx.fillText('›', right, cy)
        ctx.fillStyle = t.text
        ctx.fillText(v, right - 26, cy)
        ctx.fillStyle = t.muted
        ctx.fillText('‹', right - 40 - ctx.measureText(v).width, cy)
        ctx.textAlign = 'left'
      }
      ctx.globalAlpha = 1
    })
    drawDetail(ctx, ui)
    ctx.restore()
  }

  /** The focused item's description and chips, in their fixed place under the rows. */
  function drawDetail(ctx, ui) {
    const d = detailRect()
    const it = items[selected]
    if (!d.h || !it || (!it.description && !it.chips?.length)) return
    const t = ui.theme
    const x = d.x + o.padX
    const maxW = d.w - o.padX * 2
    let y = d.y + DETAIL_GAP
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    // The description keeps its lines' room even when this item has none, so chips never jump.
    if (items.some((i) => i.description)) {
      if (it.description) {
        ctx.font = ui.font('body', 400, 19)
        ctx.fillStyle = t.text2
        wrapLines(ctx, String(it.description), maxW, DETAIL_LINES).forEach((text, n) => ctx.fillText(text, x, y + detailLineHeight() * (n + 0.5)))
      }
      y += DETAIL_LINES * detailLineHeight()
    }
    if (it.chips?.length) {
      y += 12
      let cx = x
      const ch = chipHeight()
      ctx.font = ui.font('mono', 600, 15)
      for (const chip of it.chips) {
        const text = String(chip?.text ?? chip).toUpperCase()
        const cw = ctx.measureText(text).width + 20
        ctx.strokeStyle = t.lineStrong
        ctx.lineWidth = 1
        ctx.strokeRect(cx + 0.5, y + 0.5, cw - 1, ch - 1)
        ctx.fillStyle = chip?.accent ? t.accent : t.muted
        ctx.fillText(text, cx + 10, y + ch / 2 + 1)
        cx += cw + 8
      }
    }
  }

  /** `text` broken into at most `max` lines no wider than maxW; the last ends in … if it had to be cut. */
  function wrapLines(ctx, text, maxW, max) {
    const lines = []
    let line = ''
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > maxW) {
        lines.push(line)
        line = word
      } else line = next
    }
    if (line) lines.push(line)
    if (lines.length <= max) return lines
    let last = lines.slice(max - 1).join(' ')
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1).trimEnd()
    return [...lines.slice(0, max - 1), `${last}…`]
  }

  /** The button and its verb at the right of the focused row (controller and keyboard only). */
  function drawAction(ctx, ui, it, right, y) {
    if (VALUE_TYPES.has(it.type)) return
    const verb = it.verb ?? 'Select'
    ctx.save()
    ctx.font = ui.font('body', 500, 18)
    const vw = ctx.measureText(verb).width
    const gw = ui.glyph(ctx, 'a', -9999, -9999)
    if (gw) {
      ctx.fillStyle = ui.theme.text2
      ctx.textAlign = 'right'
      ctx.fillText(verb, right, y)
      ui.glyph(ctx, 'a', right - vw - 10 - gw, y)
    }
    ctx.restore()
  }

  function drawGlyph(ctx, ui, button, x, y, bg, fg) {
    return ui.glyph(ctx, button, x, y, { bg, fg })
  }

  return {
    items,
    get selected() {
      return items[selected]
    },
    select(id) {
      const i = items.findIndex((it) => it.id === id && !it.disabled)
      if (i >= 0) selected = i
    },
    value(id) {
      return items.find((it) => it.id === id)?.value
    },
    /**
     * Move the menu: its centre x and first row's y, as in the options. For a game drawn with
     * fitCanvas's fill, call it from fit.onResize so menus stay centred on fit.w / fit.h.
     */
    place({ x = o.x, y = o.y + lift, width = o.width, padX = o.padX } = {}) {
      o.x = x
      o.y = y - lift
      o.width = width
      o.padX = padX
    },
    rect,
    /** Where the focused item's description and chips show (the console look): { x, y, w, h }, h 0 when no item has any. */
    detailRect,
    /** The whole menu's height: its rows and the place under them. It doesn't change as the focus moves. */
    get height() {
      return rowsHeight() + detailHeight()
    },
    display,

    /** Call once per frame. Returns the chosen action item's id, 'back', or null. */
    update(input, dt = 1 / 60) {
      const ny = input.navY ?? (input.pressed('up') ? -1 : input.pressed('down') ? 1 : 0)
      const nx = (input.navX ?? 0) || (input.pressed('rb') ? 1 : input.pressed('lb') ? -1 : 0)
      if (row) {
        // Buttons side by side: left and right move between them (up and down once they stack).
        if (nx) move(nx)
        else if (ny && stacked()) move(ny)
      } else if (ny) move(ny)
      const current = items[selected]
      if (!row && nx && current) change(current, nx)

      // Mouse and touch: hover highlights (mouse only), a click or tap chooses or changes.
      const p = input.pointer
      hovered = -1
      if (p?.active) {
        const over = items.findIndex((it, i) => !it.disabled && hit(p, i))
        if (input.mode === 'mouse') hovered = over
        if (over >= 0 && (input.mode === 'mouse' || p.pressed)) selected = over
        // A click or tap that ends on an item picks it (a quick tap can press and release in one frame).
        if (p.released && over >= 0) {
          selected = over
          const item = items[over]
          const r = rect(over)
          if (VALUE_TYPES.has(item.type)) change(item, p.x < (consoleStyle ? r.x + r.w * 0.75 : o.x) ? -1 : 1)
          else return choose(item.id)
        }
      }

      if (input.pressed('a') && current && !current.disabled) {
        if (current.type === 'toggle' || current.type === 'choice') change(current, 1)
        else if (current.type !== 'range') return choose(current.id)
      }
      if (input.pressed('b') || input.pressed('menu')) return 'back'
      return null
    },

    /**
     * Draw it: menu.draw(ctx, { ui }) for the console look (ui from ui.js's createUI), or
     * menu.draw(ctx, font) for the classic one. Or draw your own with menu.items, menu.selected
     * and menu.rect(i).
     */
    draw(ctx, opts = '600 30px system-ui, sans-serif') {
      if (consoleStyle && opts && typeof opts === 'object' && opts.ui) return drawConsole(ctx, opts.ui)
      const font = typeof opts === 'string' ? opts : opts?.font ?? '600 30px system-ui, sans-serif'
      ctx.save()
      ctx.font = font
      ctx.textBaseline = 'middle'
      items.forEach((it, i) => {
        const r = rect(i)
        const on = i === selected
        ctx.fillStyle = on ? o.accent : o.idle
        ctx.beginPath()
        ctx.roundRect(r.x, r.y, r.w, r.h, 14)
        ctx.fill()
        if (i === hovered && !on) {
          ctx.strokeStyle = o.accent
          ctx.lineWidth = 2
          ctx.stroke()
        }
        ctx.globalAlpha = it.disabled ? 0.4 : 1
        ctx.fillStyle = on ? '#1a1206' : o.text
        const cy = r.y + r.h / 2
        if (VALUE_TYPES.has(it.type)) {
          ctx.textAlign = 'left'
          ctx.fillText(it.label, r.x + 24, cy)
          ctx.textAlign = 'right'
          ctx.fillText(display(it), r.x + r.w - 54, cy)
          ctx.textAlign = 'center'
          ctx.fillText('‹', r.x + r.w - 78 - ctx.measureText(display(it)).width, cy)
          ctx.fillText('›', r.x + r.w - 30, cy)
        } else {
          ctx.textAlign = 'center'
          ctx.fillText(it.label, o.x, cy)
        }
        ctx.globalAlpha = 1
      })
      ctx.restore()
    }
  }
}

function hexToRgba(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
