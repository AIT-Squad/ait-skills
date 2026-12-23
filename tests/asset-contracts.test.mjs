import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const skill = join(repo, 'skill', 'ait');
const requireFromInstaller = createRequire(join(skill, 'install.mjs'));
const yaml = requireFromInstaller('yaml');
let corePackage = requireFromInstaller.resolve('ait-core');
while (!existsSync(join(corePackage, 'package.json'))) {
  const parent = dirname(corePackage);
  assert.notEqual(parent, corePackage, 'ait-core package.json not found');
  corePackage = parent;
}
corePackage = join(corePackage, 'package.json');
const coreManifest = JSON.parse(readFileSync(corePackage, 'utf8'));
const coreEntry = requireFromInstaller.resolve('ait-core');
const { createCoreApi } = await import(pathToFileURL(coreEntry));
const fixtureEnvironments = new Map();
const skillVersion = '0.4.0';
const coreVersion = '0.4.3';
const pathKey = value => process.platform === 'win32' ? normalize(value).toLowerCase() : normalize(value);

function tempProject(t) {
  const base = realpathSync(tmpdir());
  const owner = mkdtempSync(join(base, 'ait-skills-test-'));
  const project = join(owner, '项目 !验收');
  const bundleRoot = join(owner, 'deliveries');
  const drafts = join(owner, 'drafts');
  const gitConfig = join(owner, 'gitconfig');
  t.after(() => {
    assert.equal(pathKey(realpathSync(dirname(owner))), pathKey(base));
    assert.ok(relative(base, owner).startsWith('ait-skills-test-'));
    assert.equal(lstatSync(owner).isSymbolicLink(), false);
    assert.equal(pathKey(realpathSync(owner)), pathKey(owner));
    rmSync(owner, { recursive: true, force: true });
  });
  for (const directory of [project, bundleRoot, drafts]) mkdirSync(directory);
  writeFileSync(gitConfig, '[user]\n\tname = AIT Skill fixture\n\temail = ait-skill@example.invalid\n', 'utf8');
  // Let the fixture's Node test runner create its own workers and reports.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:GIT_|NODE_TEST_|NODE_V8_COVERAGE$)/i.test(key)));
  for (const key of Object.keys(env)) {
    if (/^(?:npm_config_)?node_options$/i.test(key)) {
      env[key] = env[key].replaceAll(/(^|\s)--test[-_]reporter(?:[-_]destination)?(?:=|\s+)(?:"[^"]*"|[^\s"]+)/g, '$1').trim();
    }
  }
  fixtureEnvironments.set(project, {
    ...env,
    GIT_CONFIG_GLOBAL: gitConfig,
    GIT_CONFIG_SYSTEM: gitConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_COUNT: '0',
    GIT_TERMINAL_PROMPT: '0',
    TMP: bundleRoot,
    TEMP: bundleRoot,
    TMPDIR: bundleRoot,
  });
  return { project, bundleRoot, drafts, failureFlag: join(owner, 'fail-module') };
}

function filesUnder(root, skipNodeModules = true) {
  const result = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (skipNodeModules && entry.name === 'node_modules') continue;
    const path = join(root, entry.name);
    if (entry.isDirectory()) result.push(...filesUnder(path, skipNodeModules));
    else result.push(path);
  }
  return result;
}

function frontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  return match ? yaml.parse(match[1]) : null;
}

function links(text) {
  return [...text.matchAll(/\[[^\]]+\]\((?!https?:|#)([^)]+)\)/g)].map((m) => m[1].split('#')[0]);
}

function progress(stderr) {
  for (const line of stderr.split(/\r?\n/).filter(Boolean)) {
    const event = JSON.parse(line);
    assert.deepEqual(Object.keys(event).sort(), ['operation', 'operationId', 'stage', 'status']);
    assert.equal(typeof event.operation, 'string');
    assert.ok(event.operation.length && typeof event.operationId === 'string' && event.operationId.length);
    assert.ok(['read','validate','assemble','write_bundle','register_delivery','acceptance','git','persist'].includes(event.stage));
    assert.ok(['started','completed','failed'].includes(event.status));
  }
}

function run(command, args, cwd, extra = {}) {
  const r = runRaw(command, args, cwd, extra);
  const stdout = r.stdout.trim();
  let body;
  try { body = JSON.parse(stdout); } catch { assert.fail(`stdout is not one JSON value: ${stdout}\nstderr: ${r.stderr}`); }
  assert.equal(stdout, JSON.stringify(body), 'stdout must contain exactly one compact JSON value');
  progress(r.stderr);
  return { ...r, body };
}

function runRaw(command, args, cwd, extra = {}) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 8 * 1024 * 1024, ...extra });
  if (result.error) throw result.error;
  assert.equal(result.signal, null, `Child interrupted: ${command}`);
  return result;
}

function wrapper(entry, args, project, raw = false) {
  const execute = raw ? runRaw : run;
  const env = fixtureEnvironments.get(project) ?? { ...process.env };
  const childEnv = { ...env };
  delete childEnv.AIT_CORE_BIN;
  if (process.platform !== 'win32') return execute(entry, args, project, { env: childEnv });
  const parameters = [entry, ...args].map((arg, index) => {
    assert.doesNotMatch(arg, /["\0\r\n]/, 'CMD fixture arguments use files for multiline content');
    const name = `AIT_SKILLS_TEST_ARG_${index}`;
    childEnv[name] = arg.replace(/(\\+)$/, '$1$1');
    return `"!${name}!"`;
  });
  return execute(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/v:on', '/c', `"${parameters.join(' ')}"`], project, {
    windowsVerbatimArguments: true, env: childEnv,
  });
}

function cli(project, ...args) {
  const bin = process.platform === 'win32'
    ? join(project, 'project-docs', '.ait', 'ait-cli.cmd')
    : join(project, 'project-docs', '.ait', 'ait-cli');
  return wrapper(bin, args, project);
}

function cliRaw(project, ...args) {
  const bin = process.platform === 'win32'
    ? join(project, 'project-docs', '.ait', 'ait-cli.cmd')
    : join(project, 'project-docs', '.ait', 'ait-cli');
  const result = wrapper(bin, args, project, true);
  progress(result.stderr);
  return result;
}

function snapshot(root, includeModules = false) {
  return new Map(filesUnder(root, !includeModules).sort().map(file => [relative(root, file),
    lstatSync(file).isSymbolicLink() ? `link:${readlinkSync(file)}` : createHash('sha256').update(readFileSync(file)).digest('hex')]));
}

function managedSnapshot(project) {
  return Object.fromEntries(['docs','.meta','versions'].map(name => {
    const directory = join(project, 'project-docs', name);
    return [name, existsSync(directory) ? snapshot(directory) : null];
  }));
}

function commandDiagnostic({ body, stderr }) {
  if (body.ok) return 'CLI returned success';
  const { code, error, details } = body;
  const failure = JSON.stringify({ code, error, details }, (key, value) => /token/i.test(key) ? '[redacted]' : value);
  return [failure, stderr.trim()].filter(Boolean).join('\n');
}

function ok(result) {
  const diagnostic = commandDiagnostic(result);
  assert.equal(result.status, 0, diagnostic);
  assert.equal(result.body.ok, true, diagnostic);
  return result.body.data;
}

function fail(result, code) {
  const diagnostic = commandDiagnostic(result);
  assert.equal(result.status, 1, diagnostic);
  assert.equal(result.body.ok, false, diagnostic);
  if (code) assert.equal(result.body.code, code, diagnostic);
  return result.body;
}

test('distributed assets, manifests, links and runtime are internally complete', () => {
  const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
  assert.deepEqual({ name: packageJson.name, version: packageJson.version, private: packageJson.private, type: packageJson.type }, { name: 'ait-skills', version: skillVersion, private: true, type: 'module' });
  assert.equal(packageJson.scripts.test, 'node --test tests/*.test.mjs');
  assert.match(packageJson.engines.node, />=22/);
  assert.equal(coreManifest.version, coreVersion);
  assert.equal(coreManifest.name, 'ait-core');
  const binRel = typeof coreManifest.bin === 'string' ? coreManifest.bin : coreManifest.bin.ait;
  assert.ok(existsSync(resolve(dirname(corePackage), binRel)));
  assert.equal(typeof createCoreApi, 'function');

  const plugin = JSON.parse(readFileSync(join(skill, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.name, 'ait');
  assert.equal(plugin.version, skillVersion);
  for (const field of ['skills', 'agents']) {
    assert.ok(Array.isArray(plugin[field]) && plugin[field].length);
    for (const item of plugin[field]) {
      assert.match(item, /^\.\//);
      const target = resolve(skill, item);
      assert.ok(!relative(skill, target).startsWith('..'));
      assert.ok(existsSync(field === 'skills' ? join(target, 'SKILL.md') : target));
    }
  }

  for (const path of filesUnder(skill)) {
    const rel = relative(skill, path).replaceAll('\\', '/');
    if (!/\.(md|mjs|cmd)$/.test(rel) && rel !== 'bin/ait') continue;
    const text = readFileSync(path, 'utf8');
    assert.equal(text.includes('{{AIT_ENTRY}}'), false, rel);
    if (rel.endsWith('SKILL.md') || rel.startsWith('agents/')) {
      const fm = frontmatter(text);
      assert.equal(typeof fm?.name, 'string', rel);
      assert.equal(typeof fm?.description, 'string', rel);
    }
    for (const link of links(text)) assert.ok(existsSync(resolve(dirname(path), decodeURIComponent(link))), `${rel}: broken ${link}`);
  }
  for (const required of ['install.mjs', 'bin/ait', 'bin/ait.cmd', 'agents/codegen-generator.md']) assert.ok(existsSync(join(skill, required)));
});

test('every distributed target has one TDD owner, preserving declared path case', async () => {
  const old = process.cwd();
  process.chdir(repo);
  const core = createCoreApi();
  process.chdir(old);
  const versions = await core.version.list();
  assert.equal(versions.ok, true);
  const active = versions.data.versions.filter(item => !item.merged);
  assert.ok(active.length <= 1);
  if (active[0]) {
    const selectedVersion = await core.version.status({ version: active[0].version });
    assert.equal(selectedVersion.ok, true);
    assert.equal(selectedVersion.data.graph_schema, undefined, 'distribution specifications retain their legacy graph');
  }
  const selected = active[0]?.version ?? 'baseline';
  const graph = await core.graph.export(active[0] ? { version: selected } : undefined);
  assert.equal(graph.ok, true);
  const effective = new Map();
  const tddFiles = [
    ...filesUnder(join(repo, 'project-docs', 'docs', 'tdd'), false),
    ...(active[0] && existsSync(join(repo, 'project-docs', 'versions', selected, 'tdd'))
      ? filesUnder(join(repo, 'project-docs', 'versions', selected, 'tdd'), false) : []),
  ];
  for (const path of tddFiles) {
    const text = readFileSync(path, 'utf8');
    const id = text.match(/<!--\s*@id:([^\s]+)\s*-->/)?.[1];
    const declaration = text.match(/```yaml\r?\n([\s\S]*?)\r?\n```/);
    const target = declaration ? yaml.parse(declaration[1]).target_file : null;
    if (!id || !target) continue;
    effective.set(id, target);
  }
  const owners = new Map();
  for (const [id, target] of effective) {
    const key = pathKey(target);
    assert.equal(owners.has(key), false, `${target} has multiple effective TDD owners`);
    const related = await core.graph.query({ target: id, direction: 'in', rels: ['details'], version: selected });
    assert.equal(related.ok, true);
    assert.equal(related.data.edges.filter(edge => edge.dst === id).length, 1, `${id} requires one details parent`);
    owners.set(key, { id, target });
  }
  const distributed = ['package.json', 'tests/asset-contracts.test.mjs', 'tests/installation.test.mjs', ...filesUnder(skill).filter((p) => !p.includes(`${join(skill, 'node_modules')}`)).map((p) => relative(repo, p).replaceAll('\\', '/'))];
  for (const target of distributed) {
    const key = pathKey(target);
    assert.ok(owners.has(key), `missing TDD owner for ${target}`);
    assert.equal(owners.get(key).target, target);
  }
});

const protocol = 'spec-evolution/1';
const firstVersion = 'v0.1';
const prd = '[PRD]-smoke';
const requirement = `${prd}:behavior`;
const fsd = '[FSD]-smoke';
const feature = `${fsd}:feature`;
const moduleTest = `${fsd}:TEST`;
const tdd = '[TDD]-smoke';
const unitTest = `${tdd}:TEST`;
const prdFile = `prd/${prd}.md`;
const fsdFile = `fsd/${fsd}.md`;
const tddFile = `tdd/${tdd}.md`;
const implementationFile = 'hello.mjs';
const unitFile = 'tests/hello.unit.test.mjs';
const moduleFile = 'tests/hello.module.test.mjs';
const runner = { protocol: 'ait-test-runner/1', file: ['node', '--test', '{file}'], timeoutMs: 30000 };
const unitRun = { id: 'hello_unit', scenario_chunk: null, execution: { select: 'file' } };
const moduleRun = { id: 'hello_module', scenario_chunk: null, execution: { select: 'file' } };
const nonString = 'name must be a string';
const calling = 'hello(name: string): string';
const nameParameter = 'name 为必填字符串。空字符串有效，姓名按原样保留。';
const output = '同步返回 `Hello, ${name}!`，例如 hello("艾达") 返回 "Hello, 艾达!"。';
const error = `省略 name 或传入非字符串时同步抛出消息为 "${nonString}" 的 TypeError；改用字符串后可重新调用。`;
const behavior = '调用方在 Node.js >=22 中从 `./hello.mjs` 命名导入 `hello`。无初始化、状态、I/O 或副作用；相同输入始终得到相同结果。';
const unicodeCriterion = '返回 "Hello, 艾达!" 并完整保留原姓名';
const emptyCriterion = '返回 "Hello, !"，不替换空姓名';
const errorCriterion = '抛出规定的 TypeError，改用合法字符串后返回问候';

function fillTemplate(layer) {
  const replacements = {
    semantic_name: 'smoke', requirement_name: 'behavior', split_name: 'feature',
    interface_name: 'hello', signature: calling, parameters: nameParameter, returns: output, errors: error, behavior,
    产品需求或版本目标名称: '问候服务的可观察行为', 需求项名称: '原样保留姓名的问候',
    角色: '调用者', 能力: '以姓名取得可预测的问候', 价值: '核对原姓名是否保留',
    功能域名称: '问候模块', 功能块名称: '姓名问候', 目标制品名称: '姓名问候实现',
    前置条件或用户动作: '调用者请求以艾达作为姓名的问候', 可观察行为或结果: unicodeCriterion,
    异常或边界场景: '调用者以空字符串作为姓名', 用户可感知的结果: emptyCriterion,
    用户可感知的处理结果: emptyCriterion, 明确失败和恢复入口: errorCriterion,
    本模块明确不实现的功能: '不记录姓名或发送通知。',
    由其他模块承担的职责及其归属: '调用方决定问候如何展示。',
    该块明确不负责的职责及其归属: '调用方选择姓名来源及错误提示。',
    '该块承担的单一职责和可观察行为，以及继续分解或直接实现的选择': '直接实现公开姓名问候，原样接受字符串。',
    本模块的正常使用流程: '从模块公开入口传入带空格和 Unicode 的姓名',
    返回或产生可观察的整体结果: '保留首尾空白及原 Unicode 字节并返回完整问候',
    调用达到有效边界或触发契约描述的重复执行条件: '两次传入相同的 Unicode 姓名',
    产生可观察的边界结果或保持约定的状态: '两次调用返回相同的完整问候',
    调用遇到公开契约描述的失败条件: '对公开入口传入非字符串输入',
    呈现约定的错误及可观察的后置状态: errorCriterion,
    发生反向要求所约束的场景: '传入带空白的姓名',
    产生明确禁止的结果或副作用: '裁剪调用者提供的原始姓名',
    成功行为及输出断言: unicodeCriterion, 非法输入: '省略姓名或传入数字',
    '校验、依赖、进程或写入失败及无半完成状态断言': errorCriterion,
    '返回值、输出文本、生成制品、错误或状态': output,
  };
  const scope = {
    prd: '调用者可用原始姓名获得确定的问候；不请求网络操作、姓名记录或状态管理。',
    fsd: '对外提供同步姓名问候，接受包括空串在内的字符串，拒绝其它类型，无持久化或网络行为。',
    tdd: '在 Node.js 22 ESM 中实现单文件命名导出 hello；原样插入字符串，非字符串抛出 TypeError，不写入其它文件。',
  }[layer];
  const template = readFileSync(join(skill, 'templates', `TEMPLATE-${layer.toUpperCase()}-AIT-DRAFT.md`), 'utf8');
  const rendered = template.replaceAll(/\{([^}\r\n]+)\}/g, (_, name) => replacements[name] ?? scope);
  const matches = [...rendered.matchAll(/^<!-- @id:([^\s]+) -->$/gm)];
  return new Map(matches.map((match, index) => [match[1], `${rendered.slice(match.index, matches[index + 1]?.index).trimEnd()}\n`]));
}

function emptyChanges() {
  const changes = () => ({ set: [], remove: [] });
  return { nodes: changes(), add: [], remove: [], artifacts: changes(), tests: changes(), interfaces: changes(), uses: changes() };
}

function addChunks(graph, layer, file, rendered, specs) {
  assert.deepEqual([...rendered.keys()], specs.map(([id]) => id));
  return specs.map(([id, role], index) => {
    graph.nodes.set.push({ id, file, layer, role, containing_chunk: role === 'root' ? null : specs[0][0] });
    return { id, action: 'add', reason: '建立实际问候契约及独立运行判据',
      placement: { file, after_chunk: specs[index - 1]?.[0] ?? null }, content: rendered.get(id) };
  });
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function modelSource(model, ref) {
  assert.equal(model.mode, 'model-input');
  assert.ok(Number.isInteger(ref));
  const source = model.sources[ref];
  assert.ok(source, `missing model source ${ref}`);
  const bytes = Buffer.from(model.text, 'utf8');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return source.ranges.map(([start, end]) => {
    assert.ok(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end && end <= bytes.length);
    return decoder.decode(bytes.subarray(start, end));
  }).join('');
}

function namedSource(model, id) {
  return modelSource(model, model.sources.findIndex(source => source.id === id));
}

function saveJson(directory, name, payload) {
  const path = join(directory, `${name}.json`);
  writeFileSync(path, JSON.stringify(payload), 'utf8');
  return path;
}

function discussionTools({ project, drafts }) {
  const analyze = (args, request = {}) => {
    const before = managedSnapshot(project);
    const analysis = saveJson(drafts, `${args[0]}-analyze`, { protocol, kind: 'analyze', contentMode: 'model', ...request });
    const result = ok(cli(project, ...args, '--evolution-file', analysis));
    assert.equal(result.mode, 'discussion-context-model');
    assert.equal(result.layer, args[0]);
    assert.equal(result.id, args[2]);
    assert.equal(typeof result.context_token, 'string');
    assert.ok(result.context_token.length > 0);
    assert.equal(result.evolution.protocol, protocol);
    assert.equal(namedSource(result.model_input, 'original-request'), result.evolution.original_request);
    for (const source of result.evolution.sources) {
      assert.equal(result.model_input.sources[source.content_ref].id, source.id);
      assert.ok(modelSource(result.model_input, source.content_ref).length > 0, `missing discussion bytes for ${source.id}`);
    }
    assert.deepEqual(managedSnapshot(project), before);
    return result;
  };
  const apply = (args, discussion, decisions, graph) => {
    const request = args[0] === 'prd' ? { userRequest: discussion.evolution.original_request } : {};
    const proposal = saveJson(drafts, `${args[0]}-apply`, { protocol, kind: 'apply', ...request, decisions, graph });
    const token = join(drafts, `${args[0]}-context.token`);
    writeFileSync(token, discussion.context_token, 'utf8');
    const written = ok(cli(project, ...args, '--evolution-file', proposal, '--context-token-file', token));
    assert.equal(written.mode, 'written');
    assert.equal(written.phase, `${args[0]}-creating`);
    assert.deepEqual(written.evolution.decisions.map(({ id, action }) => ({ id, action })), decisions.map(({ id, action }) => ({ id, action })));
    return written;
  };
  return { analyze, apply };
}

function assertSource(discussion, id, text) {
  const source = discussion.evolution.sources.find(source => source.id === id && source.view === 'current');
  assert.ok(source, `missing current source ${id}`);
  const content = modelSource(discussion.model_input, source.content_ref);
  assert.ok(content.includes(text), `source ${id} does not contain the expected current text`);
}

function reviewInterface({ project, drafts }) {
  const before = managedSnapshot(project);
  const context = ok(cli(project, 'fsd', 'confirm', '--review-context', '--content-mode', 'model'));
  assert.equal(context.protocol, 'interface-review/1');
  assert.deepEqual(context.targets.map(target => target.target_chunk), [feature]);
  const sources = context.sources.map(source => {
    const text = modelSource(context.model_input, source.content_ref);
    assert.equal(context.model_input.sources[source.content_ref].id, source.source_id);
    assert.equal(digest(text), source.hash);
    return { ...source, text };
  });
  const source = sources.find(source => source.chunk_id === feature);
  assert.ok(source);
  const anchor = text => {
    const line = source.text.split('\n').findIndex(line => line.includes(text)) + 1;
    assert.ok(line > 0, `review contract does not include ${text}`);
    return { sourceId: source.source_id, startLine: line, endLine: line };
  };
  const signatureAnchor = anchor(calling);
  const parameterAnchor = anchor(nameParameter);
  const resultAnchor = anchor(output);
  const errorAnchor = anchor(error);
  const behaviorAnchor = anchor(behavior);
  const criteria = {
    'D19.01': ['从公开文件命名导入 hello，列明 Node 环境和无需初始化。', [signatureAnchor, behaviorAnchor]],
    'D19.02': ['唯一必填参数为字符串。空字符串合法，省略或其它类型走明示错误分支。', [parameterAnchor, errorAnchor]],
    'D19.03': ['参数和返回均为内建字符串；失败为内建 TypeError，无外部类型引用。', [signatureAnchor, errorAnchor]],
    'D19.04': ['同步返回完整的问候字符串，失败同步抛错。', [resultAnchor, errorAnchor]],
    'D19.05': ['省略或非字符串时抛出明确 TypeError，修正输入后可重新调用。', [errorAnchor]],
    'D19.06': ['调用无初始化和可变状态，修正类型后可直接再次调用。', [behaviorAnchor, errorAnchor]],
    'D19.07': ['公开契约声明无 I/O 或其它副作用，错误仅影响本次调用。', [behaviorAnchor, errorAnchor]],
    'D19.08': ['相同输入的重复调用产生相同输出，接口无凭证和状态。', [behaviorAnchor]],
    'D19.09': ['所需参数直接由调用者提供，成功值即可使用，错误分支给出重新调用方式。', [parameterAnchor, resultAnchor, errorAnchor]],
    'D19.10': ['同步计算无需宿主回调、并发协作或外部认证。', [signatureAnchor, behaviorAnchor]],
    'D19.11': ['仅 Node.js 22 或更高版本的 ESM 命名导出，按原样处理 Unicode 姓名。', [behaviorAnchor, resultAnchor]],
    'D19.12': ['公开正文有合法 Unicode 调用和实际结果，并明确边界和失败后的处理。', [resultAnchor, parameterAnchor, errorAnchor]],
  };
  const cases = {
    success: { input: ['艾达'], expected: 'Hello, 艾达!', next: '使用返回的问候文本。', basis: [resultAnchor] },
    invalid_input: { input: [12], expected: { error: 'TypeError', message: nonString }, next: '捕获 TypeError 并改用字符串。', basis: [errorAnchor] },
    state_boundary: { input: [''], expected: 'Hello, !', next: '接受空字符串的正常返回。', basis: [parameterAnchor, resultAnchor] },
    failure_recovery: { input: [], expected: { error: 'TypeError', message: nonString }, next: '将姓名设为艾达后重新调用，取得 Hello, 艾达!。', basis: [errorAnchor, resultAnchor] },
    compatibility: { input: ['雪🌨'], expected: 'Hello, 雪🌨!', next: '从 Node ESM 导入并保留姓名的全部 Unicode 字符。', basis: [behaviorAnchor, parameterAnchor] },
  };
  assert.deepEqual(managedSnapshot(project), before);
  const submission = {
    protocol: context.protocol, mutationId: 'smoke-hello-review', requestFingerprint: context.request_fingerprint,
    reviewer: { kind: 'model', identity: 'ait-skill-hello-contract' },
    items: context.targets.map(target => ({
      targetChunk: target.target_chunk, sourceFingerprint: target.source_fingerprint,
      checks: target.criteria.map(criterion => {
        const [rationale, anchors] = criteria[criterion];
        return { criterion, verdict: 'supported', rationale, anchors };
      }),
      scenarios: target.required_scenario_kinds.map(kind => {
        const { input, expected, next, basis } = cases[kind];
        return { id: kind, kind, api: 'hello', inputJson: JSON.stringify(input), expectedResultJson: JSON.stringify(expected), continuation: next, basis };
      }),
    })),
  };
  const review = saveJson(drafts, 'interface-review', submission);
  const confirmed = ok(cli(project, 'fsd', 'confirm', '--review-file', review));
  assert.equal(confirmed.phase, 'fsd-confirm');
  assert.equal(confirmed.interface_review.state, 'valid');
  assert.deepEqual(confirmed.interface_review.valid_targets, [feature]);
}

function checkGraph(project, version) {
  const graph = ok(cli(project, 'specgraph', 'export', '--version', version));
  const nodes = new Map(graph.specs.map(node => [node.chunk_id, node]));
  const bindings = [[tdd, tddFile, implementationFile, 'root', null], [moduleTest, fsdFile, moduleFile, 'test', fsd],
    [unitTest, tddFile, unitFile, 'test', tdd]];
  assert.equal(graph.specs.filter(node => node.metadata.artifact_binding).length, bindings.length);
  for (const [id, file, target, role, parent] of bindings) {
    const node = nodes.get(id);
    assert.equal(node.file, file);
    assert.equal(node.metadata.role, role);
    assert.equal(node.metadata.containingChunk, parent);
    assert.deepEqual(node.metadata.artifact_binding, { owner: id, target });
  }
  for (const [src, dst, rel] of [[prd, fsd, 'derives'], [feature, tdd, 'details']]) {
    assert.equal(graph.edges.filter(edge => edge.src === nodes.get(src).uri && edge.dst === nodes.get(dst).uri && edge.rel === rel).length, 1);
  }
  for (const [id, kind, subjects, run, unitTargets] of [[moduleTest, 'module', [feature], moduleRun, [unitTest]],
    [unitTest, 'unit', [tdd], unitRun, []]]) {
    const coverage = nodes.get(id).metadata.test_coverage;
    assert.deepEqual([coverage.test, coverage.kind, coverage.subjects, coverage.testTdds, coverage.childTests, coverage.unitTargets],
      [id, kind, subjects, [], [], unitTargets]);
    assert.deepEqual(coverage.requiredRuns, [{ id: run.id, scenario: run.scenario_chunk, execution: run.execution }]);
  }
  const [entry] = nodes.get(feature).metadata.interface_exports;
  assert.deepEqual([entry.symbol, entry.boundary, entry.definition, entry.implementation, entry.projectPublic], ['hello', feature, feature, feature, true]);
}

function deliver({ project, bundleRoot }, owner, version = firstVersion) {
  const [id, file, kind, target, state] = owner;
  const pointer = ok(cli(project, 'codegen', 'prepare', id, '--version', version, '--content-mode', 'model'));
  assert.deepEqual([pointer.owner_chunk_id, pointer.owner_file, pointer.owner_kind, pointer.target_file, pointer.version], [id, file, kind, target, version]);
  assert.equal(pointer.tdd_root, kind === 'tdd-root' ? id : undefined);
  assert.ok(isAbsolute(pointer.source_file));
  assert.ok(pointer.source_file.endsWith(normalize(file)), 'wrong specification source for delivery');
  assert.equal(existsSync(pointer.source_file), true);
  assert.ok(isAbsolute(pointer.bundle_path));
  const dir = dirname(realpathSync(pointer.bundle_path));
  assert.equal(pathKey(dirname(dir)), pathKey(realpathSync(bundleRoot)));
  assert.ok(relative(bundleRoot, dir).split(sep).at(-1).startsWith('ait-codegen-'));
  const bytes = readFileSync(pointer.bundle_path);
  assert.equal(bytes.length, pointer.bytes);
  assert.equal(digest(bytes), pointer.sha256);
  const model = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  assert.equal(model.sources[0].id, 'Generation context');
  const context = JSON.parse(modelSource(model, 0));
  assert.deepEqual([context.version.id, context.owner, context.ownerFile, context.target], [version, id, file, target]);
  let ownerDesignPresent = false;
  for (const item of context.items) {
    assert.equal(model.sources[item.sourceNumber - 1].id, item.id);
    const text = modelSource(model, item.sourceNumber - 1);
    assert.equal(Buffer.byteLength(text), item.textBytes);
    assert.equal(digest(text), item.textSha256);
    const coversOwner = [item.source, ...item.coveredChunks].some(source => source.file === file && source.chunk === id);
    if (item.source.file === file && item.view === 'current' && coversOwner && text.includes(`<!-- @id:${id} -->`)) {
      ownerDesignPresent = true;
    }
  }
  assert.ok(ownerDesignPresent, `delivery did not include the actual ${id} design in ${file}`);
  if (kind === 'fsd-test') assert.ok(model.text.includes(calling), 'module delivery must expose the actual project-public interface');
  if (kind === 'tdd-test') assert.equal(context.artifacts.find(artifact => artifact.tested_file)?.tested_file, implementationFile);
  assert.deepEqual(context.artifacts.filter(artifact => artifact.target_file).map(artifact => [artifact.target_file, artifact.state]), [[target, state]]);
  for (const artifact of context.artifacts) {
    const source = artifact.sourceNumber - 1;
    assert.equal(model.sources[source].id, artifact.id);
    const text = modelSource(model, source);
    const path = join(project, artifact.tested_file ?? artifact.target_file);
    if (artifact.state === 'loaded') {
      const original = readFileSync(path);
      assert.equal(artifact.bytes, original.length);
      assert.equal(artifact.sha256, digest(original));
      assert.deepEqual(Buffer.from(text), original);
    } else {
      assert.equal(artifact.state, 'absent');
      assert.equal(existsSync(path), false);
      assert.equal(artifact.bytes, 0);
      assert.equal(artifact.sha256, null);
      assert.equal(text, '');
    }
  }
  if (kind === 'tdd-test' || kind === 'fsd-test') {
    const module = kind === 'fsd-test';
    assert.deepEqual([context.testReview.kind, context.testReview.boundary, context.testReview.subjects],
      module ? ['module', 'module-public-behavior', [feature]] : ['unit', 'file', [tdd]]);
    assert.ok(context.testReview.checks.length > 0);
    const execution = JSON.parse(namedSource(model, 'Current TEST execution'));
    assert.deepEqual([execution.owner, execution.target_file, execution.unitTargets], [id, target, module ? [unitTest] : []]);
    assert.deepEqual(execution.selections, [{ select: 'file', requiredRuns: [{ id: module ? moduleRun.id : unitRun.id, scenario: null }] }]);
    assert.deepEqual(JSON.parse(namedSource(model, 'Current TEST runner selection')), runner);
  }
  return pointer;
}

function receipt(project, pointer) {
  const record = ok(cli(project, 'codegen', 'receipt', '--generation-token', pointer.generation_token));
  assert.deepEqual([record.version, record.owner_chunk_id, record.owner_file, record.owner_kind, record.target_file, record.bundle_sha256],
    [pointer.version, pointer.owner_chunk_id, pointer.owner_file, pointer.owner_kind, pointer.target_file, pointer.sha256]);
  assert.equal(record.artifact_sha256, digest(readFileSync(join(project, pointer.target_file))));
}

function writeArtifacts(fixture) {
  const { project } = fixture;
  const ordinary = [tdd, tddFile, 'tdd-root', implementationFile];
  const first = deliver(fixture, [...ordinary, 'absent']);
  const second = deliver(fixture, [...ordinary, 'absent']);
  fail(cli(project, 'codegen', 'receipt', '--generation-token', first.generation_token), 'GENERATION_TOKEN_STALE');
  const implementation = [
    'export function hello(name) {',
    `  if (typeof name !== 'string') throw new TypeError(${JSON.stringify(nonString)});`,
    '  return `Hello, ${name}!`;',
    '}', '',
  ].join('\n');
  const artifact = join(project, implementationFile);
  writeFileSync(artifact, implementation, 'utf8');
  receipt(project, second);
  writeFileSync(artifact, `${implementation}// temporary change\n`, 'utf8');
  const changed = ok(cli(project, 'codegen', 'verify', '--version', firstVersion));
  assert.equal(changed.enforcement, 'report');
  assert.equal(changed.passed, true);
  assert.ok(changed.findings.some(finding => finding.target_file === implementationFile && finding.code === 'GENERATION_ARTIFACT_CHANGED'));
  writeFileSync(artifact, implementation, 'utf8');
  const final = deliver(fixture, [...ordinary, 'loaded']);
  receipt(project, final);

  const unit = deliver(fixture, [unitTest, tddFile, 'tdd-test', unitFile, 'absent']);
  const module = deliver(fixture, [moduleTest, fsdFile, 'fsd-test', moduleFile, 'absent']);
  const imports = ["import assert from 'node:assert/strict';", "import test from 'node:test';",
    "import { hello } from '../hello.mjs';", ''].join('\n');
  mkdirSync(join(project, 'tests'));
  writeFileSync(join(project, unitFile), `${imports}
test('returns the exact value for Unicode and empty input', () => {
  assert.equal(hello('艾达'), 'Hello, 艾达!');
  assert.equal(hello(''), 'Hello, !');
});
test('rejects absent and non-string input with the declared error', () => {
  for (const invalid of [undefined, 12, null]) {
    assert.throws(() => hello(invalid), { name: 'TypeError', message: ${JSON.stringify(nonString)} });
  }
});
`, 'utf8');
  writeFileSync(join(project, moduleFile), `${imports}
import { existsSync } from 'node:fs';

test('the public module preserves original input and accepts a valid call after an error', () => {
  assert.throws(() => hello({ name: '雪' }), TypeError);
  assert.equal(hello(' 雪🌨 '), 'Hello,  雪🌨 !');
  assert.equal(hello(' 雪🌨 '), 'Hello,  雪🌨 !');
  assert.equal(existsSync(new URL('../../fail-module', import.meta.url)), false, 'external fixture condition blocks acceptance');
});
`, 'utf8');
  receipt(project, unit);
  receipt(project, module);
  const verified = ok(cli(project, 'codegen', 'verify', '--version', firstVersion));
  assert.equal(verified.passed, true);
  assert.deepEqual(verified.findings, []);
  return final;
}

function checkAcceptance(fixture) {
  const { project, failureFlag } = fixture;
  const before = managedSnapshot(project);
  const { command, layered: planned } = ok(cli(project, 'acceptance', 'show'));
  assert.equal(command, null);
  assert.equal(planned.version, firstVersion);
  assert.equal(planned.complete, false);
  assert.deepEqual(planned.evidence, []);
  const listed = new Map(planned.required_runs.map(run => [run.id, run]));
  assert.equal(listed.size, 2);
  for (const [run, owner, file, after] of [[unitRun, unitTest, unitFile, []], [moduleRun, moduleTest, moduleFile, [unitRun.id]]]) {
    assert.deepEqual(listed.get(run.id), { ...run, test_chunk: owner, file });
    const item = planned.plan.runs.find(item => item.id === run.id);
    assert.deepEqual([item.argv, item.after], [['node', '--test', file], after]);
  }
  assert.deepEqual(managedSnapshot(project), before);

  writeFileSync(failureFlag, 'fail the real module TEST', 'utf8');
  fail(cli(project, 'version', 'confirm', firstVersion), 'ACCEPTANCE_FAILED');
  const failed = ok(cli(project, 'version', 'status', firstVersion, '--inspect'));
  assert.equal(failed.phase, 'tdd-confirm');
  assert.equal(failed.confirmation.state, 'missing');
  assert.equal(failed.acceptance.complete, false);
  const passedUnit = failed.acceptance.evidence.find(entry => entry.run_id === unitRun.id);
  const failedModule = failed.acceptance.evidence.find(entry => entry.run_id === moduleRun.id);
  assert.deepEqual([passedUnit.status, passedUnit.exit_code], ['passed', 0]);
  assert.deepEqual([failedModule.status, failedModule.exit_code], ['failed', 1]);
  assert.ok(passedUnit.evidence_id && passedUnit.started_at && passedUnit.finished_at);
  assert.ok(failedModule.evidence_id && failedModule.started_at && failedModule.finished_at);
  fail(cli(project, 'version', 'merge', firstVersion), 'CONFIRMATION_REQUIRED');
  const independent = ok(cli(project, 'acceptance', 'run'));
  assert.deepEqual([independent.ran, independent.passed, independent.exitCode, independent.layered.complete], [true, false, 1, false]);
  const independentUnit = independent.layered.evidence.find(entry => entry.run_id === unitRun.id);
  assert.equal(independentUnit.status, 'passed');
  assert.notEqual(independentUnit.evidence_id, passedUnit.evidence_id);
  fail(cli(project, 'version', 'merge', firstVersion), 'CONFIRMATION_REQUIRED');

  rmSync(failureFlag);

  const confirmed = ok(cli(project, 'version', 'confirm', firstVersion));
  assert.deepEqual([confirmed.acceptance.ran, confirmed.acceptance.passed, confirmed.acceptance.exitCode], [true, true, 0]);
  const resumed = confirmed.acceptance.layered;
  assert.equal(resumed.complete, true);
  assert.equal(resumed.plan_fingerprint, planned.plan_fingerprint);
  assert.deepEqual(resumed.evidence.find(entry => entry.run_id === unitRun.id), passedUnit);
  const passedModule = resumed.evidence.find(entry => entry.run_id === moduleRun.id);
  assert.deepEqual([passedModule.status, passedModule.exit_code], ['passed', 0]);
  assert.notEqual(passedModule.evidence_id, failedModule.evidence_id);
  assert.deepEqual(confirmed.generation_receipts.findings, []);
  const inspected = ok(cli(project, 'version', 'status', firstVersion, '--inspect'));
  assert.equal(inspected.confirmation.state, 'valid');
  assert.equal(ok(cli(project, 'version', 'merge', firstVersion)).version, firstVersion);
  return resumed.evidence;
}

function checkFollowUp(fixture, analyze, apply, prdArgs, fsdArgs) {
  const { project } = fixture;
  const version = 'v0.2';
  const baselinePrd = readFileSync(join(project, 'project-docs', 'docs', prdFile), 'utf8');
  const opened = ok(cli(project, 'version', 'create', version));
  assert.deepEqual([opened.version, opened.based_on, opened.graph_schema], [version, firstVersion, 'ait-specgraph/2']);
  const before = analyze(prdArgs, { userRequest: '问候功能继续保留原姓名，将显示的结尾改为句点。' });
  const full = before.evolution.sources.find(source => source.view === 'current' && source.projection === 'document');
  assert.ok(full, 'subsequent PRD discussion must include the whole document');
  const currentContent = modelSource(before.model_input, full.content_ref);
  assert.equal(currentContent, baselinePrd);
  assert.ok(currentContent.includes(`<!-- @id:${prd} -->`));
  const currentRequirement = currentContent.slice(currentContent.indexOf(`<!-- @id:${requirement} -->`));
  assert.ok(currentRequirement.includes(unicodeCriterion));
  assert.ok(before.evolution.required_decisions.some(item => item.id === requirement));
  const updatedRequirement = currentRequirement.replaceAll('Hello, 艾达!', 'Hello, 艾达.').replaceAll('Hello, !', 'Hello, .');
  assert.notEqual(currentRequirement, updatedRequirement);
  assert.ok(!updatedRequirement.includes(unicodeCriterion));
  apply(prdArgs, before, [{ id: requirement, action: 'modify', reason: '更换问候结束标点并移除旧期望', content: updatedRequirement }], emptyChanges());
  const after = analyze(prdArgs, { userRequest: before.evolution.original_request });
  const effective = after.evolution.sources.find(source => source.projection === 'document' && source.view === 'current');
  const updatedPrd = modelSource(after.model_input, effective.content_ref);
  const marker = `<!-- @id:${requirement} -->`;
  assert.equal(updatedPrd.split(marker)[0], currentContent.split(marker)[0]);
  assert.ok(updatedPrd.includes('Hello, 艾达.'));
  assert.ok(!updatedPrd.includes('Hello, 艾达!'));
  const confirmed = ok(cli(project, 'prd', 'confirm'));
  assert.equal(confirmed.phase, 'prd-confirm');
  const design = analyze(fsdArgs);
  const change = design.evolution.upstream_changes.find(item => item.source_id === requirement);
  assert.ok(change, 'FSD must receive the confirmed change on the real requirement');
  assert.ok(confirmed.confirmed_batches.includes(change.batch_id));
  assert.ok(modelSource(design.model_input, change.before_ref).includes('Hello, 艾达!'));
  assert.ok(modelSource(design.model_input, change.after_ref).includes('Hello, 艾达.'));
  checkGraph(project, version);
  const status = ok(cli(project, 'version', 'status', version));
  assert.deepEqual([status.version, status.phase, status.graph_schema], [version, 'prd-confirm', 'ait-specgraph/2']);
  const panel = ok(cli(project, 'state', '--format', 'json'));
  assert.deepEqual([panel.version, panel.phase], [version, 'prd-confirm']);
  return version;
}

test('filled templates drive the installed /2 CLI through review, delivery, confirmation and inheritance', { timeout: 240000 }, (t) => {
  const fixture = tempProject(t);
  const { project, drafts, bundleRoot } = fixture;
  const entry = process.platform === 'win32' ? join(skill, 'bin', 'ait.cmd') : join(skill, 'bin', 'ait');
  const initialized = ok(wrapper(entry, ['init', '--name', 'smoke'], project));
  assert.deepEqual([initialized.project_model, initialized.specification_state], [protocol, 'empty']);
  const noActiveBefore = managedSnapshot(project);
  const checking = ok(cli(project, 'init', '--check'));
  assert.deepEqual([checking.ok, checking.missing], [true, []]);
  const { capabilities } = ok(cli(project, 'version', 'status', '--capabilities'));
  assert.equal(capabilities.package_version, coreVersion);
  for (const bit of ['spec_evolution', 'model_input', 'structured_graph', 'direct_test_artifacts', 'graph_test_execution', 'interface_review']) {
    assert.equal(capabilities[bit], 1, bit);
  }
  assert.deepEqual(ok(cli(project, 'baseline-summary', '--scope', 'prd', '--format', 'json')), []);
  const emptyGraph = ok(cli(project, 'specgraph', 'export'));
  assert.deepEqual([emptyGraph.specs, emptyGraph.edges], [[], []]);
  fail(cli(project, 'state', '--format', 'json'), 'NO_VERSION');
  fail(cli(project, 'codegen', 'prepare', tdd), 'NO_ACTIVE_VERSION');
  assert.deepEqual(managedSnapshot(project), noActiveBefore);
  assert.equal(ok(cli(project, 'version', 'create', firstVersion)).graph_schema, 'ait-specgraph/2');
  const runnerFile = saveJson(drafts, 'runner', runner);
  const configured = ok(cli(project, 'acceptance', 'set', '--runner-file', runnerFile));
  assert.equal(configured.layered.version, firstVersion);
  const prdArgs = ['prd', 'create', prd];
  const fsdArgs = ['fsd', 'create', fsd, '--parent', prd];
  const tddArgs = ['tdd', 'create', tdd, '--parent', feature];
  const { analyze, apply } = discussionTools(fixture);
  const request = '为艾达返回完整问候\n保留 Unicode 姓名和空字符串，拒绝非字符串。';
  const prdDiscussion = analyze(prdArgs, { userRequest: request });
  assert.equal(prdDiscussion.version, firstVersion);
  assert.equal(prdDiscussion.evolution.original_request, request);
  assert.ok(!prdDiscussion.evolution.sources.some(source => source.projection === 'document'));
  const prdText = fillTemplate('prd');
  const prdChanges = emptyChanges();
  apply(prdArgs, prdDiscussion, addChunks(prdChanges, 'prd', prdFile, prdText, [[prd, 'root'], [requirement, 'responsibility']]), prdChanges);
  assert.equal(ok(cli(project, 'prd', 'confirm')).phase, 'prd-confirm');

  const fsdText = fillTemplate('fsd');
  const moduleCoverage = { test_chunk: moduleTest, kind: 'module', subjects: [feature], test_tdd_roots: [], child_tests: [], unit_targets: [], runs: [moduleRun] };
  const fsdChanges = emptyChanges();
  fsdChanges.add.push({ src: prd, dst: fsd, rel: 'derives' });
  fsdChanges.artifacts.set.push({ owner_chunk: moduleTest, target_file: moduleFile });
  fsdChanges.tests.set.push(moduleCoverage);
  fsdChanges.interfaces.set.push({ boundary_chunk: feature, definition_chunk: feature, implementation_chunk: feature, symbol: 'hello', project_public: true });
  const fsdDiscussion = analyze(fsdArgs);
  assert.equal(fsdDiscussion.parent, prd);
  const sourceChange = fsdDiscussion.evolution.upstream_changes.find(item => item.source_id === requirement);
  assert.ok(sourceChange && sourceChange.before_ref === null);
  assert.ok(modelSource(fsdDiscussion.model_input, sourceChange.after_ref).includes(unicodeCriterion));
  apply(fsdArgs, fsdDiscussion, addChunks(fsdChanges, 'fsd', fsdFile, fsdText, [[fsd, 'root'], [feature, 'responsibility'], [moduleTest, 'test']]), fsdChanges);
  reviewInterface(fixture);

  const tddDiscussion = analyze(tddArgs);
  assert.equal(tddDiscussion.parent, feature);
  assertSource(tddDiscussion, feature, calling);
  const tddText = fillTemplate('tdd');
  const tddChanges = emptyChanges();
  tddChanges.add.push({ src: feature, dst: tdd, rel: 'details' });
  tddChanges.artifacts.set.push({ owner_chunk: tdd, target_file: implementationFile }, { owner_chunk: unitTest, target_file: unitFile });
  tddChanges.tests.set.push({ test_chunk: unitTest, kind: 'unit', subjects: [tdd], test_tdd_roots: [], child_tests: [], unit_targets: [], runs: [unitRun] },
    { ...moduleCoverage, unit_targets: [unitTest] });
  apply(tddArgs, tddDiscussion, addChunks(tddChanges, 'tdd', tddFile, tddText, [[tdd, 'root'], [unitTest, 'test']]), tddChanges);
  const beforeTddConfirm = managedSnapshot(project);
  fail(cli(project, 'codegen', 'prepare', unitTest, '--version', firstVersion), 'TDD_NOT_CONFIRMED');
  assert.deepEqual(readdirSync(bundleRoot), []);
  assert.deepEqual(managedSnapshot(project), beforeTddConfirm);
  assert.equal(ok(cli(project, 'tdd', 'confirm')).phase, 'tdd-confirm');

  const readBefore = managedSnapshot(project);
  const panel = ok(cli(project, 'state', '--format', 'json'));
  assert.equal(panel.phase, 'tdd-confirm');
  assert.equal(panel.counts.tdd, 2);
  assert.deepEqual(new Set(panel.tdd_chunks), new Set([tdd, unitTest]));
  const query = '可执行 验收 & ! 中文';
  assert.equal(ok(cli(project, 'search', query)).query, query);
  const depends = ok(cli(project, 'specgraph', 'query', feature, '--depends-on', '--direction', 'out'));
  assert.equal(depends.direction, 'out');
  assert.deepEqual(depends.edges, []);
  checkGraph(project, firstVersion);
  assert.deepEqual(managedSnapshot(project), readBefore);
  const delivery = writeArtifacts(fixture);
  const expectedEvidence = checkAcceptance(fixture);

  const historicalBefore = managedSnapshot(project);
  const historical = ok(cli(project, 'version', 'status', firstVersion, '--inspect'));
  assert.equal(historical.phase, 'merged');
  assert.equal(historical.acceptance.complete, true);
  assert.deepEqual(historical.acceptance.evidence, expectedEvidence);
  assert.equal(ok(cli(project, 'version', 'status', firstVersion)).graph_schema, 'ait-specgraph/2');
  assert.deepEqual(ok(cli(project, 'codegen', 'verify', '--version', firstVersion)).findings, []);
  fail(cli(project, 'codegen', 'receipt', '--generation-token', delivery.generation_token), 'NO_ACTIVE_VERSION');
  fail(cli(project, 'state', '--format', 'json'), 'NO_VERSION');
  const historicalPanel = ok(cli(project, 'state', '--version', firstVersion, '--format', 'json'));
  assert.deepEqual([historicalPanel.version, historicalPanel.phase, historicalPanel.merged], [firstVersion, 'merged', true]);
  const summaryJson = ok(cli(project, 'baseline-summary', '--scope', 'prd', '--format', 'json'));
  const summaryYaml = cliRaw(project, 'baseline-summary', '--scope', 'prd');
  assert.equal(summaryYaml.status, 0);
  assert.ok(Array.isArray(summaryJson) && summaryJson.length > 0);
  assert.deepEqual(yaml.parse(summaryYaml.stdout), summaryJson);
  assert.deepEqual(managedSnapshot(project), historicalBefore);

  const current = checkFollowUp(fixture, analyze, apply, prdArgs, fsdArgs);
  assert.equal(current, 'v0.2');
  const laterBefore = managedSnapshot(project);
  fail(cli(project, 'codegen', 'prepare', tdd, '--version', firstVersion), 'PHASE_NOT_OPEN');
  fail(cli(project, 'codegen', 'receipt', '--generation-token', delivery.generation_token), 'TDD_NOT_CONFIRMED');
  const original = ok(cli(project, 'version', 'status', firstVersion, '--inspect'));
  assert.deepEqual(original.acceptance.evidence, expectedEvidence);
  assert.equal(original.phase, 'merged');
  assert.deepEqual(ok(cli(project, 'codegen', 'verify', '--version', firstVersion)).findings, []);
  assert.deepEqual(managedSnapshot(project), laterBefore);

  const installedBefore = snapshot(skill, true);
  const check = ok(run(process.execPath, [join(skill, 'install.mjs'), '--check'], project));
  assert.deepEqual([check.installed, check.package, check.version], [true, 'ait-core', coreVersion]);
  assert.deepEqual(snapshot(skill, true), installedBefore);
});
