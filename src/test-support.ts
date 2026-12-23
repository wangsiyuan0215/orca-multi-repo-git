// Shared by the *.test.ts files only.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// Orca settings are cached for 2 s; moving the clock past that makes each useSettings take effect at once.
const realNow = Date.now
let clockSkew = 0
Date.now = () => realNow() + clockSkew

export function useSettings(dir: string, settings: Record<string, unknown>): void {
  const path = join(dir, 'profile-state.db')
  rmSync(path, { force: true })
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE profile_state_documents (domain TEXT, payload TEXT)')
  db.prepare('INSERT INTO profile_state_documents (domain, payload) VALUES (?, ?)').run('settings', JSON.stringify(settings))
  db.close()
  process.env.ORCA_PROFILE_DB = path
  clockSkew += 5_000
}

/** A fake executable running `js` in Node: `<name>.cmd` on Windows, an sh launcher elsewhere. */
export function nodeBin(dir: string, name: string, js: string): string {
  const script = join(dir, `${name}-main.js`)
  writeFileSync(script, js)
  if (process.platform === 'win32') {
    const path = join(dir, `${name}.cmd`)
    writeFileSync(path, `@"${process.execPath}" "${script}" %*\r\n`)
    return path
  }
  const path = join(dir, name)
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`)
  chmodSync(path, 0o755)
  return path
}

// Every test file starts from fixed English settings, never the developer's real Orca profile or system language.
// Tests that call useSettings call this in `finally`.
const baseline = mkdtempSync(join(tmpdir(), 'mrg-settings-'))
export const resetSettings = (): void => useSettings(baseline, { uiLanguage: 'en' })
resetSettings()
process.on('exit', () => rmSync(baseline, { recursive: true, force: true }))
