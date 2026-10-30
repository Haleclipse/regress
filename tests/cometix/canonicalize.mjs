// Expected values for the non-Unicode `Canonicalize` unit test in
// src/unicode.rs: for every UTF-16 code unit, what V8 (Node 24) folds it to
// under `/i` without `u` (ECMA-262 22.2.2.7.3: toUppercase, kept when the
// result is not one code unit or would take a character at or above 128 into
// ASCII). Both the formula and a regex check are run per code unit, and the
// file is only written if they agree.
//
// Usage: node canonicalize.mjs <out.tsv>
// Node is the reference (CC runs on it). Node 24.12 is Unicode 16.0; Bun
// 1.4.2 is Unicode 15.1 and leaves out the five mappings Unicode 16 added
// (U+019B, U+0264, U+1C8A, U+A7CD, U+A7DB).
// Output, one line per code unit whose Canonicalize is not itself:
//   code unit (hex), Canonicalize (hex)
import { writeFileSync } from 'node:fs'

const canonicalize = unit => {
  const upper = String.fromCharCode(unit).toUpperCase()
  if (upper.length !== 1) return unit
  const cu = upper.charCodeAt(0)
  if (unit >= 128 && cu < 128) return unit
  return cu
}

const hex = unit => unit.toString(16)
const escape = unit => '\\u' + unit.toString(16).padStart(4, '0')
const lines = []
for (let unit = 0; unit <= 0xffff; unit++) {
  const cu = canonicalize(unit)
  // The engine must agree with the formula: the literal matches its
  // Canonicalize (and the reverse), and nothing else is checked here.
  const literal = new RegExp(`^${escape(unit)}$`, 'i')
  if (!literal.test(String.fromCharCode(cu))) {
    throw new Error(`${hex(unit)} does not match its Canonicalize ${hex(cu)}`)
  }
  if (cu !== unit) {
    const back = new RegExp(`^${escape(cu)}$`, 'i')
    if (!back.test(String.fromCharCode(unit))) {
      throw new Error(`Canonicalize ${hex(cu)} does not match ${hex(unit)}`)
    }
    lines.push(`${hex(unit)}\t${hex(cu)}`)
  }
}

const out = process.argv[2]
if (!out) throw new Error('usage: canonicalize.mjs <out.tsv>')
writeFileSync(out, lines.join('\n') + '\n')
