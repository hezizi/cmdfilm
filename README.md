# 行影 · CmdFilm

CmdFilm 把你的 Shell 历史做成一份能在终端里放映的年度报告。你可以查看常用命令、活跃日历和 AI 工具使用情况，也能导出一张年度海报。所有数据都在本机处理。

![CmdFilm 使用虚构数据演示年报放映、活跃日历、作息曲线和导演模式](https://raw.githubusercontent.com/hezizi/cmdfilm/main/assets/cmdfilm-demo.gif)

## 快速体验

需要 Node.js 24.2 或更高版本。演示使用虚构数据，不读取你的命令历史。

```sh
npx @yuci/cmdfilm --demo
```

## 查看自己的年报

```sh
npm install -g @yuci/cmdfilm

cmdfilm                   # 打开首页
cmdfilm --plain           # 用纯文本查看今天、本月和今年的概览
cmdfilm 2026 -p           # 放映 2026 年报，可替换年份
cmdfilm 2026 --export png # 保存年度海报
cmdfilm --all --top 10    # 查看全部历史中最常用的 10 个命令
cmdfilm --ai              # 查看 AI 工具调用统计
cmdfilm --help            # 查看全部选项
```

在首页用方向键选择，按回车进入。放映时按空格继续，按 `?` 查看帮助，按 `q` 退出。

年报需要带时间戳的历史记录。如果看不到年报，运行 `cmdfilm --doctor` 检查历史文件和时间戳。

## 年度海报示例

下图用虚构数据生成。点击图片可查看 1080 × 1920 的原图。

<a href="https://raw.githubusercontent.com/hezizi/cmdfilm/main/assets/cmdfilm-2026.png">
  <img src="https://raw.githubusercontent.com/hezizi/cmdfilm/main/assets/cmdfilm-2026.png" width="360" alt="CmdFilm 导出的 2026 年度海报，展示 8417 条命令、月度山脊、作息表盘、每日热力图和成就徽章">
</a>
