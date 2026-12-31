# Contributing

Start with the [build instructions](README.md) and [component inventory](docs/COMPONENTS.md). The desktop preview is built around a shared profile model, a typed bridge to a sandboxed renderer, and reproducible synthetic print fixtures.

## Changes

- Reproduce issues with a small synthetic model or the built-in examples. Share only models you can redistribute.
- Keep process, object, volume and height-range settings in their supported scope. Test that the generated paths change as expected, including inherited defaults.
- Add a small regression test under `test/`. Use `node --test "test/*.test.cjs"` to run the offline suite. Use `node tools/features.cjs` for changes to native slicing or printer profiles. Check more than one engine for settings shared by both.
- Exercise the German UI at its minimum window size, in a light and a dark theme, and with keyboard navigation. Provide a short explanation for new expert options.
- Preserve the original license and source metadata when updating a dependency. Keep the vendored content reproducible from its recorded source.
- In a change description include what was run, the tested printer and nozzle combinations, expected limitations and before/after screenshots if helpful.

## Profiles and devices

When reporting an issue, provide the generic machine name, nozzle size, material family, platform, application version and firmware version. State whether a result comes from a fixture, an offline slice, a printer observation or an actual print. For an issue that needs a printer response, replace identifying labels, IP addresses, serial numbers, RFID data, keys, job names and timestamps with synthetic examples.

Do not upload user configurations, camera frames, LAN details, queue files, unpublished work, private builds or raw exports with embedded settings. Keep the device API limited to explicitly configured connections. Device-changing controls must require an explicit user action with the device and job identified. The test suite uses simulated device responses.

## Project structure

Shared computation lives in `core/`. In the renderer, register actions with `use`, call actions through `call` and keep document edits undoable using the transaction functions in `ui/document.mjs`. Preserve per-plate overrides and invalidate obsolete results. Keep expensive geometry and parsing work off the UI thread. Renderer APIs must not accept arbitrary file paths, executable commands or URLs from imported models.

For a reproducible Windows or macOS build, pin the input hashes, test a generic build in a clean data directory and run `tools/verify_build.py`. See the [release checklist](docs/COMPONENTS.md#verification-and-release-checklist).
