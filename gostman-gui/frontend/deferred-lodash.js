import { readFile } from 'node:fs/promises'
import { parseAst } from 'vite'

const LODASH_ENTRY = 'lodash/lodash.js'
const LODASH_FILE = /[\\/]node_modules[\\/]lodash[\\/]lodash\.js$/
const COMMONJS_EXPORT = 'module.exports'
const MODULE_DECLARATION = /^(Import|Export)/
const HEAD = 'export default () => {\nconst module = { exports: {} }\nconst exports = module.exports\n'
const TAIL = '\nreturn module.exports\n}\n'

function deferredLodash(code, id) {
  const isModule = parseAst(code).body.some((node) => MODULE_DECLARATION.test(node.type))
  if (isModule || !code.includes(COMMONJS_EXPORT)) {
    throw new Error(`${id} is not the CommonJS file this build wraps so that lodash starts only when a script asks for it. Check the lodash version and deferred-lodash.js.`)
  }
  return HEAD + code + TAIL
}

export const deferLodash = () => ({
  name: 'defer-lodash',
  enforce: 'pre',
  config: () => ({ optimizeDeps: { exclude: [LODASH_ENTRY] } }),
  transform(code, id) {
    const path = id.split('?', 1)[0]
    return LODASH_FILE.test(path) ? { code: deferredLodash(code, path), map: null } : null
  },
})

export const deferLodashEsbuild = {
  name: 'defer-lodash',
  setup(build) {
    build.onLoad({ filter: LODASH_FILE }, async ({ path }) => ({ contents: deferredLodash(await readFile(path, 'utf8'), path), loader: 'js' }))
  },
}
