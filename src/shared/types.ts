import type { ShortcutId, Shortcuts } from './shortcuts'
/** icon: '' (baş harf), 'icon:<ad>' veya PNG data URL */
/** Workspace'e özel kenar menüsü: sıra ve gizlenenler. */
export interface SidebarLayout { order: string[]; hidden: string[] }
export interface Workspace { id: number; name: string; color: string; icon: string; nav: SidebarLayout }
export interface Project { id: number; workspaceId: number; name: string; description: string; documentCount: number
  startDate: string | null
  targetDate: string | null }
export interface Doc { id: number; folderId: number | null; name: string; size: number; createdAt: string }
export interface Folder { id: number; parentId: number | null; name: string }
export type EntryKind = 'folder' | 'file'
export interface FileEntry { id: number; source: 'project' | 'task'; name: string; size: number; location: string }
export interface WorkspaceFiles {
  /** Projesiz workspace dosyalarının tutulduğu gizli proje */
  rootId: number
  projects: { id: number; name: string }[]
  folders: (Folder & { projectId: number })[]
  files: (Doc & { projectId: number })[]
  attachments: { id: number; name: string; size: number; projectId: number | null; task: string }[]
}
export interface Command { id: number; workspaceId: number; projectId: number | null; title: string; command: string; notes: string }
export type CommandInput = Omit<Command, 'id'> & { id?: number }
export interface SearchItem {
  kind: 'project' | 'task' | 'note' | 'command' | 'file' | 'attachment' | 'server' | 'link'
  id: number
  workspaceId: number
  projectId: number | null
  title: string
  detail: string
  /** Yalnızca aramada eşleşmek için */
  text: string
}
/** data null ise dosya önizleme sınırından büyük */
export interface PreviewData { name: string; data: Uint8Array | null }
export interface CodeEntry { name: string; path: string; dir: boolean }
export interface CodeFile { name: string; data: Uint8Array | null; mtime: number }
export interface DiagramInfo { id: number; title: string; updatedAt: string }

export interface Note {
  id: number
  workspaceId: number
  projectId: number | null
  title: string
  /** format 'json' ise editör belgesi, 'text' ise eski düz metin */
  body: string
  format: 'text' | 'json' | 'md'
  color: string
  /** Masaüstüne yapıştırılmış */
  sticky: boolean
  updatedAt: string
}
export type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'projectId' | 'color'>>
export interface WorkPackage { id: number; name: string }
export interface TimeEntry {
  id: number
  workspaceId: number
  projectId: number | null
  taskId: number | null
  title: string
  note: string
  startedAt: string
  /** Boşsa sayaç çalışıyor */
  endedAt: string | null
}
export type TimeInput = Omit<TimeEntry, 'id'> & { id?: number }
export interface Server {
  id: number
  workspaceId: number
  projectId: number | null
  name: string
  host: string
  port: number
  username: string
  notes: string
  hasPassword: boolean
  hasHostKey: boolean
  hasKey: boolean
}
export interface ServerInput {
  id?: number
  workspaceId: number
  projectId: number | null
  name: string
  host: string
  port: number
  username: string
  /** Seçilmeyen yöntemin kayıtlı bilgisi silinir. */
  auth: 'password' | 'key'
  /** Boş bırakılırsa mevcut şifre korunur. */
  password: string
  /** SSH özel anahtarı; boş bırakılırsa mevcut anahtar korunur. */
  privateKey: string
  passphrase: string
  notes: string
}
export interface TaskColumn { id: number; name: string; isDone: boolean }
export interface TaskComment { id: number; body: string; createdAt: string }
export interface Activity { kind: 'completed' | 'comment'; taskId: number; workspaceId: number; title: string; text: string; at: string }
export interface DashboardExtra {
  activity: Activity[]
  counts: { projects: number; servers: number; notes: number; links: number }
}
export interface Task {
  id: number
  workspaceId: number
  projectId: number | null
  phaseId: number | null
  estimateMinutes: number | null
  /** Alt görevse üst görevin kimliği */
  parentId: number | null
  columnId: number
  /** Doluysa görev bitmiş sayılır */
  completedAt: string | null
  commentCount: number
  title: string
  notes: string
  /** 0 düşük, 1 normal, 2 yüksek */
  priority: number
  /** Yerel saat: YYYY-MM-DDTHH:mm (eski kayıtlarda yalnızca tarih) */
  dueDate: string | null
  files: TaskFile[]
  /** ISO zaman */
  remindAt: string | null
}
export interface TaskFile { id: number; name: string; size: number }
export type TaskInput = Omit<Task, 'id' | 'files' | 'completedAt' | 'commentCount'> & { id?: number }
export interface Profile { name: string; title: string; company: string; email: string; phone: string; about: string; photo: string }
export interface Settings {
  backupDir: string
  /** 0: kapalı */
  backupEveryHours: number
  /** 0: kapalı */
  autoLockMinutes: number
  /** Çarpıya basınca ne olacağı */
  closeAction: 'ask' | 'tray' | 'quit'
  theme: 'dark' | 'light' | 'system'
  language: 'tr' | 'en'
  openAtLogin: boolean
  shortcuts: Shortcuts
}
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export interface LogEntry { id: number; at: string; level: LogLevel; source: string; message: string; detail: string }
export interface BackupRecord {
  id: number
  createdAt: string
  path: string
  kind: 'auto' | 'manual' | 'restore'
  size: number
  error: string | null
  exists: boolean
}
export interface Drive { path: string; label: string; free: number }

export interface CalendarItem {
  kind: 'event' | 'task' | 'renewal'
  id: number
  workspaceId: number
  title: string
  notes: string
  /** ISO zaman veya YYYY-MM-DD */
  startAt: string
  endAt: string | null
  remindMinutes: number | null
  /** Bitmiş görev, geçmiş etkinlik veya ödenmiş yenileme */
  done: boolean
}
export interface EventInput {
  id?: number
  workspaceId: number
  title: string
  notes: string
  startAt: string
  endAt: string | null
  remindMinutes: number | null
}
export interface Subscription {
  id: number
  workspaceId: number
  name: string
  category: 'subscription' | 'domain' | 'ssl' | 'server' | 'other'
  amount: number
  currency: string
  cycle: 'monthly' | 'yearly' | 'once'
  renewsOn: string
  remindDays: number
  url: string
  notes: string
}
export type SubscriptionInput = Omit<Subscription, 'id'> & { id?: number }
export interface Link { id: number; workspaceId: number; projectId: number | null; url: string; title: string; description: string; image: string }
export type LinkInput = Omit<Link, 'id'> & { id?: number }
export interface LinkPreview { url: string; title: string; description: string; image: string }
export type AppView = 'tasks' | 'calendar' | 'subscriptions'

export type VaultStatus = { state: 'new' | 'locked' | 'unlocked' }

export interface Api {
  vault: {
    status(): Promise<VaultStatus>
    create(username: string, password: string): Promise<void>
    unlock(username: string, password: string): Promise<void>
    lock(): Promise<void>
    changePassword(username: string, current: string, next: string): Promise<void>
  }
  workspaces: {
    list(): Promise<Workspace[]>
    save(input: { id?: number; name: string; color: string; icon: string }): Promise<number>
    setNav(id: number, nav: SidebarLayout): Promise<void>
    remove(id: number): Promise<void>
  }
  projects: {
    list(workspaceId: number): Promise<Project[]>
    save(input: { id?: number; workspaceId: number; name: string; description: string }): Promise<number>
    remove(id: number): Promise<void>
  }
  files: {
    list(projectId: number): Promise<{ folders: Folder[]; files: Doc[] }>
    all(workspaceId: number | null): Promise<FileEntry[]>
    workspace(workspaceId: number): Promise<WorkspaceFiles>
    createFolder(projectId: number, parentId: number | null, name: string): Promise<void>
    rename(kind: EntryKind, id: number, name: string): Promise<void>
    move(kind: EntryKind, id: number, folderId: number | null, projectId?: number): Promise<void>
    remove(kind: EntryKind, id: number): Promise<void>
  }
  docs: {
    pick(projectId: number, folderId: number | null): Promise<void>
    addPaths(projectId: number, folderId: number | null, files: File[]): Promise<void>
    open(id: number): Promise<void>
    export(id: number): Promise<void>
    create(projectId: number, folderId: number | null, name: string, data: Uint8Array): Promise<number>
  }
  code: {
    root(projectId: number): Promise<string | null>
    pickRoot(projectId: number): Promise<string | null>
    list(projectId: number, path: string): Promise<CodeEntry[]>
    read(projectId: number, path: string): Promise<CodeFile>
    save(projectId: number, path: string, data: Uint8Array, mtime: number): Promise<{ backup: string | null; mtime: number }>
    create(projectId: number, path: string, folder: boolean): Promise<void>
    reveal(projectId: number, path: string): Promise<void>
  }
  diagrams: {
    list(workspaceId: number): Promise<DiagramInfo[]>
    body(id: number): Promise<string>
    create(workspaceId: number): Promise<number>
    save(id: number, patch: { title?: string; body?: string }): Promise<void>
    remove(id: number): Promise<void>
  }
  notes: {
    list(workspaceId: number): Promise<Note[]>
    get(id: number): Promise<Note | null>
    create(workspaceId: number, projectId: number | null, markdown?: boolean): Promise<number>
    update(id: number, patch: NotePatch): Promise<void>
    remove(id: number): Promise<void>
    addImage(noteId: number, bytes: Uint8Array, type: string): Promise<string>
  }
  servers: {
    list(workspaceId: number): Promise<Server[]>
    save(input: ServerInput): Promise<number>
    remove(id: number): Promise<void>
    password(id: number): Promise<string>
    copyPassword(id: number): Promise<void>
    forgetHostKey(id: number): Promise<void>
  }
  /** Projenin kod klasöründe yerel terminal */
  term: {
    start(sessionId: string, projectId: number, cols: number, rows: number): Promise<void>
    write(sessionId: string, data: string): void
    resize(sessionId: string, cols: number, rows: number): void
    kill(sessionId: string): void
    onData(sessionId: string, cb: (data: string) => void): () => void
    onExit(sessionId: string, cb: () => void): () => void
  }
  ssh: {
    connect(sessionId: string, serverId: number, cols: number, rows: number): Promise<void>
    write(sessionId: string, data: string): void
    resize(sessionId: string, cols: number, rows: number): void
    disconnect(sessionId: string): void
    onData(sessionId: string, cb: (data: Uint8Array) => void): () => void
    onClose(sessionId: string, cb: () => void): () => void
  }
  tasks: {
    board(workspaceId: number): Promise<{ columns: TaskColumn[]; tasks: Task[] }>
    save(input: TaskInput): Promise<number>
    move(id: number, columnId: number): Promise<void>
    addFiles(taskId: number, files: File[]): Promise<void>
    removeFile(fileId: number): Promise<void>
    openFile(fileId: number): Promise<void>
    exportFile(fileId: number): Promise<void>
    remove(id: number): Promise<void>
  }
  columns: {
    save(input: { id?: number; workspaceId: number; name: string; isDone: boolean }): Promise<void>
    shift(id: number, by: -1 | 1): Promise<void>
    remove(id: number): Promise<void>
  }
  comments: {
    list(taskId: number): Promise<TaskComment[]>
    add(taskId: number, body: string): Promise<void>
    remove(id: number): Promise<void>
  }
  dashboard: { extra(workspaceId: number | null): Promise<DashboardExtra> }
  profile: {
    get(): Promise<Profile>
    save(profile: Profile): Promise<void>
  }
  settings: {
    get(): Promise<Settings>
    save(patch: Partial<Settings>): Promise<Settings>
    testNotification(): Promise<void>
  }
  backup: {
    history(): Promise<BackupRecord[]>
    drives(): Promise<Drive[]>
    pickFolder(): Promise<string | null>
    run(target: string): Promise<string>
    restore(snapshot: string): Promise<void>
    restoreFromFolder(): Promise<void>
    restoreNew(): Promise<void>
  }
  events: {
    onLockRequest(cb: () => void): () => void
    onOpen(cb: (view: AppView, workspaceId: number, itemId?: number) => void): () => void
    onChanged(cb: () => void): () => void
    onVault(cb: (state: 'locked' | 'unlocked') => void): () => void
  }
  calendar: {
    list(workspaceId: number | null): Promise<CalendarItem[]>
    save(input: EventInput): Promise<void>
    remove(id: number): Promise<void>
  }
  subscriptions: {
    list(workspaceId: number): Promise<Subscription[]>
    save(input: SubscriptionInput): Promise<void>
    renew(id: number): Promise<void>
    remove(id: number): Promise<void>
  }
  links: {
    list(workspaceId: number): Promise<Link[]>
    save(input: LinkInput): Promise<void>
    remove(id: number): Promise<void>
    preview(url: string): Promise<LinkPreview>
    open(url: string): Promise<void>
  }
  ui: { language(): Promise<'tr' | 'en'>; isStore(): Promise<boolean> }
  /** İlk kurulumda veri klasörü; seçilince uygulama yeniden başlar */
  dataFolder: { get(): Promise<string>; choose(): Promise<void> }
  commands: {
    list(workspaceId: number): Promise<Command[]>
    save(input: CommandInput): Promise<void>
    remove(id: number): Promise<void>
  }
  search(): Promise<SearchItem[]>
  preview(id: number, attachment: boolean): Promise<PreviewData>
  saveDocument(id: number, attachment: boolean, data: Uint8Array, fresh: boolean): Promise<string | null>
  time: {
    list(workspaceId: number | null): Promise<TimeEntry[]>
    running(): Promise<TimeEntry | null>
    start(taskId: number): Promise<void>
    stop(): Promise<void>
    save(input: TimeInput): Promise<void>
    remove(id: number): Promise<void>
  }
  phases: {
    list(projectId: number): Promise<WorkPackage[]>
    save(input: { id?: number; projectId: number; name: string }): Promise<void>
    shift(id: number, by: -1 | 1): Promise<void>
    remove(id: number): Promise<void>
  }
  desktop: {
    pin(noteId: number): Promise<void>
    unpin(noteId: number): Promise<void>
    widget(): Promise<void>
    closeWidget(): Promise<void>
    topmost(value: boolean): Promise<void>
    workspace(id: number): Promise<void>
    showMain(): Promise<void>
  }
  saveText(name: string, content: string | Uint8Array): Promise<boolean>
  logs: { list(): Promise<LogEntry[]>; openFolder(): Promise<void>; onEntry(cb: (entry: LogEntry) => void): () => void }
  shortcuts: { failed(): Promise<ShortcutId[]>; suspend(value: boolean): Promise<void> }
  clipboard: {
    read(): Promise<string>
    write(text: string): Promise<void>
  }
}
