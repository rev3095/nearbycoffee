import react from '@vitejs/plugin-react'
import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { IncomingMessage } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// 네이버 클라우드 플랫폼 키 2쌍을 사용한다.
// - 지도(Maps)      : NAVER_MAP_CLIENT_ID 만 브라우저 번들에 들어간다 (지도 SDK 인증용, 공개돼도 되는 값).
//                     NAVER_MAP_CLIENT_SECRET 은 서버 전용(지금은 미사용, REST 지오코딩용으로 예약).
// - 검색(API HUB)   : NAVER_SEARCH_CLIENT_ID / SECRET 둘 다 서버 전용.
//   배포(Vercel)에서는 api/*.ts 가 서버리스 함수로, 개발 중에는 아래 플러그인이 같은 파일을 실행한다.

/** 개발 서버에서 /api/<name> 요청을 api/<name>.ts 의 GET/POST 핸들러로 연결 (Vercel 과 같은 동작) */
function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([a-z0-9-]+)(?:\?|$)/)
        if (!m) return next()
        try {
          type Handler = (r: Request) => Promise<Response>
          const mod = (await server.ssrLoadModule(`/api/${m[1]}.ts`)) as Partial<Record<string, Handler>>
          const method = req.method ?? 'GET'
          const handler = mod[method]
          if (!handler) {
            res.statusCode = 405
            return res.end(JSON.stringify({ error: `${method} not allowed` }))
          }
          let body: Buffer | undefined
          if (method !== 'GET' && method !== 'HEAD') {
            const chunks: Buffer[] = []
            for await (const c of req) chunks.push(c as Buffer)
            body = Buffer.concat(chunks)
          }
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const response = await handler(new Request(`http://localhost${req.url}`, { method, headers, body }))
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: String(e) }))
        }
      })
    },
  }
}

/**
 * 디자인 편집기(/editor.html) 용 개발 서버 전용 엔드포인트.
 * - POST /__design/save   : 본문(JSON)을 src/design/design.json 에 저장 → HMR 로 앱에 바로 반영
 * - POST /__design/deploy : {confirm:true} 일 때만 npm run build && npx vercel deploy --prod --yes
 *                           ({dryRun:true} 면 빌드만 하고 배포 명령은 실행하지 않는다 — 점검용)
 */
function designEditor(): Plugin {
  const designFile = resolve(import.meta.dirname, 'src/design/design.json')
  let deploying = false

  const readBody = (req: IncomingMessage) =>
    new Promise<string>((ok, fail) => {
      let data = ''
      req.on('data', (c) => {
        data += c
        if (data.length > 2_000_000) fail(new Error('too large'))
      })
      req.on('end', () => ok(data))
      req.on('error', fail)
    })

  const run = (cmd: string, log: string[]) =>
    new Promise<number>((ok) => {
      log.push(`$ ${cmd}`)
      // 개발 서버의 NODE_ENV=development 가 빌드로 새지 않게 뺀다
      const { NODE_ENV: _omit, ...env } = process.env
      void _omit
      const p = spawn(cmd, { shell: true, cwd: import.meta.dirname, env: { ...env, FORCE_COLOR: '0' } })
      // oxlint-disable-next-line no-control-regex -- ANSI 색 코드 제거
      const add = (b: Buffer) => log.push(b.toString().replace(/\u001b\[[0-9;]*m/g, ''))
      p.stdout.on('data', add)
      p.stderr.on('data', add)
      p.on('close', (code) => ok(code ?? 1))
      p.on('error', (e) => {
        log.push(String(e))
        ok(1)
      })
    })

  return {
    name: 'design-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/__design/')) return next()
        const json = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return json(405, { ok: false, error: 'POST only' })
        // 다른 사이트에서 로컬 개발 서버로 보내는 요청 차단
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) return json(403, { ok: false, error: 'origin not allowed' })

        try {
          const body = JSON.parse((await readBody(req)) || '{}')
          if (req.url === '/__design/save') {
            if (!body || typeof body.tokens !== 'object' || typeof body.chunks !== 'object' || typeof body.texts !== 'object')
              return json(400, { ok: false, error: 'tokens / chunks / texts 가 필요합니다' })
            await writeFile(designFile, JSON.stringify(body, null, 2) + '\n', 'utf8')
            return json(200, { ok: true })
          }
          if (req.url === '/__design/deploy') {
            if (body.confirm !== true) return json(400, { ok: false, error: '편집기에서 배포를 확인해야 합니다' })
            if (deploying) return json(409, { ok: false, error: '이미 배포 중입니다' })
            deploying = true
            const log: string[] = []
            try {
              if ((await run('npm run build', log)) !== 0) return json(200, { ok: false, error: '빌드 실패', log: log.join('').slice(-20000) })
              if (body.dryRun === true) {
                log.push('\n[dryRun] 빌드 성공. 실제로는 다음 명령을 실행합니다: npx vercel deploy --prod --yes\n')
                return json(200, { ok: true, dryRun: true, log: log.join('').slice(-20000) })
              }
              const code = await run('npx vercel deploy --prod --yes', log)
              const text = log.join('')
              const url = text.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/gi)?.pop()
              return json(200, { ok: code === 0, url, log: text.slice(-20000) })
            } finally {
              deploying = false
            }
          }
          return json(404, { ok: false, error: 'unknown endpoint' })
        } catch (e) {
          return json(500, { ok: false, error: String(e) })
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const mapClientId = env.NAVER_MAP_CLIENT_ID ?? ''
  const searchId = env.NAVER_SEARCH_CLIENT_ID ?? ''
  const searchSecret = env.NAVER_SEARCH_CLIENT_SECRET ?? ''
  // 개발 서버의 api/*.ts 는 process.env 에서 키를 읽는다 (Vercel 은 프로젝트 환경변수에서 자동 주입)
  for (const k of ['NAVER_MAP_CLIENT_SECRET', 'NAVER_SEARCH_CLIENT_ID', 'NAVER_SEARCH_CLIENT_SECRET']) {
    process.env[k] = env[k] ?? ''
  }

  return {
    plugins: [react(), localApi(), designEditor()],
    build: {
      // 멀티페이지: 앱(/) + 디자인 편집기(/editor.html, noindex)
      rolldownOptions: {
        input: {
          main: resolve(import.meta.dirname, 'index.html'),
          editor: resolve(import.meta.dirname, 'editor.html'),
        },
      },
    },
    define: {
      __NAVER_CLIENT_ID__: JSON.stringify(mapClientId),
      __NAVER_SEARCH_ENABLED__: JSON.stringify(Boolean(searchId && searchSecret)),
    },
  }
})
