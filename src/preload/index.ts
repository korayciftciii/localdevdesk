import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import type { Api } from '../shared/types'

const call = (channel: string) => (...args: unknown[]): Promise<any> => ipcRenderer.invoke(channel, ...args)

function listen(channel: string, cb: (...args: any[]) => void): () => void {
  const listener = (_e: IpcRendererEvent, ...args: unknown[]): void => cb(...args)
  ipcRenderer.on(channel, listener)
  return () => void ipcRenderer.removeListener(channel, listener)
}

const api: Api = {
  vault: {
    status: call('vault:status'),
    create: call('vault:create'),
    unlock: call('vault:unlock'),
    lock: call('vault:lock'),
    changePassword: call('vault:changePassword')
  },
  workspaces: { list: call('workspaces:list'), save: call('workspaces:save'), setNav: call('workspaces:setNav'), remove: call('workspaces:remove') },
  projects: { list: call('projects:list'), save: call('projects:save'), remove: call('projects:remove') },
  files: {
    list: call('files:list'),
    all: call('files:all'),
    workspace: call('files:workspace'),
    createFolder: call('files:createFolder'),
    rename: call('files:rename'),
    move: call('files:move'),
    remove: call('files:remove')
  },
  docs: {
    pick: call('docs:pick'),
    addPaths: (projectId, folderId, files) =>
      ipcRenderer.invoke('docs:addPaths', projectId, folderId, files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
    open: call('docs:open'),
    export: call('docs:export'),
    create: call('docs:create')
  },
  code: {
    root: call('code:root'), pickRoot: call('code:pickRoot'), list: call('code:list'), read: call('code:read'),
    save: call('code:save'), create: call('code:create'), reveal: call('code:reveal')
  },
  notes: { list: call('notes:list'), get: call('notes:get'), create: call('notes:create'), update: call('notes:update'), remove: call('notes:remove'), addImage: call('notes:addImage') },
  diagrams: { list: call('diagrams:list'), body: call('diagrams:body'), create: call('diagrams:create'), save: call('diagrams:save'), remove: call('diagrams:remove') },
  time: { list: call('time:list'), running: call('time:running'), start: call('time:start'), stop: call('time:stop'), save: call('time:save'), remove: call('time:remove') },
  phases: { list: call('phases:list'), save: call('phases:save'), shift: call('phases:shift'), remove: call('phases:remove') },
  desktop: {
    pin: call('desktop:pin'), unpin: call('desktop:unpin'), widget: call('desktop:widget'), closeWidget: call('desktop:closeWidget'),
    topmost: call('desktop:topmost'), workspace: call('desktop:workspace'), showMain: call('ui:showMain')
  },
  saveText: call('files:saveText'),
  logs: { list: call('logs:list'), openFolder: call('logs:openFolder'), onEntry: (cb) => listen('app:log', cb) },
  shortcuts: { failed: call('shortcuts:failed'), suspend: call('shortcuts:suspend') },
  servers: {
    list: call('servers:list'),
    save: call('servers:save'),
    remove: call('servers:remove'),
    password: call('servers:password'),
    copyPassword: call('servers:copyPassword'),
    forgetHostKey: call('servers:forgetHostKey')
  },
  ssh: {
    connect: call('ssh:connect'),
    write: (id, data) => ipcRenderer.send('ssh:write', id, data),
    resize: (id, cols, rows) => ipcRenderer.send('ssh:resize', id, cols, rows),
    disconnect: (id) => ipcRenderer.send('ssh:disconnect', id),
    onData: (id, cb) => listen(`ssh:data:${id}`, cb),
    onClose: (id, cb) => listen(`ssh:close:${id}`, cb)
  },
  term: {
    start: call('term:start'),
    write: (id, data) => ipcRenderer.send('term:write', id, data),
    resize: (id, cols, rows) => ipcRenderer.send('term:resize', id, cols, rows),
    kill: (id) => ipcRenderer.send('term:kill', id),
    onData: (id, cb) => listen(`term:data:${id}`, cb),
    onExit: (id, cb) => listen(`term:exit:${id}`, cb)
  },
  columns: { save: call('columns:save'), shift: call('columns:shift'), remove: call('columns:remove') },
  comments: { list: call('comments:list'), add: call('comments:add'), remove: call('comments:remove') },
  dashboard: { extra: call('dashboard:extra') },
  tasks: { board: call('tasks:board'), save: call('tasks:save'), move: call('tasks:move'), remove: call('tasks:remove'),
    addFiles: (taskId, files) =>
      ipcRenderer.invoke('tasks:addFiles', taskId, files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
    removeFile: call('tasks:removeFile'), openFile: call('tasks:openFile'), exportFile: call('tasks:exportFile') },
  profile: { get: call('profile:get'), save: call('profile:save') },
  settings: { get: call('settings:get'), save: call('settings:save'), testNotification: call('settings:testNotification') },
  backup: {
    history: call('backup:history'),
    drives: call('backup:drives'),
    pickFolder: call('backup:pickFolder'),
    run: call('backup:run'),
    restore: call('backup:restore'),
    restoreFromFolder: call('backup:restoreFromFolder'),
    restoreNew: call('backup:restoreNew')
  },
  events: {
    onLockRequest: (cb) => listen('app:lockRequest', cb),
    onOpen: (cb) => listen('app:open', cb),
    onChanged: (cb) => listen('app:changed', () => cb()),
    onVault: (cb) => listen('app:vault', cb)
  },
  calendar: { list: call('calendar:list'), save: call('events:save'), remove: call('events:remove') },
  subscriptions: { list: call('subscriptions:list'), save: call('subscriptions:save'), renew: call('subscriptions:renew'), remove: call('subscriptions:remove') },
  links: { list: call('links:list'), save: call('links:save'), remove: call('links:remove'), preview: call('links:preview'), open: call('links:open') },
  ui: { language: call('ui:language'), isStore: call('ui:store') },
  dataFolder: { get: call('data:folder'), choose: call('data:choose') },
  commands: { list: call('commands:list'), save: call('commands:save'), remove: call('commands:remove') },
  search: call('search:all'),
  preview: call('preview:read'),
  saveDocument: call('preview:save'),
  clipboard: { read: call('clipboard:read'), write: call('clipboard:write') }
}

contextBridge.exposeInMainWorld('api', api)
