import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { motion } from 'motion/react'
import { CalendarHeart, Dices, Flower2, House, Images, Mail, MessageCircleHeart, type LucideIcon } from 'lucide-react'
import { useApp } from '../app/AppContext'
import { useChatStatus } from '../app/ChatContext'
import { useTogether } from '../app/TogetherContext'
import { PartnerAvatar } from './Together'
import { FairyLights, Feather, Holly, Petals, Sparkles } from './Decor'
import { Snowfall } from './Snow'
import { useFestive } from '../lib/festive'

const DESTINATIONS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/memories', label: 'Memories', icon: Images },
  { to: '/letters', label: 'Letters', icon: Mail },
  { to: '/chat', label: 'Chat', icon: MessageCircleHeart },
  { to: '/calendar', label: 'Calendar', icon: CalendarHeart },
  { to: '/games', label: 'Games', icon: Dices },
  { to: '/world', label: 'Our World', icon: Flower2 },
]

/** A number for new things, or just a dot when there is no sensible number. */
function Badge({ count, dot = false, inline = false }: { count: number; dot?: boolean; inline?: boolean }) {
  if (dot && count <= 0) {
    return (
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        className={`${inline ? 'ml-1 inline-block align-super' : 'absolute -top-0.5 -right-1'} size-2.5 rounded-full border-2 border-paper bg-rose-deep`}
        aria-label="something new"
      />
    )
  }
  if (count <= 0) return null
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      className={`${inline ? 'ml-1 inline-flex align-text-top' : 'absolute -top-1 -right-2 flex'} h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-deep px-1 text-[0.62rem] font-bold text-white`}
      aria-label={`${count} new`}
    >
      {count > 9 ? '9+' : count}
    </motion.span>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { api } = useApp()
  const { unread } = useChatStatus()
  const { counts } = useTogether()
  const badge = (to: string, inline = false) => {
    if (to === '/chat') return <Badge count={unread} inline={inline} />
    if (to === '/memories') return <Badge count={counts.memories} inline={inline} />
    if (to === '/letters') return <Badge count={counts.letters} inline={inline} />
    if (to === '/calendar') return <Badge count={counts.calendar} inline={inline} />
    if (to === '/games') return <Badge count={counts.games} inline={inline} />
    if (to === '/world' && counts.doodles + counts.bucket > 0) return <Badge count={0} dot inline={inline} />
    return null
  }
  const { pathname } = useLocation()
  const inChat = pathname === '/chat'
  const festive = useFestive()
  // busy screens (chat, drawing, games) get a lighter snowfall
  const busyScreen = inChat || pathname.startsWith('/doodle') || pathname.startsWith('/games/') || pathname.startsWith('/chess')

  return (
    <div className={inChat ? 'relative flex h-dvh flex-col overflow-hidden' : 'relative min-h-dvh'}>
      <Sparkles count={8} />
      <Petals count={inChat ? 0 : festive.on ? 3 : 6} />
      {festive.on && <FairyLights />}
      {festive.snow && <Snowfall key={busyScreen ? 'light' : 'full'} density={busyScreen ? 0.45 : 1} caps={!inChat} />}

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-paper focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      {api.mode === 'preview' && (
        <p className="relative z-10 bg-gold-soft px-4 py-1.5 text-center text-xs font-semibold text-ink">
          Preview mode — Supabase is not connected, so nothing here is saved.
        </p>
      )}

      {/* above the page (z-30) so the avatar menu is never hidden behind content */}
      <header data-site-header className="relative z-30 mx-auto flex w-full max-w-3xl shrink-0 items-center justify-between px-5 pt-5 pb-2">
        <Link to="/" className="flex items-center gap-2 text-peacock-deep" aria-label="Our Little Vrindavan — home">
          <span className="relative">
            <Feather className="h-9 w-4" />
            {festive.on && <Holly className="absolute -bottom-0.5 -left-2.5 w-5" />}
          </span>
          <span className="font-serif text-xl italic sm:hidden md:inline">Our Little Vrindavan</span>
        </Link>
        {/* wider screens: navigation sits in the header */}
        <nav aria-label="Main" className="ml-auto hidden gap-0.5 sm:flex">
          {DESTINATIONS.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative rounded-full px-2 py-2 text-sm font-semibold whitespace-nowrap transition ${
                  isActive ? 'text-peacock-deep' : 'text-ink-soft hover:text-peacock-deep'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-desktop"
                      className="absolute inset-0 rounded-full bg-peacock-soft"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative">
                    {label}
                    {badge(to, true)}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-2 shrink-0">
          <PartnerAvatar />
        </div>
      </header>

      <main
        id="main"
        className={`relative z-10 mx-auto w-full max-w-3xl px-5 pt-4 ${inChat ? 'flex min-h-0 flex-1 flex-col pb-3 sm:pb-6' : 'pb-[calc(8.5rem+env(safe-area-inset-bottom))] sm:pb-16'}`}
      >
        {/* keyed by page, so each page plays its own gentle entrance */}
        <div key={pathname} className={inChat ? 'flex min-h-0 flex-1 flex-col' : undefined}>
          {children}
        </div>
      </main>

      {/* phones: a floating bar within thumb's reach (hidden in chat, where the message box lives) */}
      {!inChat && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden"
        >
          <ul className="mx-auto flex max-w-md items-stretch justify-between rounded-full border border-gold/30 bg-paper/95 px-1 py-1.5 shadow-polaroid backdrop-blur">
            {DESTINATIONS.map(({ to, label, icon: Icon, end }) => (
              <li key={to} className="flex-1">
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[0.56rem] font-semibold whitespace-nowrap transition ${
                      isActive ? 'text-peacock-deep' : 'text-ink-soft'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="nav-mobile"
                          className="absolute inset-0 rounded-full bg-peacock-soft"
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        />
                      )}
                      <span className="relative">
                        <Icon className="size-5" aria-hidden />
                        {badge(to)}
                      </span>
                      <span className="relative">{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
