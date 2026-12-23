---
name: ait-state
description: INVOKE THIS SKILL when the user asks to view AIT version state, refresh state.md, or check specification, artifact, or acceptance progress.
---

# ait-state

在项目根使用本地 wrapper 查询状态，运行环境为 Node.js 22 或更高版本。主流程见 [../../SKILL.md](../../SKILL.md)。

## 读取规格面板

- Windows 使用 `project-docs/.ait/ait-cli.cmd`，POSIX 使用 `project-docs/.ait/ait-cli`。以下命令都通过该入口调用。
- 结构化查询用 `state --format json`，指定版本时用 `state --version <v> --format json`。省略版本时由 AIT 选择唯一活动版。遇到 `NO_VERSION` 时报告无活动版本，根据用户意图显式查询历史版本或澄清范围。查询无需开版。
- 展示 Markdown 用 `state [--version <v>]`，正文取 `data.content`。仅在用户要求写入时附加 `--save`，从 `data.saved_to` 报告路径。保存的 `state.md` 始终是 Markdown。
- 从 JSON 摘要 `version`、`phase`、`prd_locked`、`impl_locked`、`merged`，以及 `working`、`staged`、`committed` 三态和 `counts` 的状态与分层计数。可按三态总数给出已提交占比。按 `by_action` 报告该版实际登记的变更。旧版的 `keep`、`delete` 按原记录解释。

stdout 是一个 `{ok:true,data}` 或 `{ok:false,code,error,details?}` JSON 信封，stderr 可有进度 JSON 行。退出码反映外层 `ok`。业务结论从对应的数据字段读取。

## 检查版本与验收

- 用 `version status <v> --inspect` 查看 `data.evolution.pending`，按 `layer`、`root_id`、`file` 和原因摘要待办。存在 `targets` 时逐目标报告 `ready`、`blocked`、`blocked_by` 及 `sources` 的 `source_id`、`batch_id`、`confirmation_id`。适用时另列 `pending_origins` 的原来源 ID、文件和层。可选字段缺失时保留证据不足的状态。
- 最终确认看 `data.confirmation.state`。`valid` 表示当前确认有效。`phase: tdd-confirm` 表示已到 TDD 规格确认阶段，最终确认需另核实。有制品进度需求时，用同版 `codegen verify --version <v>` 查看 `enforcement`、`passed` 和逐目标 `findings`。分别报告规格、制品回执和验收结果。
- 活动版与历史版的逐项结果都从该版 `--inspect` 的 `data.acceptance.evidence` 读取，与该版 `acceptance.plan` 对照。`acceptance show` 只查看当前配置和活动范围，读取 `data.layered` 的 `version`、`required_runs`、`uncovered_runs`、`uncovered_targets`、`evidence` 和 `complete`。历史结果按原版本、原命令和原记录解释。分层字段可省略，旧版也可能没有逐项证据。
- 按同一版本、同一轮次，以 `required_runs[].id` 对应 `evidence[].run_id`，每个唯一 run 只计一次。列必需项总数、有效通过数、失败、未运行、跳过、失效及尚无证据的项，受阻项说明 `reason`。已有执行结果时，从 `acceptance run` 的 `data` 或 `version confirm` 的 `data.acceptance` 读取 `ran`、`exitCode` 判断本次实际执行，读取 `passed`、`layered.complete` 判断整轮。对比同一 `run_id` 的 `evidence_id` 和起止时间，可辨别沿用结果和实际补跑项。
- 分别说明质量组、准备和运行结果。按公开清单中 `execution.select` 的组名或整文件选择说明各项范围。准备依赖取 `execution.prepare`，受阻情况取实际诊断。逐项读取 `status`、`exit_code`、`reason`、`started_at`、`finished_at`。有有效起止时间时可报告该项历时。并行项历时之和只表示累计历时。整轮墙钟和 CPU 占用仅在有对应测量时报告。

## 只读边界

- 单纯查询只读公开状态，避免直接读取验收账本或修改 `.meta`、phase、索引、图或 `state.md`。刷新视图不执行 `sync` 或 `reindex`。正式确认自带分层验收，进度查询无需启动验收、准备或独立测试。
- 查询失败时保留实际 `code`、`error` 和定位信息。遇到 `CONFIG_UNREADABLE`、`INDEX_UNREADABLE` 或 `PROJECT_DOCS_MALFORMED`，按原诊断报告问题，恢复见 [../ait-resume/SKILL.md](../ait-resume/SKILL.md)。
