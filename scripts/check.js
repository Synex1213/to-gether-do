'use strict';
// Local review helper. No fetch, installation, generation or deployment.
const { spawnSync, execFileSync } = require('node:child_process');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { THEMES, normalizeConfig } = require('../desktop/config');
const { version } = require('../package.json');

const { values } = parseArgs({ options: {
  context: { type: 'boolean' }, base: { type: 'string' }
} });
process.chdir(path.resolve(__dirname, '..'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const resolve = ref => git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
const head = resolve('HEAD');
const base = values.base === undefined ? head : git('merge-base', resolve(values.base), head);
const branch = git('branch', '--show-current') || 'detached';
const files = new Set([
  ...git('diff', '--name-only', '--no-renames', '-z', base, '--').split('\0'),
  ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0')
].filter(Boolean));
console.log('TickAlong |', branch, head.slice(0, 12), '| package', version);
console.log('Desktop themes:', THEMES.join(', '), '| default:', normalizeConfig().theme);
console.log('Compared with', base.slice(0, 12), values.base === undefined ? '(working tree only)' : '(merge base + working tree)');
for (const file of [...files].sort()) console.log(' ', JSON.stringify(file));
const touches = pattern => [...files].some(file => pattern.test(file));
if (touches(/^(package\.json|\.github\/workflows\/desktop-release\.yml)$/))
  console.log('RELEASE: a push to main touching these paths can publish a Windows build.');
if (touches(/^(render\.yaml|deploy\/|src\/(db|auth|readiness|server)\.js|src\/routes\/)/))
  console.log('DATA: review persistence and access boundaries. Local tests do not verify production.');
if (touches(/^(widget\/|desktop\/|main\.js|preload\.js|public\/app\/)/))
  console.log('DESKTOP: review compact and expanded states. DOM tests do not exercise the Windows tray.');
if (touches(/^public\/(?!app\/)/))
  console.log('WEB: check narrow screens, demo isolation and download fallback.');
if (!values.context) {
  const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0' };
  delete env.DATABASE_URL;
  delete env.JWT_SECRET;
  const diff = spawnSync('git', ['diff', '--check', base, '--'], { stdio: 'inherit' });
  const tests = spawnSync(process.execPath, ['--test'], { env, stdio: 'inherit' });
  for (const run of [diff, tests]) {
    if (run.error) throw run.error;
    if (run.status !== 0) process.exitCode = 1;
  }
}
