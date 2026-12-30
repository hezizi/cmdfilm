# 行影 · CmdFilm

行影是一款离线命令行工具。它从本机的 Shell 历史中统计常用命令、活跃天数和 AI 工具调用次数，还能在终端里逐幕放映你的年度报告。

支持 Zsh、Bash、Fish、PowerShell 和 Windows CMD。默认合并多个 Shell 的历史，所有数据只在本机处理。

## 快速开始

需要 Node.js 24.2 或更高版本。在项目根目录直接运行，无需安装依赖。

```sh
node src/cli/main.ts                   # 查看今天、本月和今年的概览
node src/cli/main.ts 2026              # 查看年度报告
node src/cli/main.ts 2026 -p           # 逐幕放映，空格继续，q 退出
node src/cli/main.ts --all --top 10    # 查看最常用的 10 个命令
node src/cli/main.ts --ai              # 查看 AI 工具调用统计
node src/cli/main.ts --shell bash      # 只看 Bash 历史
```

年报需要带时间戳的历史记录。用 `--doctor` 检查历史来源和时间戳，用 `--help` 查看全部选项。
