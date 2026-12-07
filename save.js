// pushplay runtime v26 — replaced by `update-runtime`; don't edit, extend from game.js.
//
// Saved progress and settings in localStorage, keyed by the game's id so games on the same
// device never collide. Writes are guarded (private mode, full storage) so a failed save never
// crashes the game. Saves also happen on their own when the game is paused or hidden.
//
//   const save = createSave('my-game', 1, { best: 0, unlocked: ['easy'] })
//   save.data.best = 12; save.save()
//   // Bump the version when the shape changes; migrate turns the old data into the new shape:
//   const save = createSave('my-game', 2, { best: 0, runs: 0 }, (old, oldVersion) => ({ best: old.best }))
//
//   const settings = createSettings('my-game')   // master/music/sfx/reducedShake/textScale/quality
//
// settings.data.quality is the graphics quality: 'low', 'medium' or 'high'. It starts on 'high',
// or on 'low' where the launcher or the app says the device is slow (window.pushplay.device.performance
// === 'low': every TV, and a device where this game was measured slow). Once the player picks one
// in Settings (the Graphics row) it is saved, and their choice always wins. Until then nothing is
// saved for it, so the game keeps following the device. Read it wherever the game can do less:
// shadows, particles, effects, a 30 fps cap on 'low'.

import { input } from './input.js'

export const SETTINGS_DEFAULTS = { master: 1, music: 0.8, sfx: 1, reducedShake: false, textScale: 1, quality: 'high' }
/** The graphics qualities, lightest first. */
const QUALITIES = ['low', 'medium', 'high']

const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)))

function read(key) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return undefined
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * `follow` names keys whose default depends on the device: they are left out of storage until the
 * player changes them, so a default nobody picked is worked out again on every start.
 */
function store(id, kind, version, defaults, migrate, follow = []) {
  const key = `${id}-${kind}-v${version}`
  /** The `follow` keys the player has picked: found in storage, or changed since. */
  const picked = new Set()
  const api = {
    key,
    data: clone(defaults),
    /** True after load() found an older version and migrated it. */
    migrated: false,
    load() {
      let data = read(key)
      if (data === undefined) {
        for (let v = version - 1; v >= 1 && data === undefined; v--) {
          const old = read(`${id}-${kind}-v${v}`)
          if (old === undefined) continue
          data = migrate ? migrate(old, v) : old
          api.migrated = true
        }
      }
      api.data = { ...clone(defaults), ...(data ?? {}) }
      picked.clear()
      for (const k of follow) if (data && k in data) picked.add(k)
      return api.data
    },
    /** Returns false when storage is unavailable or full. */
    save() {
      const out = { ...api.data }
      for (const k of follow) {
        if (out[k] !== defaults[k]) picked.add(k)
        if (!picked.has(k)) delete out[k]
      }
      try {
        localStorage.setItem(key, JSON.stringify(out))
        return true
      } catch {
        return false
      }
    },
    reset() {
      api.data = clone(defaults)
      picked.clear()
      try {
        localStorage.removeItem(key)
      } catch {
        /* unavailable */
      }
      return api.data
    }
  }
  api.load()
  addEventListener('pagehide', () => api.save())
  document.addEventListener('visibilitychange', () => document.hidden && api.save())
  input.onPause(() => api.save())
  return api
}

/** Progress: key `<id>-save-v<version>`. */
export function createSave(id, version = 1, defaults = {}, migrate) {
  return store(id, 'save', version, defaults, migrate)
}

/**
 * Player settings: key `<id>-settings-v1`, with the standard defaults plus the game's own.
 * The default quality is the game's (or 'high'), and 'low' on a device the launcher or the app
 * calls slow. A game that already keeps something else under `quality` keeps it as it is.
 */
export function createSettings(id, defaults = {}) {
  const all = { ...SETTINGS_DEFAULTS, ...defaults }
  if (QUALITIES.includes(all.quality) && globalThis.pushplay?.device?.performance === 'low') all.quality = 'low'
  return store(id, 'settings', 1, all, undefined, ['quality'])
}
