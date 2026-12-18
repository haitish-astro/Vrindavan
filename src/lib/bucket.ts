/** Our bucket list: the little and big things we want to do together. */
import type { BucketCategory, BucketItem } from './types'

export const BUCKET_CATEGORIES: { id: BucketCategory; label: string; emoji: string; tint: string }[] = [
  { id: 'travel', label: 'Travel', emoji: '✈️', tint: 'bg-peacock-soft text-peacock-deep' },
  { id: 'adventure', label: 'Adventure', emoji: '⛰️', tint: 'bg-sage/30 text-sage-deep' },
  { id: 'food', label: 'Food', emoji: '🍜', tint: 'bg-gold-soft text-ink' },
  { id: 'cosy', label: 'Cosy', emoji: '🕯️', tint: 'bg-blush text-rose-deep' },
  { id: 'learn', label: 'Learn', emoji: '🎨', tint: 'bg-lavender text-plum' },
  { id: 'someday', label: 'Someday', emoji: '🌟', tint: 'bg-parchment text-ink-soft' },
]

export function categoryOf(id: BucketCategory) {
  return BUCKET_CATEGORIES.find((c) => c.id === id) ?? BUCKET_CATEGORIES[BUCKET_CATEGORIES.length - 1]!
}

/** A few ideas to start with — tap one to add it. */
export const BUCKET_IDEAS: { title: string; category: BucketCategory; emoji: string }[] = [
  { title: 'Celebrate Holi together in Vrindavan', category: 'travel', emoji: '🎨' },
  { title: 'Watch the sunrise over the Taj Mahal', category: 'travel', emoji: '🌅' },
  { title: 'See the northern lights', category: 'travel', emoji: '🌌' },
  { title: 'Float diyas on the Ganga at Varanasi', category: 'travel', emoji: '🪔' },
  { title: 'Stargaze somewhere with no city lights', category: 'adventure', emoji: '✨' },
  { title: 'A road trip with only our playlist', category: 'adventure', emoji: '🚗' },
  { title: 'Hike to a waterfall and have a picnic', category: 'adventure', emoji: '🏞️' },
  { title: 'Cook a full three-course dinner together', category: 'food', emoji: '🍝' },
  { title: 'Find the best chai in a new city', category: 'food', emoji: '☕' },
  { title: 'Bake a cake from scratch, badly and happily', category: 'food', emoji: '🎂' },
  { title: 'Build a blanket fort for movie night', category: 'cosy', emoji: '🛋️' },
  { title: 'Read the same book and talk about it', category: 'cosy', emoji: '📖' },
  { title: 'A slow Sunday with no phones', category: 'cosy', emoji: '🌿' },
  { title: 'Take a pottery class together', category: 'learn', emoji: '🏺' },
  { title: 'Learn a dance for our song', category: 'learn', emoji: '💃' },
  { title: 'Plant something and watch it grow', category: 'someday', emoji: '🌱' },
  { title: 'Write letters to open in ten years', category: 'someday', emoji: '💌' },
]

/** "Next up" first, then the newest. */
export function sortDreams(items: BucketItem[]): BucketItem[] {
  return [...items].sort((a, b) => Number(b.starred) - Number(a.starred) || b.created_at.localeCompare(a.created_at))
}

/** Most recently fulfilled first. */
export function sortDone(items: BucketItem[]): BucketItem[] {
  return [...items].sort((a, b) => (b.done_on ?? '').localeCompare(a.done_on ?? '') || b.created_at.localeCompare(a.created_at))
}

/** The dream Home shows: a starred one if there is one, otherwise one that changes each day. */
export function dreamOfTheDay(items: BucketItem[], day: number): BucketItem | null {
  const open = items.filter((i) => !i.done_on)
  const pool = open.some((i) => i.starred) ? open.filter((i) => i.starred) : open
  if (pool.length === 0) return null
  const sorted = [...pool].sort((a, b) => a.created_at.localeCompare(b.created_at))
  return sorted[day % sorted.length]!
}
