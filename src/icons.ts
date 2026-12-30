// Active Orca file-icon theme, falling back to Orca's default Lucide file-type icons.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { FILE_EXT, FILE_NAME, LUCIDE } from './icon-data'

export type FileIcon = { svg: string; lucide: boolean }

const COMPOUND_EXT = ['tar.bz2', 'tar.gz', 'tar.xz']

type Theme = {
  root: string
  icons: Record<string, string>
  fileNames: Record<string, string>
  fileExtensions: Record<string, string>
  folderNames: Record<string, string>
  folderNamesExpanded: Record<string, string>
}

export function lucideSvg(name: string): string {
  const inner = LUCIDE[name] ?? LUCIDE.file ?? ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`
}

let chromeCache: Record<string, string> | null = null

export function chromeIcons(): Record<string, string> {
  return (chromeCache ||= Object.fromEntries(
    [
      'chevron-right',
      'chevron-down',
      'refresh-cw',
      'git-branch',
      'git-compare-arrows',
      'arrow-down-to-line',
      'arrow-up',
      'git-commit-horizontal',
      'plus',
      'minus',
      'check',
      'sparkles',
      'list',
      'list-tree',
      'file',
      'folder',
      'folder-open',
      'folder-git-2',
      'tag',
      'archive',
      'cloud',
      'cloud-download',
      'cloud-upload',
      'download',
      'file-plus',
      'undo-2',
      'forward',
      'rotate-cw',
      'ellipsis',
      'chevrons-up',
      'circle-target',
      'chevrons-down-up',
      'chevrons-up-down',
      'chevron-left',
      'square',
      'play',
      'ban',
      'triangle-alert',
      'circle-x',
      'circle-check',
      'circle-slash',
      'circle',
      'circle-dot',
      'message-square',
      'loader-circle',
      'external-link',
      'x',
      'copy'
    ].map((name) => [name, lucideSvg(name)])
  ))
}

const SETTINGS_TTL_MS = 2_000
let settingsCache: { at: number; value: Record<string, unknown> } | null = null
let themeCache: { theme: Theme | null } | null = null
const iconCache = new Map<string, FileIcon>()

export function resolveFileIcon(path: string): FileIcon {
  return cachedIcon('f:' + basenameOf(path).toLowerCase(), () => {
    const theme = loadTheme()
    if (theme) {
      const rel = themeFile(theme, path)
      const svg = rel ? readThemeSvg(theme.root, rel) : null
      if (svg) return { svg, lucide: false }
    }
    const lucide = defaultFileIcon(path)
    if (lucide !== 'file') return { svg: lucideSvg(lucide), lucide: true }
    if (theme?.icons.file) {
      const svg = readThemeSvg(theme.root, theme.icons.file)
      if (svg) return { svg, lucide: false }
    }
    return { svg: lucideSvg('file'), lucide: true }
  })
}

export function resolveFolderIcon(path: string, open: boolean): FileIcon {
  return cachedIcon((open ? 'o:' : 'd:') + basenameOf(path).toLowerCase(), () => {
    const theme = loadTheme()
    if (theme) {
      const rel = themeFolder(theme, path, open) ?? (open ? theme.icons['folder-open'] : theme.icons.folder) ?? theme.icons.folder
      const svg = rel ? readThemeSvg(theme.root, rel) : null
      if (svg) return { svg, lucide: false }
    }
    return { svg: lucideSvg(open ? 'folder-open' : 'folder'), lucide: true }
  })
}

function cachedIcon(key: string, make: () => FileIcon): FileIcon {
  readOrcaSettings()
  let icon = iconCache.get(key)
  if (!icon) {
    icon = make()
    iconCache.set(key, icon)
  }
  return icon
}

export function readOrcaSettings(): Record<string, unknown> {
  if (settingsCache && Date.now() - settingsCache.at < SETTINGS_TTL_MS) return settingsCache.value
  const value = readSettingsFile()
  const themeId = typeof value.pluginIconTheme === 'string' ? value.pluginIconTheme : ''
  const previous = typeof settingsCache?.value.pluginIconTheme === 'string' ? settingsCache.value.pluginIconTheme : ''
  settingsCache = { at: Date.now(), value }
  if (themeId !== previous) {
    themeCache = null
    iconCache.clear()
  }
  return value
}

function readSettingsFile(): Record<string, unknown> {
  const dbPath = profileDbPath()
  if (!dbPath || !existsSync(dbPath)) return {}
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const row = db.prepare("SELECT payload FROM profile_state_documents WHERE domain = 'settings'").get() as
      | { payload: string }
      | undefined
    if (!row?.payload) return {}
    const parsed = JSON.parse(row.payload) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  } finally {
    db.close()
  }
}

function loadTheme(): Theme | null {
  if (themeCache) return themeCache.theme
  const settings = readOrcaSettings()
  const id = typeof settings.pluginIconTheme === 'string' ? settings.pluginIconTheme : ''
  themeCache = { theme: id ? readTheme(id) : null }
  return themeCache.theme
}

function readTheme(id: string): Theme | null {
  const match = /^plugin:([^/]+)\/([^/]+)$/.exec(id)
  if (!match) return null
  const pluginKey = match[1] ?? ''
  const themeId = match[2] ?? ''
  if (!safePathPart(themeId)) return null
  const pluginRoot = installedPluginRoot(pluginKey)
  if (!pluginRoot) return null
  try {
    const manifest = JSON.parse(readFileSync(join(pluginRoot, 'orca-plugin.json'), 'utf8')) as {
      contributes?: { iconThemes?: { id: string; path: string }[] }
    }
    const themePath = manifest.contributes?.iconThemes?.find((item) => item.id === themeId)?.path
    if (!themePath) return null
    const abs = resolve(pluginRoot, themePath)
    if (abs !== pluginRoot && !abs.startsWith(pluginRoot + sep)) return null
    const raw = JSON.parse(readFileSync(abs, 'utf8')) as Record<string, unknown>
    // Theme paths in Orca artifacts are plugin-root relative, e.g. icons/file.svg.
    return {
      root: pluginRoot,
      icons: stringMap(raw.icons),
      fileNames: lowerMap(raw.fileNames),
      fileExtensions: lowerMap(raw.fileExtensions),
      folderNames: lowerMap(raw.folderNames),
      folderNamesExpanded: lowerMap(raw.folderNamesExpanded)
    }
  } catch {
    return null
  }
}

function themeFile(theme: Theme, path: string): string | undefined {
  const name = basenameOf(path).toLowerCase()
  if (!name) return undefined
  if (theme.fileNames[name]) return theme.fileNames[name]
  const parts = name.split('.')
  for (let i = 1; i < parts.length; i++) {
    const ext = parts.slice(i).join('.')
    if (theme.fileExtensions[ext]) return theme.fileExtensions[ext]
  }
  return undefined
}

function themeFolder(theme: Theme, path: string, open: boolean): string | undefined {
  const name = basenameOf(path).toLowerCase()
  if (open && name && theme.folderNamesExpanded[name]) return theme.folderNamesExpanded[name]
  if (name && theme.folderNames[name]) return theme.folderNames[name]
  return open ? theme.icons['folder-open'] ?? theme.icons.folder : theme.icons.folder
}

function defaultFileIcon(path: string): string {
  const name = basenameOf(path)
  if (!name) return 'file'
  const lower = name.toLowerCase()
  if (FILE_NAME[lower]) return FILE_NAME[lower]
  if (lower === '.env' || lower.startsWith('.env.')) return 'file-lock'
  if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'file-cog'
  if (lower === 'makefile' || lower.startsWith('makefile.')) return 'file-terminal'
  return FILE_EXT[extensionOf(name)] ?? 'file'
}

function extensionOf(name: string): string {
  const lower = name.toLowerCase()
  const compound = COMPOUND_EXT.find((ext) => lower.endsWith('.' + ext))
  if (compound) return compound
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  return name.slice(dot + 1).toLowerCase()
}

function readThemeSvg(root: string, rel: string): string | null {
  if (!rel || rel.includes('\0') || rel.includes('..')) return null
  const abs = resolve(root, rel)
  if ((abs !== root && !abs.startsWith(root + sep)) || !existsSync(abs)) return null
  try {
    return safeThemeSvg(readFileSync(abs, 'utf8'))
  } catch {
    return null
  }
}

export function safeThemeSvg(svg: string): string | null {
  const text = svg.trim()
  if (!text || text.length > 64 * 1024) return null
  if (!/^(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) return null
  if (/<!DOCTYPE|<!ENTITY|<(?:script|foreignObject|iframe|embed|object|handler|set|animate|animateTransform)\b/i.test(text)) return null
  if (/\son[a-z]+\s*=/i.test(text)) return null
  if (/\b(?:href|xlink:href|src)\s*=\s*(['"]?)\s*(?:javascript:|https?:|data:|\/\/)/i.test(text)) return null
  return text
}

function safePathPart(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)
}

function installedPluginRoot(pluginKey: string): string | null {
  if (!safePathPart(pluginKey)) return null
  const dir = join(orcaSupport(), 'plugins', pluginKey)
  const pointer = join(dir, 'current')
  if (!existsSync(pointer)) return existsSync(join(dir, 'orca-plugin.json')) ? dir : null
  const hash = readFileSync(pointer, 'utf8').trim()
  if (!safePathPart(hash)) return null
  const root = join(dir, hash)
  return existsSync(root) ? root : null
}

function profileDbPath(): string | null {
  if (process.env.ORCA_PROFILE_DB) return process.env.ORCA_PROFILE_DB
  const profiles = join(orcaSupport(), 'profiles')
  const preferred = join(profiles, 'local-default', 'profile-state.db')
  if (existsSync(preferred)) return preferred
  return null
}

function orcaSupport(): string {
  if (process.env.ORCA_SUPPORT_DIR) return process.env.ORCA_SUPPORT_DIR
  if (process.platform === 'darwin') return join(homedir(), 'Library/Application Support/orca')
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'orca')
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'orca')
}

function basenameOf(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  const slash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed
}

function stringMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === 'string') out[key] = item
  }
  return out
}

function lowerMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, item] of Object.entries(stringMap(value))) out[key.toLowerCase()] = item
  return out
}
