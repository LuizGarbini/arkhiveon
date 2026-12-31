/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { devtools } from '@tanstack/devtools-vite'
import { fileURLToPath, URL } from 'node:url'

// Identificador do build: o aviso "Nova versão disponível" compara o valor
// embutido no bundle com o /version.json publicado junto do deploy.
const buildId =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || String(Date.now())

const versionJson = (): Plugin => ({
  name: 'arkhiveon-version-json',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ buildId }),
    })
  },
})

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  const plugins = [
    versionJson(),
    ...(command === 'serve' && mode !== 'test'
      ? devtools({ eventBusConfig: { port: 42070 } })
      : []),
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: mode !== 'test',
    }),
    viteReact(),
    tailwindcss(),
  ]

  return {
    plugins,
    // O worker importa Rapier só na primeira rolagem. Descobri-lo nesse
    // momento faz o Vite recarregar a página e perder o encontro em curso.
    optimizeDeps: {
      include: ['@dimforge/rapier3d-compat'],
    },
    define: {
      'import.meta.env.VITE_APP_BUILD_ID': JSON.stringify(buildId),
    },
    test: {
      // Os dois primeiros são o padrão do vitest. A suíte de ponta a ponta
      // (e2e/) roda no Playwright: `pnpm test:e2e`.
      exclude: ['**/node_modules/**', '**/.git/**', 'e2e/**'],
      // Os testes não herdam o .env de quem roda: sem isto o app acha que o
      // Supabase está configurado e segue o caminho de rede (como na CI, que
      // não tem .env, o caminho é o local).
      env: {
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_KEY: '',
        VITE_SUPABASE_ANON_KEY: '',
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      rollupOptions: {
        input: {
          index: fileURLToPath(new URL('./index.html', import.meta.url)),
          mapStudio: fileURLToPath(new URL('./vtt-v2.html', import.meta.url)),
        },
        output: {
          // Keep shared dependencies out of optional feature chunks such as PDF export.
          onlyExplicitManualChunks: true,
          manualChunks(id) {
            if (!id.includes('node_modules')) return;

            if (id.includes('@xyflow')) return 'xyflow';
            if (id.includes('react-easy-crop')) return 'react-easy-crop';
            if (id.includes('@paper-design/shaders')) return 'paper-shaders';
            if (id.includes('@dagrejs')) return 'dagre';
            if (id.includes('@dnd-kit')) return 'dnd-kit';
          },
        },
      },
    },
  }
})
