# Chunk 合并、回退与发布

## 按受理记录提升基线

从项目根用本地 AIT 入口执行以下命令。以 `ait version status <version>` 的 `data.graph_schema` 判断所选版本的实际图格式，用 `ait version status --capabilities` 核对当前安装的能力。安装包支持 `ait-specgraph/2` 时，仍须按旧版本自己的格式读取历史。

- `spec-evolution/1` 的普通增量按已受理的 chunk ID 合入。`modify` 沿用原 ID，最后仍有效的整块正文替换旧表达。应在新正文中保留仍适用的标题、需求和判据。只有新 ID 才用 `add`，冲突按实际拒绝结果处理。
- 省略的 chunk 继承最新已受理的正文、身份和关联。该层确无改动时可提交 `decisions:[]`。普通增量只登记 `add`、`modify`，禁止用显式 `keep`、`delete`、`overrides` 或图差异绕过现行身份。
- 旧版 `keep`、`delete` 和根重命名记录按原协议解释。旧正文入口的 `--overrides` 仅用于显式根重命名，拆分块 ID 仍是稳定锚点。旧根改名撞已有 ID 时报告 `MODIFY_RENAME_COLLISION`，两条改动撞同一覆盖目标时报告 `DUPLICATE_OVERRIDES_TARGET`。旧图的 TEST 文件按原图实际 TDD 根定位。

## 正式确认与本地合入

1. 整版 `ait codegen verify --version <version>` 检查回执发现，`ait acceptance show` 核对本版验收方式、运行清单与覆盖。随后运行 `ait version confirm <version>`。确认重检规格、图、审阅、制品及回执，在自己的轮次取得本版全部必需 TEST 的有效通过，必要时提交宿主仓，并用 `code_result` 绑定实际代码提交。独立 `acceptance run` 的通过属于独立轮次。
2. 图驱动验收核对 `data.passed`、`data.acceptance.passed`、`data.acceptance.layered.complete` 与每个必需运行项的有效通过证据。`ran` 和 `exitCode` 描述这次调用实际启动的 TEST。同轮中断或失败时，用 `ait version status <version> --inspect` 查看 `data.acceptance.evidence` 和 `data.confirmation.state`。修正实际原因后按同一入口接续。产品和测试代码未变时沿用本轮已保存且仍有效的通过项。最后一项已保存且整轮仍有效时，接续调用可用 `ran:false` 完成确认。
3. `data.confirmation.state` 为 `valid` 后才合入。`ait version merge <version>` 消费有效确认及其证据，不重跑 TEST。遇到 `CONFIRMATION_REQUIRED` 或 `CONFIRMATION_STALE`，按实际原因取得新的有效确认。成功后核对 `data.merged_chunks`、`commit`、`git`、`tag_created` 和 `warnings`。AIT 提升完整基线，更新索引、图和版本元数据，并在文档提交内读取预写 `docs_ref`，创建对应的短标签，如 `v0.4`。旧引用（如 `refs/tags/ait/v0.4`）按实际历史绑定查找。

合入保留最新基线证据、未完成工作、版本目录、规格变更批次和制品回退原件。旧版证据只有与原文档标签及其提交内容等价、可精确读回且没有独立改动时才从工作树移出。存在本地改动、不明材料或来源不可核验时，`warnings` 中的 `EVIDENCE_RETAINED` 给出保留目录与原因。历史读取使用该版原文档提交，且只读。

失败先核对外层 `ok`、`code`、`error` 和已有 `details.issues`。合入写入失败时，AIT 尝试恢复本次参与写入的受管文件。`details.effect` 若为 `rolled_back`，表示声明范围内恢复；`partial` 表示仍有部分效果。验收副作用、已完成的宿主确认提交和远端状态分别按实际结果核对。`TRANSPORT_RESULT_UNKNOWN` 时先等已启动工作结束，再检查公开状态和证据，禁止盲目重跑。

## 返工与主动回退

`ait prd revert`、`ait fsd revert`、`ait tdd revert` 保留当前正文，重开当前未合入版本对应层，并使受影响的下游失效。

主动回退先运行 `ait version revert <version> --preview`。需要限定范围时，附 `--rollback-file <scope.json>`，文件使用 UTF-8。核对真实 `data.scope`、`paths`、`issues`、`repositories` 和 `binding`，用同一版本、同一范围加 `--confirm` 执行，可用 `--expected-fingerprint <实际预览指纹>` 校验预览仍有效。出现 `STALE_INPUT` 时重新预览并审阅。执行后核对 `reverted`、双仓锚点与实际恢复范围。

- 整版本默认 `{"kind":"version"}`。撤销当前未合入轮次，或将本地文档仓和宿主仓恢复到所选已合入版本自身的绑定状态，目标为该版自身的提交。缺失标签、代码提交或原绑定关系无法核验时先拒绝。
- 仅制品使用 `{"kind":"artifacts","ownerChunkIds":["<真实属主 ID>"]}`，只适用于当前未合入版。`/2` 可按普通 TDD 根、FSD TEST 或 TDD TEST 的实际属主各选唯一绑定文件。兼容键 `tddRootIds` 与 `ownerChunkIds` 二选一，仅选择原图的实际 TDD 根，列表非空且成员唯一。恢复版本开始的文件字节或原不存在状态，保留设计确认，使关联回执、TEST 和最终确认失效。继续交付时重新生成并登记受影响制品，再完成最终确认。

版本回退只作用于本地。通过 AIT 正式入口处理历史与恢复，禁止手工改写 `project-docs/docs`、`project-docs/versions`、`project-docs/.meta` 或版本标签。`sync`、`reindex` 是写操作。旧 Python 项目仅由 Node 单向接管，受管历史由 Node 单写。

## 双仓发布

发布需要单独授权。先执行 `ait push --dry-run`，核对各仓当前分支的已配置上游和登记标签。预览仅看本地引用，不联系远端或认证，`publication.complete` 为 `false`。标签缺失、标签未直接指向提交或上游缺失时，按具体仓库和引用处理。

获授权后，在同一项目根执行 `ait push`。宿主代码分支先推送，成功或已同步才推文档仓。宿主失败或结果未知时，文档为 `not-run`。纯文档项目直接处理文档仓。文档分支和所有已登记的版本标签作为同一批次原子推送。任一待更新引用被拒绝，整批待更新引用均不生效。远端不支持原子推送时按失败处理。命令只发送登记范围，不强推。

先核对外层 `ok`，再看 `data.publication.complete` 和 `repositories[].refs`，逐仓逐引用报告分支和标签的实际结果。已同步引用可为 `nothing`，与失败项并存时仓库可为 `partial`。`unknown` 需核对远端才能判定。两仓推送各自生效，文档失败时已发布的代码仍保留。查明远端实际状态并修复原因后，按授权显式重跑 `ait push`。即使分支已同步，也可补齐缺失的登记标签。旧结果按 `host`、`docs` 各自的 `status` 和 `detail` 核对。
