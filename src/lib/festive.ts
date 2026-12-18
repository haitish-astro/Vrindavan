/**
 * A light winter touch for our Vrindavan: snow, a string of fairy lights, a sprig of holly.
 * On by itself from 1 December to 6 January; each of us can change it on our own device.
 */
import { useSyncExternalStore } from 'react'

export type FestiveMode = 'auto' | 'on' | 'off'

// Outside the "vrindavan." prefix so signing out doesn't forget the choice.
const MODE_KEY = 'vrindavan-festive'
const SNOW_KEY = 'vrindavan-festive-snow'
const CHANGED = 'vrindavan-festive-changed'

/** 1 December – 6 January (Epiphany), in local time. */
export function isFestiveSeason(date = new Date()): boolean {
  const m = date.getMonth()
  const d = date.getDate()
  return m === 11 || (m === 0 && d <= 6)
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function festiveMode(): FestiveMode {
  const v = read(MODE_KEY)
  return v === 'on' || v === 'off' ? v : 'auto'
}

export function snowWanted(): boolean {
  return read(SNOW_KEY) !== 'off'
}

export function setFestiveMode(mode: FestiveMode) {
  try {
    if (mode === 'auto') localStorage.removeItem(MODE_KEY)
    else localStorage.setItem(MODE_KEY, mode)
  } catch {
    // private browsing: it simply won't be remembered
  }
  window.dispatchEvent(new Event(CHANGED))
}

export function setSnowWanted(on: boolean) {
  try {
    if (on) localStorage.removeItem(SNOW_KEY)
    else localStorage.setItem(SNOW_KEY, 'off')
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(CHANGED))
}

export interface Festive {
  /** fairy lights, holly and the winter greeting */
  on: boolean
  /** falling snow that settles on the cards */
  snow: boolean
  mode: FestiveMode
  snowSetting: boolean
}

function snapshot(): string {
  const mode = festiveMode()
  const on = mode === 'on' || (mode === 'auto' && isFestiveSeason())
  return `${mode}|${on ? 1 : 0}|${snowWanted() ? 1 : 0}`
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  // the season can begin or end while the app is open
  const tick = setInterval(onChange, 60 * 60 * 1000)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
    clearInterval(tick)
  }
}

export function useFestive(): Festive {
  const [mode, on, snow] = useSyncExternalStore(subscribe, snapshot, snapshot).split('|')
  return { mode: mode as FestiveMode, on: on === '1', snow: on === '1' && snow === '1', snowSetting: snow === '1' }
}

/** A small seasonal line for the welcome page. */
export function festiveGreeting(date = new Date()): string {
  const m = date.getMonth()
  const d = date.getDate()
  if (m === 11 && (d === 24 || d === 25)) return 'Merry Christmas, my love ❄'
  if ((m === 11 && d === 31) || (m === 0 && d === 1)) return 'A whole new year, together ❄'
  return 'Snow has found our little Vrindavan ❄'
}
