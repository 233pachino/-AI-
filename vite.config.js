import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// =========================================================
// 📁 真文件存储中间件
// 论坛存档读写项目根目录的 data/forums.json（绕开 localStorage 5MB 上限）
// API：
//   GET  /api/forums → 读文件（不存在则返回 []）
//   POST /api/forums → 校验 JSON 合法后写入文件
// dev 与 vite preview 都注册；前端 db.js 通过 fetch 调用。
// =========================================================
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const FORUMS_FILE = path.join(DATA_DIR, 'forums.json')

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
}

function readForumsFile() {
  ensureDataDir()
  if (!fs.existsSync(FORUMS_FILE)) return '[]'
  return fs.readFileSync(FORUMS_FILE, 'utf-8')
}

function handleForumsApi(req, res) {
  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(readForumsFile())
    return
  }

  if (req.method === 'POST') {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk })
    req.on('end', () => {
      try {
        // 先验尸再落盘：写坏文件是最伤的事
        JSON.parse(raw)
        ensureDataDir()
        fs.writeFileSync(FORUMS_FILE, raw, 'utf-8')
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ ok: true }))
      } catch (e) {
        res.statusCode = 400
        res.end(JSON.stringify({ ok: false, error: 'invalid json payload' }))
      }
    })
    return
  }

  res.statusCode = 405
  res.end()
}

function dataFilePlugin() {
  return {
    name: 'ai-forum-data-files',
    configureServer(server) {
      server.middlewares.use('/api/forums', handleForumsApi)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/forums', handleForumsApi)
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), dataFilePlugin()],
  // 🔒 端口锁死：不用时请先杀掉旧 dev server，否则启动会直接报错而不是悄悄漂移到 5174/5175…
  server: {
    port: 5173,
    strictPort: true,
  },
})
