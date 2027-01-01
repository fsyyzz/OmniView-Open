#!/usr/bin/env node
import assert from 'node:assert/strict';
import { validateCommitMessage } from '../.codex/scripts/validate-commit-msg.mjs';

const header = 'perf(viewer): 优化多格式渲染与交互体验';
const copilotTrailer =
  'Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>';

assert.equal(validateCommitMessage(header).ok, true);
assert.equal(validateCommitMessage(`${header}\n\n${copilotTrailer}`).ok, true);
assert.equal(
  validateCommitMessage(`${header}\n\nCo-authored-by: Other Person <other@example.com>`).ok,
  false
);
assert.equal(
  validateCommitMessage(`${header}\n\n${copilotTrailer}\nAuthor: Other Person`).ok,
  false
);

console.log('✅ 提交信息校验允许固定 Copilot trailer 并拒绝其他作者署名');
