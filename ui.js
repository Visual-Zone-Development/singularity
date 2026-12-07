// pushplay runtime v39 — replaced by `update-runtime`; don't edit, extend from game.js.
//
// The kit's standard look for a game's screens: the title, the pause panel and the results,
// drawn the way PushPlay's own launcher looks (dark ground, Chakra Petch titles, IBM Plex text,
// square rows marked by a straight accent bar, controller buttons beside what they do). The
// structure is the same in every game; the game gives it its own theme: colours, its key art on
// the title, its stats on the pause panel and the results.
//
//   const theme = createTheme({ accent: '#5cc8ff' })                // optional: the game's colours
//   const ui = createUI({ fit, input, settings, theme, name: 'My Game', tagline: 'One line about it' })
//   const titleMenu = createMenu(items, { style: 'console' })       // rows: { id, label, description?, chips?, verb? }
//   // each frame, by screen:
//   ui.title(ctx, { menu: titleMenu, art: (ctx, r) => drawKeyArt(ctx, r), status: { text: 'Ready' } })
//   ui.pause(ctx, { menu: pauseMenu, title: 'Level 3', stats: [{ label: 'Score', value: 340 }] })
//   ui.results(ctx, { menu: overMenu, label: 'Results', score: 412, badge: 'New best', line: '72 more than your best.', stats })
//
// The screens place their menus themselves (menu.place), so a game needn't lay them out. They
// follow the screen's shape: side by side on a wide screen, stacked on a tall one (a phone held
// upright). Text multiplies by the Text size setting, and never goes under `minText` (32 on a phone).

import { FONT_FACES } from './fonts.js'

/** PushPlay's own colours and fonts: what a game gets unless its theme says otherwise. */
export const THEME = {
  ground: '#0d0f14',
  surface: '#161a22',
  raised: '#1f2430',
  line: '#2a3040',
  lineStrong: '#3a4152',
  text: '#eef0f5',
  text2: '#c9cfdb',
  muted: '#9aa3b5',
  faint: '#6f788b',
  accent: '#ffb547',
  onAccent: '#1a1206',
  info: '#5cc8ff',
  ok: '#5cd69a',
  bad: '#ff8f7a',
  display: 'Chakra Petch',
  body: 'IBM Plex Sans',
  mono: 'IBM Plex Mono',
  fallback: 'system-ui, sans-serif'
}

/** The kit's theme with the game's own colours or fonts over it. */
export function createTheme(overrides = {}) {
  return { ...THEME, ...overrides }
}

let fontsLoading = null
/** Load the embedded fonts once. Screens draw with the fallback until they are in. */
export function loadFonts() {
  if (fontsLoading || typeof FontFace === 'undefined' || !globalThis.document?.fonts) return fontsLoading ?? Promise.resolve()
  fontsLoading = Promise.all(
    FONT_FACES.map((f) => {
      const face = new FontFace(f.family, `url(${f.src})`, { weight: String(f.weight) })
      document.fonts.add(face)
      return face.load().catch(() => null)
    })
  )
  return fontsLoading
}

/** Whether the launcher has been told the game draws its own pause button (ui.pauseButton). */
let ownPauseSaid = false

const GRAIN_SIZE = 160
let grain = null
/** A tile of faint noise, laid over the title and results so flat colour doesn't look like a placeholder. */
function grainPattern(ctx) {
  if (grain || typeof document === 'undefined') return grain
  const c = document.createElement('canvas')
  c.width = c.height = GRAIN_SIZE
  const g = c.getContext('2d')
  const img = g.createImageData(GRAIN_SIZE, GRAIN_SIZE)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 12
  }
  g.putImageData(img, 0, 0)
  grain = ctx.createPattern(c, 'repeat')
  return grain
}

export function createUI({ fit, input, settings, theme = createTheme(), name = '', tagline = '', minText = 0 } = {}) {
  loadFonts()
  const t = theme
  const scale = () => settings?.data?.textScale ?? 1
  const W = () => fit?.w ?? 1280
  const H = () => fit?.h ?? 800
  const safe = () => fit?.safe ?? { top: 0, right: 0, bottom: 0, left: 0 }
  /** Tall screens (a phone held upright) stack what wide ones put side by side. */
  const tall = () => H() > W() * 0.9
  const px = (size) => Math.max(minText, Math.round(size * scale()))

  const ui = {
    theme: t,
    /** The drawing space's current size (fit.w × fit.h). */
    get w() {
      return W()
    },
    get h() {
      return H()
    },
    get scale() {
      return scale()
    },
    get minText() {
      return minText
    },
    /** A canvas font: kind 'display' | 'body' | 'mono', a weight and a size in game px (scaled by Text size). */
    font(kind, weight, size) {
      return `${weight} ${px(size)}px "${t[kind] ?? t.body}", ${t.fallback}`
    },
    px,
    /** Left margin of the screens, inside the safe area. */
    margin() {
      const s = safe()
      return Math.max(tall() ? 40 : 96, s.left + (tall() ? 32 : 64))
    },

    /**
     * The button that does the focused thing, beside it: a filled circle for a controller, a keycap
     * for a keyboard, nothing for a mouse or touch (they click). Returns its width (0 when none).
     */
    glyph(ctx, button, x, y, { size = 28, filled = true, bg, fg } = {}) {
      if (!input || (input.mode !== 'gamepad' && input.mode !== 'keyboard')) return 0
      const label = String(input.label(button))
      // Its letter is text too: never under 15px (a TV), or minText (a phone); the chip grows to fit.
      const fs = Math.max(minText, 15, Math.round(px(size) * 0.55))
      const s = Math.max(px(size), Math.round(fs / 0.55))
      ctx.save()
      ctx.font = `600 ${fs}px "${t.mono}", ${t.fallback}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const w = input.mode === 'gamepad' && label.length <= 2 ? s : Math.max(s, ctx.measureText(label).width + s * 0.7)
      ctx.fillStyle = bg ?? (filled ? t.accent : t.line)
      ctx.beginPath()
      ctx.roundRect(x, y - s / 2, w, s, input.mode === 'gamepad' ? s / 2 : s * 0.22)
      ctx.fill()
      ctx.fillStyle = fg ?? (filled ? t.onAccent : t.text)
      ctx.fillText(label, x + w / 2, y + 1)
      ctx.restore()
      return w
    },

    /** A status line: a coloured dot, a bright first part and a quieter rest. */
    status(ctx, x, y, { tone = 'ok', text = '', detail = '' } = {}) {
      if (!text && !detail) return
      const dot = tone === 'ok' ? t.ok : tone === 'bad' ? t.bad : tone === 'info' ? t.info : t.muted
      ctx.save()
      ctx.fillStyle = dot
      ctx.globalAlpha = 0.18
      ctx.beginPath()
      ctx.arc(x + 5, y, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.arc(x + 5, y, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.font = ui.font('body', 500, 17)
      ctx.fillStyle = t.text
      ctx.fillText(text, x + 24, y)
      if (detail) {
        const w = ctx.measureText(text).width
        ctx.font = ui.font('body', 400, 17)
        ctx.fillStyle = t.muted
        ctx.fillText(`${text ? ' · ' : ''}${detail}`, x + 24 + w, y)
      }
      ctx.restore()
    },

    /** The small capitals over a heading, with an accent square. */
    label(ctx, text, x, y, { color = t.muted, square = true } = {}) {
      ctx.save()
      ctx.font = ui.font('body', 600, 15)
      if ('letterSpacing' in ctx) ctx.letterSpacing = '3px'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      let dx = 0
      if (square) {
        ctx.fillStyle = t.accent
        ctx.fillRect(x, y - 4, 8, 8)
        dx = 18
      }
      ctx.fillStyle = color
      ctx.fillText(text.toUpperCase(), x + dx, y)
      ctx.restore()
    },

    /**
     * The on-screen pause button (two bars), for mouse and touch players. Drawing it tells the
     * launcher the game has its own, so the launcher's ≡ doesn't sit in the same corner.
     */
    pauseButton(ctx, r) {
      if (!ownPauseSaid && typeof globalThis.pushplay?.ownPauseButton === 'function') {
        ownPauseSaid = true
        globalThis.pushplay.ownPauseButton()
      }
      ctx.save()
      ctx.fillStyle = 'rgba(13,15,20,0.55)'
      ctx.beginPath()
      ctx.roundRect(r.x, r.y, r.w, r.h, 12)
      ctx.fill()
      ctx.strokeStyle = t.line
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = t.text
      const bw = r.w * 0.12
      ctx.fillRect(r.x + r.w * 0.33 - bw / 2, r.y + r.h * 0.3, bw, r.h * 0.4)
      ctx.fillRect(r.x + r.w * 0.67 - bw / 2, r.y + r.h * 0.3, bw, r.h * 0.4)
      ctx.restore()
    },

    /**
     * The title screen. `art(ctx, rect)` draws the game's key art into the right side (the top on
     * a tall screen); without it, soft glows in the theme's colours. `status` is a line at the bottom.
     */
    title(ctx, { menu, art, status, title = name, subtitle = tagline } = {}) {
      const w = W()
      const h = H()
      const s = safe()
      const m = ui.margin()
      ctx.save()
      ctx.fillStyle = t.ground
      ctx.fillRect(0, 0, w, h)
      const artRect = tall() ? { x: 0, y: 0, w, h: h * 0.5 } : { x: w * 0.33, y: 0, w: w * 0.67, h }
      ctx.save()
      ctx.beginPath()
      ctx.rect(artRect.x, artRect.y, artRect.w, artRect.h)
      ctx.clip()
      if (art) art(ctx, artRect)
      else defaultArt(ctx, artRect)
      ctx.restore()
      // Fade the art into the ground behind the words, and along the bottom edge.
      const scrim = tall() ? ctx.createLinearGradient(0, h * 0.2, 0, h * 0.55) : ctx.createLinearGradient(w * 0.3, 0, w * 0.75, 0)
      scrim.addColorStop(0, t.ground)
      scrim.addColorStop(0.45, hexAlpha(t.ground, 0.55))
      scrim.addColorStop(1, hexAlpha(t.ground, 0))
      if (tall()) {
        ctx.fillStyle = hexAlpha(t.ground, 0.25)
        ctx.fillRect(0, 0, w, h)
        const down = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.55)
        down.addColorStop(0, hexAlpha(t.ground, 0))
        down.addColorStop(1, t.ground)
        ctx.fillStyle = down
        ctx.fillRect(0, h * 0.3, w, h * 0.25 + 1)
      } else {
        ctx.fillStyle = scrim
        ctx.fillRect(0, 0, w, h)
      }
      const floor = ctx.createLinearGradient(0, h * 0.72, 0, h)
      floor.addColorStop(0, hexAlpha(t.ground, 0))
      floor.addColorStop(1, t.ground)
      ctx.fillStyle = floor
      ctx.fillRect(0, h * 0.72, w, h * 0.28)
      ctx.fillStyle = grainPattern(ctx) ?? 'transparent'
      ctx.fillRect(0, 0, w, h)

      // The name, as large as fits, and the tagline under it.
      const top = tall() ? Math.max(s.top + 48, h * 0.18) : Math.max(s.top + 72, h * 0.1)
      const maxW = tall() ? w - m * 2 : w * 0.5 - m
      let size = 104
      ctx.font = ui.font('display', 700, size)
      while (size > 48 && ctx.measureText(title).width > maxW) {
        size -= 4
        ctx.font = ui.font('display', 700, size)
      }
      ctx.fillStyle = t.text
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'left'
      if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.5px'
      const titleH = px(size) * 0.92
      ctx.fillText(title, m, top + titleH)
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
      let y = top + titleH + 18
      if (subtitle) {
        ctx.font = ui.font('body', 400, 22)
        ctx.fillStyle = t.text2
        y = wrapText(ctx, subtitle, m, y + px(22), Math.min(maxW, 470), px(22) * 1.4)
      }
      // The menu sits under the tagline, and rises (never into the tagline) when its rows and the
      // place for the focused row's description would reach the status line or the screen's edge.
      const statusY = h - Math.max(s.bottom + 40, 48)
      const menuFloor = status ? statusY - px(17) - 24 : h - Math.max(s.bottom + 24, 32)
      const menuX = { x: m, width: tall() ? w - m * 2 : Math.min(470, w * 0.42) }
      let menuY = Math.max(y + 40, tall() ? h * 0.52 : h * 0.46)
      menu?.place({ ...menuX, y: menuY })
      if (menu?.height && menuY + menu.height > menuFloor) {
        menuY = Math.max(y + 24, menuFloor - menu.height)
        menu.place({ ...menuX, y: menuY })
      }
      menu?.draw(ctx, { ui })
      if (status) ui.status(ctx, m, statusY, status)
      ctx.restore()
    },

    /**
     * The pause panel, over the game the caller has just drawn: a side panel on a wide screen, a
     * sheet from the bottom on a tall one. `stats`: up to three { label, value, accent? }.
     */
    pause(ctx, { menu, title = name, label = 'Paused', stats = [], status } = {}) {
      const w = W()
      const h = H()
      const s = safe()
      ctx.save()
      ctx.fillStyle = hexAlpha(t.ground, 0.55)
      ctx.fillRect(0, 0, w, h)
      const panel = tall() ? { x: 0, y: h * 0.32, w, h: h * 0.68 } : { x: 0, y: 0, w: Math.min(520, Math.max(420, w * 0.4)), h }
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = 60
      ctx.fillStyle = t.surface
      ctx.fillRect(panel.x, panel.y, panel.w, panel.h)
      ctx.shadowBlur = 0
      ctx.fillStyle = t.line
      if (tall()) ctx.fillRect(panel.x, panel.y, panel.w, 1)
      else ctx.fillRect(panel.x + panel.w - 1, 0, 1, h)
      const pad = tall() ? ui.margin() : Math.max(64, s.left + 48)
      let y = panel.y + (tall() ? 48 : Math.max(s.top + 72, 72))
      ui.label(ctx, label, pad, y, { color: t.accent, square: false })
      y += 14
      ctx.font = ui.font('display', 700, 60)
      ctx.fillStyle = t.text
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      ctx.fillText(title, pad, y, panel.w - pad * 2)
      y += px(60) + 24
      if (stats.length) {
        const sw = (panel.w - pad * 2) / stats.length
        const sh = px(28) + px(15) + 34
        ctx.fillStyle = t.line
        ctx.fillRect(pad, y, panel.w - pad * 2, 1)
        ctx.fillRect(pad, y + sh, panel.w - pad * 2, 1)
        stats.slice(0, 3).forEach((st, i) => {
          const x = pad + i * sw + (i ? 20 : 0)
          if (i) {
            ctx.fillStyle = t.line
            ctx.fillRect(pad + i * sw, y, 1, sh)
          }
          ctx.font = ui.font('body', 600, 15)
          if ('letterSpacing' in ctx) ctx.letterSpacing = '1px'
          ctx.fillStyle = t.muted
          ctx.fillText(String(st.label).toUpperCase(), x, y + 14)
          if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
          ctx.font = ui.font('mono', 600, 28)
          ctx.fillStyle = st.accent ? t.accent : t.text
          ctx.fillText(String(st.value), x, y + 18 + px(15))
        })
        y += sh
      }
      menu?.place({ x: panel.x, y: y + 28, width: panel.w, padX: pad })
      menu?.draw(ctx, { ui })
      if (status) ui.status(ctx, pad, panel.y + panel.h - Math.max(s.bottom + 40, 48), status)
      ctx.restore()
    },

    /**
     * The results: a label, the score as large as it goes, a badge ('New best'), one line about
     * the run, up to three stat tiles and the menu as a row of buttons. `aside(ctx, rect)` draws
     * something of the game's own on the right (a chart, the level map) on a wide screen.
     */
    results(ctx, { menu, label = 'Results', score = 0, badge = '', line = '', stats = [], aside } = {}) {
      const w = W()
      const h = H()
      const s = safe()
      const m = ui.margin()
      ctx.save()
      ctx.fillStyle = t.ground
      ctx.fillRect(0, 0, w, h)
      glow(ctx, w * 0.2, h * 0.3, Math.max(w, h) * 0.55, t.accent, 0.1)
      glow(ctx, w * 0.95, h, Math.max(w, h) * 0.5, t.info, 0.07)
      let y = Math.max(s.top + 72, tall() ? 96 : 84)
      ui.label(ctx, label, m, y)
      y += 16
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      ctx.font = ui.font('display', 700, tall() ? 120 : 150)
      ctx.fillStyle = t.text
      if ('letterSpacing' in ctx) ctx.letterSpacing = '-3px'
      const scoreText = String(score)
      ctx.fillText(scoreText, m, y)
      const sw = ctx.measureText(scoreText).width
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
      const scoreH = px(tall() ? 120 : 150) * 0.9
      if (badge) {
        ctx.font = ui.font('body', 700, 16)
        if ('letterSpacing' in ctx) ctx.letterSpacing = '2px'
        const bw = ctx.measureText(badge.toUpperCase()).width + 28
        const bh = px(16) + 16
        const bx = tall() && m + sw + 24 + bw > w - m ? m : m + sw + 24
        const by = bx === m ? y + scoreH + 12 : y + scoreH - bh - 6
        ctx.fillStyle = t.accent
        ctx.fillRect(bx, by, bw, bh)
        ctx.fillStyle = t.onAccent
        ctx.textBaseline = 'middle'
        ctx.fillText(badge.toUpperCase(), bx + 14, by + bh / 2 + 1)
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
        if (bx === m) y += bh + 12
      }
      y += scoreH + 22
      if (line) {
        ctx.font = ui.font('body', 400, 21)
        ctx.fillStyle = t.text2
        ctx.textBaseline = 'alphabetic'
        y = wrapText(ctx, line, m, y + px(21), Math.min(620, w - m * 2), px(21) * 1.4) - px(21) * 0.4
      }
      y += 36
      const tiles = stats.slice(0, 3)
      if (tiles.length) {
        const gap = 12
        const tw = (Math.min(620, w - m * 2) - gap * (tiles.length - 1)) / tiles.length
        const th = px(15) + px(38) + 46
        tiles.forEach((st, i) => {
          const x = m + i * (tw + gap)
          ctx.fillStyle = t.surface
          ctx.fillRect(x, y, tw, th)
          ctx.strokeStyle = t.line
          ctx.lineWidth = 1
          ctx.strokeRect(x + 0.5, y + 0.5, tw - 1, th - 1)
          ctx.textBaseline = 'top'
          ctx.font = ui.font('body', 600, 15)
          if ('letterSpacing' in ctx) ctx.letterSpacing = '1px'
          ctx.fillStyle = t.muted
          ctx.fillText(String(st.label).toUpperCase(), x + 22, y + 18, tw - 30)
          if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
          ctx.font = ui.font('mono', 600, 38)
          ctx.fillStyle = st.accent ? t.accent : t.text
          ctx.fillText(String(st.value), x + 22, y + 26 + px(15), tw - 30)
        })
        y += th + 40
      }
      menu?.place({ x: m, y, width: Math.min(620, w - m * 2) })
      menu?.draw(ctx, { ui })
      if (aside && !tall()) {
        const r = { x: w - Math.max(s.right + 64, 96) - 360, y: Math.max(s.top + 168, 168), w: 360, h: 340 }
        if (r.x > m + 640) {
          ctx.fillStyle = t.surface
          ctx.fillRect(r.x, r.y, r.w, r.h)
          ctx.strokeStyle = t.line
          ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1)
          ctx.save()
          aside(ctx, r)
          ctx.restore()
        }
      }
      ctx.fillStyle = grainPattern(ctx) ?? 'transparent'
      ctx.fillRect(0, 0, w, h)
      ctx.restore()
    }
  }

  function defaultArt(ctx, r) {
    ctx.fillStyle = mix(t.ground, t.surface, 0.6)
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.fillStyle = hexAlpha(t.muted, 0.14)
    for (let y = r.y + 12; y < r.y + r.h; y += 24) for (let x = r.x + 12; x < r.x + r.w; x += 24) ctx.fillRect(x, y, 2, 2)
    glow(ctx, r.x + r.w * 0.75, r.y + r.h * 0.25, Math.max(r.w, r.h) * 0.45, t.accent, 0.3)
    glow(ctx, r.x + r.w * 0.45, r.y + r.h * 0.85, Math.max(r.w, r.h) * 0.5, t.info, 0.2)
  }

  return ui
}

/** A soft round glow of `color` at `alpha`, fading to nothing at radius r. */
export function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, hexAlpha(color, alpha))
  g.addColorStop(1, hexAlpha(color, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/** '#rrggbb' at an alpha, as rgba(). Other colour strings come back as they are. */
export function hexAlpha(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

function mix(a, b, k) {
  const pa = /^#([0-9a-f]{6})$/i.exec(a)
  const pb = /^#([0-9a-f]{6})$/i.exec(b)
  if (!pa || !pb) return a
  const na = parseInt(pa[1], 16)
  const nb = parseInt(pb[1], 16)
  const c = (s) => Math.round(((na >> s) & 255) * (1 - k) + ((nb >> s) & 255) * k)
  return `rgb(${c(16)},${c(8)},${c(0)})`
}

/** Fill `text` from (x, y) on, wrapping at maxW. Returns the baseline of the last line. */
export function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = String(text).split(/\s+/)
  let lineText = ''
  for (const word of words) {
    const next = lineText ? `${lineText} ${word}` : word
    if (lineText && ctx.measureText(next).width > maxW) {
      ctx.fillText(lineText, x, y)
      lineText = word
      y += lineH
    } else lineText = next
  }
  if (lineText) ctx.fillText(lineText, x, y)
  return y
}
