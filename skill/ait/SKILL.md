---
name: ait
description: 用户输入 /ait、$ait 或明确要求使用 AIT 时启用。用 Node ait-core 管理 chunk 级规格，编排讨论、设计、单文件生成、回执、受管验收与合入。
---

# AIT 规格驱动开发

按用户请求选择查询、开发或发布。开发沿用已授权范围，回退、删除和外部发布须有相应操作及范围的授权。`project-docs/docs`、`project-docs/versions` 和 `project-docs/.meta` 仅经受管接口修改，草稿和令牌文件置于受管目录外。

## 选择入口和格式

- AIT Skill 0.4.0 适配 `ait-core` 0.4.3，需要 Node.js >=22。始终以目标项目根为 cwd。已有项目优先用 `project-docs/.ait/ait-cli.cmd`（Windows）或 `project-docs/.ait/ait-cli`（POSIX）。首次入口从当前加载的 `SKILL.md` 绝对目录定位同目录 `bin/ait.cmd` 或 `bin/ait`，新项目按授权运行 `init --name <项目名>`。切换 Node 或包时，从新绝对入口显式执行 `init --refresh-wrapper`。
- 先用 `ait init --check` 读取 `data.ok/missing/project_model` 和可选 `wrapper_issue`，再用 `ait version status --capabilities` 核对能力位及 `data.capabilities.package_version`。`ait --version` 返回项目文档版。用 `ait version status <v>` 的 `graph_schema` 判定选定版格式。下文的 `ait` 均指所选实际入口。
- 项目为 `spec-evolution/1` 且有相应能力时使用演进接口。`ait-specgraph/2` 且 `direct_test_artifacts:1` 时使用直接 TEST 属主。Node `/1` 保留原图的测试 TDD。`legacy-v019` 按实际兼容入口讨论与写入，旧正文用 `--content-file`，与 `--content` 互斥。能力不足、来源损坏或参数被拒绝时报告原结果，禁止静默降级、绕过门禁或迁移。
- Python 历史项目由 Node 单向接管，保留历史且只用一套 writer，Python 反向读取无保证。wrapper 刷新与显式迁移、旧图承接见 [版本管理](references/version-manager.md)。安装、更新及原地 `node install.mjs --check` 见 [分发说明](README.md)。

CLI 的进度在 stderr，JSON 命令的 stdout 为单个结果信封，退出码 0/1 对应外层 `ok`。验收、核验和发布还须检查内层结果。`baseline-summary --format json` 取得 JSON，默认成功返回 YAML。

## 活动版示例

以订单费用为例，ID、版本、文件和命令参数取项目的真实值。已有活动版按 `phase` 接续。需要开版时用 `ait version create <v>`，核对 `based_on` 和 `graph_schema`。图运行项目未配置共享入口时，可在开版后按授权用 `ait acceptance set --runner-file <path>` 登记。每步按实际返回决定下一步，禁止预制整轮连跑脚本或擅自切换阶段。

1. **PRD 讨论** 从 `ait baseline-summary --scope prd --format json` 定位现行根，空基线使用规划的新根。用 `ait prd create "[PRD]-orders" --evolution-file prd-analyze.json` 获取讨论，将最初用户原话和完整现行 PRD 一起交给模型。同版每次 PRD analyze 和 apply 都逐字保留最初 `userRequest`，包括换行和空白，改成检查用语可能触发 `STALE_INPUT`。下层继承原话。优先沿用原故事和稳定 ID，例如对 `[PRD]-orders:total` 用 `modify` 替换过时条款并保留仍有效要求，角色与价值不能共用同一故事才 `add`。未改块和关系省略即保留，可用 `decisions:[]` 和空图差异承接讨论。使用 [PRD 模板](templates/TEMPLATE-PRD-AIT-DRAFT.md) 和 [差异 JSON 示例](references/new-model-format.md#整份需求与实际差异)。
2. **提交并确认 PRD** 每次 `create` 或 `fsd decompose` 先用 UTF-8 `--evolution-file <analyze.json>` 读完整讨论，再按同一目标、父锚点和选择范围传 `<apply.json>`。例如 `ait prd create "[PRD]-orders" --evolution-file prd-apply.json --context-token-file prd.token`。令牌文件为同次 `data.context_token` 原值单行，与 `--context-token` 二选一。分析省略令牌，禁止回显、提交或跨目标复用。`CONTEXT_TOKEN_STALE` 时重做讨论。模型模式按能力使用完整 `model_input.text` 一次，引用模式按 UTF-8 字节区间还原。检查 apply 接受实际差异或空差异后，执行 `ait prd confirm`，记录 `confirmed_batches`。
3. **FSD 模块、接口与验收设计** 用 `ait version status <v> --inspect` 和 `ait specgraph export --version <v>` 选择真实待办。对照 `required_decisions`、待办 `targets` 的 `ready/blocked_by/sources` 和 `upstream_changes`，匹配上层 `confirmed_batches`，先受理提供方。用 `ait fsd create "[FSD]-orders" --parent "[PRD]-orders"` 从完整 PRD 设计顶层模块。各具体功能单独选择 `decomposes` 或 `details`，如 `ait fsd decompose "[FSD]-orders:checkout" "[FSD]-orders-checkout"` 分解结算。后续入口均按上一步追加本次演进文件及令牌。

   按 [FSD 模板](templates/TEMPLATE-FSD-AIT-DRAFT.md) 的对外接口表格写可识别的调用签名、参数、返回、错误和行为，用实际图绑定提供与消费。在 FSD apply 中完成模块黑盒 `:TEST` 判据、唯一文件、覆盖和运行项。`/2` 的 TEST 终止分解，覆盖和运行经 `graph.tests.set` 登记，文件经 `graph.artifacts.set` 绑定。共享运行器模式下为必需运行项填写 `execution`。`required_test_targets` 指本文件可受理的 TEST，父 TEST 和直属前置只读。实际待办结清后，用 `ait fsd confirm --review-context` 取审阅来源和指纹。有必需审阅时用 `ait fsd confirm --review-file <review.json>`，其余按门禁执行 `ait fsd confirm`。
4. **TDD 文件与单测设计** FSD 确认后，用 `ait tdd create "[TDD]-order_total" --parent "[FSD]-orders:total"` 细化直属职责。新设计一个直属职责对应一份普通 TDD，既有合法多目标按原图处理并报告。按 [TDD 模板](templates/TEMPLATE-TDD-AIT-DRAFT.md) 使用已确认来源、父职责及真实接口。普通根和同文件的白盒 `:TEST` 各绑定自己的制品。提交前对照现行判据、覆盖、运行项和实际文件。模型讨论可查 `evolution.test_artifact`，`loaded` 时按 `content_ref` 读全文。按实际可受理目标推进，禁止自动重开上层。单测文件、覆盖和运行项随本层设计提交，待办结清后执行 `ait tdd confirm`。参见 [规格格式参考](references/new-model-format.md)。

## 逐文件生成、回执和正式验收

1. **隔离交付** TDD 确认后，从同版图 `metadata.artifact_binding` 取得实际 `chunk_id`，分别为需交付的普通文件、模块 TEST 与单测运行 `ait codegen prepare <ownerChunkId> --version <v>`。旧图用实际 `tdd_root`。核对 `bundle_path` 的 `bytes` 和 SHA-256，读完整正文并与实际版本、属主、`target_file` 和目标现状对照。支持模型模式时 `--content-mode model` 取载体的完整 `text` 一次交给 [隔离生成 agent](agents/codegen-generator.md)。大包分段读全。缺失、截断、损坏或目标不可读时停止。每次只写本次唯一目标，保留真实路径大小写。被测实现及其他文件仅作输入。
2. **回执核验** 字节稳定后由主编排者执行 `ait codegen receipt --generation-token <token>`。令牌只用于本次授权交付。变更使绑定失效时按实际属主重做。用 `ait codegen verify --version <v>` 核对 `enforcement/passed/findings`，`report` 下 `passed:true` 仍须逐项处置发现。
3. **正式确认及合入** 图运行模式从共享入口和本版图推导必需清单。用 `ait acceptance show` 只读核对 `layered.required_runs` 和覆盖缺项。正常只用 `ait version confirm <v>` 启动正式验收，核对 `acceptance.ran/passed/exitCode`、适用的 `layered.complete` 和逐项证据。`ran` 表示本次实际启动，整轮通过须看证据。独立 `acceptance run` 另计一轮，正常确认前无需预跑。新格式合入前从 `ait version status <v> --inspect` 核对 `confirmation.state` 为 `valid`，旧版按真实确认门禁，再执行获授权的 `ait version merge <v>`。

## 查询、接续与发布

- **进度** 用 `ait state --version <v> --format json` 和 `ait version status <v> --inspect` 查询三态、待办、确认、绑定和历史证据。`--save` 会写文件，`sync` 和 `reindex` 也是写入。参见 [ait-state](sub-skills/ait-state/SKILL.md)。
- **接续** 中断先等已启动工作结束，从 `--inspect` 或 `acceptance show` 核对逐项证据。修复原因后在同一项目根用原入口接续。同轮代码未变时承接已保存且有效的通过项，补失败、未完成和新解锁项。全部证据已保存时重试可 `ran:false,exitCode:null` 并完成确认。成功后主动再确认或产品、测试代码变化则从全量开始。参见 [ait-resume](sub-skills/ait-resume/SKILL.md)。
- **回退与发布** 整版和选定制品先用 `ait version revert <v> --preview`，制品另传 `--rollback-file <path>`。核对范围、双仓目标和预览指纹后，获授权才按相同范围改用 `--confirm` 执行，可附 `--expected-fingerprint <预览指纹>`。合入与发布是独立操作。获授权的 `ait push` 可先 `--dry-run`，实际先推宿主，再原子推文档和已登记标签。读取 `publication.complete` 和逐仓逐引用状态，报告部分成功。参数与证据见上方版本管理参考。

隔离生成由宿主派发。宿主实际映射工具参数、调用同步 `core.guard.evaluate({toolName,input})` 并执行 `block` 才能拦截。分别核实宿主发现加载、实际生成、工具拦截和验收运行，静态清单只用于确认资产。

诊断按需读 [Chunk 系统](references/chunk-system.md)、[Markdown 解析](references/chunk-parser.md)、[索引和图](references/index-system.md)、[合入引擎](references/merge-engine.md) 或 [系统概览](references/overview.md)。
