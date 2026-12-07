// pushplay runtime v33 — replaced by `update-runtime`; don't edit, extend from game.js.
//
// A ready-made settings screen (master / music / SFX volume, reduced screen shake, text size,
// graphics) built on menu.js, so it works with every input. Reachable from the title and the
// pause menu.
//
//   const screen = createSettingsScreen({ settings, audio, extra: [{ id: 'hard', label: 'Hard mode', type: 'toggle', value: false }] })
//   // while state.screen === 'settings':
//   if (screen.update(input, dt) === 'back') state.screen = previous
//   screen.draw(ctx)
// Extra items work like menu.js items; their values land in settings.data[id] and are saved.
//
// style: 'console' is the kit's standard look (with ui.js): the settings in sections down the left
// (Sound, Display, Accessibility, and the game's own), every choice of a row shown at once, and the
// focused row explained at the bottom. An extra item can say which `section` it goes in (default
// `gameSection`, 'Game') and carry a `description`. Draw it with screen.draw(ctx, { ui }).
// Controller and keys: up/down pick a section, A or right go into it, up/down pick a row,
// left/right change it, B goes back out (and from the sections, leaves). LB/RB switch sections.
// Mouse and touch: click a section, click a choice, click along a volume bar; Back at the top.
//
// Graphics is settings.data.quality: Low, Medium or High. It starts where createSettings put it
// (Low on a device the launcher or the app calls slow, otherwise High) and is saved once the
// player changes it. To word the row your own way or offer fewer steps, pass an extra item with
// the id 'quality' and values from 'low' / 'medium' / 'high': it takes the place of this row.

import { createMenu } from './menu.js'

const pct = (v) => `${Math.round(v * 100)}%`

export function createSettingsScreen({ settings, audio, extra = [], title = 'Settings', x = 640, y = 190, width = 680, style, gameSection = 'Game', name = '' } = {}) {
  const data = settings.data
  const volume = (id, label) => ({
    id,
    label,
    type: 'range',
    value: data[id] ?? 1,
    min: 0,
    max: 1,
    step: 0.1,
    format: pct,
    onChange: (v) => {
      data[id] = v
      audio?.setVolume(id, v)
      if (id === 'sfx' || id === 'master') audio?.tone({ freq: 520, dur: 0.06, gain: 0.15 })
    }
  })
  const items = [
    volume('master', 'Master volume'),
    volume('music', 'Music volume'),
    volume('sfx', 'Sound effects'),
    { id: 'reducedShake', label: 'Reduce screen shake', type: 'toggle', value: Boolean(data.reducedShake), onChange: (v) => (data.reducedShake = v) },
    {
      id: 'textScale',
      label: 'Text size',
      type: 'choice',
      value: data.textScale ?? 1,
      options: [
        { value: 1, label: 'Normal' },
        { value: 1.25, label: 'Large' },
        { value: 1.5, label: 'Extra large' }
      ],
      onChange: (v) => (data.textScale = v)
    },
    // A game's own item with the same id takes this row's place.
    ...(extra.some((item) => item.id === 'quality')
      ? []
      : [
          {
            id: 'quality',
            label: 'Graphics',
            type: 'choice',
            value: data.quality ?? 'high',
            options: [
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' }
            ],
            onChange: (v) => (data.quality = v)
          }
        ]),
    ...extra.map((item) => ({
      ...item,
      value: item.value === undefined || !(item.id in data) ? item.value : data[item.id],
      onChange: (v) => {
        data[item.id] = v
        item.onChange?.(v)
      }
    })),
    { id: 'back', label: 'Back' }
  ]
  if (style === 'console') return createConsoleSettings({ settings, items: items.filter((i) => i.id !== 'back'), extra, title, gameSection, name })
  const menu = createMenu(items, { x, y, width, height: 58, gap: 12 })

  return {
    menu,
    /** Move the screen (its centre x and first row's y), e.g. from fit.onResize on a filled screen. */
    place(at = {}) {
      x = at.x ?? x
      y = at.y ?? y
      menu.place({ x, y })
    },
    /** Returns 'back' when the player leaves (settings are saved then), an extra action's id, or null. */
    update(input, dt) {
      const choice = menu.update(input, dt)
      if (choice === 'back') {
        settings.save()
        return 'back'
      }
      return choice
    },
    draw(ctx, { font = '600 28px system-ui, sans-serif', titleFont = '700 56px system-ui, sans-serif', color = '#eef0f5' } = {}) {
      ctx.save()
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = titleFont
      ctx.fillText(title, x, y - 80)
      ctx.restore()
      menu.draw(ctx, font)
    }
  }
}

const VALUE_TYPES = new Set(['toggle', 'range', 'choice'])
const SECTION_OF = { master: 'Sound', music: 'Sound', sfx: 'Sound', textScale: 'Display', quality: 'Display', reducedShake: 'Accessibility' }
const DESCRIPTION_OF = {
  master: 'Everything the game plays, at once.',
  music: 'The music, under the sound effects.',
  sfx: 'Every sound the game makes, other than the music.',
  textScale: 'Makes every word in the game bigger.',
  quality: 'Low draws less: for an older device, or to save battery.',
  reducedShake: 'Keeps the screen still when something hits hard.'
}
const SECTION_ORDER = ['Sound', 'Display', 'Accessibility']

/** The console look: see the header. Same calls as the classic screen: update(input, dt), draw(ctx, { ui }). */
function createConsoleSettings({ settings, items, extra, title, gameSection, name }) {
  const extraIds = new Set(extra.map((e) => e.id))
  for (const it of items) {
    it.section = (extraIds.has(it.id) ? extra.find((e) => e.id === it.id).section : null) ?? SECTION_OF[it.id] ?? gameSection
    it.description ??= DESCRIPTION_OF[it.id] ?? ''
  }
  const names = [...new Set([...SECTION_ORDER, ...items.map((i) => i.section)])].filter((n) => items.some((i) => i.section === n))
  // The game's own section comes first: it is what a player opens Settings for in that game.
  const order = [...names.filter((n) => !SECTION_ORDER.includes(n)), ...names.filter((n) => SECTION_ORDER.includes(n))]
  const sections = order.map((n) => ({ name: n, items: items.filter((i) => i.section === n) }))
  let si = 0
  let ri = 0
  let focus = 'sections'
  let scroll = 0
  let hover = null
  /** Where things were drawn last frame, for the mouse and touch. */
  let hit = { sections: [], rows: [], back: null }
  const rows = () => sections[si].items

  const round = (v, step) => Number((Math.round(v / step) * step).toFixed(6))
  const set = (it, value) => {
    if (it.disabled || value === it.value) return
    it.value = value
    it.onChange?.(value)
  }
  const change = (it, dir) => {
    if (!VALUE_TYPES.has(it.type) || it.disabled) return
    if (it.type === 'toggle') return set(it, !it.value)
    if (it.type === 'range') {
      const step = it.step ?? 0.1
      return set(it, Math.max(it.min ?? 0, Math.min(it.max ?? 1, round((it.value ?? 0) + dir * step, step))))
    }
    const n = it.options.length
    const i = Math.max(0, it.options.findIndex((o) => o.value === it.value))
    set(it, it.options[(((i + dir) % n) + n) % n].value)
  }
  const inside = (p, r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
  const leave = () => {
    settings.save()
    return 'back'
  }

  return {
    get section() {
      return sections[si].name
    },
    get focused() {
      return focus === 'rows' ? rows()[ri] : null
    },
    /** The console screen lays itself out; kept so a game can call it as it calls the classic one. */
    place() {},
    update(input) {
      const ny = input.navY ?? 0
      const nx = input.navX ?? 0
      if (input.pressed('rb') || input.pressed('lb')) {
        si = (si + (input.pressed('rb') ? 1 : -1) + sections.length) % sections.length
        ri = 0
        scroll = 0
      }
      if (focus === 'sections') {
        if (ny) {
          si = (si + ny + sections.length) % sections.length
          ri = 0
          scroll = 0
        }
        if (nx > 0 || input.pressed('a')) focus = 'rows'
        else if (input.pressed('b') || input.pressed('menu')) return leave()
      } else {
        const list = rows()
        if (ny) ri = Math.max(0, Math.min(list.length - 1, ri + ny))
        const it = list[ri]
        if (nx && it) change(it, nx)
        if (input.pressed('a') && it) {
          if (it.type === 'toggle' || it.type === 'choice') change(it, 1)
          else if (!VALUE_TYPES.has(it.type)) return it.id
        }
        if (input.pressed('b') || input.pressed('menu')) focus = 'sections'
      }
      // Mouse and touch.
      const p = input.pointer
      hover = null
      if (!p?.active) return null
      if (inside(p, hit.back)) {
        hover = 'back'
        if (p.released) return leave()
      }
      hit.sections.forEach((r, i) => {
        if (!inside(p, r)) return
        hover = `s${i}`
        if (p.pressed && si !== i) {
          si = i
          ri = 0
          scroll = 0
          focus = 'sections'
        }
      })
      for (const r of hit.rows) {
        if (!inside(p, r.rect)) continue
        if (input.mode === 'mouse' || p.pressed) {
          focus = 'rows'
          ri = r.index
        }
        if (!p.released) break
        const it = rows()[r.index]
        const seg = r.segments?.find((sg) => inside(p, sg.rect))
        if (seg) set(it, seg.value)
        else if (r.bar && inside(p, r.bar)) {
          const k = Math.max(0, Math.min(1, (p.x - r.bar.x) / r.bar.w))
          set(it, round((it.min ?? 0) + k * ((it.max ?? 1) - (it.min ?? 0)), it.step ?? 0.1))
        } else if (it.type === 'toggle') change(it, 1)
        else if (!VALUE_TYPES.has(it.type)) return it.id
        break
      }
      return null
    },

    draw(ctx, opts = {}) {
      const ui = opts.ui
      if (!ui) return
      const t = ui.theme
      const W = ui.w
      const H = ui.h
      const tall = H > W * 0.9
      const m = ui.margin()
      hit = { sections: [], rows: [], back: null }
      ctx.save()
      ctx.fillStyle = t.ground
      ctx.fillRect(0, 0, W, H)
      const g = ctx.createRadialGradient(W * 0.9, 0, 0, W * 0.9, 0, W * 0.6)
      g.addColorStop(0, 'rgba(255,255,255,0.035)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'

      // Header: the title, the game's name, and Back.
      const headY = tall ? 96 : 92
      ctx.font = ui.font('display', 700, 56)
      ctx.fillStyle = t.text
      ctx.fillText(title, m, headY)
      const tw = ctx.measureText(title).width
      if (name && !tall) {
        ctx.font = ui.font('body', 400, 18)
        ctx.fillStyle = t.muted
        ctx.fillText(name, m + tw + 20, headY + ui.px(56) * 0.12)
      }
      ctx.font = ui.font('body', 500, 18)
      const backText = 'Back'
      const gw = ui.glyph(ctx, 'b', -9999, -9999, { filled: false })
      const bw = ctx.measureText(backText).width + (gw ? gw + 12 : 0) + 40
      const bh = Math.max(48, ui.px(18) + 28)
      const back = { x: W - m - bw, y: headY - bh / 2, w: bw, h: bh }
      hit.back = back
      ctx.fillStyle = hover === 'back' ? t.raised : t.surface
      ctx.beginPath()
      ctx.roundRect(back.x, back.y, back.w, back.h, 12)
      ctx.fill()
      let bx = back.x + 20
      if (gw) bx += ui.glyph(ctx, 'b', bx, headY, { filled: false }) + 12
      ctx.fillStyle = t.text
      ctx.fillText(backText, bx, headY + 1)

      // Sections: down the left, or a row of tabs on a tall screen.
      const top = headY + 76
      let panel
      if (tall) {
        let x = m
        const th = Math.max(52, ui.px(20) + 30)
        sections.forEach((sec, i) => {
          ctx.font = ui.font('body', i === si ? 600 : 500, 20)
          const sw = ctx.measureText(sec.name).width + 36
          const r = { x, y: top, w: sw, h: th }
          hit.sections.push(r)
          if (i === si) {
            ctx.fillStyle = t.surface
            ctx.fillRect(r.x, r.y, r.w, r.h)
            ctx.fillStyle = focus === 'sections' ? t.accent : t.muted
            ctx.fillRect(r.x, r.y + r.h - 3, r.w, 3)
          }
          ctx.fillStyle = i === si ? t.text : t.muted
          ctx.fillText(sec.name, x + 18, top + th / 2 + 1)
          x += sw + 6
        })
        panel = { x: m, y: top + th + 20, w: W - m * 2, h: H - (top + th + 20) - Math.max(48, m) }
      } else {
        const sw = 260
        const sh = Math.max(56, ui.px(22) * 2.3)
        sections.forEach((sec, i) => {
          const r = { x: m, y: top + i * sh, w: sw, h: sh }
          hit.sections.push(r)
          if (i === si || hover === `s${i}`) {
            ctx.fillStyle = i === si ? t.surface : 'rgba(255,255,255,0.03)'
            ctx.fillRect(r.x, r.y, r.w, r.h)
          }
          if (i === si) {
            ctx.fillStyle = focus === 'sections' ? t.accent : t.muted
            ctx.fillRect(r.x, r.y, focus === 'sections' ? 4 : 3, r.h)
          }
          ctx.font = ui.font('body', i === si ? 600 : 500, 22)
          ctx.fillStyle = i === si ? t.text : t.muted
          ctx.fillText(sec.name, r.x + 20, r.y + r.h / 2 + 1)
        })
        panel = { x: m + sw + 44, y: top, w: W - m * 2 - sw - 44, h: H - top - 64 }
      }

      // The panel: rows, then the focused row's description at the bottom.
      ctx.fillStyle = t.surface
      ctx.fillRect(panel.x, panel.y, panel.w, panel.h)
      ctx.strokeStyle = t.line
      ctx.lineWidth = 1
      ctx.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1)
      const list = rows()
      const focusedRow = list[ri]
      const desc = (focus === 'rows' ? focusedRow : list[0])?.description
      ctx.font = ui.font('body', 400, 19)
      const descLines = desc ? linesOf(ctx, desc, panel.w - 96) : []
      const footH = descLines.length ? descLines.length * ui.px(19) * 1.45 + 48 : 0
      const rh = Math.max(76, ui.px(22) * 2.9)
      const fit = Math.max(1, Math.floor((panel.h - footH) / rh))
      if (focus === 'rows') {
        if (ri < scroll) scroll = ri
        if (ri >= scroll + fit) scroll = ri - fit + 1
      }
      ctx.save()
      ctx.beginPath()
      ctx.rect(panel.x, panel.y, panel.w, panel.h - footH)
      ctx.clip()
      list.slice(scroll, scroll + fit).forEach((it, k) => {
        const i = scroll + k
        const r = { x: panel.x, y: panel.y + k * rh, w: panel.w, h: rh }
        const on = focus === 'rows' && i === ri
        const entry = { index: i, rect: r, segments: null, bar: null }
        hit.rows.push(entry)
        if (on) {
          ctx.fillStyle = t.raised
          ctx.fillRect(r.x, r.y, r.w, r.h)
          ctx.fillStyle = t.accent
          ctx.fillRect(r.x, r.y, 4, r.h)
        }
        if (k < fit - 1 || i < list.length - 1) {
          ctx.fillStyle = t.line
          ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1)
        }
        const cy = r.y + r.h / 2 + 1
        ctx.globalAlpha = it.disabled ? 0.4 : 1
        ctx.font = ui.font('body', on ? 600 : 500, 22)
        ctx.fillStyle = t.text
        ctx.textAlign = 'left'
        ctx.fillText(it.label, r.x + 32, cy)
        const right = r.x + r.w - 32
        if (it.type === 'range') {
          const n = 10
          const bw = 14
          const gap = 4
          ctx.font = ui.font('mono', 600, 18)
          const valueW = ctx.measureText('100%').width
          const barX = right - valueW - 16 - (n * bw + (n - 1) * gap)
          const barH = 22
          const k2 = ((it.value ?? 0) - (it.min ?? 0)) / ((it.max ?? 1) - (it.min ?? 0))
          const filled = Math.round(k2 * n)
          for (let j = 0; j < n; j++) {
            ctx.fillStyle = j < filled ? (on ? t.accent : t.text2) : t.line
            ctx.fillRect(barX + j * (bw + gap), cy - barH / 2, bw, barH)
          }
          entry.bar = { x: barX, y: cy - barH / 2 - 10, w: n * bw + (n - 1) * gap, h: barH + 20 }
          ctx.textAlign = 'right'
          ctx.fillStyle = t.text
          ctx.fillText(it.format ? it.format(it.value) : String(it.value), right, cy)
        } else if (it.type === 'choice' || it.type === 'toggle') {
          if (it.type === 'toggle') {
            const sw = 52
            const sh = 28
            const sx = right - sw
            ctx.fillStyle = it.value ? t.ok : t.lineStrong
            ctx.beginPath()
            ctx.roundRect(sx, cy - sh / 2, sw, sh, sh / 2)
            ctx.fill()
            ctx.fillStyle = t.ground
            ctx.beginPath()
            ctx.arc(it.value ? sx + sw - sh / 2 : sx + sh / 2, cy, sh / 2 - 3, 0, Math.PI * 2)
            ctx.fill()
            ctx.font = ui.font('body', 500, 17)
            ctx.textAlign = 'right'
            ctx.fillStyle = t.text2
            ctx.fillText(it.value ? 'On' : 'Off', sx - 12, cy)
            entry.segments = [{ rect: { x: sx - 60, y: r.y, w: sw + 60, h: r.h }, value: !it.value }]
          } else {
            ctx.font = ui.font('body', 500, 17)
            const pads = 32
            const widths = it.options.map((o) => ctx.measureText(o.label).width + pads)
            const total = widths.reduce((a, b) => a + b, 0)
            const sh = Math.max(40, ui.px(17) + 18)
            const arrows = on ? 30 : 0
            let sx = right - total - arrows
            const labelW = (() => {
              ctx.font = ui.font('body', 600, 22)
              const lw = ctx.measureText(it.label).width
              ctx.font = ui.font('body', 500, 17)
              return lw
            })()
            if (sx < r.x + 32 + labelW + 24) {
              // Too many to show: the classic ‹ value › instead.
              const v = it.options.find((o) => o.value === it.value)?.label ?? String(it.value)
              ctx.textAlign = 'right'
              ctx.fillStyle = t.muted
              ctx.fillText('›', right, cy)
              ctx.fillStyle = t.text
              ctx.fillText(v, right - 24, cy)
              ctx.fillStyle = t.muted
              ctx.fillText('‹', right - 38 - ctx.measureText(v).width, cy)
            } else {
              if (on) {
                ctx.textAlign = 'center'
                ctx.fillStyle = t.muted
                ctx.font = ui.font('mono', 500, 18)
                ctx.fillText('‹', sx - 4, cy)
                ctx.fillText('›', right - 6, cy)
                sx += 10
                ctx.font = ui.font('body', 500, 17)
              }
              ctx.strokeStyle = on ? t.accent : t.lineStrong
              ctx.lineWidth = 1
              ctx.strokeRect(sx + 0.5, cy - sh / 2 + 0.5, total - 1, sh - 1)
              entry.segments = []
              let x = sx
              it.options.forEach((o, j) => {
                const picked = o.value === it.value
                const seg = { x, y: cy - sh / 2, w: widths[j], h: sh }
                entry.segments.push({ rect: { x, y: r.y, w: widths[j], h: r.h }, value: o.value })
                if (picked) {
                  ctx.fillStyle = on ? t.accent : t.line
                  ctx.fillRect(seg.x, seg.y, seg.w, seg.h)
                  if (!on) {
                    ctx.fillStyle = t.text2
                    ctx.fillRect(seg.x, seg.y + seg.h - 3, seg.w, 3)
                  }
                }
                ctx.textAlign = 'center'
                ctx.font = ui.font('body', picked ? 600 : 500, 17)
                ctx.fillStyle = picked ? (on ? t.onAccent : t.text) : t.muted
                ctx.fillText(o.label, x + widths[j] / 2, cy)
                x += widths[j]
              })
            }
          }
        } else {
          ctx.textAlign = 'right'
          ctx.font = ui.font('body', 500, 22)
          ctx.fillStyle = t.muted
          ctx.fillText('›', right, cy)
        }
        ctx.textAlign = 'left'
        ctx.globalAlpha = 1
      })
      ctx.restore()
      if (list.length > fit) {
        // A thin straight track on the right says there is more to scroll to.
        const trackH = panel.h - footH - 24
        const thumbH = Math.max(32, (trackH * fit) / list.length)
        const thumbY = panel.y + 12 + ((trackH - thumbH) * scroll) / Math.max(1, list.length - fit)
        ctx.fillStyle = t.line
        ctx.fillRect(panel.x + panel.w - 8, panel.y + 12, 3, trackH)
        ctx.fillStyle = t.muted
        ctx.fillRect(panel.x + panel.w - 8, thumbY, 3, thumbH)
      }
      if (footH) {
        const fy = panel.y + panel.h - footH
        ctx.fillStyle = t.ground
        ctx.globalAlpha = 0.45
        ctx.fillRect(panel.x + 1, fy, panel.w - 2, footH - 1)
        ctx.globalAlpha = 1
        ctx.fillStyle = t.line
        ctx.fillRect(panel.x, fy, panel.w, 1)
        ctx.strokeStyle = t.muted
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(panel.x + 43, fy + 24 + ui.px(19) * 0.7, 9, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = t.muted
        ctx.fillRect(panel.x + 42, fy + 24 + ui.px(19) * 0.7 - 1, 2, 6)
        ctx.fillRect(panel.x + 42, fy + 24 + ui.px(19) * 0.7 - 5, 2, 2)
        ctx.font = ui.font('body', 400, 19)
        ctx.fillStyle = t.text2
        descLines.forEach((line, i) => ctx.fillText(line, panel.x + 66, fy + 24 + ui.px(19) * 0.7 + i * ui.px(19) * 1.45))
      }
      ctx.restore()
    }
  }
}

function linesOf(ctx, text, maxW) {
  const out = []
  let line = ''
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxW) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}
