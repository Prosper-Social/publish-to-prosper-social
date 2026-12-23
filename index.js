import { appendFile, readFile } from 'node:fs/promises'
import { countLocalImages, toDraft } from './article.js'

const input = name => (process.env[`INPUT_${name.toUpperCase()}`] ?? '').trim()
const API = process.env.PROSPER_SOCIAL_API_URL || 'https://prosper-social.com/api/v1'
const MAX_TEXT = 100_000

/** Writes a GitHub log command. The escaping keeps a file name or a message from adding its own commands. */
function log(command, message) {
  console.log(`::${command}::${String(message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`)
}

async function createDraft(key, draft) {
  const response = await fetch(`${API}/brouillons`, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
    signal: AbortSignal.timeout(30_000),
  })
  const answer = await response.json().catch(() => null)
  if (!response.ok || !answer?.data) throw new Error(answer?.error?.message ?? `Unexpected response from Prosper Social (HTTP ${response.status}).`)
  return answer.data
}

const key = input('api-key')
const files = input('files').split('\n').map(file => file.trim()).filter(Boolean)
const drafts = []

if (key) log('add-mask', key)
if (!key) {
  log('error', 'The api-key input is empty. Add your Prosper Social key to the repository secrets.')
  process.exitCode = 1
} else if (!files.length) {
  console.log('No file to send.')
} else {
  for (const file of files) {
    try {
      const draft = toDraft(file, await readFile(file, 'utf8'), input('category'))
      if (draft.texte.length > MAX_TEXT) throw new Error(`The text is too long: ${MAX_TEXT} characters at most.`)
      const skipped = countLocalImages(draft.texte)
      const { id } = await createDraft(key, draft)
      drafts.push({ file, id, title: draft.titre })
      console.log(`Draft created from ${JSON.stringify(file)}`)
      if (skipped) log('warning', `${file}: ${skipped} image(s) stored in the repository were not sent. Add them in Prosper Social.`)
    } catch (error) {
      // The other files are still sent. No automatic retry: it could create the same draft twice.
      log('error', `${file}: ${error.message}`)
      process.exitCode = 1
    }
  }
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `drafts=${JSON.stringify(drafts)}\n`)
