import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { cpSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'

export default defineConfig({
  base: './',
  plugins: [
    uni(),
    {
      name: 'skyglow-h5-output',
      apply: 'build',
      writeBundle: {
        order: 'post',
        sequential: true,
        handler({ dir }) {
          if (!dir || !['h5', 'web'].includes(process.env.UNI_PLATFORM)) return
          const output = resolve(dir)
          if (basename(output) !== 'web') return
          const destination = resolve(dirname(output), 'skyglow')
          cpSync(output, destination, { recursive: true })
          console.info(`H5 部署目录：${destination}`)
        }
      }
    }
  ]
})
