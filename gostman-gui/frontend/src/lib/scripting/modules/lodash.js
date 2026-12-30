import loadLodash from 'lodash/lodash.js'

export const createLodash = ({ setTimeout, clearTimeout }) => loadLodash().runInContext({ setTimeout, clearTimeout })
