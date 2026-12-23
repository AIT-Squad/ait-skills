# AIT 设计总览

AIT 以稳定 ID 的 Markdown chunk、显式规格关系和文件属主记录项目演进。AIT Skill 0.4.0 适配 ait-core 0.4.3。从实际项目入口读取 `version status --capabilities`，再查询所选版本的 `graph_schema`，据此选择规格、交付和 TEST 流程。直接 TEST 制品要求 `ait-specgraph/2` 与 `capabilities.direct_test_artifacts:1`。主入口与命令契约见 [Skill](../SKILL.md)，格式见 [现行与历史格式](new-model-format.md)。

## 三方职责

| 一方 | 职责 |
|---|---|
| Skill 与宿主 | 组织讨论和接口审阅，提供完整模型输入，核对生成包，启动隔离生成并限制单目标写入，报告实际结果并取得必要授权。 |
| `ait-core` | 解析 chunk，维护规格、图、索引和版本状态，准备交付，核验回执，执行正式确认的受管验收，合入基线。 |
| 项目与工具链 | 提供实际制品和测试运行器，以运行结果验证制品及模块行为。 |

## 规格、接口与文件属主

唯一现行 PRD 表达用户需求和可观察的验收标准。`ait-specgraph/2` 用 `derives` 将 PRD 根连到顶层 FSD 根。每份 FSD 描述一个模块，其中每项普通职责独立选择以 `decomposes` 拆成子模块，或以 `details` 细化为普通 TDD。直接实现通常对应一份 TDD，现有的多目标关系按实际图保留并报告。`depends_on` 表达同父模块内的兄弟职责依赖。对外接口在提供方定义，定义、实现和消费位置由图绑定，使用方从实际讨论中取得同一契约。参见 [chunk 结构](chunk-system.md)、[解析](chunk-parser.md)与[索引](index-system.md)。

每个制品文件有唯一属主和 `target_file` 绑定。普通 TDD 根持有一个普通制品，FSD TEST 持有模块验收文件（包括根模块验收），TDD TEST 持有文件单测。TEST 的文件绑定、覆盖和运行项由图单独记录。父模块以自己的公开行为独立验收。

## 从讨论到发布

1. 用用户原话和完整现行 PRD 发起讨论，沿用既有条款 ID，提交实际差异。允许某一层没有改动。依次完成 PRD、FSD 和 TDD 的逐层确认，FSD 确认包含接口审阅。向模型提供本次实际讨论、审阅和交付的完整正文及可追溯来源，下层依据已确认来源和真实图取材。选择模型阅读载体前核对 `capabilities.model_input`。
2. 设计确认后，从同版 SpecGraph 选出实际文件属主，调用 `codegen prepare <ownerChunkId> --version <v>`。核对仓外 `bundle_path` 的字节数和 SHA-256，读取完整正文并核对目标现状。隔离生成 agent 只写本次 `target_file`。主编排者用本次 `generation_token` 执行 `codegen receipt`，再执行 `codegen verify --version <v>` 并核对发现。
3. 运行 `version confirm <v>`，由正式确认核对各层确认、受管制品和回执，并取得本轮必需 TEST 的有效通过证据。验收中断时按原入口接续，区分已保存结果、本次实际运行和整轮通过。
4. `version merge <v>` 消费仍有效的最终确认，形成新的本地基线。远端发布由独立的 `ait push` 操作触发，按实际结果分别确认代码仓、文档仓和版本标签的发布状态。参见 [版本生命周期](version-manager.md)与[合入](merge-engine.md)。

## 运行与治理边界

Node.js >=22。首次初始化在目标项目根调用 Skill 安装位置的 Node 入口，之后用项目本地 `project-docs/.ait/ait-cli`。切换包或 Node 路径时从新入口执行 `init --refresh-wrapper`。CLI 进度写入 stderr，JSON 命令的 stdout 为单个结果信封，退出码取决于外层 `ok`。核验、验收和发布还需查看各自业务结果字段。

`project-docs/docs/`、`project-docs/versions/` 和 `project-docs/.meta/` 经受管接口修改。接入守卫的宿主在实际工具执行前调用 `core.guard.evaluate({toolName,input})` 并落实 `block`，单目标约束也由宿主落实。分别核实 Skill 发现与加载、真实生成、工具拦截和测试运行的证据。回执的证明范围是当次交付与制品字节的绑定。

既有 Node 项目继续按所选版本的图格式处理，格式转换需显式发起。旧 Python 项目可由 Node 单向接管，保留旧历史并刷新 wrapper，使用单一 writer。旧 `prdv1 → impl → task` 属于历史流程，Python 对 Node 新写记录的读取能力取决于其支持的格式。
