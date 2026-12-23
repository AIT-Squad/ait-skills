# PRD、FSD、TDD 格式参考

写作时使用 [PRD 模板](../templates/TEMPLATE-PRD-AIT-DRAFT.md)、[FSD 模板](../templates/TEMPLATE-FSD-AIT-DRAFT.md) 和 [TDD 模板](../templates/TEMPLATE-TDD-AIT-DRAFT.md)。模板给出写作章节，core 按公开契约校验正文、图和本层待办。

## 选择项目格式

使用 `ait init --check` 的 `data.project_model`、`ait version status --capabilities` 的 `data.capabilities` 和 `ait version status <v>` 的 `data.graph_schema`。`spec-evolution/1` 是演进入参协议，`ait-specgraph/1` 和 `ait-specgraph/2` 是版本的图格式。

| 项目和版本 | 写作与制品归属 |
| --- | --- |
| `spec-evolution/1` + `ait-specgraph/2` | 确认 `spec_evolution:1` 与 `direct_test_artifacts:1`，使用下文的结构化提交和直接 TEST 文件绑定。 |
| `spec-evolution/1` + `ait-specgraph/1` | 沿用结构化演进和该版真实图，已有模块 TEST 经原 `details` 定位测试 TDD。可生成的活动版按实际 TDD 根准备交付。 |
| `legacy-v019` | 依原工作流和实际能力使用 `--content-file` 或 `--content`，两者互斥。按原版讨论、关系和测试 TDD 处理。版本转换需要显式授权。 |

能力缺失、版本格式不符或参数被拒绝时，保留实际诊断。已合入版本按其原图、属主和证据读取。

## Chunk 与路径

- 一个规格文件有一个根。根 ID 为 `[PRD]-<name>`、`[FSD]-<name>` 或 `[TDD]-<name>`，具体功能用 `<根 ID>:<split_name>`，普通名称使用小写字母、数字和下划线，父子模块名称用连字符连接。FSD 和 TDD 保留大写 `:TEST`。
- `<!-- @id:... -->` 独立成行。代码围栏内的标记只是示例。修改沿用实际 ID，提交该块的完整正文，其他块继承。
- 规格路径用当前层允许的相对路径，例如 `prd/[PRD]-orders`，用讨论返回的 `scope.file` 或同版图的 `specs[].file`。`target_file` 相对项目根，例如 `src/order_total.ts`。以 `/` 分隔并保留实际大小写。使用项目内相对路径，规格文件限所属层。一个归一化制品路径只能有一个属主。

## 整份需求与实际差异

把用户原话和完整现行 PRD 一起交给模型。PRD 根写目标、范围、度量和反向要求。需求块写 `**用户故事:** 作为…我希望…以便…`，在 `#### 验收标准` 下写编号 EARS 条目，用 `WHEN … THEN 系统 SHALL …` 或 `IF … THEN 系统 SHALL …` 描述用户可观察行为。角色和用户价值相同就复用原故事与 ID，替换过时条款并保留仍有效的条款。独立用户目标才新增，在理由中说明比较过的条款和本次来源修订。约超过十条判据或涉及三个以上功能域时，可考虑按职责拆分，说明职责移交。

例如，项目已有 `[PRD]-orders` 和费用确认条款 `[PRD]-orders:total`。以下 UTF-8 JSON 用于 `ait prd create "[PRD]-orders" --evolution-file prd-analyze.json`。

```json
{
  "protocol": "spec-evolution/1",
  "kind": "analyze",
  "userRequest": "下单前请分开显示商品金额和运费。"
}
```

默认内联模式读完 `background`、`evolution.sources` 和相关变化。有 `context_references:1` 可选 `contentMode:"references"`，按有序 UTF-8 字节范围还原。有 `model_input:1` 可选 `"model"`，读完整 `model_input.text` 并用 `model_input.sources` 核对来源。下层使用 `{"protocol":"spec-evolution/1","kind":"analyze"}`，原话由版本继承。

按本次讨论提交以下 `prd-apply.json`。命令入口、版本、根、文件、父职责和选择范围沿用本次分析，PRD 的 `userRequest` 原样保留。通过 `--context-token` 或 `--context-token-file` 二选一提供本次返回的 `data.context_token`。`contentMode` 仅用于 analyze。

```json
{
  "protocol": "spec-evolution/1",
  "kind": "apply",
  "userRequest": "下单前请分开显示商品金额和运费。",
  "decisions": [
    {
      "id": "[PRD]-orders:total",
      "action": "modify",
      "reason": "在原有下单费用确认条款中补充费用明细。",
      "content": "<!-- @id:[PRD]-orders:total -->\n## 确认订单费用\n\n**用户故事:** 作为购物者，我希望提交前确认订单费用，以便决定是否下单。\n\n#### 验收标准\n\n1. WHEN 购物者确认订单 THEN 系统 SHALL 显示应付总额。\n2. WHEN 购物者确认订单 THEN 系统 SHALL 分开显示商品金额和运费。\n"
    }
  ],
  "graph": {
    "nodes": {"set": [], "remove": []},
    "add": [],
    "remove": [],
    "artifacts": {"set": [], "remove": []},
    "tests": {"set": [], "remove": []},
    "interfaces": {"set": [], "remove": []},
    "uses": {"set": [], "remove": []}
  }
}
```

`modify` 可省略 `before_hash`，填写时取本次 `evolution.required_decisions` 中同 ID 的值。`add` 提供新 ID、理由、完整正文、`placement:{file,after_chunk}` 和对应的 `graph.nodes.set` 节点。正常差异只提交 `add` 或 `modify`，省略未改块和关系。读完本次讨论且现有设计已足够时，用 `"decisions": []` 和上例空 `graph` 受理空差异，可以逐层确认。仅关系变化时仍用 `"decisions": []`，填入真实 `graph` 差异。图各集合显式提供，`nodes.remove` 保持为空。上游已经足够指导修正时，从实际出现偏差的设计开始替换旧描述。

## FSD 职责和 TDD 文件设计

| 关系 | `/2` 的方向与写入位置 |
| --- | --- |
| `derives` | 唯一 PRD 根 → 顶层 FSD 根，由 `fsd create` 的讨论和 apply 处理。 |
| `decomposes` | 父模块的具体功能 → 子 FSD 根，由 `fsd decompose` 处理。 |
| `details` | 本层直接实现的具体功能 → 普通 TDD 根，由 `tdd create` 处理。 |
| `depends_on` | 同父 FSD 的消费者职责 → 提供者职责，由所属 FSD 的 apply 处理。跨子树协作沿最近共同父模块的职责边界表达。 |

每个具体功能单独选择分解或直接实现。同一份 FSD 可以同时包含这两类职责，同一职责只能选一种去向。设计时保持一个直接实现职责对应一个普通 TDD，每份 TDD 只有一个上游职责。当前 core 允许一个职责有多个 `details`，遇见已有的合法多目标图，按真实图保留并报告。用真实 chunk ID 在 `graph.add`、`graph.remove` 表达变更，正文只写业务和技术设计。

FSD 根描述模块承诺、功能边界与反向要求。具体功能块写可观察行为和调用契约。保留每个 FSD chunk 的 `### 对外接口`，提供者逐项维护签名、参数和默认值、结果、错误、行为与必要类型。无接口时留空。接口的边界、定义和实现通过 `graph.interfaces` 登记，实际消费通过 `graph.uses` 登记。TDD 根只设计绑定的一份普通制品，写清技术栈、文件职责、现行接口消费、实现逻辑、兼容和错误边界。

从 `ait specgraph export --version <v>` 的 `edges[].src`、`dst` 对照 `specs[].uri`，用节点的 `chunk_id`、`file` 确定讨论目标。逐层确认前，读 `version status <v> --inspect` 的真实待办和本次 `required_decisions`。有逐目标就绪能力时，按 `evolution.pending[].targets` 的 `ready`、`blocked_by` 优先处置提供者。用待办来源的 `source_id`、`batch_id`、`confirmation_id` 对照 `upstream_changes` 的 `source_id`、`batch_id` 和前后正文。顶层 FSD 使用整份已确认 PRD，下层使用本次确认的变更、父职责和必要接口。完成 FSD 待办后，以 `fsd confirm --review-context` 读审阅依据，按本次指纹用 `--review-file` 提交必需的真实接口审阅。FSD 确认后再处理 TDD，处理完本层实际待办后执行 `tdd confirm`。

## `/2` 的 TEST 与交付

| 属主 | 唯一目标及判据 | `owner_kind` |
| --- | --- | --- |
| 普通 TDD 根 | 普通制品，按完整 TDD 设计实现。 | `tdd-root` |
| FSD `:TEST` | 模块黑盒文件，从自己的公开入口验证整体行为、失败边界和反向要求。 | `fsd-test` |
| TDD `:TEST` | 同文件普通根的独立单测文件，依据完整 TDD、必要接口和被测制品核对断言。 | `tdd-test` |

两类 TEST 通过所属根和覆盖绑定定位被测范围，业务边为空。各层 apply 用 `graph.artifacts.set` 绑定 `{ "owner_chunk": "[TDD]-order_total:TEST", "target_file": "tests/order_total.test.ts" }` 这样的实际文件，正文的 `target_file` 由图投影。`graph.tests.set` 登记真实覆盖和运行项。共享运行器模式下，以下是一个单测运行定义。

```json
{
  "test_chunk": "[TDD]-order_total:TEST",
  "kind": "unit",
  "subjects": ["[TDD]-order_total"],
  "child_tests": [],
  "unit_targets": [],
  "test_tdd_roots": [],
  "runs": [{"id": "order-total-unit", "scenario_chunk": null, "execution": {"select": "file"}}]
}
```

模块验收用 `kind:"module"`，按真实图填 `subjects`、`child_tests` 和 `unit_targets`。执行前置按实际覆盖和依赖确定，父模块仍需独立实际运行。`/2` 的 `test_tdd_roots` 为 `[]`，运行项省略 `test_tdd_root`。使用共享运行器时，`execution.select` 取 `"file"` 或已存在的 `{ "group": "组名" }`，`prepare`、`after` 只引用实际配置和运行项。

普通 TDD 讨论中，`evolution.required_test_targets` 列出同文件可受理的既有 TEST。只有当次范围允许且判据确需变化时才改它。父模块 TEST 和直属执行前置的规格为只读依据。模型讨论的 `evolution.test_artifact.state` 为 `loaded` 时，按 `content_ref` 读取当前单测全文，与判据、绑定和运行定义一起审阅。普通根与同文件 TEST 可以同次结清。提交后按实际待办接续，仍有 TEST 待办时重新分析，现有判据仍适用则提交空差异。

进入 `tdd-confirm` 后，按同版图的 `metadata.artifact_binding` 为每个待交付文件用真实属主 `chunk_id` 调用 `codegen prepare`。隔离生成前核对指针字节数、SHA-256、完整正文和唯一 `target_file`。直接 TEST 交付若含 `testReview`，从还原后的 bundle 元数据或模型模式的 `Generation context` 读取，结合 `boundary`、`subjects`、`checks` 及 `Current TEST execution` 核对实际选择与判据。沿用有效的独有场景与覆盖，替换或移除过时断言，合并重复检查。每次只写该属主的绑定文件。

回执核验后，按 [主流程](../SKILL.md#逐文件生成回执和正式验收) 执行正式 `version confirm`，读取真实的逐项结果和有效确认。中断后按当版证据从原入口接续。
