# Windows EXE：2026-11-26 交付记录

已在个人账户 **Siykt** 的 fork 构建完成；没有使用组织仓库。仓库 https://github.com/Siykt/deepseek-harness ，默认分支 `feat/personal-learning-desktop`，保留原上游 `master`。

- Windows x64 未签名便携版：`Personal-Learning-Agent-0.2.3-alpha.2-windows-x64.exe`。
- 大小：260,713,378 字节，约 249 MiB。
- SHA-256：`64faf8e65b05c2fb505c58b68c883604df00e67858938f1619befb6cf36ff495`。
- 构建源码提交：`ba690d01cb0bea0826e23afca18c759c06e282a4`。
- 构建和产物：https://github.com/Siykt/deepseek-harness/actions/runs/45844426028 。Artifact 名 `Personal-Learning-Agent-Windows-x64`，含 EXE 和 `.sha256` 文件，云端保留到 2026-12-10。
- 独立 Windows 启动验证：https://github.com/Siykt/deepseek-harness/actions/runs/45847530789 。

## 使用

在 Windows x64 上双击 EXE。程序包含 Electron、官方运行时和内置教育插件，不需要另装 Node/Python，也不需要配置 prompt、Skills、memory 或学习目录。首次对话仍需通过原生安全设置提供个人 DeepSeek API key，或继承 `DEEPSEEK_API_KEY` 环境变量；产物没有内置 key。

应用使用独立的 `Personal Learning Agent` userData，学习资料放在其 `student` 子目录。Desktop 首次启动自动初始化教育 profile、学习工作区、持久记录和原生学习会话。打开学习会话后可直接发一个科目、一题或“不知道从哪开始”。教学和独立测验的能力与权限限制见 README。

这是未签名的 portable EXE，没有官方自动更新服务配置，也没有发布到 GitHub Release。Actions artifact 到期后可以手动重新运行 `Build Personal Learning Desktop Windows EXE`。

## 实际验证

成功构建使用 GitHub 托管 `windows-2025` x64 runner。全量 `pnpm run build --profile local` 的 **10 个 gate 通过，0 失败、0 跳过**；教育版 **15 个测试通过**，包括真实 Loader mock、记录恢复、权限和测验边界。原生 primary runtime、精确生产包集合及 Windows portable EXE 均成功生成。

在另一台新的 GitHub 托管 Windows 机器下载并核验 EXE 后，实际启动便携程序。验证了进程持续运行、内置插件路径有效、五个学习文件生成、原生 `personal-learning-home` 会话生成。没有 API key，也没有真实模型请求。启动日志没有匹配到 fatal/startup failure/plugin tree 错误。

本地下载副本再次计算 SHA-256，与云端 `.sha256` 一致。尚未实测学生电脑上的图形交互、真实模型教学、真实提分效果、Windows 各版本兼容性或签名发布；启动验证不等于完整教学验收。

## 构建取舍和修复

复用原生 Desktop/Host 和上游 runtime/package-set 准备流程。教育插件与启动引导各自打成一个独立资源；打包版主进程在 Host 启动前初始化隔离学习 profile。GitHub 托管机器没有上游私有签名设备，所以用独立 portable 配置构建未签名 EXE。

首轮 45843132063 的完整构建、15 项测试和运行时准备成功，但包封装校验拒绝默认开发 build profile；改用上游未签名流程要求的 `local` profile 后，第二轮完整通过。没有删除或绕过该校验。

本地推送前全量检查曾因之前过滤安装留下的文档预览依赖缺失而失败；将相同源码树通过 Git Data API 提交到个人 fork，在 Windows CI 完整安装后重跑全量构建检查，成功后才继续打包。工作区及公开仓库没有 API key、学生学习目录或本地验证日志。后续提交仅补充启动验证流程和文档，不改变上述 EXE 的程序代码。
