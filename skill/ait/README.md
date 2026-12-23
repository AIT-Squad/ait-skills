# AIT Skill — Node 分发与安装

本分发为 AIT Skill **0.4.0**，适配 **ait-core 0.4.3**，需要 Node.js 22 或以上版本。Skill 负责规格讨论、项目入口选择和隔离生成编排，core 负责受管文档、规格图、版本、回执、验收与 Git 合入。Skill 版本、core 包版本与项目文档版本各自独立。`ait --version` 返回项目文档版本，在项目根用 `ait version status --capabilities` 核对实际入口的 `data.capabilities.package_version` 及所需能力位，再用 `ait version status <v>` 核对所选版本的 `data.graph_schema`。

## 安装、更新、检查与卸载

从独立的分发源运行以下命令。将 `<skill-dir>` 指向宿主会加载的专用安装目录，避开用户主目录、卷根、分发源目录及其父子目录、项目与 Git 仓库。路径含空格时将整个路径引为一个参数。安装器在目标目录使用 `.ait-install.json` 记录受管资产与 SHA-256。

```text
node "<distribution>/skill/ait/install.mjs" install --prefix "<skill-dir>" --core-tarball "<absolute-path>/ait-core-0.4.3.tgz"
node "<distribution>/skill/ait/install.mjs" check --prefix "<skill-dir>"
node "<distribution>/skill/ait/install.mjs" update --prefix "<skill-dir>" --core-tarball "<absolute-path>/ait-core-0.4.3.tgz"
node "<distribution>/skill/ait/install.mjs" uninstall --prefix "<skill-dir>"
```

分发源的 `check --prefix` 只读检查目标。核对返回的 `installed`、`managed`、`valid`、`assetMismatches`、`skillVersion` 和 core 的 `version`。更新前比较受管资产的本地改动与额外添加的自定义文件，确认哪些内容需要保留。`assetMismatches` 只报告受管资产差异。更新用新分发替换整个安装目录，原目录连同自定义文件移入备份。

更新和卸载默认备份到 `~/.ait-skills-backups`。可以为 `update` 或 `uninstall` 传 `--backup-dir <dir>`，选择与目标同卷且位于安装树、分发源和宿主 Skill 搜索目录之外的路径。安装器通过移动目录保留原安装，跨文件系统的备份会失败。保留结果中的 `backup` 路径，待新安装及所需自定义内容核对完毕后再处理备份。

可识别的旧 Python AIT Skill 安装须显式替换。核对目标与同卷备份位置后执行下列命令，原目录会整体备份。

```text
node "<distribution>/skill/ait/install.mjs" update --prefix "<legacy-skill-dir>" --replace-legacy --core-tarball "<absolute-path>/ait-core-0.4.3.tgz"
```

已安装目录可从任意安全 cwd 调用其绝对入口，使用兼容的 `--check` 原地只读检查。旧脚本的 `--core-tarball` 入口也保留，只安装该目录的 core 依赖。管理受管资产的安装和更新使用前面的独立分发源。

```text
node "<absolute-skill-dir>/install.mjs" --check
node "<absolute-skill-dir>/install.mjs" --core-tarball "<absolute-path>/ait-core-0.4.3.tgz"
```

本地 tarball 的传递依赖仍可能由 npm 向配置的 registry 请求。离线安装前准备含所需依赖的 npm 缓存，可用 `npm_config_cache` 选定缓存位置，并设 `npm_config_offline=true`。分发不附带开发机缓存、临时 bundle、Python 运行时或宿主工具钩子。POSIX 下保留 `bin/ait` 的执行位。

## 初始化、接管与跨平台交接

从宿主实际加载的 `SKILL.md` 定位同目录的 `bin/ait.cmd` 或 `bin/ait`。在用户项目根运行命令，首次初始化使用该入口的绝对路径。

```text
Windows PowerShell  & "<absolute-skill-dir>\bin\ait.cmd" init --name demo
POSIX               "<absolute-skill-dir>/bin/ait" init --name demo
```

初始化后继续在项目根使用本机的项目 wrapper。本文其余的 `ait` 命令均指此入口，首次初始化或克隆时使用 Skill 绝对入口。

```text
Windows PowerShell  & .\project-docs\.ait\ait-cli.cmd <command>
POSIX               ./project-docs/.ait/ait-cli <command>
```

安装位置、core 或 Node 路径变更时，从项目根通过新 Skill 的绝对入口执行 `init --refresh-wrapper`。接管旧项目先执行 `init --check`，核对内层 `ok`、`missing`、`project_model` 与 `wrapper_issue`（若有），再显式刷新 wrapper。接管保留历史规格、图及 Git 记录，后续受管写入统一使用 Node。接管方向为 Python 到 Node，Python 读取 Node 扩展数据的兼容性没有保证。

跨机器以已完整确认、合入并发布的版本为交接点。交接方以 `ait push` 的结果核对宿主仓和文档仓发布情况。接手方安装本机 Skill 和项目依赖，在空的最终项目根调用 Skill 绝对入口执行 `clone <docs-url>`，随后在返回的 `data.directory` 中使用本机 wrapper。以 `ait version status <前版> --inspect` 核对文档和代码绑定，开下一版后核对返回的 `based_on`。已合入的共享运行器随文档仓取得，本机工具与数据按项目要求准备。历史验收证据按原运行环境解释，本机新版本以本次确认结果为准。

## 图驱动验收与验证入口

按 [主 Skill](SKILL.md) 逐层确认规格，从选定版本的实际图找到制品和 TEST 属主。其后逐文件读取完整交付包，核对字节和 SHA-256，由隔离生成 agent 修改唯一目标，目标稳定后由主编排者登记回执。用以下入口核对实际结果，分别执行并查看每步返回。

| 入口 | 核对内容 |
| --- | --- |
| `ait codegen verify --version <v>` | 查看本版回执及全部 `findings`，按当前门禁处理必需交付。 |
| `ait acceptance show` | 图运行模式用项目共享运行器和本版 `graph.tests` 推导清单。核对 `layered.required_runs`、文件与执行定义，并查明覆盖缺项。已有显式计划按项目实际格式查看。 |
| `ait version confirm <v>` | 正常交付由此启动正式验收。查看 `data.passed` 和 `data.acceptance`，按适用的 `layered.complete` 和每个必需项的有效证据核对整轮。`ran` 与 `exitCode` 描述本次启动，跳过执行本身不能计为通过。 |
| `ait version status <v> --inspect` | 合入前核对新格式的 `data.confirmation.state` 为 `valid`，可同时查看已保存的验收证据。 |
| `ait version merge <v>` | 在授权范围内合入并核对实际版本、文档提交、标签和警告。 |

`ait acceptance run` 用于明确需要的独立验收。正式确认有自己的验收轮次；正常流程按上表进入确认。

## 宿主集成与分发验证

- 状态与恢复指引分别在 [ait-state](sub-skills/ait-state/SKILL.md) 和 [ait-resume](sub-skills/ait-resume/SKILL.md)。[隔离生成 agent](agents/codegen-generator.md) 由宿主明确加载或注入，嵌套 agent 的发现以实际宿主为准。
- 宿主在工具执行前实际调用 `core.guard.evaluate({toolName,input})` 并执行 `block`，才具备自动拦截。分发的 Markdown 提供编排约束。
- Skill wrapper 默认使用自身的 `node_modules/ait-core/dist/src/bin.js`，可通过 `AIT_CORE_BIN` 显式覆盖。Claude 插件描述位于 `.claude-plugin/plugin.json`，Codex 类宿主按实际 Skill 搜索路径加载 `SKILL.md`。
- 分发仓的正式确认运行 `npm test`，入口为 `node --test tests/*.test.mjs`，覆盖分发资产、真实 CLI 生命周期和使用真实 core tarball 的离线安装、更新、失败保护及可恢复卸载。模板示例是流程输入，结果以正式确认保存的证据为准。
- 宿主发现、实际模型生成、工具拦截和 TEST 各看对应的运行证据。宿主发现可按宿主入口检查，如 Claude 的 `plugin validate` 或 Codex app-server 的 `skills/list`，并核对实际加载路径。Windows 的测试结果只适用于所运行环境，原生 macOS/Linux 的执行位和宿主接入需按实际环境验证。

## 参考与模板

- [references/new-model-format.md](references/new-model-format.md)
- [references/chunk-system.md](references/chunk-system.md)
- [references/chunk-parser.md](references/chunk-parser.md)
- [references/index-system.md](references/index-system.md)
- [references/version-manager.md](references/version-manager.md)
- [references/merge-engine.md](references/merge-engine.md)
- [references/overview.md](references/overview.md)

- [templates/TEMPLATE-PRD-AIT-DRAFT.md](templates/TEMPLATE-PRD-AIT-DRAFT.md)
- [templates/TEMPLATE-FSD-AIT-DRAFT.md](templates/TEMPLATE-FSD-AIT-DRAFT.md)
- [templates/TEMPLATE-TDD-AIT-DRAFT.md](templates/TEMPLATE-TDD-AIT-DRAFT.md)

## 恢复备份

以安装器返回的 `backup` 为原目录来源。恢复前确认原 prefix 当前不存在，再把完整备份移回原位置。安装失败时保留原始输出和 `backup`（若有），按实际定位检查 Node/PATH、npm 依赖、`CORE_INSTALL_FAILED`、`NOT_MANAGED` 或安装切换错误。
