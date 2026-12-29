import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { dataDir } from './paths'

mkdirSync(dataDir, { recursive: true })
const db = new DatabaseSync(join(dataDir, 'app.db'))

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA secure_delete = ON;

  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE IF NOT EXISTS workspaces (
    id INTEGER PRIMARY KEY,
    name_enc TEXT NOT NULL,
    color TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    description_enc TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    hash TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
  );
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    title_enc TEXT NOT NULL,
    body_enc TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
  );
  CREATE TABLE IF NOT EXISTS servers (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    name_enc TEXT NOT NULL,
    host_enc TEXT NOT NULL,
    port_enc TEXT NOT NULL,
    username_enc TEXT NOT NULL,
    password_enc TEXT NOT NULL,
    notes_enc TEXT NOT NULL,
    fingerprint_enc TEXT
  );
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL
  );
`)
// Klasör desteğinden önce oluşturulan veritabanlarına sütunu ekle.
if (!db.prepare("SELECT 1 FROM pragma_table_info('documents') WHERE name = 'folder_id'").get()) {
  db.exec('ALTER TABLE documents ADD COLUMN folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE')
}

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    title_enc TEXT NOT NULL,
    notes_enc TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'todo',
    priority INTEGER NOT NULL DEFAULT 1,
    due_date TEXT,
    remind_at TEXT,
    reminded INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS backups (
    id INTEGER PRIMARY KEY,
    created_at TEXT NOT NULL,
    path TEXT NOT NULL,
    kind TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    error TEXT
  );
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS task_files (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    hash TEXT NOT NULL,
    size INTEGER NOT NULL
  );
`)
if (!db.prepare("SELECT 1 FROM pragma_table_info('workspaces') WHERE name = 'icon_enc'").get()) {
  db.exec('ALTER TABLE workspaces ADD COLUMN icon_enc TEXT')
}

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title_enc TEXT NOT NULL,
    notes_enc TEXT NOT NULL,
    start_at TEXT NOT NULL,
    end_at TEXT,
    remind_minutes INTEGER,
    remind_at TEXT,
    reminded INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    category TEXT NOT NULL,
    amount_enc TEXT NOT NULL,
    currency TEXT NOT NULL,
    cycle TEXT NOT NULL,
    renews_on TEXT NOT NULL,
    anchor_day INTEGER NOT NULL,
    remind_days INTEGER NOT NULL,
    reminded_for TEXT,
    url_enc TEXT NOT NULL,
    notes_enc TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    url_enc TEXT NOT NULL,
    title_enc TEXT NOT NULL,
    description_enc TEXT NOT NULL,
    image_enc TEXT NOT NULL
  );
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS task_columns (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    position INTEGER NOT NULL,
    is_done INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS task_comments (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    body_enc TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`)
const hasColumn = (table: string, name: string): boolean =>
  !!db.prepare(`SELECT 1 FROM pragma_table_info('${table}') WHERE name = ?`).get(name)
if (!hasColumn('tasks', 'column_id')) {
  db.exec(`
    BEGIN;
    ALTER TABLE tasks ADD COLUMN column_id INTEGER;
    ALTER TABLE tasks ADD COLUMN parent_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE;
    ALTER TABLE tasks ADD COLUMN completed_at TEXT;
    -- Ne zaman bittiği bilinmeyen eski görevler "son hareketler"de görünmesin.
    UPDATE tasks SET completed_at = '1970-01-01T00:00:00.000Z' WHERE status = 'done';
    COMMIT;
  `)
}

db.exec(`
  CREATE TABLE IF NOT EXISTS subscription_payments (
    id INTEGER PRIMARY KEY,
    subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
    paid_on TEXT NOT NULL
  );
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS work_packages (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    title_enc TEXT NOT NULL,
    note_enc TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT
  );
  CREATE TABLE IF NOT EXISTS note_images (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    hash TEXT NOT NULL,
    type TEXT NOT NULL
  );
`)
db.exec(`
  CREATE TABLE IF NOT EXISTS commands (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    title_enc TEXT NOT NULL,
    command_enc TEXT NOT NULL,
    notes_enc TEXT NOT NULL
  );
`)
for (const [table, column, definition] of [
  ['tasks', 'phase_id', 'INTEGER REFERENCES work_packages(id) ON DELETE SET NULL'],
  ['tasks', 'estimate_minutes', 'INTEGER'],
  ['projects', 'start_date', 'TEXT'],
  ['projects', 'target_date', 'TEXT'],
  ['notes', 'format', "TEXT NOT NULL DEFAULT 'text'"],
  ['notes', 'color', "TEXT NOT NULL DEFAULT ''"],
  ['notes', 'sticky', 'INTEGER NOT NULL DEFAULT 0'],
  ['notes', 'bounds', 'TEXT'],
  // Projeye bağlı olmayan workspace dosyalarını tutan gizli proje.
  ['projects', 'is_root', 'INTEGER NOT NULL DEFAULT 0'],
  ['projects', 'root_enc', 'TEXT'],
  ['servers', 'key_enc', 'TEXT'],
  ['servers', 'passphrase_enc', 'TEXT'],
  // Kenar menüsü düzeni; yalnızca sayfa kimlikleri, gizli veri değil.
  ['workspaces', 'nav', 'TEXT']
]) {
  if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

db.exec(`
  CREATE TABLE IF NOT EXISTS diagrams (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title_enc TEXT NOT NULL,
    body_enc TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
  );
`)

export const closeDb = (): void => db.close()

export const all = <T>(sql: string, ...params: SQLInputValue[]): T[] => db.prepare(sql).all(...params) as T[]
export const get = <T>(sql: string, ...params: SQLInputValue[]): T | undefined =>
  db.prepare(sql).get(...params) as T | undefined
export const run = (sql: string, ...params: SQLInputValue[]): number =>
  Number(db.prepare(sql).run(...params).lastInsertRowid)

export function transaction(fn: () => void): void {
  db.exec('BEGIN')
  try {
    fn()
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export const getMeta = (key: string): string | undefined =>
  get<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)?.value
export const setMeta = (key: string, value: string): void => {
  run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value)
}
