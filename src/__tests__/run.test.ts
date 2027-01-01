import * as core from '@actions/core';
import * as exec from '@actions/exec';

import { run } from '../actions/run';

jest.mock('@actions/core');
jest.mock('@actions/exec');

const getExecOutput = jest.mocked(exec.getExecOutput);

function setup(inputs: Record<string, string>, exitCode = 0, stdout = 'Verification successful') {
  jest.mocked(core.getInput).mockImplementation(name => inputs[name] ?? '');
  getExecOutput.mockResolvedValue({ exitCode, stdout, stderr: '' });
}

beforeEach(() => {
  jest.resetAllMocks();
  delete process.env.GITHUB_STEP_SUMMARY;
});

test('runs the CLI with defaults', async () => {
  setup({ file: 'package.json' });
  await run();
  const args = getExecOutput.mock.calls[0][1];
  expect(args).toContain('--relro=warn');
  expect(args).not.toContain('x86');
  expect(core.setOutput).toHaveBeenCalledWith('passed', true);
  expect(core.setFailed).not.toHaveBeenCalled();
});

test('passes include_x86 and relro to the CLI', async () => {
  setup({ file: 'package.json', include_x86: 'true', relro: 'error' });
  await run();
  expect(getExecOutput.mock.calls[0][1]).toEqual(expect.arrayContaining(['--relro=error', 'x86']));
});

test('annotates failures and warnings, and fails', async () => {
  const stdout =
    '\u001b[31mFAIL\u001b[0m liba.so: bad\n\u001b[33mWARN\u001b[0m libb.so: hm\nVerification failed';
  setup({ file: 'package.json' }, 1, stdout);
  await run();
  expect(core.error).toHaveBeenCalledWith('liba.so: bad');
  expect(core.warning).toHaveBeenCalledWith('libb.so: hm');
  expect(core.setOutput).toHaveBeenCalledWith('passed', false);
  expect(core.setFailed).toHaveBeenCalled();
});

test('does not report a result when the CLI could not run', async () => {
  setup({ file: 'package.json' }, 1, '');
  await run();
  expect(core.setOutput).not.toHaveBeenCalled();
  expect(core.setFailed).toHaveBeenCalledWith(expect.stringMatching(/could not be completed/));
});

test.each([
  [{ file: 'missing.apk' }, /File not found/],
  [{ file: 'package.json', relro: 'maybe' }, /must be one of/],
])('rejects invalid input %j', async (inputs, message) => {
  setup(inputs as Record<string, string>);
  await run();
  expect(core.setFailed).toHaveBeenCalledWith(expect.stringMatching(message));
  expect(getExecOutput).not.toHaveBeenCalled();
});
