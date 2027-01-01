import * as core from '@actions/core';
import * as exec from '@actions/exec';
import * as fs from 'fs';
import * as path from 'path';

// 1.1 is the first CLI version with the --relro option.
const CLI_PACKAGE = 'verify-16k-page-align@^1.1.0';
const RELRO_MODES = ['error', 'warn', 'off'];

export async function run(): Promise<void> {
  try {
    const fileInput = core.getInput('file', { required: true });
    const includeX86 = core.getInput('include_x86').toLowerCase() === 'true';
    const relro = core.getInput('relro').toLowerCase() || 'warn';

    if (!RELRO_MODES.includes(relro)) {
      core.setFailed(`Input 'relro' must be one of ${RELRO_MODES.join(', ')}; got '${relro}'.`);
      return;
    }

    const filePath = path.resolve(process.cwd(), fileInput);
    if (!fs.existsSync(filePath)) {
      core.setFailed(`File not found: ${filePath}`);
      return;
    }

    const args = ['--yes', CLI_PACKAGE, filePath, `--relro=${relro}`];
    if (includeX86) {
      args.push('x86');
    }

    const { exitCode, stdout } = await exec.getExecOutput('npx', args, { ignoreReturnCode: true });
    // eslint-disable-next-line no-control-regex
    const lines = stdout.replace(/\u001b\[\d+m/g, '').split(/\r?\n/);

    for (const line of lines) {
      if (line.startsWith('FAIL ')) core.error(line.slice(5).trim());
      if (line.startsWith('WARN ')) core.warning(line.slice(5).trim());
    }

    // The CLI always ends with a verdict, unless it could not run or read the file.
    if (!lines.some(line => /^Verification (successful|failed)/.test(line))) {
      core.setFailed(
        `The check could not be completed (exit code ${exitCode}). See the log above.`
      );
      return;
    }

    const passed = exitCode === 0;
    core.setOutput('passed', passed);
    await writeSummary(passed, fileInput, lines.join('\n').trim());

    if (!passed) {
      core.setFailed(`16 KB page size verification failed (exit code ${exitCode}).`);
    }
  } catch (err: any) {
    core.setFailed(
      `hotbrainstech/verify-16k-page-align-github-action failed with: ${err?.message || err}`
    );
  }
}

async function writeSummary(passed: boolean, file: string, report: string): Promise<void> {
  // Not available on older GitHub Enterprise Server versions.
  if (!process.env.GITHUB_STEP_SUMMARY) return;

  const escape = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  await core.summary
    .addHeading(`16 KB page size: ${passed ? 'passed' : 'failed'}`, 3)
    .addCodeBlock(escape(`${file}\n\n${report}`))
    .addLink('Android guide', 'https://developer.android.com/guide/practices/page-sizes')
    .write();
}

if (require.main === module) {
  run();
}
