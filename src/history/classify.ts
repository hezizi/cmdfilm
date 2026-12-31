import { decode, type Format, type HistoryInput } from './formats.ts'
import { recognizeAi, type AiCall } from './ai.ts'

// Public names only, at most 14 characters so that every screen can fit them.
// Anything else needs to be installed on this machine to be named.
const known = new Set(
  `
  cd ls pwd echo cat clear exit history source export alias unalias type which where command env
  set unset eval exec printf test time sleep date cal man tldr whoami uname hostname uptime
  ll la lc l mkdir rmdir rm cp mv touch ln find fd tree du df stat file less more head tail wc sort
  uniq cut tr sed awk grep egrep rg ag ack fzf xargs tee diff patch bat eza exa lsd z zoxide
  chmod chown chgrp sudo su doas ps kill killall pkill top htop btop lsof free watch nohup jobs
  fg bg crontab systemctl journalctl service launchctl open xdg-open pbcopy pbpaste defaults say
  caffeinate diskutil hdiutil osascript mdfind sw_vers softwareupdate xcrun xcodebuild
  xcode-select tar zip unzip gzip gunzip xz zstd 7z shasum sha256sum md5 md5sum base64 openssl gpg
  xxd ssh scp sftp rsync ssh-keygen ssh-add ssh-copy-id curl wget http ping traceroute dig
  nslookup host nc telnet netstat ss ifconfig ip networksetup nmap mtr
  bash zsh fish sh tmux screen zellij vim nvim vi nano emacs hx micro code cursor zed subl idea
  git gh glab hub lazygit gitui tig svn hg gst ga gaa gb gc gca gcm gcmsg gco gd gf gl glog gm gp
  node npm npx pnpm pnpx yarn bun bunx deno corepack nvm fnm volta n tsc tsx ts-node vite vitest
  jest eslint prettier next nuxt turbo nx vercel netlify wrangler firebase supabase
  python python3 pip pip3 pipx uv uvx poetry pdm conda mamba pyenv pytest ruff black mypy jupyter
  ipython django-admin go gofmt cargo rustc rustup java javac mvn gradle gradlew kotlin scala sbt
  ruby gem bundle rails rake rbenv php composer artisan perl lua luajit swift swiftc pod flutter
  dart dotnet gcc g++ clang clang++ cc make cmake ninja meson bazel just task gdb lldb valgrind
  strace zig ghc cabal stack elixir mix iex erl julia Rscript
  docker docker-compose podman colima orb kubectl k9s helm minikube kind k3d terraform tofu
  ansible vagrant packer pulumi aws gcloud az doctl flyctl heroku
  mysql psql sqlite3 redis-cli mongosh jq yq ffmpeg ffprobe magick convert pandoc yt-dlp ollama
  brew apt apt-get dpkg yum dnf rpm pacman yay paru zypper apk snap flatpak nix nixos-rebuild port
  mise asdf direnv starship chezmoi stow neofetch fastfetch figlet cowsay sl omz atuin
  dir cls copy move del ren md rd chdir pushd popd start chcp doskey title ver ipconfig tasklist taskkill winget scoop choco wsl explorer
  notepad powershell pwsh get-childitem set-location get-content get-process get-command get-help
  gci sls iwr irm select-string remove-item copy-item move-item new-item start-process
  claude codex gemini pi opencode cline grok omp agy cmdfilm
  `
    .trim()
    .split(/\s+/)
)

export interface SafeEvent {
  order: number
  seconds: number | null
  command: string | null
  ai: readonly AiCall[]
}

export interface ScanResult {
  unreadable: number
  sources: { format: Format; dated: number; undated: number; broken: number }[]
  dated: number
  undated: number
  broken: number
  first: number | null
  last: number | null
}

// Only split simple pipelines and conditional ANDs. On unfamiliar syntax,
// retain a known leading executable but do not guess subsequent calls.
function segments(body: string, fish: boolean) {
  const result: string[][] = []
  let words: string[] = []
  let word = ''
  let quote = ''
  let started = false
  // Fish, and $'...' in Zsh and Bash, allow \' between single quotes.
  let literal = false
  const flush = () => {
    if (started) words.push(word)
    word = ''
    started = false
  }
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!
    if (ch === '\\' && !(quote && literal)) {
      if (++i === body.length) break
      if (body[i] === '\n') continue
      word += body[i]
      started = true
    } else if (ch === quote) {
      quote = ''
    } else if (quote !== "'" && (ch === '`' || (ch === '$' && body[i + 1] === '('))) {
      // Only fully read words before the substitution can identify the main command.
      return { groups: [result[0] ?? words], nested: true }
    } else if (quote) {
      word += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      literal = ch === "'" && !fish && body[i - 1] !== '$'
      started = true
    } else if (
      (ch === '|' && !['|', '&'].includes(body[i + 1]!)) ||
      (ch === '&' && body[i + 1] === '&')
    ) {
      flush()
      if (!words.length) return { groups: [], nested: true }
      result.push(words)
      words = []
      if (ch === '&') i++
    } else if (ch === '\n' && result.length && !words.length && !started) {
      // A pipeline or && may continue on the next line of the same history record.
      continue
    } else if ((ch === '#' && !started) || ';&|()<>\n'.includes(ch)) {
      break
    } else if (/\s/.test(ch)) {
      flush()
    } else {
      word += ch
      started = true
    }
  }
  // Words read before an unfinished quote are complete.
  if (quote) return { groups: [result[0] ?? words], nested: true }
  flush()
  if (words.length) result.push(words)
  return { groups: result, nested: false }
}

function executable(words: string[]) {
  let index = 0
  while (
    /^[a-zA-Z_]\w*=/.test(words[index] ?? '') ||
    ['env', 'command', 'builtin', 'noglob', 'nocorrect'].includes(words[index] ?? '')
  )
    index++
  const file = words[index] ?? ''
  const name = /[$*?~{}[\]]/.test(file) ? '' : file.slice(file.lastIndexOf('/') + 1)
  return { name, args: words.slice(index + 1), bare: name === file }
}

type Lookup = (value: string) => boolean

// Zsh, Fish and Bash can change folder when only its path is typed. A path without a
// trailing slash could also be a script, so it has to be confirmed.
function jumps([path = '', ...rest]: string[], folder: Lookup) {
  if (rest.length || /[$*?{}[\]]/.test(path)) return false
  if (/^(?:~|-|\.{2,}|(?:\.\.\/)+\.\.|.*\/)$/.test(path)) return true
  return path.includes('/') && folder(path)
}

// CMD reads the letters before a slash or dot as the command, as in cd.. and dir/w. PowerShell
// defines cd.. and cd\ as well.
const glued = {
  cmd: /^\s*@?(cd|chdir|md|mkdir|rd|rmdir|dir|cls|type|copy|move|del|echo)(?=[/.])/i,
  powershell: /^\s*(cd)(?=\.\.|\/)/i
}

function classifyRecord(
  body: string,
  format: Format,
  installed: Lookup,
  folder: Lookup
): Pick<SafeEvent, 'command' | 'ai'> {
  const windows = format === 'cmd' || format === 'powershell'
  if (windows) {
    if (format === 'powershell') body = body.replace(/^\s*&\s+/, '')
    body = body.replaceAll('\\', '/')
  }
  const { groups, nested } = segments(body, format === 'fish')
  const calls = groups.map(executable)
  if (windows) {
    for (const call of calls) call.name = call.name.toLowerCase().replace(/\.(exe|com|cmd|bat|ps1)$/, '')
    const [, name] = glued[format].exec(body) ?? []
    if (calls[0] && name) calls[0].name = name.toLowerCase()
    // A bare drive letter switches to that drive.
    else if (calls[0] && /^[a-z]:\/?$/i.test(groups[0]!.join(' '))) calls[0].name = 'cd'
  } else if (groups[0] && jumps(groups[0], folder)) {
    calls[0]!.name = 'cd'
  }
  const { name = '', bare = false } = calls[0] ?? {}
  const ai = nested ? [] : calls.flatMap(recognizeAi)
  // A typed path may point at a private script that shares its name with an installed command.
  const safe = known.has(name) || (bare && /^[a-z\d][\w.+-]{0,13}$/i.test(name) && installed(name))
  return { command: safe ? name : null, ai }
}

export async function scanHistory(
  input: HistoryInput,
  emit: (event: SafeEvent, sourceIndex: number) => void
): Promise<ScanResult> {
  const stats: ScanResult = {
    unreadable: 0, sources: [], dated: 0, undated: 0, broken: 0, first: null, last: null
  }
  let order = 0
  const none = () => false
  const { installed = none, folder = none } = 'files' in input ? input : {}
  const files = 'files' in input ? input.files : [{ format: 'zsh' as const, lines: input }]
  for await (const file of files) {
    const source = { format: file.format, dated: 0, undated: 0, broken: 0 }
    stats.sources.push(source)
    for await (const row of decode(file)) {
      order++
      stats[row.kind]++
      source[row.kind]++
      if (row.kind === 'broken') continue
      const seconds = row.kind === 'dated' ? row.seconds : null
      if (seconds !== null) {
        stats.first = Math.min(stats.first ?? seconds, seconds)
        stats.last = Math.max(stats.last ?? seconds, seconds)
      }
      emit({ order, seconds, ...classifyRecord(row.body, file.format, installed, folder) }, stats.sources.length - 1)
    }
  }
  if ('files' in input) stats.unreadable = input.diagnostics.unreadable
  return stats
}
