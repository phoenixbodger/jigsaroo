import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // The site is published to GitHub Pages at
  // https://phoenixbodger.github.io/jigsaroo/, so asset URLs must be
  // generated relative to that subpath rather than the domain root.
  base: '/jigsaroo/',
})