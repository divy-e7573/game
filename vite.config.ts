import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    // Keep the game code separate from the cached Phaser runtime.
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'phaser', test: /node_modules[\\/]phaser/ }
    ] } } },
    chunkSizeWarningLimit: 1800
  }
})
