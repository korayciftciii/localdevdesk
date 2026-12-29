import { useEffect, useRef, useState } from 'react'
import { accelerator } from '@shared/shortcuts'
import { Check, FolderKanban, KeyRound, Lock, NotebookPen, Plus, Server as ServerIcon, SquareTerminal, LayoutDashboard, CalendarDays, CreditCard, Globe, Files as FilesIcon, Briefcase, ListTodo, PanelLeftClose, PanelLeftOpen, Clock, ScrollText, Search as SearchIcon, SquareChevronRight, SlidersHorizontal, Workflow } from 'lucide-react'
import type { SearchItem, Server, Workspace } from '@shared/types'
import { Button } from '@/components/ui/button'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { Empty, PageHeader } from '@/components/page'
import { RunningTimer } from '@/components/timer'
import { TimeReport } from './TimeReport'
import { Logs } from './Logs'
import { useList } from '@/lib/hooks'
import { attempt, cn } from '@/lib/utils'
import { Projects } from './Projects'
import { Tasks } from './Tasks'
import { Files } from './Files'
import { Commands, copyCommand } from './Commands'
import { SidebarEditor } from './SidebarEditor'
import { Diagrams } from './Diagrams'
import { DocumentView } from './DocumentView'
import { leave, openDocument } from '@/lib/docs'
import { Search } from './Search'
import { Calendar } from './Calendar'
import { Dashboard } from './Dashboard'
import { Subscriptions } from './Subscriptions'
import { Links } from './Links'
import { Avatar, Profile } from './Profile'
import { IconPicker, WorkspaceBadge } from './WorkspaceIcon'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'
import { Notes } from './Notes'
import { Servers } from './Servers'
import { Terminals, type TerminalTab } from './Terminals'
import { tx } from '@/lib/i18n'

type View = 'logs' | 'time' | 'dashboard' | 'calendar' | 'subscriptions' | 'links' | 'files' | 'projects' | 'tasks' | 'notes' | 'diagrams' | 'servers' | 'commands' | 'terminal' | 'profile'
const emptyProfile = { name: '', title: '', company: '', email: '', phone: '', about: '', photo: '' }
const COLORS = ['#34d399', '#60a5fa', '#a78bfa', '#f472b6', '#fbbf24', '#f87171']

export function Shell({ onLock }: { onLock: () => void }) {
  const [workspaces, reload] = useList(() => window.api.workspaces.list(), [])
  const [selectedId, setSelectedId] = useState(() => Number(localStorage.getItem('workspace')))
  const [view, setView] = useState<View>('dashboard')
  // Dashboard veya bildirimden belirli bir görev açılırken.
  const [openTask, setOpenTask] = useState<number>()
  const [searching, setSearching] = useState(false)
  // Aramadan aynı sayfaya tekrar gidildiğinde görünüm yeniden kurulsun.
  const [jump, setJump] = useState(0)
  const [editing, setEditing] = useState<Partial<Workspace> | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  const [editingNav, setEditingNav] = useState(false)
  const [tabs, setTabs] = useState<TerminalTab[]>([])
  const [activeTab, setActiveTab] = useState('')

  const [profiles, reloadProfile] = useList(async () => [await window.api.profile.get()], [])
  const profile = profiles[0] ?? emptyProfile
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'collapsed')
  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem('sidebar', c ? 'open' : 'collapsed')
      return !c
    })
  // Kısayol ayarı profilde değişebilir; her görünüm geçişinde tazelenir.
  const sidebarKey = useRef('Ctrl+B')
  const searchKey = useRef('Ctrl+K')
  useEffect(() => {
    void window.api.settings.get().then((s) => {
      sidebarKey.current = s.shortcuts.sidebar
      searchKey.current = s.shortcuts.search
    })
  }, [view])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Terminalde tuşlar kabuğa (ör. tmux Ctrl+B) gitmeli.
      const keys = accelerator(e)
      // Terminal ve belge editörü kendi kısayollarını kullanır.
      if (!keys || (e.target as Element).closest('.xterm, [data-document]')) return
      if (keys === searchKey.current) setSearching((open) => !open)
      else if (keys === sidebarKey.current) toggle()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    // Bildirime tıklanınca ilgili sayfayı aç.
    const offOpen = window.api.events.onOpen((target, id, itemId) => go(target, id, itemId))
    return () => {
      window.removeEventListener('keydown', onKey)
      offOpen()
    }
  }, [])

  const workspace = workspaces.find((w) => w.id === selectedId) ?? workspaces[0]
  // Hızlı not son kullanılan workspace'e yazılır.
  useEffect(() => {
    if (workspace) void window.api.desktop.workspace(workspace.id)
  }, [workspace?.id])
  const select = (id: number) => {
    setSelectedId(id)
    localStorage.setItem('workspace', String(id))
  }

  const connected = new Set(tabs.filter((t) => !t.closed).map((t) => t.serverId))
  const go = (target: View, workspaceId: number, itemId?: number) =>
    leave(() => {
      select(workspaceId)
      setOpenTask(itemId)
      setJump((n) => n + 1)
      setView(target)
    })
  const openTerminal = (server: Pick<Server, 'id' | 'name' | 'workspaceId' | 'projectId'>) =>
    leave(() => {
      // Açık oturum varsa koparmadan ona geçilir; kopmuş sekme yenisiyle değiştirilir.
      const open = tabs.find((t) => t.serverId === server.id && !t.closed)
      const id = open?.id ?? crypto.randomUUID()
      if (!open) {
        setTabs((current) => [...current.filter((t) => t.serverId !== server.id), { id, serverId: server.id, title: server.name, workspaceId: server.workspaceId, projectId: server.projectId }])
      }
      setActiveTab(id)
      setView('terminal')
    })

  const pick = (item: SearchItem) => {
    const { kind, id, workspaceId } = item
    if (kind === 'project') go('projects', workspaceId, id)
    else if (kind === 'task') go('tasks', workspaceId, id)
    else if (kind === 'note') go('notes', workspaceId, id)
    else if (kind === 'command') copyCommand(item.detail)
    else if (kind === 'file' || kind === 'attachment') openDocument({ id, name: item.title, attachment: kind === 'attachment' })
    else if (kind === 'link') void attempt(() => window.api.links.open(item.detail))
    else openTerminal({ id, name: item.title, workspaceId, projectId: item.projectId })
  }

  const nav: { id: View; label: string; icon: typeof FolderKanban; count?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'projects', label: tx('Projeler'), icon: FolderKanban },
    { id: 'files', label: tx('Dosyalar'), icon: FilesIcon },
    { id: 'tasks', label: tx('Görevler'), icon: ListTodo },
    { id: 'calendar', label: tx('Takvim'), icon: CalendarDays },
    { id: 'time', label: tx('Zaman'), icon: Clock },
    { id: 'subscriptions', label: tx('Abonelikler'), icon: CreditCard },
    { id: 'links', label: tx('Web siteleri'), icon: Globe },
    { id: 'notes', label: tx('Notlar'), icon: NotebookPen },
    { id: 'diagrams', label: tx('Diyagramlar'), icon: Workflow },
    { id: 'servers', label: tx('Sunucular'), icon: ServerIcon },
    { id: 'commands', label: tx('Komutlar'), icon: SquareChevronRight },
    { id: 'terminal', label: 'Terminal', icon: SquareTerminal, count: tabs.length },
    { id: 'logs', label: tx('Loglar'), icon: ScrollText }
  ]
  const ordered = sortNav(nav, workspace?.nav.order)
  // Açık terminali olan sekme gizlenmiş olsa da görünür.
  const visible = ordered.filter((item) => !workspace?.nav.hidden.includes(item.id) || item.count)

  return (
    <div className="flex h-full">
      <aside className={cn('flex shrink-0 flex-col gap-4 border-r bg-card p-3 transition-[width]', collapsed ? 'w-16 items-center px-2' : 'w-60')}>
        <div className={cn('flex w-full items-center gap-2', collapsed && 'flex-col')}>
          {workspace && (
            <>
              <WorkspaceBadge workspace={workspace} />
              {!collapsed && <span className="min-w-0 flex-1 truncate text-base font-semibold" title={workspace.name}>{workspace.name}</span>}
            </>
          )}
          <Button variant="ghost" size="icon" className={cn(!collapsed && 'ml-auto')} title={(collapsed ? tx('Menüyü aç') : tx('Menüyü daralt')) + (sidebarKey.current && ` (${sidebarKey.current})`)} onClick={toggle}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>

        {!collapsed && (
          <div className="flex flex-col gap-2">
            <span className="px-1 text-xs font-medium text-muted-foreground">Workspace</span>
            <WorkspaceSwitcher
              workspaces={workspaces}
              current={workspace}
              onSelect={(id) => leave(() => {
                select(id)
                // Yeni workspace'te gizli olan bir sayfada kalınmasın.
                if (workspaces.find((w) => w.id === id)?.nav.hidden.includes(view)) setView('dashboard')
              })}
              onCreate={() => setEditing({})}
              onEdit={setEditing}
              onRemove={async (w) => {
                // Silinen workspace'in açık SSH oturumlarını ana süreç kapatır.
                await window.api.workspaces.remove(w.id)
                await reload()
              }}
            />
          </div>
        )}

        <Button variant="outline" title={tx('Ara')} aria-label={tx('Ara')} className={cn('shrink-0', collapsed ? 'px-0' : 'justify-start text-muted-foreground')} onClick={() => setSearching(true)}>
          <SearchIcon /> {!collapsed && tx('Ara...')}
        </Button>

        <nav className="flex min-h-0 w-full flex-1 flex-col gap-0.5 overflow-y-auto">
          {visible.map(({ id, label, icon: Icon, count }) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              title={collapsed ? label : undefined}
              aria-label={label}
              className={cn(collapsed ? 'px-0' : 'justify-start', view === id && 'bg-accent')}
              onClick={() => leave(() => {
                setOpenTask(undefined)
                setView(id)
                setJump((n) => n + 1)
              })}
            >
              <Icon /> {!collapsed && label}
              {!!count && !collapsed && <span className="ml-auto text-xs text-primary">{count}</span>}
            </Button>
          ))}
        </nav>

        <div className="mt-auto flex w-full flex-col gap-1">
          {workspace && !collapsed && (
            <Button variant="ghost" className="justify-start text-muted-foreground" onClick={() => setEditingNav(true)}>
              <SlidersHorizontal /> {tx('Menüyü düzenle')}
            </Button>
          )}
          <RunningTimer collapsed={collapsed} />
          <Button variant="ghost" title={tx('Kilitle')} aria-label={tx('Kilitle')} className={cn(collapsed ? 'px-0' : 'justify-start')} onClick={() => leave(onLock)}>
            <Lock /> {!collapsed && tx('Kilitle')}
          </Button>
          <Button
            variant="ghost"
            title={tx('Profil ve ayarlar')}
            aria-label={tx('Profil ve ayarlar')}
            className={cn('h-11', collapsed ? 'px-0' : 'justify-start', view === 'profile' && 'bg-accent')}
            onClick={() => leave(() => setView('profile'))}
          >
            <Avatar photo={profile.photo} />
            {!collapsed && <span className="truncate">{profile.name || tx('Profil')}</span>}
          </Button>
        </div>
      </aside>

      <main className="relative min-w-0 flex-1">
        {view !== 'terminal' &&
          (view === 'logs' ? (
            <Logs />
          ) : view === 'profile' ? (
            <Profile profile={profile} onSaved={reloadProfile} onChangePassword={() => setChangingPassword(true)} />
          ) : !workspace ? (
            <Empty icon={Briefcase} text={tx('Başlamak için bir workspace oluştur.')}>
              <Button onClick={() => setEditing({})}><Plus /> {tx('Workspace oluştur')}</Button>
            </Empty>
          ) : view === 'projects' ? (
            <Projects key={`${workspace.id}-${jump}`} workspace={workspace} initialId={openTask} />
          ) : view === 'files' ? (
            <Files key={workspace.id} workspace={workspace} />
          ) : view === 'dashboard' ? (
            <Dashboard key={workspace.id} workspaces={workspaces} currentId={workspace.id} onGo={go} />
          ) : view === 'time' ? (
            <div key={workspace.id} className="flex h-full flex-col">
              <PageHeader title={tx('Zaman')} subtitle={tx('Ne zaman, ne üzerinde, ne kadar çalıştın')} />
              <div className="min-h-0 flex-1"><TimeReport workspaceId={workspace.id} /></div>
            </div>
          ) : view === 'calendar' ? (
            <Calendar
              key={workspace.id}
              workspaces={workspaces}
              currentId={workspace.id}
              onGo={go}
            />
          ) : view === 'subscriptions' ? (
            <Subscriptions key={workspace.id} workspaceId={workspace.id} />
          ) : view === 'links' ? (
            <Links key={workspace.id} workspaceId={workspace.id} />
          ) : view === 'tasks' ? (
            <Tasks key={`${workspace.id}-${jump}`} workspaceId={workspace.id} initialTaskId={openTask} />
          ) : view === 'notes' ? (
            <Notes key={`${workspace.id}-${jump}`} workspaceId={workspace.id} initialId={openTask} />
          ) : view === 'diagrams' ? (
            <Diagrams key={workspace.id} workspaceId={workspace.id} />
          ) : view === 'commands' ? (
            <Commands key={workspace.id} workspaceId={workspace.id} />
          ) : (
            <Servers
              key={workspace.id}
              workspaceId={workspace.id}
              connected={connected}
              onConnect={openTerminal}
              onDisconnect={(serverId) => setTabs((current) => current.filter((t) => t.serverId !== serverId))}
            />
          ))}
        {/* Oturumlar görünüm değişince kopmasın diye terminaller hep monte kalır. */}
        <div className={cn('h-full', view !== 'terminal' && 'hidden')}>
          <Terminals
            tabs={tabs}
            workspaceId={workspace?.id}
            onConnect={openTerminal}
            active={activeTab}
            visible={view === 'terminal'}
            onActivate={setActiveTab}
            onStatus={(id, closed) => setTabs((current) => current.map((t) => (t.id === id ? { ...t, closed } : t)))}
            onClose={(id) => {
              const rest = tabs.filter((t) => t.id !== id)
              setTabs(rest)
              if (id === activeTab) setActiveTab(rest.at(-1)?.id ?? '')
            }}
          />
        </div>
        <DocumentView />
      </main>

      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? tx('Workspace düzenle') : tx('Yeni workspace')}
        onSubmit={async () => {
          const id = await window.api.workspaces.save({ id: editing!.id, name: editing!.name ?? '', color: editing!.color ?? COLORS[0], icon: editing!.icon ?? '' })
          await reload()
          select(id)
        }}
      >
        <Field label={tx('Ad')}>
          <Input autoFocus value={editing?.name ?? ''} placeholder={tx('Şirketim')} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
        </Field>
        <IconPicker value={editing?.icon ?? ''} onChange={(icon) => setEditing((w) => ({ ...w, icon }))} />
        <div className="flex gap-2">
          {COLORS.map((color) => (
            <button
              type="button"
              key={color}
              aria-label={color}
              aria-pressed={(editing?.color ?? COLORS[0]) === color}
              className={cn('flex size-7 items-center justify-center rounded-full text-black', (editing?.color ?? COLORS[0]) === color && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')}
              style={{ background: color }}
              onClick={() => setEditing({ ...editing, color })}
            >
              {(editing?.color ?? COLORS[0]) === color && <Check className="size-4" />}
            </button>
          ))}
        </div>
      </FormDialog>

      {editingNav && workspace && (
        <SidebarEditor
          workspace={workspace}
          items={ordered}
          onClose={() => setEditingNav(false)}
          onSaved={reload}
        />
      )}

      {searching && workspace && (
        <Search
          workspaces={workspaces}
          currentId={workspace.id}
          pages={nav.map(({ id, label, icon }) => ({ title: label, icon, run: () => go(id, workspace.id) }))}
          onPick={pick}
          onClose={() => setSearching(false)}
        />
      )}
      <PasswordDialog open={changingPassword} onClose={() => setChangingPassword(false)} />
    </div>
  )
}

/** Kayıtlı sıraya göre dizer; sonradan eklenen sayfalar sona gelir. */
function sortNav<T extends { id: string }>(items: T[], order: string[] = []): T[] {
  const rank = (id: string) => (order.indexOf(id) + 1 || order.length + 1)
  return [...items].sort((a, b) => rank(a.id) - rank(b.id))
}

function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const empty = { username: '', current: '', next: '', repeat: '' }
  const [form, setForm] = useState(empty)
  const close = () => {
    setForm(empty)
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onClose={close}
      title={tx('Şifreyi değiştir')}
      onSubmit={async () => {
        if (form.next !== form.repeat) throw new Error(tx('Yeni şifreler eşleşmiyor'))
        await window.api.vault.changePassword(form.username, form.current, form.next)
      }}
    >
      <Field label={tx('Kullanıcı adı')}>
        <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
      </Field>
      {([['current', tx('Mevcut şifre')], ['next', tx('Yeni şifre')], ['repeat', tx('Yeni şifre (tekrar)')]] as const).map(([field, label]) => (
        <Field key={field} label={label}>
          <Input type="password" value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />
        </Field>
      ))}
    </FormDialog>
  )
}
