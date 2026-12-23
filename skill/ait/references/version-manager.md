# 版本生命周期与门禁

本文适用于 AIT Skill 0.4.0 与 ait-core 0.4.3。命令示例中的 `ait` 指项目本地 wrapper。规格、图和版本进度通过受管命令更新。

## 识别版本与查询进度

- `ait version status --capabilities` 读取安装包的 `data.capabilities.package_version`、有效治理策略、能力和适用的迁移预检。包支持 `direct_test_artifacts:1` 和 `graph_test_execution:1` 后，还须确认所选版本的实际 `graph_schema`。
- `ait version status <v>` 查看 `phase`、`working`、`staged`、`committed`、`by_action` 和适用的 `graph_schema`。`ait version status <v> --inspect` 只读查询确认状态、双仓绑定、实际待办和适用的审阅与验收证据。仅在需要审阅正文时加 `--include-review-context`。旧记录缺少的可选字段按原记录解释。需要项目概况时用 `ait state`。
- `ait version create <v>` 建立唯一活动版本，普通开版继承当前生效的合入基线及其图格式。`based_on` 由 AIT 返回。合法的 `ait-specgraph/1` 继续使用实际测试 TDD 根，`ait-specgraph/2` 由普通 TDD 根、FSD TEST 和 TDD TEST 分别持有唯一文件。规格流程按版本实际协议区分 `spec-evolution/1` 和 `legacy-v019`。已合入的旧版本按原图和当时证据只读查询。
- 转换旧 Node 图或接管 Python AIT 基线须从无活动版本且预检 `eligible:true` 的状态显式开版。`ait version create <v> --migration-file <JSON>` 使用 UTF-8 对象 `{"protocol":"spec-migration/1","baselineFingerprint":"<预检实际指纹>"}`。按讨论返回的真实旧来源处置，转换成功合入才提升新格式基线。Python 项目由 Node 单向接管，保留旧历史，通过当前安装的 Node 入口运行 `ait init --refresh-wrapper` 更新项目 wrapper。Python 反向读取 Node 新记录无兼容保证。

## 逐层提交、审阅与重开

```text
empty → prd-creating → prd-confirm
      → fsd-creating → fsd-confirm
      → tdd-creating → tdd-confirm → merged
```

每层 `confirm` 核对受理记录与当前待办并冻结本层，开放下一层。是否可承接既有下层确认由 AIT 核对本版有效受理和确认记录。`confirmed_batches` 记录确认的实际变更批次，无新增批次时为 `[]`。`committed` 只表示规格已锁定。最终确认有效性另见 `--inspect` 的 `data.confirmation.state`，`valid` 才可合入。`version commit <v>` 仅提交剩余可提交的规格，逐层确认后通常无需调用，空提交返回 `COMMIT_EMPTY`。

1. **PRD** 使用现行唯一 PRD 根执行 `prd create <根ID> --evolution-file <JSON>`。`spec-evolution/1` 的 `kind:"analyze"` 传入用户原话 `userRequest`，完整读取整份现行 PRD 的 `background` 和 `evolution.sources`，包括选择引用或模型载体时的完整正文。apply 沿用原话、同一根及当次 `context_token`。变化的条款沿用原 ID 提交完整 `modify`，独立新条款才 `add`，其他条款和关系继承。确无差异时提交 `decisions:[]` 和各数组为空的完整 `graph`。仅有关系变化时提交实际图差异。完成本层实际待办后执行 `prd confirm`。
2. **FSD** 以已确认的完整 PRD 讨论顶层设计，以确认来源、实际父职责、目标原文和所需接口讨论下层。读取同版图，使用 `fsd create` 和 `fsd decompose` 逐层处理模块。`/2` 的具体职责分别选择 `decomposes` 或 `details`，模块自己的黑盒 TEST 和文件绑定随 FSD 设计确认。完成本层待办后，用 `fsd confirm --review-context` 只读取得完整接口审阅依据，按实际目标、来源指纹、判据、场景和锚点审阅。需要提交时以 `fsd confirm --review-file <JSON>` 登记匹配当次 `request_fingerprint` 的结论并确认。只读审阅调用本身不冻结 FSD。
3. **TDD** 以真实 `details`、已确认来源和接口逐文件用 `tdd create` 处理直接实现职责。`/2` 确认普通文件和各自单测的唯一属主，旧图沿用实际普通或测试 TDD 根。共享运行器模式下，FSD 和 TDD 分别收口本层 TEST 的运行定义。完成实际待办再 `tdd confirm`，随后为各有效目标独立准备交付。

下层讨论继承原始诉求。用 `--inspect` 的 `data.evolution.pending` 按 `layer`、`root_id`、`file` 选取真实范围，并核对 `pending_origins`。有 `targets` 时按目标判断 `ready` 和 `blocked_by`，先处理实际提供方，再重新获取其余目标的讨论。依据 `source_id`、`batch_id`、`confirmation_id` 对照已确认来源。仍适用的设计用当次讨论令牌提交空差异承接。`IMPACT_UNRESOLVED` 按实际来源处理。

`spec-evolution/1` 的 `prd/fsd/tdd revert` 可从所选层已确认或更后面的未合入阶段重开该层为 `*-creating`。保留当前规格正文，失效受影响的下游设计、生成或复用、TEST 和最终确认。按真实待办重新讨论、受理和确认。合法旧格式沿用原流程，`legacy-v019` 允许其旧正文选项（如 `--content-file`）与显式 `--skip-context`，层重开须位于本层 `*-confirm`。`spec-evolution/1` 的写入使用 analyze/apply 和当次令牌。

## 按图运行 TEST

在采用共享运行器的 `/2` 活动版，用 `ait acceptance set --runner-file <JSON>` 保存项目级 `ait-test-runner/1` 配置。当前版清单从有效图的 TEST、唯一绑定文件、运行项及项目配置自动推导。`ait acceptance show` 只读查看 `layered.required_runs`、`plan`、`uncovered_runs` 和 `evidence`。配置可在图绑定齐全前保存。必要定义缺失时 `plan` 可为 `null`，最终确认会通过 `ACCEPTANCE_PLAN_REQUIRED` 的 `details.issues` 定位缺项。

- `file` 用 `{file}` 运行整文件。单项分组用 `group` 的 `{file}` 和 `{group}` 或 `{groupPattern}`，须配置 `list`。同一个 TEST 声明多个必需项时用 `session` 和 `{file}`，每次仅为有可执行项的属主文件启动一个会话，同轮只剩一项也沿用会话。运行模板用参数数组，路径相对项目根，独立占位符按参数原样替换。
- 图中的 `runs[].execution` 定义 `select` 为 `"file"` 或 `{"group":"<实际组>"}`，可加 `after`、命名 `prepare` 和 `timeoutMs`。`after` 合并到从直属单测 `unit_targets` 和直接子模块 TEST `child_tests` 推导的前置。准备及直接前置均须实际通过并保存结果，后继才放行。共享准备按轮按需执行。最终确认的准备与运行项合计以物理 CPU 核心数为并发上限，等待中的会话不占执行名额，每项超时从实际启动计时。
- 分组 TEST 的 `codegen receipt` 用 `list` 核对整文件的真实选择，缺组、空组、歧义、错绑或未覆盖常规用例均阻止签收。枚举只验证选择。会话验收必须用逐项 `started`、`result` 报告匹配 ID 与选择，实际执行了非空用例且结果可信才计入通过。共享进程的退出状态不能替代逐项结果。

### 兼容显式验收

沿用显式计划时用 `ait acceptance set <command> --plan-file <JSON>`，以 `layered.required_runs` 中真实的 `id` 和 `test_chunk` 填写 `id` 和 `testChunkId`。旧图按实际 `test_tdd_root` 定位测试制品。`plan.version:"current"` 登记时绑定活动版，run 的 `argv` 与 `command` 互斥，均省略时沿用默认命令。兼容旧单命令项目可用 `acceptance set <command>`，未配置命令的 legacy 可返回 `ran:false, passed:true, exitCode:null`，表示跳过。分层验收须覆盖本版全部必需项。共享运行器与显式计划使用互斥配置入口。

## 回执、独立验收与最终确认

按各属主的 `codegen prepare` 交付生成后，用各自令牌和最终文件登记回执，再执行 `codegen verify --version <v>`。查看 `data.enforcement`、`data.passed` 和 `data.findings`，`report` 策略下通过仍可能有 findings。文件字节再变更时重新 prepare、生成或核对、登记并核验。已合入版按当时记录只读核验，旧令牌过期不影响历史结果。当前目标偏离已合入字节时报告 current drift，通过新版本处理。

正常收口在回执核验后直接使用 `ait version confirm <v>` 执行本版唯一的最终验收入口。`ait acceptance run` 可用于独立验收，两者各自计轮。首次调用、成功后主动重验、产品或测试代码变化、新版本均在各自入口新开全量轮。即使独立验收刚通过，首次最终确认也全量执行。新版本无制品差异时仍须完成当版最终验收。

每项准备或 TEST 的可信终态及时保存。失败、超时或中断后，先等已启动工作结束，再从同一项目根、用原入口接续未结束的一轮。独立验收看 `acceptance show`，最终确认看 `version status <v> --inspect` 的 `acceptance.evidence` 和 `confirmation.state`。产品和测试代码未变且证据仍有效时，保留通过项的 `evidence_id`、起止时间，只补失败、超时、未启动、未完成、未保存和新解锁的项。仅增加失败项超时时，其他仍有效结果可承接。准备无法核实时，只为仍需运行的消费者重做。前置或准备失败时，受阻项记为 `not_run`，记录原因，起止时间和退出码为 `null`。其他就绪分支继续。

| 观察范围 | 判断 |
| --- | --- |
| 调用实际启动 TEST | `ran:true`。`exitCode` 按计划顺序取实际启动项第一个非零退出码，否则取最后一个启动项的退出码。实际启动且整轮通过时为 `0`。 |
| 本次没有启动 TEST | `ran:false, exitCode:null`。若末项已保存但确认未完成，再次确认可核实整轮并保存正式确认，此时可有 `passed:true` 和 `layered.complete:true`。 |
| 本版分层整轮 | 独立验收看 `data.passed`、`data.layered.complete`，最终确认成功响应看 `data.passed`、`data.acceptance.passed`、`data.acceptance.layered.complete`，并核对全部必需项有效通过。`not_run`、`skipped`、`stale` 或缺失结果均无法计入。 |
| CLI 信封 | 独立验收可以外层 `ok:true`、CLI 退出 `0`，内层 `passed:false`。正式确认的实际验收失败返回 `ACCEPTANCE_FAILED`，本轮证据查 `--inspect`。 |

`legacy-v019` 的 `version confirm` 若实际取得无启动错误、无终止信号的正常正整数退出码，返回 `ACCEPTANCE_FAILED`、实际退出诊断并省略 `details`，CLI 退出 `1`，无有效新确认。验收命令可能已写入文件。其他启动或终止异常、执行后来源或 Git 等故障按真实结果处理。收到 `TRANSPORT_RESULT_UNKNOWN` 时先查询实际状态再决定是否重试。

历史验收从指定版本 `--inspect` 的 `data.acceptance.plan` 和 `data.acceptance.evidence` 读取。工作树已移出的旧证据由对应原文档标签和提交只读取回。新执行的 `log_ref` 为 `null`，可用逐项 `status`、`exit_code`、`signal`、`reason` 和起止时间核对，旧日志路径失效不妨碍读取结构化结果。

## 确认、合入与发布

`version confirm <v>` 重检规格、图、待办、接口审阅、制品与生成证据，执行最终验收并保存确认计划及实际代码绑定。必要时提交宿主 Git，调用前核对当前分支、工作树和预期范围。确认依据变化，或进入最终验收后失败或覆盖未齐，须取得有效新确认。`version merge <v>` 消费有效确认、不启动 TEST，提交文档仓并创建登记的短标签，提升实际基线。`CONFIRMATION_REQUIRED` 或 `CONFIRMATION_STALE` 时先核对状态再确认。详见 [合入与发布](merge-engine.md)。

`push` 是合入后的独立操作。通常先推宿主分支，成功或已同步后再原子推送文档分支与登记短标签。分别查看 `host.status`、`docs.status` 和实际返回的 `publication.complete`、各仓各引用状态。跨仓部分成功时已发布的代码保留。

## 主动回退

用 `ait version revert <v> --preview [--rollback-file <JSON>]` 只读核对 `scope`、`paths`、双仓 `repositories`、`binding`、`issues` 和 `fingerprint`。获授权后对同一版本和范围传 `--confirm` 执行，此时去掉 `--preview`。可附 `--expected-fingerprint <同一范围预览返回的 64 位小写 SHA-256>`，指纹过期返回 `STALE_INPUT`。实际执行缺少 `--confirm` 时返回 `USAGE_ERROR`。范围文件须为严格 UTF-8 JSON。

- 默认 `{"kind":"version"}`。撤销当前未合入轮次，或用保存的双仓绑定恢复到指定已合入版本自身的代码和文档，清理其后续版本。已合入回退须有可核实的标签和代码绑定。
- `{"kind":"artifacts","ownerChunkIds":["<实际属主 ID>"]}` 只回退当前未合入版中选定文件。`/2` 可选普通 TDD 根、FSD TEST 或 TDD TEST。兼容的 `tddRootIds` 可改用所选版本真实 TDD 根，`/2` 的此分支只选普通 TDD 根。两种 ID 字段互斥，数组非空且去重。恢复这些文件开版时的字节或原不存在状态，保留规格确认，使关联回执、TEST 和最终确认失效。按执行结果核对 `restored_files`、`invalidated_tdds` 和 `invalidated_tests`，重新完成受影响的交付与最终确认。

主动回退只影响本地。失败时按实际诊断和公开状态核对范围及效果，详见 [合入与回退](merge-engine.md)。
