// Active Orca file-icon theme, falling back to Orca's default Lucide file-type icons.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type FileIcon = { svg: string; lucide: boolean }

const FILE_EXT: Record<string, string> = {
  "7z": "file-archive",
  "aac": "file-music",
  "adoc": "file-text",
  "ai": "file-image",
  "asc": "file-key",
  "astro": "file-code",
  "avi": "file-play",
  "avif": "file-image",
  "bash": "file-terminal",
  "bat": "file-terminal",
  "blend": "file-axis-3d",
  "bmp": "file-image",
  "br": "file-archive",
  "bz2": "file-archive",
  "c": "file-code",
  "cc": "file-code",
  "cer": "file-key",
  "cfg": "file-sliders",
  "cjs": "file-code",
  "clj": "file-code",
  "cmd": "file-terminal",
  "conf": "file-sliders",
  "cpp": "file-code",
  "crt": "file-key",
  "cs": "file-code",
  "css": "file-type",
  "csv": "file-spreadsheet",
  "cts": "file-code",
  "cxx": "file-code",
  "dart": "file-code",
  "db": "database",
  "diff": "file-diff",
  "dmg": "file-archive",
  "doc": "file-text",
  "docx": "file-text",
  "duckdb": "database",
  "eot": "file-type",
  "eps": "file-image",
  "erl": "file-code",
  "ex": "file-code",
  "exs": "file-code",
  "fbx": "file-axis-3d",
  "fish": "file-terminal",
  "flac": "file-music",
  "fs": "file-code",
  "fsx": "file-code",
  "gif": "file-image",
  "glb": "file-axis-3d",
  "gltf": "file-axis-3d",
  "go": "file-code",
  "gpg": "file-key",
  "gql": "file-braces",
  "gradle": "file-cog",
  "graphql": "file-braces",
  "gz": "file-archive",
  "h": "file-code",
  "hcl": "file-sliders",
  "heic": "file-image",
  "hpp": "file-code",
  "hrl": "file-code",
  "hs": "file-code",
  "htm": "file-code",
  "html": "file-code",
  "ico": "file-image",
  "ini": "file-sliders",
  "ipynb": "file-chart-column",
  "iso": "file-archive",
  "java": "file-code",
  "jpeg": "file-image",
  "jpg": "file-image",
  "js": "file-code",
  "json": "file-braces",
  "json5": "file-braces",
  "jsonc": "file-braces",
  "jsx": "file-code",
  "key": "file-key",
  "kt": "file-code",
  "kts": "file-code",
  "less": "file-type",
  "lock": "file-lock",
  "log": "file-text",
  "lua": "file-code",
  "m4a": "file-music",
  "m4v": "file-play",
  "md": "file-text",
  "mdx": "file-text",
  "mjs": "file-code",
  "mkv": "file-play",
  "mmd": "file-chart-column",
  "mov": "file-play",
  "mp3": "file-music",
  "mp4": "file-play",
  "mpeg": "file-play",
  "mpg": "file-play",
  "mts": "file-code",
  "nim": "file-code",
  "nu": "file-terminal",
  "obj": "file-axis-3d",
  "ods": "file-spreadsheet",
  "ogg": "file-music",
  "opus": "file-music",
  "otf": "file-type",
  "p12": "file-lock",
  "patch": "file-diff",
  "pdf": "file-text",
  "pem": "file-key",
  "pfx": "file-lock",
  "php": "file-code",
  "pl": "file-code",
  "pm": "file-code",
  "png": "file-image",
  "ppt": "file-chart-column",
  "pptx": "file-chart-column",
  "prisma": "database",
  "properties": "file-sliders",
  "proto": "file-braces",
  "ps1": "file-terminal",
  "psd": "file-image",
  "pub": "file-key",
  "py": "file-code",
  "qmd": "file-text",
  "r": "file-code",
  "rar": "file-archive",
  "rb": "file-code",
  "rmarkdown": "file-text",
  "rmd": "file-text",
  "rst": "file-text",
  "rs": "file-code",
  "rtf": "file-text",
  "sass": "file-type",
  "scala": "file-code",
  "scss": "file-type",
  "sh": "file-terminal",
  "sol": "file-code",
  "sqlite": "database",
  "sqlite3": "database",
  "sql": "database",
  "stl": "file-axis-3d",
  "svelte": "file-code",
  "svg": "file-image",
  "swift": "file-code",
  "tar": "file-archive",
  "tar.bz2": "file-archive",
  "tar.gz": "file-archive",
  "tar.xz": "file-archive",
  "tbz2": "file-archive",
  "tex": "file-text",
  "tf": "file-sliders",
  "tfvars": "file-sliders",
  "tgz": "file-archive",
  "tif": "file-image",
  "tiff": "file-image",
  "toml": "file-sliders",
  "ts": "file-code",
  "tsx": "file-code",
  "tsv": "file-spreadsheet",
  "ttf": "file-type",
  "txt": "file-text",
  "txz": "file-archive",
  "vb": "file-code",
  "vue": "file-code",
  "wav": "file-music",
  "webm": "file-play",
  "webp": "file-image",
  "woff": "file-type",
  "woff2": "file-type",
  "xhtml": "file-code",
  "xls": "file-spreadsheet",
  "xlsx": "file-spreadsheet",
  "xml": "file-code",
  "xz": "file-archive",
  "yaml": "file-sliders",
  "yml": "file-sliders",
  "zig": "file-code",
  "zip": "file-archive",
  "zsh": "file-terminal"
}

const FILE_NAME: Record<string, string> = {
  ".babelrc": "file-sliders",
  ".dockerignore": "file-sliders",
  ".editorconfig": "file-sliders",
  ".eslintrc": "file-sliders",
  ".eslintrc.cjs": "file-sliders",
  ".eslintrc.js": "file-sliders",
  ".eslintrc.json": "file-braces",
  ".eslintrc.yaml": "file-sliders",
  ".eslintrc.yml": "file-sliders",
  ".gitattributes": "file-sliders",
  ".gitignore": "file-sliders",
  ".npmrc": "file-sliders",
  ".prettierrc": "file-sliders",
  ".prettierrc.json": "file-braces",
  ".prettierrc.yaml": "file-sliders",
  ".prettierrc.yml": "file-sliders",
  "agents.md": "file-text",
  "authors": "file-text",
  "bun.lock": "file-box",
  "bun.lockb": "file-box",
  "cargo.lock": "file-box",
  "cargo.toml": "file-box",
  "changelog": "file-text",
  "changelog.md": "file-text",
  "cmakelists.txt": "file-cog",
  "codeowners": "file-key",
  "components.json": "file-sliders",
  "composer.json": "file-box",
  "composer.lock": "file-box",
  "contributing": "file-text",
  "contributing.md": "file-text",
  "copying": "file-key",
  "dockerfile": "file-cog",
  "gemfile": "file-box",
  "go.mod": "file-box",
  "go.sum": "file-box",
  "license": "file-key",
  "makefile": "file-terminal",
  "meson.build": "file-cog",
  "notice": "file-key",
  "package-lock.json": "file-box",
  "package.json": "file-box",
  "pipfile": "file-box",
  "pnpm-lock.yaml": "file-box",
  "pnpm-workspace.yaml": "file-box",
  "poetry.lock": "file-box",
  "pom.xml": "file-box",
  "postcss.config.cjs": "file-sliders",
  "postcss.config.js": "file-sliders",
  "postcss.config.mjs": "file-sliders",
  "postcss.config.ts": "file-sliders",
  "pyproject.toml": "file-box",
  "readme": "file-text",
  "readme.md": "file-text",
  "requirements-dev.txt": "file-box",
  "requirements.txt": "file-box",
  "security": "file-lock",
  "security.md": "file-lock",
  "settings.gradle": "file-cog",
  "settings.gradle.kts": "file-cog",
  "tailwind.config.cjs": "file-sliders",
  "tailwind.config.js": "file-sliders",
  "tailwind.config.mjs": "file-sliders",
  "tailwind.config.ts": "file-sliders",
  "todo": "file-text",
  "tsconfig.json": "file-sliders",
  "vite.config.js": "file-sliders",
  "vite.config.mjs": "file-sliders",
  "vite.config.ts": "file-sliders",
  "vitest.config.js": "file-sliders",
  "vitest.config.mjs": "file-sliders",
  "vitest.config.ts": "file-sliders",
  "yarn.lock": "file-box"
}

const LUCIDE: Record<string, string> = {
  "arrow-down-to-line": "<path d=\"M12 17V3\"/><path d=\"m6 11 6 6 6-6\"/><path d=\"M19 21H5\"/>",
  "check": "<path d=\"M20 6 9 17l-5-5\"/>",
  "chevron-down": "<path d=\"m6 9 6 6 6-6\"/>",
  "chevron-right": "<path d=\"m9 18 6-6-6-6\"/>",
  "database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>",
  "file": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/>",
  "file-archive": "<path d=\"M13.659 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v11.5\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 12v-1\"/><path d=\"M8 18v-2\"/><path d=\"M8 7V6\"/><circle cx=\"8\" cy=\"20\" r=\"2\"/>",
  "file-axis-3d": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"m8 18 4-4\"/><path d=\"M8 10v8h8\"/>",
  "file-box": "<path d=\"M14.5 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v3.8\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M11.7 14.2 7 17l-4.7-2.8\"/><path d=\"M3 13.1a2 2 0 0 0-.999 1.76v3.24a2 2 0 0 0 .969 1.78L6 21.7a2 2 0 0 0 2.03.01L11 19.9a2 2 0 0 0 1-1.76V14.9a2 2 0 0 0-.97-1.78L8 11.3a2 2 0 0 0-2.03-.01z\"/><path d=\"M7 17v5\"/>",
  "file-braces": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1\"/><path d=\"M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1\"/>",
  "file-chart-column": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 18v-1\"/><path d=\"M12 18v-6\"/><path d=\"M16 18v-3\"/>",
  "file-code": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 12.5 8 15l2 2.5\"/><path d=\"m14 12.5 2 2.5-2 2.5\"/>",
  "file-cog": "<path d=\"M15 8a1 1 0 0 1-1-1V2a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8z\"/><path d=\"M20 8v12a2 2 0 0 1-2 2h-4.182\"/><path d=\"m3.305 19.53.923-.382\"/><path d=\"M4 10.592V4a2 2 0 0 1 2-2h8\"/><path d=\"m4.228 16.852-.924-.383\"/><path d=\"m5.852 15.228-.383-.923\"/><path d=\"m5.852 20.772-.383.924\"/><path d=\"m8.148 15.228.383-.923\"/><path d=\"m8.53 21.696-.382-.924\"/><path d=\"m9.773 16.852.922-.383\"/><path d=\"m9.773 19.148.922.383\"/><circle cx=\"7\" cy=\"18\" r=\"3\"/>",
  "file-diff": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M9 10h6\"/><path d=\"M12 13V7\"/><path d=\"M9 17h6\"/>",
  "file-image": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><circle cx=\"10\" cy=\"12\" r=\"2\"/><path d=\"m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22\"/>",
  "file-key": "<path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M4 12v6\"/><path d=\"M4 14h2\"/><path d=\"M9.65 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v4\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/>",
  "file-lock": "<path d=\"M4 9.8V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M9 17v-2a2 2 0 0 0-4 0v2\"/><rect width=\"8\" height=\"5\" x=\"3\" y=\"17\" rx=\"1\"/>",
  "file-music": "<path d=\"M11.65 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v10.35\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 20v-7l3 1.474\"/><circle cx=\"6\" cy=\"20\" r=\"2\"/>",
  "file-play": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M15.033 13.44a.647.647 0 0 1 0 1.12l-4.065 2.352a.645.645 0 0 1-.968-.56v-4.704a.645.645 0 0 1 .967-.56z\"/>",
  "file-sliders": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 12h8\"/><path d=\"M10 11v2\"/><path d=\"M8 17h8\"/><path d=\"M14 16v2\"/>",
  "file-spreadsheet": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M8 13h2\"/><path d=\"M14 13h2\"/><path d=\"M8 17h2\"/><path d=\"M14 17h2\"/>",
  "file-terminal": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"m8 16 2-2-2-2\"/><path d=\"M12 18h4\"/>",
  "file-text": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>",
  "file-type": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M11 18h2\"/><path d=\"M12 12v6\"/><path d=\"M9 13v-.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v.5\"/>",
  "folder": "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>",
  "folder-git-2": "<path d=\"M18 19a5 5 0 0 1-5-5v8\"/><path d=\"M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v5\"/><circle cx=\"13\" cy=\"12\" r=\"2\"/><circle cx=\"20\" cy=\"19\" r=\"2\"/>",
  "folder-open": "<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>",
  "git-branch": "<path d=\"M15 6a9 9 0 0 0-9 9V3\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/>",
  "git-commit-horizontal": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><line x1=\"3\" x2=\"9\" y1=\"12\" y2=\"12\"/><line x1=\"15\" x2=\"21\" y1=\"12\" y2=\"12\"/>",
  "git-compare-arrows": "<circle cx=\"5\" cy=\"6\" r=\"3\"/><path d=\"M12 6h5a2 2 0 0 1 2 2v7\"/><path d=\"m15 9-3-3 3-3\"/><circle cx=\"19\" cy=\"18\" r=\"3\"/><path d=\"M12 18H7a2 2 0 0 1-2-2V9\"/><path d=\"m9 15 3 3-3 3\"/>",
  "list": "<path d=\"M3 5h.01\"/><path d=\"M3 12h.01\"/><path d=\"M3 19h.01\"/><path d=\"M8 5h13\"/><path d=\"M8 12h13\"/><path d=\"M8 19h13\"/>",
  "list-tree": "<path d=\"M8 5h13\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"M3 10a2 2 0 0 0 2 2h3\"/><path d=\"M3 5v12a2 2 0 0 0 2 2h3\"/>",
  "minus": "<path d=\"M5 12h14\"/>",
  "plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
  "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>",
  "sparkles": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"/><path d=\"M20 2v4\"/><path d=\"M22 4h-4\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/>",
  "arrow-up": "<path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/>",
  "tag": "<path d=\"M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>",
  "archive": "<rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"/><path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\"/><path d=\"M10 12h4\"/>",
  "cloud": "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z\"/>",
  "cloud-download": "<path d=\"M12 13v8l-4-4\"/><path d=\"m12 21 4-4\"/><path d=\"M4.393 15.269A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.436 8.284\"/>",
  "cloud-upload": "<path d=\"M12 13v8\"/><path d=\"M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242\"/><path d=\"m8 17 4-4 4 4\"/>",
  "download": "<path d=\"M12 15V3\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10 5 5 5-5\"/>",
  "file-plus": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M9 15h6\"/><path d=\"M12 18v-6\"/>",
  "undo-2": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11\"/>",
  "forward": "<path d=\"m15 17 5-5-5-5\"/><path d=\"M4 18v-2a4 4 0 0 1 4-4h12\"/>",
  "rotate-cw": "<path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/>",
  "ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
  "circle-target": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/>",
  "chevrons-up": "<path d=\"m17 11-5-5-5 5\"/><path d=\"m17 18-5-5-5 5\"/>",
  "chevrons-down-up": "<path d=\"m7 20 5-5 5 5\"/><path d=\"m7 4 5 5 5-5\"/>",
  "chevrons-up-down": "<path d=\"m7 15 5 5 5-5\"/><path d=\"m7 9 5-5 5 5\"/>",
  "chevron-left": "<path d=\"m15 18-6-6 6-6\"/>",
  "square": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/>",
  "play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>",
  "ban": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m4.9 4.9 14.2 14.2\"/>",
  "triangle-alert": "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/>",
  "circle-x": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m15 9-6 6\"/><path d=\"m9 9 6 6\"/>",
  "circle-check": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>",
  "circle-slash": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9 15 15 9\"/>",
  "circle": "<circle cx=\"12\" cy=\"12\" r=\"10\"/>",
  "loader-circle": "<path d=\"M21 12a9 9 0 1 1-6.219-8.56\"/>",
  "external-link": "<path d=\"M15 3h6v6\"/><path d=\"M10 14 21 3\"/><path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/>",
  "x": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>",
  "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>"
}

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

export function chromeIcons(): Record<string, string> {
  return Object.fromEntries(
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
      'loader-circle',
      'external-link',
      'x',
      'copy'
    ].map((name) => [name, lucideSvg(name)])
  )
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
