import type { PreparedImage, PreparedMedia } from '../lib/images'
import type {
  Game,
  GameKind,
  Section,
  UpdateCounts,
  BucketInput,
  BucketItem,
  BucketPatch,
  CalendarEvent,
  CalendarEventInput,
  ScheduleBlock,
  ScheduleBlockInput,
  ChessGame,
  ChessMoveInput,
  LiveHandlers,
  LiveRoom,
  LiveRoomName,
  PictGuessResult,
  PictStroke,
  PictStrokeHandlers,
  PictStrokeInput,
  PictWord,
  ChatHandlers,
  ChatMessage,
  ChatRead,
  DoodleHandlers,
  DoodleInput,
  DoodleStroke,
  Letter,
  LetterInput,
  LetterReply,
  QuickNote,
  Reaction,
  ReactionTarget,
  Memory,
  MemoryInput,
  MemoryNote,
  Milestone,
  MilestoneInput,
  NoteInput,
  Photo,
  Profile,
  SessionUser,
  Space,
  SpaceSettings,
  World,
} from '../lib/types'

/**
 * The one doorway between the app and its data.
 * `supabaseApi.ts` is the real implementation; `demoApi.ts` is an in-memory
 * stand-in that only exists in local development when Supabase is not configured.
 */
export interface Api {
  readonly mode: 'live' | 'preview'
  /** True when this page was opened from a sign-in email link that had expired or been used. */
  readonly signInLinkFailed?: boolean

  // ── sign-in ──
  getUser(): Promise<SessionUser | null>
  onAuthChange(callback: (user: SessionUser | null) => void): () => void
  signInWithPassword(email: string, password: string): Promise<void>
  /** Sets a new password for the person who is signed in. */
  changePassword(newPassword: string): Promise<void>
  /** Fallback: email a one-time sign-in link (and code, if the template includes one). */
  sendCode(email: string): Promise<void>
  verifyCode(email: string, code: string): Promise<void>
  signOut(): Promise<void>

  // ── our world ──
  /** Returns null when the signed-in person is not one of the two members. */
  loadWorld(): Promise<World | null>
  updateSettings(spaceId: string, patch: Partial<SpaceSettings>): Promise<Space>
  updateMyName(name: string): Promise<Profile>

  // ── memories ──
  listMemories(spaceId: string): Promise<Memory[]>
  getMemory(id: string): Promise<Memory | null>
  createMemory(spaceId: string, input: MemoryInput, kind?: 'adventure' | 'call'): Promise<Memory>
  updateMemory(id: string, input: MemoryInput): Promise<void>
  deleteMemory(memory: Memory): Promise<void>
  /** Adds a photo or a video to a memory. */
  addPhoto(
    memory: Pick<Memory, 'id' | 'space_id'>,
    media: PreparedMedia,
    sortOrder: number,
    onProgress: (fraction: number) => void,
  ): Promise<Photo>
  deletePhoto(photo: Photo): Promise<void>
  /** Saves the signed-in person's own note; never touches the partner's. */
  saveNote(
    memory: Pick<Memory, 'id' | 'space_id'>,
    existing: MemoryNote | undefined,
    input: NoteInput,
  ): Promise<MemoryNote>

  // ── timeline ──
  listMilestones(spaceId: string): Promise<Milestone[]>
  createMilestone(spaceId: string, input: MilestoneInput, image?: PreparedImage): Promise<Milestone>
  /** `image`: undefined keeps the current photo, null removes it. */
  updateMilestone(
    milestone: Milestone,
    input: MilestoneInput,
    image?: PreparedImage | null,
  ): Promise<Milestone>
  deleteMilestone(milestone: Milestone): Promise<void>

  // ── letters ──
  listLetters(spaceId: string): Promise<Letter[]>
  getLetter(id: string): Promise<Letter | null>
  saveLetter(spaceId: string, existing: Letter | undefined, input: LetterInput): Promise<Letter>
  deleteLetter(id: string): Promise<void>
  markLetterOpened(letter: Pick<Letter, 'id' | 'space_id'>): Promise<void>
  addLetterReply(letter: Pick<Letter, 'id' | 'space_id'>, body: string): Promise<LetterReply>
  deleteLetterReply(id: string): Promise<void>

  // ── little notes ──
  listQuickNotes(spaceId: string, limit?: number): Promise<QuickNote[]>
  addQuickNote(spaceId: string, body: string): Promise<QuickNote>
  deleteQuickNote(id: string): Promise<void>

  // ── hearts ──
  listReactions(type: ReactionTarget, targetIds: string[]): Promise<Reaction[]>
  setHeart(spaceId: string, type: ReactionTarget, targetId: string, on: boolean): Promise<void>

  // ── chat ──
  /** Oldest first. `before` loads the page of messages older than that time. */
  listMessages(spaceId: string, before?: string, limit?: number): Promise<ChatMessage[]>
  /** Words, a photo, or both. */
  sendMessage(
    spaceId: string,
    body: string | null,
    image?: PreparedImage,
    onProgress?: (fraction: number) => void,
  ): Promise<ChatMessage>
  deleteMessage(message: Pick<ChatMessage, 'id' | 'image_path'>): Promise<void>
  /** Set, change, or (with null) take back your reaction to a message. */
  reactToMessage(messageId: string, emoji: string | null): Promise<void>
  listChatReads(spaceId: string): Promise<ChatRead[]>
  markChatRead(): Promise<void>
  countUnread(spaceId: string, since: string | null): Promise<number>
  /** Live updates while subscribed. Returns the unsubscribe function. */
  subscribeChat(spaceId: string, handlers: ChatHandlers): () => void

  // ── doodle board ──
  listStrokes(spaceId: string): Promise<DoodleStroke[]>
  addStroke(spaceId: string, stroke: DoodleInput): Promise<DoodleStroke>
  deleteStroke(id: string): Promise<void>
  clearBoard(): Promise<void>
  subscribeDoodles(spaceId: string, handlers: DoodleHandlers): () => void

  // ── live presence: private, members-only channels ──
  joinRoom(spaceId: string, room: LiveRoomName, userId: string, handlers: LiveHandlers): LiveRoom

  // ── being together ──
  /** "I'm here" — updates last_seen_at for "last here 2 h ago". */
  touchLastSeen(): Promise<void>
  /** Photo/video storage your space uses (null if the newer SQL has not been run yet). */
  storageUsage(): Promise<{ photoBytes: number; videoBytes: number; photoFiles: number; videoFiles: number } | null>
  /** Record that you just looked at a part of the app. */
  markSeen(section: Section): Promise<void>
  /** New things your love added since you last looked at each part. */
  countUpdates(spaceId: string, userId: string): Promise<UpdateCounts>

  // ── games corner ──
  /** The most recent games of every kind (not abandoned). */
  listGames(spaceId: string): Promise<Game[]>
  latestGame(spaceId: string, kind: GameKind): Promise<Game | null>
  newGame(kind: GameKind, initial: Record<string, unknown>): Promise<void>
  /** Ludo, snakes & ladders, connect four. */
  gameMove(game: Game, state: Record<string, unknown>, nextTurn: string, outcome: 'continue' | 'win' | 'draw'): Promise<void>
  gameResign(gameId: string): Promise<void>
  seaPlace(gameId: string, ships: number[][]): Promise<void>
  seaFire(gameId: string, version: number, cell: number): Promise<{ hit: boolean; sunk: boolean; won: boolean }>
  quizPlay(gameId: string, answers: number[], guesses: number[]): Promise<void>
  /** Your own hidden part of a game (your fleet, your quiz answers). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mySecret(gameId: string): Promise<Record<string, any> | null>
  subscribeGames(spaceId: string, onGame: (game: Game) => void): () => void

  // ── pictionary ──
  /** Start a match of this many rounds (you take turns drawing). */
  pictNew(rounds: number): Promise<void>
  /** The drawer picks the word; only its letter pattern is shared. */
  pictChoose(gameId: string, word: string): Promise<void>
  /** The drawer changes their mind before any guesses (wipes this round's drawing). */
  pictRechoose(gameId: string): Promise<void>
  pictGuess(gameId: string, guess: string): Promise<PictGuessResult>
  pictHint(gameId: string): Promise<void>
  /** Gives up on this word; returns the word. */
  pictGiveUp(gameId: string): Promise<string>
  pictStrokes(gameId: string): Promise<PictStroke[]>
  pictAddStroke(gameId: string, round: number, stroke: PictStrokeInput): Promise<PictStroke>
  pictDeleteStroke(id: string): Promise<void>
  subscribePictStrokes(gameId: string, handlers: PictStrokeHandlers): () => void
  pictWords(spaceId: string): Promise<PictWord[]>
  pictAddWord(spaceId: string, word: string): Promise<PictWord>
  pictRemoveWord(id: string): Promise<void>

  // ── chess ──
  latestChessGame(spaceId: string): Promise<ChessGame | null>
  newChessGame(playAs: 'white' | 'black' | 'random'): Promise<void>
  chessMove(gameId: string, move: ChessMoveInput): Promise<void>
  chessResign(gameId: string): Promise<void>
  /** Offer a draw, or accept the other person's offer. */
  chessDraw(gameId: string): Promise<'offered' | 'agreed'>
  subscribeChess(spaceId: string, onGame: (game: ChessGame) => void): () => void

  // ── bucket list ──
  listBucket(spaceId: string): Promise<BucketItem[]>
  addBucket(spaceId: string, input: BucketInput): Promise<BucketItem>
  updateBucket(id: string, patch: BucketPatch): Promise<BucketItem>
  deleteBucket(id: string): Promise<void>

  // ── calendar ──
  listEvents(spaceId: string): Promise<CalendarEvent[]>
  saveEvent(spaceId: string, existing: CalendarEvent | undefined, input: CalendarEventInput): Promise<CalendarEvent>
  deleteEvent(id: string): Promise<void>

  // ── our week ──
  listBlocks(spaceId: string): Promise<ScheduleBlock[]>
  /** Adds the same block on several weekdays at once. */
  addBlocks(spaceId: string, inputs: ScheduleBlockInput[]): Promise<ScheduleBlock[]>
  updateBlock(id: string, input: ScheduleBlockInput): Promise<ScheduleBlock>
  deleteBlock(id: string): Promise<void>

  // ── private photos ──
  /** A short-lived link to a private photo. */
  photoUrl(path: string): Promise<string>
}

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

export async function loadApi(): Promise<Api | null> {
  if (url && key) {
    const { createSupabaseApi } = await import('./supabaseApi')
    return createSupabaseApi(url, key)
  }
  if (import.meta.env.DEV) {
    // Local preview only. This branch (and demoApi.ts) is removed from production builds.
    const { createDemoApi } = await import('./demoApi')
    return createDemoApi()
  }
  return null
}

/** Turns any thrown value into a sentence we are happy to show. */
export function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (error instanceof FriendlyError) return error.message
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'You seem to be offline. Check your connection and try again.'
  }
  return fallback
}

/** An error whose message is already written for people, not for logs. */
export class FriendlyError extends Error {}
