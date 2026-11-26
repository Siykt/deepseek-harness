# 首次本地验证记录：2026-11-26

后续 Windows Actions 已完成全量构建和 EXE 启动验证，最新结果见 [WINDOWS-BUILD.md](WINDOWS-BUILD.md)。以下保留首次本地实现时的历史结果和阻塞。

基线 `4b399c39a6d1479cd84ca591b4d7c88e24d38a96`；本地分支 `feat/personal-learning-desktop`。macOS arm64，可读写本地文件系统。系统 Node `22.22.2`，为本项目下载并按官方 SHASUMS256 校验了本地 Node `24.22.3`，没有改全局软件。pnpm `11.28.5`。`DEEPSEEK_API_KEY` 是否存在的检查返回 false，未打印任何凭据。

| 实际执行 | 结果与范围 |
|---|---|
| `node --test apps/learning/tests/*.test.mjs`（Node 24） | **14 通过、0 失败**。存储/启动准备/真实 Loader mock 集成。 |
| `pnpm exec vitest run packages/core/tools/tests/tools.spec.ts packages/skill/skill/tests/skill.spec.ts` | **197 通过**，上游工具执行与技能回归。 |
| `pnpm exec vitest run apps/desktop/tests/project-manager.spec.ts apps/desktop/tests/development-state.spec.ts apps/desktop/tests/development-project.spec.ts` | **43 通过、1 跳过**，上游 Desktop 管理和开发状态回归。 |
| `pnpm install --frozen-lockfile` | 首次完整安装因 SheetJS CDN 连接超时失败。 |
| 排除 `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` 的过滤安装 | 成功；上游供应链检查通过、锁文件未改依赖版本。目的是运行 Host 集成测试；不是完整桌面依赖安装。 |
| `pnpm run build:artifacts` | **5 个 gate 通过、1 失败、2 跳过**。Native addon、Host Typert、Host 编译/打包等通过。Client compiler 因被排除的文档预览包依赖缺失失败，Client bundle/Web build 跳过。 |
| `pnpm run build:check` | 失败，Client 测试检查同样缺少文档预览依赖。不能宣称全量构建或全量类型检查通过。 |
| `pnpm run learning:desktop -- --prepare`，重复运行 | 成功生成隔离 Desktop profile、学习文件和原生学习会话配置；对应幂等行为也有测试。 |
| `pnpm run learning:desktop -- --skip-build` | 已实际尝试两次。首次下载 Electron 后退出；第二次上游开发项目准备明确报文档预览包缺少 `@deepseek-ai/schemastery`，要求完整 `pnpm install`。**未成功启动或目视验证 GUI**。 |
| `dsh --profile desktop --dump-config` | 上游明确拒绝：Desktop profile 由 Electron 专属管理。最终实现不以 CLI profile 替代 Desktop。 |
| `node --check` 核心新增模块，`git diff --check` | 通过。 |
| `pnpm exec oxlint apps/learning` | 上游默认忽略 `.mjs`，输出 No files found；**不算 lint 通过**。以 Node 语法检查、行为测试和复核为已有信号。 |

关键行为在真实 Loader 组合中验证：内置正向中文 policy 进入真实请求；原生 skill 工具可加载 teach；模糊输入发起首轮；学习证据可被原生工具读到；真实 executor 拒绝额外 scoped 工具；独立短测和暂停期间 adapter 调用计数不增加；恢复后请求继续；重启 Loader 后另一会话读取到之前的目标与证据；根树 dispose 后服务移除。模型仅换成确定性 mock adapter，未访问真实模型 API。

存储测试覆盖首次和重复启动、空 evidence 文件、未知保留、同消息去重、证据ID一致性、自述逐字引用、模型事实写入拒绝、辅助观察不升级掌握度、修正和逻辑删除依赖、投影损坏恢复、中断日志尾部恢复、已提交证据损坏拒绝、符号链接与外部路径拒绝、密钥脱敏、停学持久化、测验归属、非数值提交、重复提交、确定性正确/错误评分、两天/七天时间门槛、近迁移关联基线。

最终独立复核发现并修复了一项秘密检测缺陷：原实现只扫描前 4000 字符，长输入尾部的 key 可能进入模型；现扫描完整输入，证据截断限制单独处理。真实 Loader 回归用超过 4000 字符后附 `sk-...` 的消息断言零新增模型调用。修复后全部 14 项重新通过。

## 当前阻塞与下一步

1. SheetJS 官方 CDN 的锁定 tarball 下载反复超时。已尝试正常 pnpm、进程内代理配置、curl 断点和范围请求；所得临时文件不完整，未通过上游锁定 SHA-512，**未将其当成有效依赖或替换依赖版本**。安装检查没有被禁用或绕过。
2. 在该源可访问的环境运行完整 `pnpm install --frozen-lockfile`；重新运行 `pnpm run build`；使用教育启动器进入原生 Desktop。正常上游启动还可能下载/校验较大的 primary runtime。
3. 验证 GUI 首轮、自动会话选中、欢迎卡、原生命令交互、关闭重启、原生凭据设置、全量删除和 keyless/mock UI；这些尚未实机通过。
4. 有有效 key 后再做真实 `deepseek-flash` 教学/技能调用与零请求测验验证。未验证真实模型输出、提示词遵从、教学质量、学科评分质量、考试提分、Windows、冷启动应用包、签名/notarization 或安装器。

没有运行整个上游测试矩阵、覆盖率、签名发布或真实 API e2e。相关 keyless 回归已执行；全量构建失败及未验证项以上述事实为准。没有上传学习资料，没有提交或推送远程，没有全局安装。原始日志保存在本目录的 `verification/`；路径信息是本地测试路径，日志不含 API key。
