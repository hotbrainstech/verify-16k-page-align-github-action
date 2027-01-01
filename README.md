# verify-16k-page-align GitHub Action

Check that the native libraries in an Android APK, AAB or APEX support 16 KB memory pages, and fail the job if they don't. The action runs the [verify-16k-page-align](https://github.com/hotbrainstech/verify-16k-page-align) CLI and follows Android's [16 KB page size guide](https://developer.android.com/guide/practices/page-sizes).

According to that guide, apps targeting Android 15 (API level 35) or higher must support 16 KB page sizes on 64-bit devices. From **February 1, 2027**, updates that don't can't be released on Google Play.

## Prerequisites

- This action runs with Node.js 20. On self-hosted runners, ensure your runner image supports Node 20 or newer.
- The runner must be Linux or macOS, with `objdump` and `unzip` installed.
- The APK zip alignment check needs `zipalign` from Android build-tools 35.0.0 or higher, on `PATH` or under `ANDROID_HOME`. Without it, that check is skipped with a warning.
- APEX files need `deapexer` on `PATH`.

## Usage

Minimal example (checks arm64-v8a by default):

```yaml
jobs:
  verify_alignment:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 🔎 Verify 16KB page alignment (arm64-v8a)
        uses: hotbrainstech/verify-16k-page-align-github-action@v1
        with:
          file: app/build/outputs/apk/release/app-release.apk
```

Include x86_64 libraries as well (equivalent to passing `x86` to the CLI):

```yaml
jobs:
  verify_alignment:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 🔎 Verify 16KB page alignment (arm64-v8a and x86_64)
        uses: hotbrainstech/verify-16k-page-align-github-action@v1
        with:
          file: app/build/outputs/apk/release/app-release.apk
          include_x86: 'true'
```

Google Play's requirement covers 64-bit devices, so turn on `include_x86` if you ship `x86_64` libraries.

Treat RELRO problems as failures, and use the result in a later step:

```yaml
- name: Verify 16 KB page size support
  id: verify
  uses: hotbrainstech/verify-16k-page-align-github-action@v1
  with:
    file: app/build/outputs/bundle/release/app-release.aab
    include_x86: 'true'
    relro: error
- if: always() && steps.verify.outputs.passed == 'false'
  run: echo "Not ready for 16 KB devices"
```

## What is checked

| Check | Files | Fails when |
| --- | --- | --- |
| ELF `LOAD` segments | All | Any segment is aligned to less than 16 KB (`2**14`) |
| `GNU_RELRO` segment | All | It ends neither on a 16 KB boundary nor at the end of its `LOAD` segment (a warning by default) |
| Zip alignment | APK | An uncompressed library is not 16 KB zip-aligned |
| Page alignment setting | AAB | The bundle requests `PAGE_ALIGNMENT_4K` for uncompressed libraries |

Each problem becomes an annotation, and the full report is added to the job summary.

These are static checks. They can't find code that assumes 4 KB pages, such as a hard-coded `PAGE_SIZE`, so also test on a 16 KB device or emulator (`adb shell getconf PAGE_SIZE` should print `16384`).

## Fixing failures

- **`LOAD` or `GNU_RELRO`:** rebuild with NDK r28 or higher. With r27 or lower, add the linker flags `-Wl,-z,max-page-size=16384` and `-Wl,-z,common-page-size=16384`. For prebuilt libraries, update the dependency.
- **Zip or AAB page alignment:** use Android Gradle Plugin 8.5.1 or higher.

## Inputs

- `file` (required)
  Path to the APK, AAB, or APEX file to check.

- `include_x86` (optional, default: `false`)
  Also check x86_64 libraries in addition to the default arm64-v8a.

- `relro` (optional, default: `warn`)
  How to treat a `GNU_RELRO` segment that is not 16 KB compatible: `error`, `warn` or `off`.

## Outputs

- `passed`
  `true` if verification passed, `false` if it failed. Not set if the check could not be completed.

## How it works

Under the hood, the action runs the upstream CLI via `npx --yes verify-16k-page-align@^1.1.0 <file> --relro=<mode> [x86]`.

## Versioning

We recommend pinning to the latest available major version:

```yaml
- uses: hotbrainstech/verify-16k-page-align-github-action@v1
```

## Development

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build
```

`build/` is what GitHub runs, so it must be committed with each release.

## Questions, Issues and Support

If you have any questions or issues with this action, please [open an issue](https://github.com/hotbrainstech/verify-16k-page-align-github-action/issues).
