# 索引与 SpecGraph

chunks index 记录 chunk 的位置和状态。SpecGraph 记录 `derives`、`decomposes`、`details` 和 `depends_on`。类型引用可作为 `depends_on` 的原因。基线索引和关系图位于 `project-docs/.meta/chunks-index.yaml` 和 `project-docs/.meta/specgraph.yaml`，版本另有自己的索引和图记录。通过项目 wrapper 操作 `docs/`、`versions/` 和 `.meta`。

## 事实读取入口

| 入口 | 范围与输出 |
|---|---|
| `version status --capabilities` | 读取有效治理策略、`data.capabilities.package_version`、能力位和适用的迁移预检。此调用无版本参数。`graph_test_execution` 表示安装包支持逐项 TEST 运行，所选版本是否采用 `/2` 由普通状态确认。 |
| `version status <v>` | 核对该版阶段、三态、`by_action` 和适用的 `data.graph_schema`。 |
| `version status <v> --inspect` | 查看同版待办、绑定、确认和适用的 `data.acceptance.evidence`。需要审阅正文时加 `--include-review-context`。 |
| `search <q> --scope baseline\|all` | 默认查正式基线。现行模型的 `all` 也查未合入的工作版本。 |
| `baseline-summary --scope prd\|fsd\|tdd\|all` | 默认输出全层 YAML 摘要数组，`--format json` 返回 JSON 信封。 |
| `state [--version <v>]` | 默认显示活动版本，无活动版本且未指定版本时为 `NO_VERSION`。`--format json` 返回结构化状态，`--save` 写 `state.md`。 |
| `specgraph validate-new-model [--version <v>]` | 默认校验活动版本，缺省活动版本时校验基线。现行模型指定版本时校验该版完整有效视图。检查 `passed`、`violations`、`policy_violations`、`warnings`、`target_file_missing` 和 `derives_residue`。 |

CLI 通常在 stdout 返回单个 JSON，在 stderr 输出阶段进度。退出码对应外层 `ok`，业务判断还要读取相应字段，例如图校验的 `passed`。

## 查询与导出

- `specgraph query <id>` 查直接邻边。`--direction in|out|both` 默认 `both`，可叠加 `--derives`、`--decomposes`、`--details`、`--depends-on`，多选关系取并集。默认查活动版本，无活动版本时查基线。用 `--version <v>` 固定视图，`--version baseline` 只查基线。`edges[].src` 和 `dst` 是 chunk ID。`deps <id> --direction in|out|both` 查默认视图的直接邻边，`impact <id>` 查去重后的影响闭包。检查 `found` 确认目标存在。
- 在 `spec-evolution/1` 项目中，`specgraph export` 默认导出正式基线，即使已有活动版本。`specgraph export --version <v>` 返回该版完整有效图，空增量也包含从父基线继承的节点与边。用 `edges[].src`、`dst` 对应 `specs[].uri`，再取节点的 `chunk_id` 与 `file` 定位同版查询或讨论。`data.version` 是数字存储格式号，普通状态的 `data.graph_schema` 是所选版的 `ait-specgraph/1` 或 `ait-specgraph/2`。`spec-evolution/1` 是演进协议名。
- `query` 和 `export` 可加只读的 `--include-pending-origins`。按 `pending_origins` 的原 `file`、`root_id` 和版本定位来源，按 `origin_edges` 的 `origin_id` 和来源版本读取原边。当前 `specs`、`edges` 仍描述同一个有效图，`query` 的 `found` 只表示当前节点存在。两组来源字段在显式请求后可以合法为空，省略选项时不返回。

## 按所选版本定位属主与待办

- 用 `specs[].type`、`metadata.role` 和 `metadata.containingChunk` 找到普通根、具体职责或同一根内的 TEST，根的 `containingChunk` 为 `null`。用 `decomposes` 定位子模块，用 `details` 定位直接实现。按真实图沿用原 ID 和已有关系，未变化的正文和边继续继承。
- 用 `metadata.artifact_binding` 核对文件属主，`owner` 等于节点的 `chunk_id`，`target` 是宿主根相对路径。`/2` 的普通 TDD 根、FSD 模块验收和 TDD 单测分别绑定各自的文件。用 `metadata.test_coverage` 查看 `subjects`、`childTests`、`unitTargets` 和 `requiredRuns`，`/2` 以 TEST 自身的绑定定位文件，以运行的 `execution` 读取选择、准备、附加前置和超时。用 `metadata.interface_exports` 查已登记的边界、符号、定义和实现，`projectPublic` 仅在实际登记时出现。
- 从同版 inspect 的 `data.evolution.pending[]` 按 `layer`、`root_id` 和 `file` 定位待办。存在 `targets[]` 时逐目标按 `state` 选取 `ready`，对 `blocked` 先处理 `blocked_by` 中的提供方。按 `sources` 的 `source_id`、`batch_id` 对照完整讨论的 `upstream_changes`，按 `confirmation_id` 核对来源确认。旧结果或独立原来源可省略 `targets`，按原记录和本次讨论判断。处理提供方后重新读取讨论，按实际可受理目标继续。
- 普通 `/2` 的 `fsd create`、`fsd decompose`、`tdd create` 讨论用 `data.evolution.required_test_targets` 列出本次可写的同文件既有 TEST。对照现行判据、绑定、覆盖和运行。上层模块 TEST、`child_tests`、`unit_targets`、`execution.after` 所指的前置，以及 `includeChunkIds` 引入的依据，供只读核对。只在本次受理范围内提交实际变化，修改沿用原 ID，无差异的层可沿用现行规格。

## 普通 `/2` 的等价运行

同一 TEST 在普通 `/2` apply 中新造成等价运行时，写入前返回 `MUTATION_CONFLICT`，`details.effect` 为 `none`。等价要求以下四项相同。

- `select` 相同，整文件 `"file"` 和分组 `{"group":"…"}` 各有选择语义，分组按组名匹配。
- `scenario` 相同。
- `execution.prepare` 的去重集合相同。
- 有效直接前置的集合相同。合并显式 `execution.after` 和结构前置，按 `(test, run)` 去重。模块 TEST 的结构前置是 `child_tests`、`unit_targets` 所指 TEST 的全部必需运行。

运行 ID、超时和集合顺序均不参与判定。历史已有的等价运行按原记录解释。用 `details.issues` 的 `chunk_id`、`file` 和消息中的选择及双方运行 ID 定位冲突。需要更新运行时，按原 `id` 修改 `graph.tests.set[].runs` 的已有条目，保留其他有效运行及关系。同组内场景、准备或有效直接前置确有差异的运行可以独立声明。

## 历史格式与维护边界

- 历史 `ait-specgraph/1` 按所选版本的原记录解释。测试制品由原测试 TDD 根绑定，旧覆盖的 `testTdds`、`requiredRuns[].testTdd` 保留原规格路径。旧项目显式校验已合入版本时，`validate-new-model` 仍校验当前基线。旧 `links-index.yaml` 与正文 `@ref` 属于历史数据。
- 合法空结果与来源失败分别处理。坏图报 `GRAPH_UNREADABLE`。例如 `baseline-summary` 读到损坏的旧索引时报 `INDEX_UNREADABLE`，现行索引格式不合法时报 `SOURCE_INVALID`。保留 `code`、`error` 和定位，旧存储图缺失并返回空图时用 `version status <v> --inspect` 核对该版是否存在。
- `specgraph sync` 写入同步后的关系图，`reindex` 重建基线索引。按实际诊断选择受管维护入口，避免手改索引、图或规格来掩盖来源损坏。
