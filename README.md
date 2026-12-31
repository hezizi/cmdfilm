# 行影 · CmdFilm

行影是一款离线命令行工具。它从本机的 Shell 历史中统计常用命令、活跃天数和 AI 工具调用次数，还能在终端里逐幕放映你的年度报告。

支持 Zsh、Bash、Fish、PowerShell 和 Windows CMD。默认合并多个 Shell 的历史，所有数据只在本机处理。

## 安装

需要 Node.js 24.2 或更高版本。任选一种包管理器：

```sh
npm install -g @yuci/cmdfilm
pnpm add -g @yuci/cmdfilm
yarn global add @yuci/cmdfilm    # Yarn 1
```

不想全局安装时，可以直接运行 `npx @yuci/cmdfilm`、`pnpm dlx @yuci/cmdfilm` 或 `yarn dlx @yuci/cmdfilm`。Yarn 2 及以上版本没有全局安装，请用 `yarn dlx`。

## 快速开始

```sh
cmdfilm                   # 查看今天、本月和今年的概览
cmdfilm -i                # 进入探索首页，也可用 cmdfilm 2026 -i 指定年份
cmdfilm 2026              # 查看年度报告
cmdfilm 2026 -p           # 逐幕放映，空格继续，q 退出
cmdfilm --all --top 10    # 查看最常用的 10 个命令
cmdfilm --ai              # 查看 AI 工具调用统计
cmdfilm --shell bash      # 只看 Bash 历史
```

年报需要带时间戳的历史记录。用 `--doctor` 检查历史来源和时间戳，用 `--help` 查看全部选项。

也可以在源码目录直接运行 `node src/cli/main.ts`，无需安装依赖。

## 探索与放映

运行 `cmdfilm -i`，用方向键选择，回车进入，Esc 返回，q 退出。探索和放映共用同一次读取的历史。想用虚构数据体验，可以在源码目录运行 `node src/cli/main.ts 2026 -i -f tests/fixtures/annual.zsh_history`。

- **探索日历** 默认选中最近一个活跃日。左右换日，上下换周，Page Up / Page Down 换月，`[` 和 `]` 跳到相邻活跃日。回车查看当日首末记录时间和常用命令。
- **互动放映** 在「群像」和 AI 幕间前有机会猜一猜。上下选择，回车揭晓，再按回车继续。空格跳过。候选不足或第一名并列时会直接放映。
- **图表读数** 在月度和小时分布图中，按 `[` 或 `]` 移动三角指针，查看每个月或每个小时的准确条数。
- **中途探索** 放映中按 `c` 打开日历，按 `a` 选择 AI 搭档，按 `m` 打开首页。返回后可以从原处继续。按 `?` 查看放映快捷键。

交互需要至少 40 列、16 行的终端。管道、重定向、窗口过小或使用 `--plain` 时会输出静态文本。查看分享摘要时缩小到最低尺寸以下会直接退出，以免显示个人年报。如果历史全部缺少时间戳，直接运行 `cmdfilm -i` 仍可查看全部历史的排行、AI 统计和诊断。

## 许可证

[MIT](LICENSE)
