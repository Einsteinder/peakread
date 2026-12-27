import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^three$/,
        replacement: path.resolve(import.meta.dirname, 'node_modules/three/src/Three.js'),
      },
    ],
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples') || id.includes('node_modules/three/addons')) return 'three-fx'
          if (id.includes('node_modules/three/src/renderers')) return 'three-render'
          if (id.includes('node_modules/three')) return 'three'
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) return 'react'
          if (id.includes('node_modules/@fontsource')) return 'fonts'
        },
      },
    },
  },
})
