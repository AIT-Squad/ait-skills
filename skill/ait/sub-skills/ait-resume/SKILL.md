---
name: ait-resume
description: INVOKE THIS SKILL when an AIT CLI command fails or the user asks how to resume an interrupted AIT workflow.
---

# ait-resume

按实际 AIT CLI 结果恢复中断的工作。完整流程见 [主 Skill](../../SKILL.md)，版本与验收契约见 [版本管理](../../references/version-manager.md)。

## 先读取现场

1. 在宿主项目根执行，优先使用 Windows 的 `project-docs/.ait/ait-cli.cmd` 或 POSIX 的 `project-docs/.ait/ait-cli`。运行时需要 Node.js ≥22 和 `ait-core`。项目入口无法运行时，用实际安装的 Skill 中 `bin/ait.cmd` 或 `bin/ait` 的绝对路径调用 `ait init --check`，读取 `data.ok`、`data.missing` 和 `data.wrapper_issue`。入口 `missing`、`not_executable` 或 `mismatch` 时，用当前安装入口显式运行 `ait init --refresh-wrapper`，再检查并切回项目入口。结构缺项和错误目录按实际路径排查。
2. 保留失败的 stdout 单行 JSON 及 `code`、`error`、`details`。stderr progress 仅用于定位执行阶段。退出码由外层 `ok` 决定，验收、回执核验和推送还应读取各自的业务结果。结果未知或中断时，先等已启动的工作结束，再查询状态，避免重复执行有副作用的命令。
3. 用 `ait state` 定位活动版本，用 `ait version status <v>` 查看 `phase`、`graph_schema`，用 `ait version status <v> --inspect` 查确认、双仓绑定、待办及最终验收证据。`ait version status --capabilities` 返回实际包版本、能力与适用的迁移预检。按需用 `ait acceptance show`、`ait codegen verify --version <v>` 或 `ait specgraph validate-new-model --version <v>` 继续定位。如果仅有候选版本，逐个显式查询。Node API 的 `version.list/inspect` 可供只读集成使用。
4. 报告实际状态、未核实的结果和下一条可执行命令，按对应分支继续。

## 恢复规格与交付

- `NO_ACTIVE_VERSION` 时先核对是否已完成目标。确需新迭代才 `ait version create <v>`。遇 `ACTIVE_VERSION_EXISTS` 或 `ACTIVE_VERSION_CONFLICT`，查实际版本和阶段，续做用户指定的活动版本。合入、撤销与新开版各自以实际状态和用户目标为准。
- 合法的 `legacy-v019` 或 `ait-specgraph/1` 按所选版本的原协议和身份处理。迁移须由用户选定，先看 `data.migration.eligible` 和 `blockers`，符合条件时按版本参考显式开版。Python AIT 基线由 Node 单向接管，保留历史并显式刷新 wrapper，Python 反向读取 Node 新记录无兼容保证。
- `SOURCE_INVALID`、`INDEX_UNREADABLE` 或 `CONFIG_UNREADABLE` 时，按失败定位核对实际来源、工作目录和配置。来源完整且确认仅索引需重建时才用 `ait reindex`。配置按对应受管入口修正，若来源损坏且没有可用的受管恢复入口，保留诊断并请用户决定恢复来源。规格内容、关系与元数据走受管接口。
- `PRD_NOT_CONFIRMED`、`FSD_NOT_CONFIRMED`、`TDD_NOT_CONFIRMED` 或 `IMPACT_UNRESOLVED` 时，从 `data.evolution.pending` 和 `pending_origins` 找本层实际文件和目标。按 `ready` 受理，按 `blocked_by` 先处理提供方。完成本层讨论、受理、适用的审阅和确认后再进入下层。`ROOT_CHUNK_REQUIRED`、`PRD_REQUIREMENT_CONTRACT_VIOLATION`、`TDD_TARGET_FILE_REQUIRED` 或 `DUPLICATE_TARGET_FILE` 按诊断修正并重新提交。逐层确认已完成且无剩余规格可提交时，`COMMIT_EMPTY` 无需重试。
- `CONTEXT_TOKEN_INVALID` 或 `CONTEXT_TOKEN_STALE` 时，按同一意图和原身份重新读取完整背景、讨论并使用新令牌。`GENERATION_TOKEN_STALE`、`GENERATION_SPEC_CHANGED` 或 `GENERATION_ARTIFACT_CHANGED` 时，按实际属主重新 prepare，读取并核对完整 bundle、路径、字节数和 SHA-256，完成本次单文件交付后登记 receipt，再用 `ait codegen verify --version <v>` 读取 `enforcement`、`passed` 和 `findings`。已合入版按历史证据核验。旧写入令牌过期时仍应读取原回执，当前制品漂移交由新版本处理。

## 恢复 TEST 与最终确认

- **登记缺项。** `ACCEPTANCE_PLAN_REQUIRED`、`ACCEPTANCE_PLAN_INVALID` 或 `ACCEPTANCE_RUN_NOT_CONFIGURED` 时，对照 `details.issues` 与 `ait acceptance show` 的 `layered.required_runs`、`layered.uncovered_runs`。按同版图的 TEST、运行 ID 和绑定文件修正缺的运行定义、工具、`list`、`session` 或准备项。共享运行器用 `ait acceptance set --runner-file <JSON>` 登记。旧显式模式用 `ait acceptance set <command> --plan-file <JSON>` 登记当版分层计划，仅支持单命令的旧项目使用 `ait acceptance set <command>`。
- **登记或发现冲突。** 同一 TEST 新增等价运行报 `MUTATION_CONFLICT` 时，按 `details.issues` 找到原 TEST 和运行 ID，更新原条目，保留真实独立覆盖。`codegen receipt` 若因 `GENERATION_INVALID` 报错绑、缺组、空组、重叠或枚举失败，按诊断核对实际文件、`list` 入口、分组与用例归属。涉及判据或选择的变更沿用原 TEST 和运行 ID，在所属层受理并确认。仅测试文件需修正时按原属主交付，并重新登记和核验回执。
- **原入口续验。** 常规收口直接用 `ait version confirm <v>` 运行受管 TEST 并写入有效确认。用户已启动独立验收时用 `ait acceptance run` 续该轮，两者各自计轮。失败、超时或中断后，独立验收看 `acceptance show` 的 `layered.evidence`，最终确认看 `version status <v> --inspect` 的 `data.acceptance.evidence`。按 `run_id` 核对 `status`、`reason` 和前置。处理缺环境、准备失败或超时的实际原因，再从同一项目根重用原入口。产品与测试代码未变时，沿用本轮仍有效的已保存通过项，只补失败、超时、未启动、未完成、未保存及前置就绪后解锁的项。用 `evidence_id` 和起止时间辨别沿用及实际启动。
- **整轮已通过且确认尚未写入。** 若最后一项已保存、确认尚未完成，用同一版本执行 `ait version confirm <v>` 完成原轮。`acceptance.ran=false` 和 `acceptance.exitCode=null` 可表示本次未新启动 TEST。新格式以 `acceptance.passed`、`acceptance.layered.complete` 和 `confirmation.state` 核对整轮及确认，旧格式无验收命令时的 `ran:false,passed:true` 表示跳过。
- **全量重验。** 首次最终确认、新版本、产品或测试代码变化、成功后用户主动重验，都从完整清单开始。已有本轮有效确认且目标是合入时，直接执行已授权的 `ait version merge <v>`。遇 `CONFIRMATION_REQUIRED` 或 `CONFIRMATION_STALE`，先查 `confirmation`、`bindings`、验收证据和实际失效原因。补齐现行依据后执行 `ait version confirm <v>`，由它按原轮或新轮条件执行。独立验收通过后，合入仍须有本版有效的最终确认。

## 返工、Git 与安装

- 有意返工时，先确认实际需重开的层。`spec-evolution/1` 在所选层已确认或更后面的未合入阶段可用 `ait prd revert`、`ait fsd revert` 或 `ait tdd revert` 重开对应层。`legacy-v019` 须位于该层 `*-confirm`。重开后按实际待办重新讨论和确认，检查受影响的生成、TEST 和最终确认。
- 版本或制品回退先用 `ait version revert <v> --preview`，指定制品时同时传 `--rollback-file <JSON>`。核对 `scope`、`paths`、`issues`、`repositories`、`binding` 和 `fingerprint`。取得针对实际范围的明确授权后，用同范围 `--confirm --expected-fingerprint <sha>` 执行。`STALE_INPUT` 时重新预览；`MERGE_ROLLBACK`、`REVERT_PRECHECK_FAILED` 或 `REVERT_FAILED` 时保留详情并核对版本状态、实际文件及宿主和文档两仓。确认实际影响后再决定是否重试。验收或合入失败本身不触发回退。
- 发布失败时，用 `data.host.status`、`data.docs.status` 及适用的 `data.publication.complete` 与逐引用状态报告已发布、失败、未知或未执行的范围。宿主先推，文档分支和登记标签随后原子发布。`PUSH_NO_REMOTE`、`PUSH_NO_UPSTREAM` 或 `PUSH_FAILED` 按实际仓及引用排查，核实未知远端状态并保留已成功的结果。仍获授权时用 `ait push --dry-run` 查看本地待推范围，修正原因后显式重试 `ait push`。
- 安装器失败时区分 Node/PATH、npm 输出、`CORE_INSTALL_FAILED`、`NOT_MANAGED` 和切换失败。保留 `.ait-install.json`、prefix 和返回的 `backup`，确认受管范围后再处理目录。替换旧 Python 安装只用显式 `update --replace-legacy`，默认备份目录为 `~/.ait-skills-backups`，可用 `--backup-dir` 指定位置。
