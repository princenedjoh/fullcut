/**
 * packages/core is written for Node's ESM rules, so its source imports "./finder.js"
 * while the file on disk is finder.ts. Turbopack doesn't map one to the other, so this
 * loader drops the ".js" from relative imports in core's source before it's compiled.
 */
module.exports = function stripJsExt(source) {
    return source.replace(/(\bfrom\s*["']\.{1,2}\/[^"']+)\.js(["'])/g, "$1$2")
}
