# Chunk 解析规则

Node 版 AIT 按独立的 `@id` 标记切分 Markdown。正文内容和 SpecGraph 关系分别由后续门禁校验。

## `@id`、标题和围栏

将 `@id` 注释独占一行，并在 chunk 内写明标题。可用独立的 `@summary` 注释提供检索摘要。

```markdown
<!-- @id:[FSD]-catalog:search -->
## 搜索能力

<!-- @summary: 按关键词检索目录。 -->

输入关键词后返回匹配条目。
```

一个 chunk 从其 `@id` 行开始，到下一个有效标记或文件末尾为止。首个标记前的文本属于文件头。围栏外的第一个 Markdown 标题是 chunk 的展示标题。标题级别只影响展示，结构层级由 SpecGraph 定义。

反引号代码围栏中的 `@id` 保留为示例文本。以下示例使用四反引号展示含三反引号围栏的 Markdown。

````markdown
<!-- @id:[FSD]-app:store -->
## 存储

```markdown
<!-- @id:[FSD]-example:inside_fence -->
```
````

## 错误与校验层次

- **解析**。独立标记 `<!-- @id:[FSD]-Catalog:search -->` 的文档名含大写字母，会报 `CHUNK_PARSE_ERROR`。两行相同的有效 `@id` 也会触发该错误。`说明 <!-- @id:[FSD]-catalog:search -->` 是普通文本行，因为注释没有独占一行。
- **内容**。缺少标题属于正文问题。PRD 用户故事、EARS 验收标准等按相应层的内容契约检查。
- **图**。在受管 apply 的结构化 `graph` 中声明结构、派生和依赖关系。`/2` 正文中的 `target_file` 展示实际属主的文件绑定。缺失端点、多父、依赖环、孤儿和多个属主绑定同一制品路径由图或版本门禁检查。完整格式见 [new-model-format.md](new-model-format.md)。

## 当前输入

使用 `--evolution-file <path>` 传 UTF-8 JSON。apply 的 `decisions[].content` 放入需要新增或修改的完整 Markdown chunk。修改时沿用原 `@id`，省略的既有 chunk 由当前版本承接。多行内容可先保存为 UTF-8 草稿，再由 JSON 序列化器写入提案文件。终端只传文件路径，含空格的路径按所在 shell 的规则作为单个参数传入。

使用 `--context-token-file <path>` 向同次讨论的 apply 传递 `data.context_token`，与 `--context-token` 二选一。文件是严格 UTF-8 的一行完整令牌，允许开头一个 BOM、末尾一个 LF 或 CRLF。相对路径按调用时的工作目录解析。

## 核对模型正文

将完整的 `model_input.text` 交给模型。核对单个来源时，用 `content_ref` 等从零起算的索引定位本次 `model_input.sources` 的条目。将 `text` 编码为 UTF-8 字节，按 `ranges` 的返回顺序切出 `[start, end)` 并拼接。起点包含、终点排除，两个端点都应在 UTF-8 字符边界。分段传输时确认全文完整进入模型上下文。审阅和生成须使用完整来源正文，`@summary` 只用于检索。

## 旧输入

旧正文入口使用 `--content` 或 UTF-8 的 `--content-file`，两者互斥。旧 `@ref`、`@extract` 及正文中已有的关系声明按原格式解释。当前格式通过 apply 的 `graph` 管理关系。
