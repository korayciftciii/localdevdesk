import { createRoot } from 'react-dom/client'
import '@xterm/xterm/css/xterm.css'
import './index.css'
import { App } from './App'
import { FloatingApp } from './FloatingApp'

// Pencereye bırakılan dosya sayfayı değiştirmesin.
for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault())

const route = window.location.hash
createRoot(document.getElementById('root')!).render(/^#(widget|sticky\/)/.test(route) ? <FloatingApp route={route} /> : <App />)
