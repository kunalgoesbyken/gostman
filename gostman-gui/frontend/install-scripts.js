import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../scripts')

export const INSTALL_SCRIPTS = ['install.sh', 'install.ps1']

export function installScripts(directory = SCRIPTS_DIR) {
  return {
    name: 'install-scripts',
    apply: 'build',
    generateBundle() {
      for (const fileName of INSTALL_SCRIPTS) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(directory, fileName)) })
      }
    },
  }
}
