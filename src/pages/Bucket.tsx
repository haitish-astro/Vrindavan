import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Check, ChevronLeft, Lightbulb, Pencil, Plus, RotateCcw, Star, Trash2 } from 'lucide-react'
import { nameOf, useApp, useWorld } from '../app/AppContext'
import { useAsync } from '../lib/hooks'
import { formatLong, formatShort, todayISO } from '../lib/dates'
import { friendlyError } from '../data/api'
import { BUCKET_CATEGORIES, BUCKET_IDEAS, categoryOf, sortDone, sortDreams } from '../lib/bucket'
import type { BucketCategory, BucketItem, Memory } from '../lib/types'
import { coverSource } from '../components/Polaroid'
import { HeartShower } from '../components/Hearts'
import { Button, ConfirmDialog, EmptyState, ErrorNote, Label, Modal, Page, PageHeader, PrivatePhoto, Spinner } from '../components/ui'

type Tab = 'dreaming' | 'done'

export default function Bucket() {
  const { api } = useApp()
  const world = useWorld()
  const list = useAsync(() => api.listBucket(world.space.id), [api, world.space.id])
  const memories = useAsync(() => api.listMemories(world.space.id), [api, world.space.id])
  const [items, setItems] = useState<BucketItem[]>([])
  const [tab, setTab] = useState<Tab>('dreaming')
  const [filter, setFilter] = useState<BucketCategory | 'all'>('all')
  const [editing, setEditing] = useState<BucketItem | 'new' | null>(null)
  const [completing, setCompleting] = useState<BucketItem | null>(null)
  const [removing, setRemoving] = useState<BucketItem | null>(null)
  const [ideas, setIdeas] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (list.data) setItems(list.data)
  }, [list.data])

  // pick up what the other one added while this page was in the background
  const { reload } = list
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [reload])

  const put = (item: BucketItem) => setItems((all) => [item, ...all.filter((x) => x.id !== item.id)])

  const dreams = useMemo(() => sortDreams(items.filter((i) => !i.done_on)), [items])
  const done = useMemo(() => sortDone(items.filter((i) => i.done_on)), [items])
  const shown = (tab === 'dreaming' ? dreams : done).filter((i) => filter === 'all' || i.category === filter)
  const memoryById = useMemo(() => new Map((memories.data ?? []).map((m) => [m.id, m])), [memories.data])

  const toggleStar = async (item: BucketItem) => {
    put({ ...item, starred: !item.starred })
    try {
      put(await api.updateBucket(item.id, { starred: !item.starred }))
    } catch (e) {
      put(item)
      setError(friendlyError(e))
    }
  }

  const undo = async (item: BucketItem) => {
    try {
      put(await api.updateBucket(item.id, { done_on: null }))
      setTab('dreaming')
    } catch (e) {
      setError(friendlyError(e))
    }
  }

  const addIdea = async (idea: (typeof BUCKET_IDEAS)[number]) => {
    try {
      put(await api.addBucket(world.space.id, { ...idea, note: null, target_date: null }))
      setTab('dreaming')
    } catch (e) {
      setError(friendlyError(e))
    }
  }

  if (list.loading && items.length === 0) return <Spinner label="Unfolding our dreams…" />
  if (list.error) return <ErrorNote message={list.error} onRetry={list.reload} />

  const total = items.length
  const pct = total ? Math.round((done.length / total) * 100) : 0
  const existingTitles = new Set(items.map((i) => i.title.trim().toLowerCase()))
  const freshIdeas = BUCKET_IDEAS.filter((i) => !existingTitles.has(i.title.toLowerCase()))

  return (
    <Page>
      <Link to="/world" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-peacock-deep">
        <ChevronLeft className="size-4" aria-hidden /> Our World
      </Link>
      <PageHeader
        eyebrow="Our future adventures"
        title="Our Bucket List"
        subtitle="Dreams for the two of us — big, small and someday."
        action={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden /> Add a dream
          </Button>
        }
      />

      {total > 0 && (
        <section className="paper mb-5 px-5 py-4" aria-label="How many came true">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-serif text-xl text-peacock-deep">
              {done.length} of {total} {total === 1 ? 'dream' : 'dreams'} came true
            </p>
            <p className="text-sm font-semibold text-gold">{pct}%</p>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-parchment" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-peacock via-gold to-rose"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            />
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {dreams.length === 0
              ? 'Every dream on our list came true. Time to dream some more ♡'
              : `${dreams.length} still waiting for us${dreams.some((d) => d.starred) ? ` · ${dreams.filter((d) => d.starred).length} next up` : ''}.`}
          </p>
        </section>
      )}

      {error && (
        <p role="alert" className="mb-4 rounded-2xl bg-blush px-4 py-2.5 text-sm text-rose-deep">
          {error}
        </p>
      )}

      {total > 0 && (
        <>
          <div className="mb-3 inline-flex rounded-full border border-gold/25 bg-paper p-1" role="tablist" aria-label="Which dreams">
            {(
              [
                ['dreaming', `Dreaming · ${dreams.length}`],
                ['done', `Came true · ${done.length}`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${tab === id ? 'text-white' : 'text-ink-soft hover:text-peacock-deep'}`}
              >
                {tab === id && <motion.span layoutId="bucket-tab" className="absolute inset-0 rounded-full bg-peacock" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>

          <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1" aria-label="Filter by kind">
            {[{ id: 'all' as const, label: 'All', emoji: '♡' }, ...BUCKET_CATEGORIES].map((c) => (
              <button
                key={c.id}
                onClick={() => setFilter(c.id)}
                aria-pressed={filter === c.id}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                  filter === c.id ? 'border-peacock bg-peacock-soft text-peacock-deep' : 'border-gold/25 bg-paper text-ink-soft hover:text-peacock-deep'
                }`}
              >
                <span aria-hidden>{c.emoji}</span> {c.label}
              </button>
            ))}
          </div>
        </>
      )}

      {total === 0 ? (
        <EmptyState
          title="Our list is waiting for its first dream"
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden /> Add our first dream
            </Button>
          }
        >
          Places to see, things to taste, silly little firsts. Write one down, or pick an idea below.
        </EmptyState>
      ) : shown.length === 0 ? (
        <p className="paper px-5 py-8 text-center text-ink-soft">
          {tab === 'done'
            ? 'Nothing here has come true yet — but it will ♡'
            : filter === 'all'
              ? 'Every dream came true. Time to dream up something new ♡'
              : 'No dreams of this kind yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {shown.map((item, i) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.04 } }}
                exit={{ opacity: 0, scale: 0.97 }}
              >
                {item.done_on ? (
                  <DoneCard
                    item={item}
                    memory={item.memory_id ? memoryById.get(item.memory_id) : undefined}
                    onEdit={() => setCompleting(item)}
                    onUndo={() => void undo(item)}
                  />
                ) : (
                  <DreamCard
                    item={item}
                    onStar={() => void toggleStar(item)}
                    onDone={() => setCompleting(item)}
                    onEdit={() => setEditing(item)}
                    onRemove={item.created_by === world.me.id ? () => setRemoving(item) : undefined}
                  />
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {freshIdeas.length > 0 && (
        <section className="mt-6">
          <button
            onClick={() => setIdeas((v) => !v)}
            aria-expanded={ideas || total === 0}
            className="inline-flex items-center gap-2 text-sm font-semibold text-peacock-deep hover:underline"
          >
            <Lightbulb className="size-4 text-gold" aria-hidden /> {ideas || total === 0 ? 'A few ideas to start with' : 'Need some ideas?'}
          </button>
          <AnimatePresence initial={false}>
            {(ideas || total === 0) && (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-3 flex flex-wrap gap-2 overflow-hidden"
              >
                {freshIdeas.map((idea) => (
                  <li key={idea.title}>
                    <button
                      onClick={() => void addIdea(idea)}
                      className="rounded-full border border-dashed border-peacock/35 bg-paper px-3 py-1.5 text-left text-sm text-ink transition hover:border-solid hover:bg-peacock-soft/60"
                    >
                      <span aria-hidden>{idea.emoji}</span> {idea.title} <Plus className="inline size-3.5 text-peacock" aria-label="add" />
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </section>
      )}

      <DreamForm
        open={editing !== null}
        item={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={(item) => {
          put(item)
          setEditing(null)
          setTab(item.done_on ? 'done' : 'dreaming')
        }}
      />

      <CompleteForm
        item={completing}
        memories={(memories.data ?? []).filter((m) => m.kind !== 'call')}
        onClose={() => setCompleting(null)}
        onSaved={(item, wasDone) => {
          put(item)
          setCompleting(null)
          setTab('done')
          if (!wasDone) setCelebrate(true)
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        title="Let this dream go?"
        message={removing ? `“${removing.title}” will be taken off our list.` : ''}
        confirmLabel="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          const gone = removing
          setRemoving(null)
          try {
            await api.deleteBucket(gone.id)
            setItems((all) => all.filter((x) => x.id !== gone.id))
          } catch (e) {
            setError(friendlyError(e))
          }
        }}
      />

      {celebrate && <HeartShower onDone={() => setCelebrate(false)} />}
    </Page>
  )
}

function Chip({ category }: { category: BucketCategory }) {
  const c = categoryOf(category)
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.tint}`}>{c.label}</span>
}

function DreamCard({
  item,
  onStar,
  onDone,
  onEdit,
  onRemove,
}: {
  item: BucketItem
  onStar: () => void
  onDone: () => void
  onEdit: () => void
  onRemove?: () => void
}) {
  const world = useWorld()
  const c = categoryOf(item.category)
  return (
    <article className={`paper relative px-4 py-4 sm:px-5 ${item.starred ? 'ring-2 ring-gold/45' : ''}`}>
      <div className="flex items-start gap-3">
        <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${c.tint}`} aria-hidden>
          {item.emoji || c.emoji}
        </span>
        <div className="min-w-0 flex-1">
          {item.starred && <p className="eyebrow mb-0.5">Next up</p>}
          <h2 className="font-serif text-xl leading-snug text-peacock-deep">{item.title}</h2>
          {item.note && <p className="mt-1 text-sm whitespace-pre-line text-ink-soft">{item.note}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
            <Chip category={item.category} />
            {item.target_date && <span>by {formatShort(item.target_date)}</span>}
            <span>· dreamt up by {nameOf(world, item.created_by)}</span>
          </p>
        </div>
        <button
          onClick={onStar}
          aria-pressed={item.starred}
          aria-label={item.starred ? 'Not next up' : 'Mark as next up'}
          title={item.starred ? 'Next up' : 'Mark as next up'}
          className="-mt-1 -mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-gold transition hover:bg-gold-soft/60"
        >
          <Star className={`size-5 ${item.starred ? 'fill-gold' : ''}`} aria-hidden />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
        <button onClick={onEdit} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-peacock-soft/60 hover:text-peacock-deep">
          <Pencil className="size-3.5" aria-hidden /> Edit
        </button>
        {onRemove && (
          <button onClick={onRemove} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-blush hover:text-rose-deep">
            <Trash2 className="size-3.5" aria-hidden /> Remove
          </button>
        )}
        <Button onClick={onDone} className="!min-h-9 !px-4 !py-1.5 text-sm">
          <Check className="size-4" aria-hidden /> We did it!
        </Button>
      </div>
    </article>
  )
}

function DoneCard({ item, memory, onEdit, onUndo }: { item: BucketItem; memory?: Memory; onEdit: () => void; onUndo: () => void }) {
  const world = useWorld()
  const c = categoryOf(item.category)
  const cover = memory ? coverSource(memory) : null
  return (
    <article className="paper relative overflow-hidden">
      <div className="flex gap-0">
        {cover?.thumb ? (
          <Link to={`/memories/${memory!.id}`} className="relative block w-28 shrink-0 sm:w-36" aria-label={`Open the memory “${memory!.title}”`}>
            <span className="absolute inset-0">
              <PrivatePhoto path={cover.thumb} fullPath={cover.full} alt="" className="size-full" />
            </span>
          </Link>
        ) : (
          <div className={`flex w-16 shrink-0 items-center justify-center text-3xl sm:w-20 ${c.tint}`} aria-hidden>
            {item.emoji || c.emoji}
          </div>
        )}
        <div className="min-w-0 flex-1 px-4 py-4">
          <p className="eyebrow mb-0.5 !text-sage-deep">
            <Check className="mr-1 inline size-3.5" aria-hidden />
            Came true · {formatLong(item.done_on!)}
          </p>
          <h2 className="font-serif text-xl leading-snug text-peacock-deep">{item.title}</h2>
          {item.done_note && <p className="hand mt-1 text-ink">{item.done_note}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
            <Chip category={item.category} />
            {item.done_by && <span>ticked off by {nameOf(world, item.done_by)}</span>}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1">
            {memory ? (
              <Link to={`/memories/${memory.id}`} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-peacock-soft px-3 text-sm font-semibold text-peacock-deep hover:bg-peacock-soft/70">
                <Camera className="size-3.5" aria-hidden /> Our memory
              </Link>
            ) : (
              <Link
                to={`/memories/new?${new URLSearchParams({ bucket: item.id, title: item.title, date: item.done_on!, ...(item.emoji ? { emoji: item.emoji } : {}) })}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-peacock/25 px-3 text-sm font-semibold text-peacock-deep hover:bg-peacock-soft/60"
              >
                <Camera className="size-3.5" aria-hidden /> Add photos as a memory
              </Link>
            )}
            <button onClick={onEdit} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-peacock-soft/60 hover:text-peacock-deep">
              <Pencil className="size-3.5" aria-hidden /> Edit
            </button>
            <button onClick={onUndo} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-parchment">
              <RotateCcw className="size-3.5" aria-hidden /> Not yet
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

function DreamForm({
  open,
  item,
  onClose,
  onSaved,
}: {
  open: boolean
  item: BucketItem | null
  onClose: () => void
  onSaved: (item: BucketItem) => void
}) {
  const { api } = useApp()
  const world = useWorld()
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [emoji, setEmoji] = useState('')
  const [category, setCategory] = useState<BucketCategory>('someday')
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle(item?.title ?? '')
    setNote(item?.note ?? '')
    setEmoji(item?.emoji ?? '')
    setCategory(item?.category ?? 'someday')
    setTarget(item?.target_date ?? '')
    setError(null)
    setBusy(false)
  }, [open, item])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return setError('Give this dream a name.')
    if (title.trim().length > 140) return setError('Keep the name under 140 letters.')
    const input = {
      title: title.trim(),
      note: note.trim() || null,
      emoji: emoji.trim() || null,
      category,
      target_date: target || null,
    }
    setBusy(true)
    setError(null)
    try {
      onSaved(item ? await api.updateBucket(item.id, input) : await api.addBucket(world.space.id, input))
    } catch (e) {
      setError(friendlyError(e))
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit this dream' : 'A new dream ♡'}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="bucket-title">What do we want to do?</Label>
          <input id="bucket-title" className="field" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Watch the sunrise from a hot-air balloon" autoFocus />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-ink">What kind of dream?</p>
          <div className="flex flex-wrap gap-2">
            {BUCKET_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={category === c.id}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                  category === c.id ? 'border-peacock bg-peacock-soft text-peacock-deep' : 'border-gold/25 text-ink-soft hover:text-peacock-deep'
                }`}
              >
                <span aria-hidden>{c.emoji}</span> {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[5.5rem_1fr] gap-3">
          <div>
            <Label htmlFor="bucket-emoji">Emoji</Label>
            <input id="bucket-emoji" className="field text-center text-xl" value={emoji} maxLength={8} onChange={(e) => setEmoji(e.target.value)} placeholder={categoryOf(category).emoji} />
          </div>
          <div>
            <Label htmlFor="bucket-target" hint="optional">By when?</Label>
            <input id="bucket-target" type="date" className="field" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="bucket-note" hint="optional">Little details</Label>
          <textarea id="bucket-note" className="field min-h-24" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Why it matters, where, who'll plan it…" />
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-deep">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="soft" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {item ? 'Save' : 'Add to our list'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function CompleteForm({
  item,
  memories,
  onClose,
  onSaved,
}: {
  item: BucketItem | null
  memories: Memory[]
  onClose: () => void
  onSaved: (item: BucketItem, wasDone: boolean) => void
}) {
  const { api } = useApp()
  const navigate = useNavigate()
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [memoryId, setMemoryId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!item) return
    setDate(item.done_on ?? todayISO())
    setNote(item.done_note ?? '')
    setMemoryId(item.memory_id ?? '')
    setError(null)
    setBusy(false)
  }, [item])

  const save = async (thenMakeMemory: boolean) => {
    if (!item) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Choose the day it came true.')
    setBusy(true)
    setError(null)
    try {
      const saved = await api.updateBucket(item.id, { done_on: date, done_note: note.trim() || null, memory_id: memoryId || null })
      if (thenMakeMemory) {
        navigate(`/memories/new?${new URLSearchParams({ bucket: saved.id, title: saved.title, date, ...(saved.emoji ? { emoji: saved.emoji } : {}) })}`)
        return
      }
      onSaved(saved, Boolean(item.done_on))
    } catch (e) {
      setError(friendlyError(e))
      setBusy(false)
    }
  }

  return (
    <Modal open={item !== null} onClose={onClose} title={item?.done_on ? 'How it came true' : 'It came true! ✨'}>
      {item && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save(false)
          }}
          className="space-y-4"
        >
          <p className="font-serif text-xl text-peacock-deep">{item.title}</p>
          <div>
            <Label htmlFor="bucket-done-on">When?</Label>
            <input id="bucket-done-on" type="date" className="field" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="bucket-done-note" hint="optional">How was it?</Label>
            <textarea id="bucket-done-note" className="field hand min-h-24" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Even better than we imagined…" />
          </div>
          {memories.length > 0 && (
            <div>
              <Label htmlFor="bucket-memory" hint="optional">Link a memory</Label>
              <select id="bucket-memory" className="field" value={memoryId} onChange={(e) => setMemoryId(e.target.value)}>
                <option value="">No memory linked</option>
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.emoji ? `${m.emoji} ` : ''}
                    {m.title} — {formatShort(m.happened_on)}
                  </option>
                ))}
              </select>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-rose-deep">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            {!memoryId && (
              <Button variant="soft" onClick={() => void save(true)} disabled={busy}>
                <Camera className="size-4" aria-hidden /> Save & add photos
              </Button>
            )}
            <Button type="submit" busy={busy}>
              <Check className="size-4" aria-hidden /> {item.done_on ? 'Save' : 'It came true'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
