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
add('braces without u in a class', '^[\\u{41}]+$', '', 'u{41}')
add('braces without u in a class, A', '^[\\u{41}]$', '', 'A')
add('short \\u without u', '^\\u12$', '', 'u12')
add('short \\u without u in a class', '^[\\u12]+$', '', 'u12')
add('lead then non-hex without u', '^\\uD83D\\u$', '', c(0xd83d) + 'u')
add('with u, pair is one code point', '^\\uD83D\\uDE00$', 'u', SMILE)
add('with u, braces', '^\\u{1F600}$', 'u', SMILE)
add('with u, pair is one code point, dot', '^.$', 'u', SMILE)
add('with u, lead alone', '^\\uD83D$', 'u', c(0xd83d))
add('with u, lead alone does not split a pair', '\\uD83D', 'u', SMILE)
add('with u, short \\u', '\\u12', 'u', 'u12')
// A lead-surrogate escape followed by another escape that is not a trail.
add('with u, lead then another escape', '^\\uD83D\\u0041$', 'u', c(0xd83d) + 'A')
add('with u, lead then another escape, digits', '^\\uD83D\\u0041$', 'u', c(0xd83d) + '0041')
add('with u, lead then another escape in a class', '^[\\uD83D\\u0041]+$', 'u', '0041')
add('with u, lead then a short escape', '^\\uD83D\\uDE0$', 'u', c(0xd83d) + 'DE0')
add('with u, lead then a braced trail', '\\uD83D\\u{DE00}', 'u', c(0xd83d) + 'x')
// Hex digits only: no sign.
add('signed \\u without u', '^\\u+041$', '', 'uu041')
add('signed \\u without u, A', '^\\u+041$', '', 'A')
add('signed \\u without u in a class', '^[\\u+041]+$', '', 'u+041')
add('signed braces with u', '\\u{+41}', 'u', 'A')
add('signed braces in a group name', '(?<\\u{+61}>x)', '', 'x')
add('signed \\u in a group name', '(?<\\u+061>x)', '', 'x')
// With v, case folding is the Unicode one, as with u.
add('v literal long s', `^${c(0x17f)}$`, 'iv', 's')
add('v literal s on long s', '^s$', 'iv', c(0x17f))
add('v literal ypogegrammeni', `^${c(0x1f80)}$`, 'iv', c(0x1f88))
add('v backreference long s', `^(${c(0x17f)})\\1$`, 'iv', c(0x17f) + 's')
add('v class long s', `^[${c(0x17f)}]$`, 'iv', 's')
add('v literal dotless i', `^${c(0x131)}$`, 'iv', 'i')
// With u or v and i, WordCharacters gains U+017F and KELVIN SIGN, so \W in
// or out of a class holds neither them nor what they fold to.
for (const flags of ['ui', 'vi']) {
  for (const pattern of ['^[\\W]$', '^\\W$', '^[^\\W]$', '^[\\W\\d]$', '^[^\\w]$', '^[\\w]$']) {
    for (const input of ['k', 's', 'K', 'S', c(0x17f), KELVIN, '-', c(0xe9)]) {
      add(`${flags} ${pattern} / ${input}`, pattern, flags, input)
    }
  }
}

// 3. A quantifier on `\b`, `\B`, `^`, `$` or a lookbehind is a syntax error;
//    without `u`, a lookahead may be quantified (Annex B).
for (const pattern of ['\\b*', '\\B{2}', '\\b+', '^*', '$+', '(?<=a)*', '(?<!a)?']) {
  add(`quantified assertion ${pattern}`, pattern, '', 'a')
}
add('quantified assertion \\b?, u', '\\b?', 'u', 'a')
add('\\b then a brace that is not a quantifier', '\\b{a', '', 'x{a')
add('\\B then a lone brace', '-\\B{', '', '-{')
add('quantified lookahead, no u', '(?=a)*a', '', 'a')
add('quantified lookahead, u', '(?=a)*a', 'u', 'a')

// 4. Duplicate named groups: `\k<n>` refers to the group that participated.
for (const input of ['aa', 'bb', 'ab', 'ba', 'a', 'b']) {
  add(`duplicate names / ${input}`, '^(?:(?<n>a)|(?<n>b))\\k<n>$', '', input)
}
add('duplicate names, none participated', '^(?:(?<n>a)|(?<n>b))?\\k<n>$', '', '')
for (const input of ['abb', 'aba', 'baa', 'bab', 'ab']) {
  add(`duplicate names in a loop / ${input}`, '^(?:(?<n>a)|(?<n>b))+\\k<n>$', '', input)
}
for (const input of ['ac', 'aac', 'bbc', 'bac']) {
  add(`duplicate names, lookbehind after / ${input}`, '(?<=\\k<n>(?:(?<n>a)|(?<n>b)))c', '', input)
  add(`duplicate names, lookbehind before / ${input}`, '(?<=(?:(?<n>a)|(?<n>b))\\k<n>)c', '', input)
}
for (const input of ['aa', 'bb', 'ab', 'cc', 'c']) {
  add(`three duplicate names / ${input}`, '^(?:(?<n>a)|(?<n>b)|(?<n>c))\\k<n>$', '', input)
}
add('duplicate names, icase', '^(?:(?<n>a)|(?<n>b))\\k<n>$', 'i', 'bB')

// 5. A group name holding an astral character, written as code units.
const SCRIPT_A = String.fromCodePoint(0x1d49c)
add('astral group name', `(?<${SCRIPT_A}>x)`, '', 'x')
add('astral group name, escaped', '(?<\\u{1d49c}>x)', '', 'x')
add('astral group name, escaped pair', '(?<\\uD835\\uDC9C>x)', '', 'x')
add('astral group name, backreference', `^(?<${SCRIPT_A}>x)\\k<${SCRIPT_A}>$`, '', 'xx')
add('astral group name, escaped backreference', `^(?<${SCRIPT_A}>x)\\k<\\u{1d49c}>$`, '', 'xx')
add('astral group name, u', `(?<${SCRIPT_A}>x)`, 'u', 'x')
add('astral group name, later part', `(?<a${SCRIPT_A}>x)`, '', 'x')
add('group name, lone lead surrogate', `(?<a${c(0xd835)}>x)`, '', 'x')
add('group name, lone escaped lead surrogate', '(?<a\\uD835>x)', '', 'x')
add('group name, escaped > ends it', '^(?<a\\u003e>x)$', '', '>x')
add('group name, escaped > ends it, u', '^(?<a\\u003e>x)$', 'u', '>x')
add('group name, escaped > then >', '^(?<a\\u003e>>x)$', '', '>>x')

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
