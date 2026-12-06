import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * `npm run dev` should be able to run the real serverless handler, not just the
 * static UI, so the BYOK flow behaves exactly as it does on Vercel. This mounts
 * `api/analyze.ts` behind a small Vercel-compatible req/res shim.
 */
function localApi(): Plugin {
  let server: ViteDevServer

  const handle = async (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
  ) => {
    try {
      const mod = (await server.ssrLoadModule('/api/analyze.ts')) as {
        default: (req: unknown, res: unknown) => Promise<void>
      }

      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: unknown
      try {
        body = raw ? JSON.parse(raw) : undefined
      } catch {
        body = undefined
      }

      const state = { status: 200, headers: {} as Record<string, string | string[]> }
      const apiRes = {
        status(code: number) {
          state.status = code
          return apiRes
        },
        setHeader(name: string, value: string | string[]) {
          state.headers[name] = value
        },
        json(payload: unknown) {
          res.statusCode = state.status
          for (const [name, value] of Object.entries(state.headers)) res.setHeader(name, value)
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(payload))
        },
      }

      await mod.default({ method: req.method, headers: req.headers, body }, apiRes)
    } catch (error) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ ok: false, error: { code: 'dev_proxy', message: String(error) } }))
    }
  }

  return {
    name: 'snapcarton-local-api',
    configureServer(devServer) {
      server = devServer
      devServer.middlewares.use('/api/analyze', (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }
        void handle(req, res)
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Give the key to the local dev handler only; it is never inlined into the client bundle.
  if (env.XAI_API_KEY) process.env.XAI_API_KEY = env.XAI_API_KEY
  if (env.XAI_MODEL) process.env.XAI_MODEL = env.XAI_MODEL

  return {
    plugins: [react(), localApi()],
    build: {
      target: 'es2020',
    },
    server: {
      port: 5173,
    },
  }
})
