// Expected values for tests/cometix_ecma.rs: what V8 (Node 24) does with each
// pattern, flags and input. Patterns and inputs are UTF-16 code-unit arrays so
// lone surrogates survive, and regress is fed the same code units
// (`Regex::from_unicode`, `find_from_ucs2`).
//
// Usage: node ecma_cases.mjs <out.tsv>   (Bun must print the same file)
// Output, one case per line, tab-separated (no dependency needed to read it):
//   name, pattern code units (hex, space-separated), flags,
//   input code units (hex), result: `none` | `<start> <end>` | `error`
import { writeFileSync } from 'node:fs'

const u = s => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i))
const c = code => String.fromCharCode(code)
const KELVIN = c(0x212a)
const ANGSTROM = c(0x212b)
const OHM = c(0x2126)
const CAPITAL_SHARP_S = c(0x1e9e)
const THETA_SYMBOL = c(0x3f4)
const SMILE = String.fromCodePoint(0x1f600)

const cases = []
const add = (name, pattern, flags, input) => cases.push({ name, pattern, flags, input })

// 1. Non-Unicode case folding (ECMA-262 Canonicalize: full uppercase that is
//    one code unit, never from outside ASCII into it), literals and classes.
for (const [pattern, inputs] of [
  ['i', ['I', 'ı', 'İ']],
  ['ı', ['I', 'i', 'ı']],
  ['s', ['S', 'ſ']],
  ['ſ', ['s', 'S', 'ſ']],
  ['k', ['K', KELVIN]],
  [KELVIN, ['k', 'K', KELVIN]],
  ['å', ['Å', ANGSTROM]],
  [ANGSTROM, ['å', 'Å']],
  ['ω', ['Ω', OHM]],
  [OHM, ['ω', 'Ω']],
  ['ß', [CAPITAL_SHARP_S, 'SS']],
  [CAPITAL_SHARP_S, ['ß']],
  ['θ', ['Θ', THETA_SYMBOL]],
  [THETA_SYMBOL, ['θ', 'Θ']],
  ['ᾀ', ['ᾈ']],
  ['ᾈ', ['ᾀ']],
  ['ᾳ', ['ᾼ']],
  ['µ', ['Μ', 'μ']],
  ['ÿ', ['Ÿ']],
  ['ǆ', ['ǅ', 'Ǆ']],
]) {
  for (const input of inputs) {
    add(`literal ${pattern} / ${input}`, `^${pattern}$`, 'i', input)
    add(`class [${pattern}] / ${input}`, `^[${pattern}]$`, 'i', input)
  }
}
for (const [pattern, input] of [
  ['[a-z]', KELVIN],
  ['[a-z]', 'ſ'],
  ['[a-z]', 'ı'],
  ['[^k]', KELVIN],
  ['[^s]', 'ſ'],
  ['\\w', KELVIN],
  ['\\w', 'ſ'],
  ['\\W', KELVIN],
  ['\\W', 'ſ'],
  ['[\\w]', KELVIN],
  ['[\\W]', 'k'],
  ['[\\W]', KELVIN],
  ['[^\\W]', KELVIN],
  ['\\b', KELVIN],
]) {
  add(`set ${pattern} / ${input}`, `^${pattern}$`, 'i', input)
}
add('backreference (a)\\1', '^(ſ)\\1$', 'i', 'ſs')
add('backreference (k)\\1', '^(k)\\1$', 'i', 'k' + KELVIN)
add('sed-style [\\W] over ASCII', '[\\W]', 'gi', 'Kask -')

// 2. Without `u`, a `\u` escape is one code unit: no surrogate-pair merging,
//    no `\u{…}` braces (Annex B: `\u` alone is `u`).
add('escaped surrogate pair', '^\\uD83D\\uDE00$', '', SMILE)
add('escaped surrogate pair, two dots', '^\\uD83D.$', '', SMILE)
add('escaped surrogate pair in a class', '^[\\uD83D\\uDE00]$', '', c(0xde00))
add('braces without u', '^\\u{41}$', '', 'A')
add('braces without u, repeated', '^\\u{3}$', '', 'uuu')
add('literal astral', `^${SMILE}$`, '', SMILE)
add('literal astral, two dots', '^..$', '', SMILE)
add('literal astral in a class', `^[${SMILE}]$`, '', c(0xde00))
add('with u, pair is one code point', '^\\uD83D\\uDE00$', 'u', SMILE)
add('with u, braces', '^\\u{1F600}$', 'u', SMILE)

// 3. A quantifier on `\b`, `\B`, `^`, `$` or a lookbehind is a syntax error;
//    without `u`, a lookahead may be quantified (Annex B).
for (const pattern of ['\\b*', '\\B{2}', '\\b+', '^*', '$+', '(?<=a)*', '(?<!a)?']) {
  add(`quantified assertion ${pattern}`, pattern, '', 'a')
}
add('quantified lookahead, no u', '(?=a)*a', '', 'a')
add('quantified lookahead, u', '(?=a)*a', 'u', 'a')

// 4. Duplicate named groups: `\k<n>` refers to the group that participated.
for (const input of ['aa', 'bb', 'ab', 'ba', 'a', 'b']) {
  add(`duplicate names / ${input}`, '^(?:(?<n>a)|(?<n>b))\\k<n>$', '', input)
}
add('duplicate names, none participated', '^(?:(?<n>a)|(?<n>b))?\\k<n>$', '', '')

// 5. A group name holding an astral character, written as code units.
add('astral group name', `(?<${String.fromCodePoint(0x1d49c)}>x)`, '', 'x')
add('astral group name, escaped', '(?<\\u{1d49c}>x)', '', 'x')

const hex = units => units.map(unit => unit.toString(16)).join(' ')
const lines = cases.map(({ name, pattern, flags, input }) => {
  let result
  try {
    const match = new RegExp(pattern, flags).exec(input)
    result = match ? `${match.index} ${match.index + match[0].length}` : 'none'
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    result = 'error'
  }
  const label = name.replace(/[\t\n]/g, ' ')
  return [label, hex(u(pattern)), flags.replace('g', ''), hex(u(input)), result].join('\t')
})

const out = process.argv[2]
if (!out) throw new Error('usage: ecma_cases.mjs <out.tsv>')
writeFileSync(out, lines.join('\n') + '\n')
