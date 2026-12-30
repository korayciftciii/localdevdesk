<div align="center">

<img src="build/icon.png" alt="LocalDevDesk icon" width="96" />

# LocalDevDesk

**A local-first, encrypted desktop workspace for engineers.**
Projects, tasks, time tracking, files, notes and SSH terminals in one app, with no server and no account.

[![Stars](https://img.shields.io/github/stars/korayciftciii/localdevdesk?style=flat&logo=github)](https://github.com/korayciftciii/localdevdesk/stargazers)
[![Forks](https://img.shields.io/github/forks/korayciftciii/localdevdesk?style=flat&logo=github)](https://github.com/korayciftciii/localdevdesk/forks)
[![Issues](https://img.shields.io/github/issues/korayciftciii/localdevdesk?style=flat)](https://github.com/korayciftciii/localdevdesk/issues)
[![Last commit](https://img.shields.io/github/last-commit/korayciftciii/localdevdesk?style=flat)](https://github.com/korayciftciii/localdevdesk/commits/main)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat)](LICENSE)

![Platform](https://img.shields.io/badge/platform-Windows-0078D6?style=flat)
![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=flat&logo=sqlite&logoColor=white)

</div>

---

## Contents

- [Why](#why)
- [Features](#features)
- [Getting started](#getting-started)
- [Where your data lives](#where-your-data-lives)
- [Security](#security)
- [Backup and restore](#backup-and-restore)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Project structure](#project-structure)
- [Contributing](#contributing)
- [Star history](#star-history)
- [License](#license)

## Why

Work information tends to end up scattered: tasks in one SaaS tool, server passwords in a text file, documents in a cloud drive. LocalDevDesk keeps all of it on your own machine, organised by **workspace → project**, and encrypts the sensitive parts.

The interface is available in Turkish (default) and English.

## Features

### Workspaces and projects
- Separate workspaces (for example one per company or client), each with its own icon or image and colour.
- Project pages with tabs: Overview, Work Plan, Board, Time, Files and Notes.
- Project progress calculated from tasks and their sub-tasks.
- Dashboard with statistics across everything.

### Tasks and planning
- Kanban board with custom columns per workspace (add, rename, reorder, delete, mark as "done").
- Task detail page with sub-tasks, attachments, comments, priority, due date and estimate.
- Work breakdown structure (WBS): work package → task → sub-task, numbered `1.2.3`.
- Windows notifications for reminders.

### Time tracking
- One running timer at a time, visible in the sidebar.
- The timer stops when the vault is locked, the computer sleeps or the app quits.
- Reports by date range, estimate vs. actual, manual entries and CSV export.

### Files
- Folder tree per project with drag and drop, context menu and search.
- Dropping a folder from your computer uploads it with its sub-folders.
- A workspace file manager: every project is a folder, with task attachments inside, plus files that belong to no project. Upload, create folders and move items between projects.
- Files are stored encrypted. Edits made after **Open** are not written back; upload the new version.

### Notes
- Rich text editor: headings, lists, checklists, tables, code blocks with syntax highlighting and images.
- Sticky notes that float on the desktop, and a desktop widget.
- Quick note from anywhere with a global shortcut.

### Servers and terminal
- Project commands: keep the shell commands you always forget, per project, and copy them in one click.
- **Ctrl+K** search across projects, tasks, notes, commands, files, servers and websites.
- Built-in document page: edit PDFs (forms, text, highlight, drawing, signature images), Word (.docx), Excel (.xlsx) and text files; view images, audio and video. Files are decrypted in memory only and the original is kept on first save.
- Project code folder: point a project at a directory and browse and edit it with syntax highlighting.
- Diagrams: a grid canvas with flowchart, architecture, ER and UML shapes, images, ER/UML connector ends, styling, alignment, grouping, copy/paste and undo/redo, saved encrypted per workspace; export as PNG, SVG or Mermaid code.
- Markdown notes with live preview and `[[wiki links]]`; create new Markdown, text, Word and Excel files inside the app.
- Terminal side panel with the current project's commands and servers.
- Saved SSH servers (password or private key authentication), with in-app terminal tabs.
- IP addresses are masked on the cards, with copy buttons.
- A copied password is cleared from the clipboard after 30 seconds.
- The server's host key is remembered on first connection; a changed key blocks the connection.

### Calendar, subscriptions and links
- Calendar combining events, task deadlines and subscription renewals. Completed items stay visible, struck through.
- Subscription tracking with renewal dates and payment history.
- Saved websites with a screenshot preview, opened in your default browser.

### App
- Dark, light and system themes.
- Configurable keyboard shortcuts.
- Live log page with level and source filters, search, pause, copy and save.
- Idle auto-lock (15 minutes by default), tray icon, optional start with Windows.

> Reminders are only delivered while the app is running. When you close the window you are asked whether it should stay in the background or quit.

## Getting started

### Requirements
- Windows 10 or 11. Other platforms are not supported or tested.
- [Node.js](https://nodejs.org/) 22.12 or newer.

### Run from source

```bash
git clone https://github.com/korayciftciii/localdevdesk.git
cd localdevdesk
npm install
npm run dev
```

On first launch you choose a username and a password (at least 10 characters).

### Build the installer

```bash
npm run dist
```

This produces `%LOCALAPPDATA%\localdevdesk-build\LocalDevDesk-Setup.exe`. The installer is not code-signed, so Windows SmartScreen may warn you.

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Development mode with hot reload |
| `npm run build` | Build into `out/` |
| `npm start` | Build and preview |
| `npm run typecheck` | TypeScript type check |
| `npm run dist` | Build the Windows installer |

## Where your data lives

| Path | Contents |
|---|---|
| `data/app.db` | SQLite database |
| `data/objects/` | Encrypted files and images |
| `data/logs/` | Application log |

When you build from source, the `data` folder is inside the **project directory**, and the installed app uses it too: the path is embedded at build time. A release download or the Microsoft Store version has no such folder, so it keeps the same files under the app's folder in `%APPDATA%`. Uninstalling the Store version removes them; keep backups. On first launch you can choose another data folder instead; a folder outside `%APPDATA%` survives uninstalling.

- Updating or uninstalling the app does not touch your data.
- **If you move or delete the project folder, your data goes with it.** After moving it, build and install again.
- Set the `IS_YONETIM_DATA` environment variable to use another folder, for example for testing.
- `data/` is listed in `.gitignore`. Keep it that way.

## Security

- Names, descriptions, notes, server credentials and uploaded files are encrypted with **AES-256-GCM**.
- A random data key encrypts the content. That key is wrapped with a key derived from your username and password with **scrypt**, and stored in SQLite.
- The password is never stored. **If you forget it, your data cannot be recovered.**
- While the vault is locked, desktop notes and notifications show no content.
- The log written to disk holds generic messages only; details stay in memory and are lost when the app quits. Logs you copy or save yourself include those details in plain text.

**Not encrypted:** relations between records, dates, file sizes, colours, settings, window positions and backup history.

**Temporary files:** opening a document writes a decrypted copy to a temporary folder, which is removed when the vault is locked or the app is closed.

This project has not had an independent security audit.

## Backup and restore

Configure it on the **Profile and settings** page.

- Automatic backup once a day to `Documents\IsYonetim-Yedek` by default.
- Manual backup to any folder or a removable drive.
- The last 30 backups are kept. Layout: `snapshots/<date>/app.db` plus a shared `objects/` folder.
- Backups contain the same encrypted data, so your password is still required to read them.
- On a new computer, choose **Restore from backup** on the first setup screen.

## Keyboard shortcuts

Change them in **Profile → Shortcuts**.

| Action | Default | Works in background |
|---|---|---|
| Quick sticky note | `Ctrl+Alt+Shift+N` | Yes |
| Show / hide widget | `Ctrl+Alt+Shift+W` | Yes |
| Bring app to front | not set | Yes |
| Lock | not set | Yes |
| Collapse / expand sidebar | `Ctrl+B` | No |

## Project structure

```text
src/
├── main/       Electron main process: database, encryption, IPC, SSH, backup, tray
├── preload/    Safe bridge exposed to the renderer (window.api)
├── renderer/   React UI (features/, components/ui/, lib/)
└── shared/     Types, translations and shortcut definitions
```

**Stack:** Electron, electron-vite, React, TypeScript, Tailwind CSS, Radix UI in the shadcn style, TipTap, xterm.js, ssh2 and Node's built-in `node:sqlite`.

## Contributing

Issues and pull requests are welcome.

1. Fork the repository and create a branch.
2. Make your change and run `npm run typecheck`.
3. Open a pull request describing what changed and why.

Notes for contributors:
- Code comments and UI source strings are in Turkish. A translation key is the Turkish string itself; add the English text in `src/shared/i18n.ts`.
- Database migrations must be additive so existing data is never lost.
- Never commit anything from `data/`.

## Star history

[![Star History Chart](https://api.star-history.com/svg?repos=korayciftciii/localdevdesk&type=Date)](https://star-history.com/#korayciftciii/localdevdesk&Date)

## License

[MIT](LICENSE) © 2026 Koray ÇİFTÇİ
