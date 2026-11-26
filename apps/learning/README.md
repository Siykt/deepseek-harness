# Personal Learning Agent：dsh Desktop 教育版 MVP

已有 Windows x64 未签名便携 EXE，构建、下载和启动验证见 [WINDOWS-BUILD.md](WINDOWS-BUILD.md)。源码仍可作为本地 Desktop 开发版扩展使用。保留官方 Electron 界面、Desktop Host 和原生插件装配；没有启动另一个 Web 产品。代码在 `apps/learning/`，根命令为 `pnpm run learning:desktop`。

官方上游：https://github.com/deepseek-ai/deepseek-harness 。本地基线 `4b399c39a6d1479cd84ca591b4d7c88e24d38a96`，根包和 Desktop 版本 `0.2.3-alpha.2`，MIT（保留仓库 LICENSE）。本地分支 `feat/personal-learning-desktop`；未创建用户 GitHub fork，未推送、发布或修改任何远程。官方 API 更新文档 https://api-docs.deepseek.com/updates/ 在 2026-11-26 核实模型名 `deepseek-flash`；默认复用原生 `deepseek-official` 路由和凭据发现。

## 运行

开发者首次准备：Node `^24.22.3 || >=26.13.1`、pnpm `11.28.5`。运行项目内命令，不安装全局软件：

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm --filter @deepseek-ai/dsh-desktop exec install-electron
pnpm run learning:desktop
```

后续已有成功构建时用 `pnpm run learning:desktop -- --skip-build`。这个命令进入上游 `start:desktop`；首次运行默认使用 `dev:desktop` 构建。上游 Desktop 会准备锁定的 Node/Python/Office primary runtime，可能下载较大资源。`pnpm run learning:desktop -- --prepare` 只初始化，不启动 GUI。CLI 的 `dsh --profile desktop` 被上游禁止，这是原生 Desktop 的正常限制，不能用它替代 Electron 启动。

本机曾因 SheetJS CDN 下载超时而无法完成全量依赖和桌面构建，详见 `TEST-RESULTS.md`；以上是完成依赖后的运行步骤，不表示本机已通过 GUI 验证。

密钥由家长/部署者一次性通过环境变量 `DEEPSEEK_API_KEY` 或教育版 Desktop 原生安全设置提供。不要把密钥发到聊天。`config.example.env` 只有变量说明。没有 key 时仍能做本地初始化和 mock 测试；真实教学需要有效凭据。教育版使用独立凭据文件，不复制个人普通 dsh 的凭据。操作系统凭据保护和 API 服务端政策遵循上游；本插件不保存环境变量值。

启动器自动建立 `.learning-desktop/`：独立 Harness home、Desktop profile、浏览器数据、学习工作区和学习日志；同时配置稳定的原生学习会话。学生在桌面中打开学习会话，发一个科目、一题或“不知道从哪开始”，即可进入学习，不需要写 prompt、放 Skills 或创建 memory 文件。欢迎说明由程序生成；教学内容由模型生成。首次 GUI 的自动选中行为尚待实际验证。

`DSH_LEARNING_HOME` 可指定空的独立目录。已有非教育版目录会被拒绝；正常再次启动保持学习证据。教育版拥有自己的配置补丁，每次启动重新生成。插件会关闭仓库 AGENTS 自动读取和文件系统技能发现；教育策略随程序加载。

## 学生操作

| 操作 | 输入 |
|---|---|
| 自然开始 | 不知道从哪开始 / 数学 / 一道题的文字 |
| 改学习目标 | `/learn goal 我想先补函数` |
| 查看记录 | `/learn records` |
| 修正记录 | `/learn correct 记录ID 修正文字` |
| 移除记录 | `/learn delete 记录ID` |
| 暂停 | `暂停` 或 `/learn pause` |
| 恢复 | `/learn resume` |
| 独立短测 | `/learn test` |
| 提交 | `/learn submit 12` |
| 取消并回到教学 | `/learn cancel` |
| 延迟验证 | 基线两天后 `/learn test delayed` |
| 近迁移验证 | 基线七天后 `/learn test transfer` |

独立短测目前只覆盖二次函数的导数求值；迁移题改用切线斜率表述，只能说明近迁移。题目由程序随机生成并确定性评分，答案存放在学习日志中，但所有模型可读视图都排除答案。测验开始前要求所有学习会话空闲；测验进行时 pre-step 拒绝模型请求，执行 guard 同时拒绝工具调用。程序命令显示题目与反馈，提交后恢复普通教学。取消不计独立成绩。

“应用内独立”不代表监考：不能阻止学生用其他应用、他人帮助或手动查看本地日志；外部辅助一直标记未知。任何 AI 生成的其他学科评价只作辅助观察，不能写成程序确认的独立成绩。一次正确仅标记 provisional，不宣称稳定掌握；延迟与迁移日期是计划，真正作答才产生新证据。

## 持久数据和权限

`evidence.jsonl` 是权威追加日志，包含版本、顺序、前序哈希、时间和证据ID。`profile.json`、`state.json`、`mastery.json`、`review.json` 是带 revision 的可恢复投影。每次事务重放日志；先追加并 fsync，再逐文件原子替换投影。断电可能留下不同 revision 的投影，重启从日志重建；读模型也直接重放权威日志。未换行的中断尾部保存在 `recovered-tail.txt` 后截掉；已提交行损坏会明确停止。锁保护跨进程写入，死亡进程的锁可回收。快照临时文件是可删除的残留，完整删除会一起移除。

学生输入自动记录为自述证据；模型记录需引用真实学生输入ID，自述须逐字引用，假设/计划/辅助观察保持不同类别。程序测验单独生成事实事件和掌握证据。修正追加事件，移除保留审计墓碑并撤销直接依赖的当前判断。学生自述、模型判断、计划和测试结果不会混合为同一种“已学会”。

使用原生 system prompt、skills、tool registry、monotonic guard、agent/pre-step、commands 和 Session 日志。六项技能注册到原生 catalog，按需用原生 `skill` 加载。模型只获 `learning_read`、`learning_record`、`skill` 三项能力；guard 在真实 executor 内再次检查，可拒绝后来添加的 scoped 工具。没有 shell、任意文件读取、远程上传、MCP、自我安装插件或 subagent 的模型执行能力。没有向量库，也没有重写前端或 agent loop。

此权限限制针对模型工具，不是整个 Desktop 或操作系统的文件沙箱。学生本人仍可使用原生文件浏览、设置和插件管理；安装任意第三方插件可改变信任边界。符号链接及硬链接文件会拒绝；不防同一 OS 账户下恶意进程抢占路径的所有 TOCTOU 情况。日志哈希用于发现损坏，不防有本地写权限者重算哈希伪造历史。

## 隐私、修正与删除

默认关闭会话遥测、Desktop 产品分析与个性化推荐。学习文本与教学历史保存在教育版目录内。真实模型请求会把当前学习上下文与必要聊天内容发送给已配置的官方 API；没有实现完全离线的教学模型。插件没有自动上传学习资料或搜索工具；上游 Desktop 自身的更新检查与依赖下载仍有网络请求。

仅记录与学习有关的内容，避免身份证号、学校账号、姓名和家庭隐私。输入中常见 API key/token/password 以及当前环境密钥会被学习日志脱敏；检测到可识别的密钥时，本轮模型请求会被拦截。这不是通用秘密检测器。原生 inbox/聊天日志可能已记录用户粘贴的原文，因此泄漏后仍应撤销密钥并删除该聊天。

`delete` 是逻辑移除：审计日志和已有聊天中的旧内容仍在，修正也不追溯抹除已发送的模型上下文。需要彻底删除时退出教育版，然后执行：

```sh
pnpm run learning:desktop -- --erase --confirm-erase
```

它只删除带本项目所有权标记的独立目录，包括学习日志、教育版原生会话、浏览器数据和该目录内凭据。检查到启动器仍在运行会拒绝删除。不会删除个人普通 dsh 数据、导出的文件、备份或 API 服务端已接收的内容。不使用普通 dsh 界面之外直接冷启动生成的 Harness Dev.app，以免绕过教育启动器的生命周期管理；本机 GUI 冷启动未验证。

## 开发验证与移植

纯存储/启动准备测试不需要模型或依赖构建：

```sh
node --test apps/learning/tests/store.test.mjs apps/learning/tests/launch.test.mjs
```

真实 Loader mock 集成测试需要成功生成 Host 库（至少 `build:artifacts` 的 Host compiler/bundle 阶段）：

```sh
node --test apps/learning/tests/loader.test.mjs
```

该集成测试启动真实 Cordis Loader、agent loop、原生工具执行器、技能和命令；仅模型 adapter 替换为 mock。用计数断言测验和暂停阶段零新增模型调用，并验证 scoped 越权工具也不能执行。测试不是教学有效性试验。

移植时在同一上游基线上应用交付补丁，或复制 `apps/learning/`、根命令、锁文件 importer 和 gitignore 项；换上游版本后重新检查这些原生接口。无需发布 npm 或 GitHub。此 MVP 不包含签名、notarization、可分发安装器、图片/OCR 导入、通用题库、教师校准、稳定掌握判定、自动通知或真实教育效果验证。

## Windows GitHub Actions 包

教育版个人 fork 的 `Build Personal Learning Desktop Windows EXE` 手动流程使用 GitHub 托管 Windows x64 机器。生成未签名 portable EXE 与 SHA-256 文件，作为 Actions artifact 保存 14 天，不创建 Release，不使用组织仓库或签名秘密。安装包内置独立学习插件与启动引导，使用应用专属 userData/student 目录自动初始化。首次使用仍需在原生安全设置中提供个人 API key。

该教育版 EXE 没有官方自动更新或强制更新服务配置，不应混同官方签名版本。Windows 可能对未签名应用显示来源提示；本项目不绕过系统检查。
