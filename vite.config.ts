import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => {
  const url = process.env.AMPLIFY_BACKEND_URL ?? ''
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''
  const policy = [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
    `connect-src 'self'${url ? ` ${new URL(url).origin}` : ''}`, "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
  ].join('; ')
  return {
    define: {
      'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(url),
      'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(key),
    },
    build: { assetsInlineLimit: 0 },
    plugins: [
      react(),
      {
        // Amplify serves these files as they are, with no place to set response
        // headers, so the content security policy travels in the page itself.
        name: 'content-security-policy',
        transformIndexHtml: () => command === 'build'
          ? [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' as const }]
          : [],
      },
    ],
  }
})
