import { build } from 'esbuild'
import { deferLodashEsbuild } from './deferred-lodash.js'
import { regexVFlagEsbuild } from './regex-v-flag.js'

await build({
  entryPoints: ['src/cli/runtime.js'],
  bundle: true,
  format: 'iife',
  globalName: 'gostman',
  platform: 'browser',
  target: 'es2020',
  supported: { arrow: false, 'async-generator': false },
  minify: true,
  legalComments: 'none',
  tsconfig: 'src/cli/tsconfig.json',
  logLevel: 'warning',
  outfile: '../../runner/sandbox/bundle.js',
  plugins: [regexVFlagEsbuild, deferLodashEsbuild],
})
