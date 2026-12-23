import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { countLocalImages, splitFrontMatter, toDraft } from '../article.js'

test('reads the front matter', () => {
  const { properties, body } = splitFrontMatter('---\r\ntitle: "Hello: world"\r\ntags:\r\n  - one\r\n  - "two"\r\n---\r\nText')
  assert.deepEqual(properties, { title: 'Hello: world', tags: ['one', 'two'] })
  assert.equal(body, 'Text')
})

test('leaves a file without front matter untouched', () => {
  assert.equal(splitFrontMatter('Text\n---\nmore').body, 'Text\n---\nmore')
  assert.equal(splitFrontMatter('---\nnever closed').body, '---\nnever closed')
})

test('finds the title in the properties, the first heading or the file name', () => {
  assert.equal(toDraft('a/b.md', '---\ntitle: One\n---\n# Two\nText').titre, 'One')
  assert.equal(toDraft('a/b.md', '\n# Two #\n\nText').titre, 'Two')
  assert.equal(toDraft('a/my-post.md', 'Text').titre, 'my-post')
})

test('does not repeat the title in the text', () => {
  assert.equal(toDraft('b.md', '# Two\n\nText').texte, 'Text')
  assert.equal(toDraft('b.md', '---\ntitle: One\n---\n# Two\nText').texte, '# Two\nText')
})

test('fills the other fields', () => {
  const draft = toDraft('b.md', '---\ntitle: T\ndescription: D\ntags: [#a, b]\n---\nx', 'Business')
  assert.deepEqual([draft.sous_titre, draft.tags, draft.categorie], ['D', ['a', 'b'], 'Business'])
  assert.equal(toDraft('b.md', '---\ncategory: Science\n---\nx', 'Business').categorie, 'Science')
})

test('counts the images that cannot be sent', () => {
  assert.equal(countLocalImages('![a](./a.png) ![b](https://x.fr/b.png) ![c](<img/c.png>)'), 2)
})

test('sends the files, keeps going after an error, and never prints the key', async t => {
  const received = []
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    received.push({ authorization: request.headers.authorization, ...JSON.parse(body) })
    const refused = received.length === 1
    response.writeHead(refused ? 400 : 201).end(JSON.stringify(refused ? { error: { message: 'Refusé\n::warning::x' } } : { data: { id: 'id-2' } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())

  const folder = await mkdtemp(join(tmpdir(), 'action-'))
  const [one, two, output] = ['one.md', 'two.md', 'output'].map(name => join(folder, name))
  await writeFile(one, '# One\nText')
  await writeFile(two, '# Two\nText')
  const { code, stdout } = await new Promise(resolve => {
    execFile(process.execPath, [new URL('../index.js', import.meta.url).pathname], {
      env: { INPUT_FILES: `${one}\n${two}\n`, 'INPUT_API-KEY': 'ps_live_secret', GITHUB_OUTPUT: output, PROSPER_SOCIAL_API_URL: `http://127.0.0.1:${server.address().port}` },
    }, (error, out) => resolve({ code: error?.code ?? 0, stdout: out }))
  })
  assert.equal(code, 1)
  assert.deepEqual(received.map(r => [r.authorization, r.titre, r.format]), [['Bearer ps_live_secret', 'One', 'markdown'], ['Bearer ps_live_secret', 'Two', 'markdown']])
  assert.match(stdout, /::error::.*Refusé%0A::warning::x/)
  assert.equal(stdout.split('ps_live_secret').length, 2, 'the key appears only in the add-mask command')
  assert.deepEqual(JSON.parse((await readFile(output, 'utf8')).replace('drafts=', '')), [{ file: two, id: 'id-2', title: 'Two' }])
})
