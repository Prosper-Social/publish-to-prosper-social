import { basename, extname } from 'node:path'

const unquote = value => value.trim().replace(/^(["'])(.*)\1$/s, '$2')

/** Reads the simple properties written between two `---` lines at the top of a file. */
export function splitFrontMatter(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  const end = lines[0]?.trimEnd() === '---' ? lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---') : -1
  if (end === -1) return { properties: {}, body: text }

  const properties = {}
  let list = null
  for (const line of lines.slice(1, end)) {
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && list) { list.push(unquote(item[1])); continue }
    const pair = /^([A-Za-z_][\w-]*):(.*)$/.exec(line)
    if (!pair) { list = null; continue }
    const [name, value] = [pair[1].toLowerCase(), pair[2].trim()]
    list = null
    if (value === '') properties[name] = list = []
    else if (value.startsWith('[') && value.endsWith(']')) properties[name] = value.slice(1, -1).split(',').map(unquote).filter(Boolean)
    else properties[name] = unquote(value)
  }
  return { properties, body: lines.slice(end + 1).join('\n') }
}

const text = value => (typeof value === 'string' && value.trim() ? value.trim() : undefined)

/** Turns a Markdown file into the fields expected by POST /api/v1/brouillons. */
export function toDraft(file, source, defaultCategory) {
  const { properties, body } = splitFrontMatter(source)
  const heading = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(body)
  const title = text(properties.title) ?? text(heading?.[1]) ?? basename(file, extname(file))
  // A first heading that repeats the title would show it twice.
  const content = heading && heading[1].trim() === title ? body.slice(heading[0].length) : body
  const tags = [properties.tags ?? []].flat().flatMap(tag => tag.split(',')).map(tag => tag.trim().replace(/^#/, '')).filter(Boolean)
  return {
    titre: title,
    texte: content.trim(),
    format: 'markdown',
    sous_titre: text(properties.subtitle) ?? text(properties.description),
    categorie: text(properties.category) ?? text(defaultCategory),
    tags: tags.length ? tags.slice(0, 10) : undefined,
  }
}

/** Images stored next to the file cannot be sent: only those with an https address are kept. */
export function countLocalImages(markdown) {
  return [...markdown.matchAll(/!\[[^\]\n]*\]\(\s*<?([^)\s>]+)/g)].filter(([, address]) => !/^https?:\/\//i.test(address)).length
}
