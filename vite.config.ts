import process from 'node:process'

import { defineConfig, loadEnv } from 'vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

const serverEnvironmentKeys = [
  'DATABASE_URL',
  'DIRECT_DATABASE_URL',
  'PGSSLROOTCERT',
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AI_ENGINE_URL',
  'BLOCKCHAIN_URL',
  'GROQ_API_KEY',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'MUSE_TOTP_ENCRYPTION_KEY',
]

export default defineConfig(({ mode }) => {
  if (mode !== 'test') {
    const localEnvironment = loadEnv(mode, process.cwd(), '')
    for (const key of serverEnvironmentKeys) {
      if (process.env[key] === undefined && localEnvironment[key] !== undefined) {
        process.env[key] = localEnvironment[key]
      }
    }
  }

  return {
    resolve: { tsconfigPaths: true },
    plugins: [tanstackStart(), viteReact()],
  }
})
