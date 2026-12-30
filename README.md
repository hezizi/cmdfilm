# 行影 · CmdFilm

每一行命令，都是你留下的足迹。

行影从一份本地 Zsh 历史生成年度报告。平时运行 `cmdfilm` 看今天、本月和今年的概览。想回顾整年时，输入 `cmdfilm 2026`，或者加上 `-p` 逐幕放映。

v0.1 面向 macOS 和 Zsh，运行需要 **Node.js 24.2 或更高版本**。没有第三方运行时依赖。程序离线运行，不启动 Shell，不执行历史命令，不写缓存，也不改 Shell 配置。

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

先运行 `cmdfilm --doctor` 检查格式、时区、文件首末日期和时间戳覆盖情况。行影只读一个文件，依次考虑 `--file <path>`、当前进程能看到的 `HISTFILE` 和 `~/.zsh_history`。显式指定的文件不可读就报错。环境变量所指文件不存在时，才尝试默认文件。若 Zsh 没有导出自定义的 HISTFILE，可直接运行 `cmdfilm --doctor -f "$HISTFILE"`。

| 命令 | 可以看到什么 |
| --- | --- |
| `cmdfilm` | 今天、本月、今年的概览与今年 Top 5 |
| `cmdfilm --today` | 今日常用命令与小时分布 |
| `cmdfilm 2026` 或 `cmdfilm --year` | 指定年份或今年的完整静态年报 |
| `cmdfilm --all` | 全部有效记录、分年总量和无时间戳数量 |
| `cmdfilm -t 20` 或 `cmdfilm --top 20` | 前 20 个可识别主命令及占比 |
| `cmdfilm 2026 --heatmap` | 年度日历、连续活跃区间与月度分布 |
| `cmdfilm 2026 --ai` | AI 搭档、调用类型、活跃天数及月份 |
| `cmdfilm 2026 -s` 或 `cmdfilm 2026 --share` | 供截图使用的精简摘要 |
| `cmdfilm 2026 -p` 或 `cmdfilm 2026 --play` | 手动放映年报 |
| `cmdfilm -h` 或 `cmdfilm -v` | 帮助或版本，无需读取历史 |

每次选择一个时间范围和一个视图。单独使用排行、AI、日历、分享或放映时默认今年。排行与 AI 也可配合 `--today` 或 `--all`。诊断独立使用，可加文件和输出样式选项。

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

- 只统计文件里实际留存的逻辑记录。历史截断、去重、尚未写盘都会影响结果。Zsh 扩展历史按本地自然日分组，连续多行合为一条。损坏记录单列跳过。没有时间戳的记录只计入 `--all` 的频次，不能还原到某一天。可以用 `cmdfilm --all --top 20` 查看。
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

[开发计划与验收记录](docs/superpowers/plans/2026-12-30-cmdfilm-v0.1.md) · [产品设计讨论](cmdfilm-design-discussion.md)
