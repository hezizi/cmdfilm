# 行影 · CmdFilm

每一行命令，都是你留下的足迹。

行影合并本机的 Zsh、Bash、Fish、PowerShell 和 Windows CMD 历史，生成命令排行和年度报告。平时运行 `cmdfilm` 看今天、本月和今年的概览。想回顾整年时，输入 `cmdfilm 2026`，或者加上 `-p` 逐幕放映。

运行需要 **Node.js 24.2 或更高版本**。没有第三方运行时依赖。程序离线运行，不启动 Shell，不执行历史命令，不写缓存，也不改 Shell 配置。

## 先试一段虚构历史

在仓库根目录使用 pnpm 安装开发依赖并构建。以下演示只读取随仓库提供的样本。指定上海时区是为了让样本的跨年边界一致。

```sh
pnpm install --frozen-lockfile
pnpm run build
TZ=Asia/Shanghai node dist/cli/main.js 2026 -f tests/fixtures/annual.zsh_history
TZ=Asia/Shanghai node dist/cli/main.js 2026 -p -f tests/fixtures/annual.zsh_history
```

样本在 2026 年有 8 条命令、3 个活跃日，git 占 37.5%。「幕间 · 新的搭档」里有 3 条 AI 调用，分布在 2 天。

## 本地安装

可以直接使用 `node dist/cli/main.js` 代替下面的 `cmdfilm`。如需短命令，构建后可以把本地包安装到自选目录。下面的 PATH 只对当前终端生效，无需全局安装或发布。

```sh
npm pack --offline --ignore-scripts
npm install --offline --ignore-scripts --no-audit --no-fund --prefix "$HOME/.local/cmdfilm" ./cmdfilm-0.1.0.tgz
export PATH="$HOME/.local/cmdfilm/node_modules/.bin:$PATH"
cmdfilm --help
```

## 查看自己的记录

运行 `cmdfilm --doctor` 可以查看读到了哪些 Shell 的历史、每份历史的时间戳覆盖情况和本地时区。诊断不会显示文件路径或原始命令。

行影参考 `SHELL` 或 `ComSpec` 判断优先检查的 Shell，同时查找已导出的 `HISTFILE` 和下表中的可读文件。它会检查文件开头最多 64 行的格式特征，并用文件名和 Shell 信息辅助识别。多个路径指向同一个文件时只读一次。不同文件中的相同命令分别计数，备份副本也会重复计入。

| Shell | 自动查找的历史 | 日期信息 |
| --- | --- | --- |
| Zsh | `~` 和 `$ZDOTDIR` 下的 `.zsh_history`、`.zhistory`、`.histfile` | 扩展历史的时间戳 |
| Bash | `~/.bash_history` | 以 `#` 开头的时间戳行 |
| Fish | `~/.local/share/fish/fish_history`，支持 `XDG_DATA_HOME` 和已导出的 `fish_history` 会话名 | `when` 字段 |
| PowerShell | PSReadLine 的 `ConsoleHost_history.txt` 和 `Visual Studio Code Host_history.txt`，目录见下文 | 按无时间戳处理 |
| CMD | 手动保存到用户目录的 `.cmd_history` | 按无时间戳处理 |

Windows 上优先使用 `%USERPROFILE%`，同时检查 Git Bash 单独设置的 `HOME` 下的 Bash 和 Zsh 历史。PowerShell 会查找 [PSReadLine 默认目录](https://learn.microsoft.com/en-us/powershell/module/psreadline/set-psreadlineoption#-historysavepath) `%APPDATA%\Microsoft\Windows\PowerShell\PSReadLine`，也兼容 `%APPDATA%\Microsoft\PowerShell\PSReadLine`。未设置 `APPDATA` 时使用用户目录下的 `AppData\Roaming`。macOS 和 Linux 则使用 `$XDG_DATA_HOME/powershell/PSReadLine` 或 `~/.local/share/powershell/PSReadLine`。

如果 PowerShell 自定义了历史文件位置，可以直接读取当前配置的文件。

```powershell
cmdfilm --doctor --shell powershell -f (Get-PSReadLineOption).HistorySavePath
```

```sh
cmdfilm --shell bash                  # 只看 Bash
cmdfilm --shell fish 2026             # 只看 Fish 的 2026 年
cmdfilm --shell pwsh --all --ai       # pwsh 也可写作 powershell
cmdfilm -f ./backup                   # 只读这份文件，自动判断格式
cmdfilm -f ./backup --shell bash      # 强制按 Bash 解析
```

已导出的 `HISTFILE` 会先按内容识别格式，再按 `--shell` 筛选。指定 `-f` 后只读该文件，无法读取时会报错。自定义路径未导出时，可以在 Bash 或 Zsh 中使用 `cmdfilm -f "$HISTFILE"`。如果文件没有时间戳，无法判断格式，可以同时指定 `--shell`。

### 让历史带上时间

年报、日历和小时分布都需要时间戳。Zsh 和 Bash 默认可能不记录时间，可以自行在启动文件中开启，然后打开新终端。行影不会替你修改配置。

```sh
# Zsh，设置了 ZDOTDIR 时写入 $ZDOTDIR/.zshrc，否则写入 ~/.zshrc
setopt EXTENDED_HISTORY

# Bash，写入 ~/.bashrc（macOS 的登录 Shell 通常读取 ~/.bash_profile）
HISTTIMEFORMAT='%F %T '
```

开启时间戳前，建议先备份历史文件。没有时间戳的旧命令无法恢复真实执行时间。Bash 追加新记录时通常会保留旧记录原样，但重写历史文件（例如执行 `history -w`）时可能给旧命令补上时间戳。Zsh 重写历史时也可能出现这种情况，导致某一天的命令数偏高。

### Windows CMD

CMD 的 [doskey /history](https://learn.microsoft.com/windows-server/administration/windows-commands/doskey) 能列出当前控制台内存中的命令。在 CMD 中运行下面的命令即可查看本次会话，管道输入会优先于保存的文件。

```bat
doskey /history | cmdfilm --shell cmd
doskey /history | cmdfilm --shell cmd --ai
```

要与其他 Shell 一起统计，可以在退出前将记录保存到 `%USERPROFILE%\.cmd_history`。行影下次启动会自动读取它。导出文件包含原始参数，可能有敏感信息。已关闭且未保存的会话无法恢复。

### 常用命令

| 命令 | 可以看到什么 |
| --- | --- |
| `cmdfilm` | 今天、本月、今年的概览与今年 Top 5。全部记录都缺少时间时显示全历史排行 |
| `cmdfilm --today` | 今日常用命令与小时分布 |
| `cmdfilm 2026` 或 `cmdfilm --year` | 指定年份或今年的完整静态年报 |
| `cmdfilm --all` | 全部有效记录、分年总量和无时间戳数量 |
| `cmdfilm -t 20` 或 `cmdfilm --top 20` | 前 20 个可识别主命令及占比 |
| `cmdfilm 2026 --heatmap` | 年度日历、连续活跃区间与月度分布 |
| `cmdfilm 2026 --ai` | AI 搭档、调用类型、活跃天数及月份 |
| `cmdfilm 2026 -s` 或 `cmdfilm 2026 --share` | 供截图使用的精简摘要 |
| `cmdfilm 2026 -p` 或 `cmdfilm 2026 --play` | 手动放映年报 |
| `cmdfilm -h` 或 `cmdfilm -v` | 帮助或版本，无需读取历史 |

每次选择一个时间范围和一个视图。单独使用排行、AI、日历、分享或放映时默认今年。全部记录都缺少时间时，排行和 AI 默认展示全部历史。排行与 AI 也可配合 `--today` 或 `--all`。诊断独立使用，可加文件和输出样式选项。

### 放映与终端适配

封面等待按键，随后从「第一帧」到「最后一帧」。进度只计算本次出现的章节，章内页数随窗口变化。没有可识别的 AI 调用时跳过幕间。只有连续两个已结束、覆盖完整的月份中 npm 与 pnpm 记录数出现明确反转时，才展示「转场」。

| 按键 | 行为 |
| --- | --- |
| 空格、Enter | 开始、补全正在展开的图表，或在画面停稳后翻屏 |
| ←、→ | 直接到上一屏或下一屏 |
| ↑、↓ | 切换章节 |
| Home、End | 前往序幕或尾声 |
| `r`、`?` | 重播本屏动画、开关帮助 |
| Esc、`q` | Esc 先关闭帮助，否则退出。q 直接退出 |

放映要求输入和输出都连接交互终端，窗口至少 40 列、16 行。条件不足、缩小到下限以下或使用 `--plain` 时，改为静态纯文本。管道与重定向默认纯文本。`--no-color` 保留图形和按键。日历中 `░▒▓█` 表示由少到多，`·` 表示文件首末日期之间没有记录，`×` 表示覆盖范围外，`+` 表示未来。纯文本列出有记录的日期与条数。

### 数字代表什么

- 只统计文件里实际留存的逻辑记录。历史截断、去重、尚未写盘都会影响结果。有时间戳的历史按本地自然日分组。Zsh 续行、Bash 时间戳之间的多行命令、Fish 转义换行和 PowerShell 反引号续行按一条统计。损坏记录单列跳过。没有时间戳的记录只计入全部历史的频次，不能还原到某一天。可以用 `cmdfilm --all --top 20` 查看。
- `git status && pnpm dev` 给 git 记一条。无法确认的主命令归入「其他」，计入总量和占比分母，不参与排名与不同命令数。活动天数按日期去重。首末时间仅代表留存的记录，无法说明命令是否成功、工作时长或生产力。
- AI 统计识别 Codex、Claude Code、Gemini CLI 和 Pi 的明确调用，过滤已知帮助、登录、安装等操作。支持简单前缀、管道与 `&&`。`codex && claude` 在主报告算一条，在幕间可算两条调用表达式，同一天只算一个相伴日。裸 `pi`、别名、复杂嵌套不猜测。命令名冲突和工具参数变化仍可能造成误判。
- 使用哪个终端应用并不决定统计结果。关键是相关命令是否写入所选文件。直接打开图形应用、在应用内对话或在其他独立历史中运行的命令都不会自动出现。行影不查看 AI 工具目录，也不能统计会话时长、Token 或费用。

### 分享前请查看画面

个人报告只展示允许的命令名，不回显原始命令、参数、路径、提示词、凭据或会话 ID。`--share` 进一步限制为年度总量、活跃天数、最长连续天数、日历、常见公开命令前五和可选 AI 天数。它不生成文件、不上传内容。**活动日期与频次仍可能透露个人习惯。** 截图前也请检查终端提示符和周围内容。

### 开发与验证

```sh
pnpm run check
pnpm run build
pnpm run test
```

测试使用虚构记录。完整测试会重新编译本地入口，并在隔离 HOME 下验证命令行行为。单独运行端到端用例前先构建，再执行 `pnpm run test:one tests/e2e.test.ts`。正常或空结果返回 0，文件或运行错误返回 1，参数错误返回 2，放映时 Ctrl+C 返回 130。
