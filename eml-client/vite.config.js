import {
  defineConfig,
} from "vite"
import {
  svelte,
} from "@sveltejs/vite-plugin-svelte"

export default defineConfig({
  build: {
    target: "esnext",
  },

  optimizeDeps: {
    exclude: [
      "pdfjs-dist",
    ],
  },

  plugins: [
    svelte(),
  ],

  preprocessorOptions: {
    scss: {
      additionalData: "@import global",
    },
  },

  resolve: {
    conditions: [
      "browser",
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: [
      "./src/test-setup.js",
    ],
  },
})
