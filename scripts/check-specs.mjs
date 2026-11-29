#!/usr/bin/env node
// Spec consistency checker for .kiro/specs and .kiro/steering. Node only, no dependencies.
// Usage: node scripts/check-specs.mjs        Exit 0 when clean, 1 when any problem is found.
//
// Fails when:
//  - a spec folder lacks requirements.md, design.md or tasks.md
//  - requirement numbers or acceptance-criterion numbers are duplicated or skipped,
//    a requirement has no acceptance criterion, or its heading lacks [MVP] or [STRETCH]
//  - property numbers are duplicated or skipped, or a property has no "Validates: Requirements" link
//  - a property or a task cites a requirement that does not exist, or a reference cannot be parsed
//  - a task cites a property that does not exist or whose title differs from design.md
//  - a property listed as required in testing.md does not exist or is only in optional (*) tasks
//  - a steering file lacks valid front matter
// Warns (does not fail) when a property is not referenced by any task.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const specsDir = join(root, '.kiro', 'specs');
const steeringDir = join(root, '.kiro', 'steering');

const problems = [];
const warnings = [];
const rel = (p) => relative(root, p).split('\\').join('/');
const fail = (file, line, msg) => problems.push(`${rel(file)}${line ? `:${line}` : ''}: ${msg}`);
const warn = (file, line, msg) => warnings.push(`${rel(file)}${line ? `:${line}` : ''}: ${msg}`);
const lines = (file) => readFileSync(file, 'utf8').split(/\r?\n/);

// Checks that numbers are 1..n in order with no gaps or repeats.
function checkSequence(nums, file, what) {
  const seen = new Set();
  nums.forEach(({ n, line }, i) => {
    if (seen.has(n)) fail(file, line, `duplicate ${what} ${n}`);
    else if (n !== i + 1) fail(file, line, `${what} ${n} found where ${i + 1} was expected (skipped or out of order)`);
    seen.add(n);
  });
}

// Parses "1.3, 1.4" into ['1.3', '1.4']; reports anything that is not N.M.
function parseRefs(text, file, line) {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((ref) => {
      if (/^\d+\.\d+$/.test(ref)) return true;
      fail(file, line, `cannot parse requirement reference "${ref}" (expected N.M)`);
      return false;
    });
}

function parseRequirements(file) {
  const reqs = new Map(); // number -> { criteria: Set, line }
  const order = [];
  let current = null;
  let inCriteria = false;
  let critOrder = [];
  const closeReq = () => {
    if (!current) return;
    if (critOrder.length === 0) fail(file, current.line, `Requirement ${current.n} has no acceptance criteria`);
    checkSequence(critOrder, file, `acceptance criterion of Requirement ${current.n}:`);
  };
  lines(file).forEach((text, i) => {
    const line = i + 1;
    const h = text.match(/^### Requirement (\d+):\s*(.*)$/);
    if (h) {
      closeReq();
      const n = Number(h[1]);
      if (!/\[(MVP|STRETCH)\]/.test(h[2])) fail(file, line, `Requirement ${n} heading lacks an [MVP] or [STRETCH] tag`);
      current = { n, line, criteria: new Set() };
      if (!reqs.has(n)) reqs.set(n, current);
      order.push({ n, line });
      inCriteria = false;
      critOrder = [];
      return;
    }
    if (/^#{1,3} /.test(text)) { closeReq(); current = null; inCriteria = false; return; }
    if (current && /^#### Acceptance Criteria/.test(text)) { inCriteria = true; return; }
    if (current && /^#### /.test(text)) { inCriteria = false; return; }
    const c = inCriteria && text.match(/^(\d+)\.\s/);
    if (c) {
      const n = Number(c[1]);
      current.criteria.add(n);
      critOrder.push({ n, line });
    }
  });
  closeReq();
  checkSequence(order, file, 'Requirement');
  return reqs;
}

function requirementExists(reqs, ref) {
  const [r, c] = ref.split('.').map(Number);
  return reqs.has(r) && reqs.get(r).criteria.has(c);
}

function parseDesign(file, reqs) {
  const props = new Map(); // number -> { title, line }
  const order = [];
  let current = null;
  const closeProp = () => {
    if (current && !current.validated) fail(file, current.line, `Property ${current.n} has no "**Validates: Requirements ...**" line`);
  };
  lines(file).forEach((text, i) => {
    const line = i + 1;
    const h = text.match(/^### Property (\d+):\s*(.+?)\s*$/);
    if (h) {
      closeProp();
      const n = Number(h[1]);
      current = { n, title: h[2], line, validated: false };
      if (!props.has(n)) props.set(n, current);
      order.push({ n, line });
      return;
    }
    if (/^#{1,3} /.test(text)) { closeProp(); current = null; return; }
    const v = current && text.match(/^\*\*Validates: Requirements ([^*]+)\*\*/);
    if (v) {
      current.validated = true;
      for (const ref of parseRefs(v[1], file, line)) {
        if (!requirementExists(reqs, ref)) fail(file, line, `Property ${current.n} validates missing requirement ${ref}`);
      }
    }
  });
  closeProp();
  checkSequence(order, file, 'Property');
  return props;
}

function parseTasks(file, reqs, props) {
  const usage = new Map(); // property number -> { optional: boolean[] }
  let taskOptional = false;
  let taskId = null;
  lines(file).forEach((text, i) => {
    const line = i + 1;
    const t = text.match(/^\s*- \[[ xX-]\](\*)?\s+([\d.]+)\s/);
    if (t) { taskOptional = Boolean(t[1]); taskId = t[2].replace(/\.$/, ''); }
    for (const m of text.matchAll(/_Requirements:\s*([^_]+)_/g)) {
      for (const ref of parseRefs(m[1], file, line)) {
        if (!requirementExists(reqs, ref)) fail(file, line, `task ${taskId ?? '?'} cites missing requirement ${ref}`);
      }
    }
    for (const m of text.matchAll(/\*\*Validates: Requirements ([^*]+)\*\*/g)) {
      for (const ref of parseRefs(m[1], file, line)) {
        if (!requirementExists(reqs, ref)) fail(file, line, `task ${taskId ?? '?'} validates missing requirement ${ref}`);
      }
    }
    const p = text.match(/\*\*Property (\d+):\s*(.+?)\*\*/);
    if (p) {
      const n = Number(p[1]);
      if (!props.has(n)) fail(file, line, `task ${taskId ?? '?'} cites missing Property ${n}`);
      else if (props.get(n).title !== p[2].trim()) {
        fail(file, line, `task ${taskId ?? '?'} names Property ${n} "${p[2].trim()}" but design.md says "${props.get(n).title}"`);
      }
      if (!usage.has(n)) usage.set(n, { optional: [] });
      usage.get(n).optional.push(taskOptional);
    }
  });
  return usage;
}

// testing.md table rows: | 01-audit-engine | Area | 1 (text), 2 (text) |
function parseRequiredProperties(file, specNames) {
  const required = [];
  lines(file).forEach((text, i) => {
    const cells = text.split('|').map((c) => c.trim());
    if (cells.length < 5 || !specNames.includes(cells[1])) return;
    for (const m of cells[3].matchAll(/(?:^|,\s*)(\d+)\s*\(/g)) required.push({ spec: cells[1], n: Number(m[1]), line: i + 1 });
  });
  return required;
}

function checkSteering() {
  const valid = new Set(['always', 'fileMatch', 'manual', 'auto']);
  for (const name of readdirSync(steeringDir).filter((f) => f.endsWith('.md')).sort()) {
    const file = join(steeringDir, name);
    const all = lines(file);
    if (all[0] !== '---') { fail(file, 1, 'missing front matter (first line must be ---)'); continue; }
    const end = all.indexOf('---', 1);
    if (end < 0) { fail(file, 1, 'front matter is not closed with ---'); continue; }
    const fm = Object.fromEntries(
      all.slice(1, end).map((l) => l.match(/^([A-Za-z]+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]),
    );
    if (!fm.inclusion) fail(file, 1, 'front matter lacks "inclusion"');
    else if (!valid.has(fm.inclusion)) fail(file, 1, `unknown inclusion "${fm.inclusion}"`);
    if (fm.inclusion === 'fileMatch' && !fm.fileMatchPattern) fail(file, 1, 'inclusion fileMatch needs fileMatchPattern');
    if (fm.inclusion === 'auto' && (!fm.name || !fm.description)) fail(file, 1, 'inclusion auto needs name and description');
  }
}

// ---- main ----
const specNames = readdirSync(specsDir).filter((d) => statSync(join(specsDir, d)).isDirectory()).sort();
const designProps = new Map();
const taskUsage = new Map();
let reqCount = 0, critCount = 0, propCount = 0;

for (const spec of specNames) {
  const dir = join(specsDir, spec);
  const missing = ['requirements.md', 'design.md', 'tasks.md'].filter((f) => !existsSync(join(dir, f)));
  if (missing.length) { fail(dir, 0, `missing ${missing.join(', ')}`); continue; }
  const reqs = parseRequirements(join(dir, 'requirements.md'));
  const props = parseDesign(join(dir, 'design.md'), reqs);
  const usage = parseTasks(join(dir, 'tasks.md'), reqs, props);
  for (const [n, p] of props) if (!usage.has(n)) warn(join(dir, 'design.md'), p.line, `Property ${n} is not referenced by any task`);
  designProps.set(spec, props);
  taskUsage.set(spec, usage);
  reqCount += reqs.size;
  critCount += [...reqs.values()].reduce((a, r) => a + r.criteria.size, 0);
  propCount += props.size;
}

const testingFile = join(steeringDir, 'testing.md');
const required = existsSync(testingFile) ? parseRequiredProperties(testingFile, specNames) : [];
for (const { spec, n, line } of required) {
  if (!designProps.get(spec)?.has(n)) { fail(testingFile, line, `required ${spec} Property ${n} does not exist in design.md`); continue; }
  const use = taskUsage.get(spec)?.get(n);
  if (!use) fail(testingFile, line, `required ${spec} Property ${n} has no task`);
  else if (use.optional.every(Boolean)) fail(testingFile, line, `required ${spec} Property ${n} appears only in optional (*) tasks`);
}

checkSteering();

for (const w of warnings) console.log(`warning: ${w}`);
if (problems.length) {
  for (const p of problems) console.error(`error: ${p}`);
  console.error(`check-specs: ${problems.length} problem(s) found.`);
  process.exit(1);
}
console.log(
  `check-specs: OK. ${specNames.length} specs, ${reqCount} requirements, ${critCount} acceptance criteria, ` +
    `${propCount} properties (${required.length} required for MVP), ` +
    `${readdirSync(steeringDir).filter((f) => f.endsWith('.md')).length} steering files.`,
);
