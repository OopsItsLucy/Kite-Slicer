# Desktop releases

See [installation and updates](INSTALL.md) for user instructions. The [manual desktop build](../.github/workflows/desktop.yml) packages a neutral, per-user Windows x64 setup and one universal macOS disk image. It has read-only repository access. Publishing is a separate maintainer action.

## Reproducing 0.22.4

Use the exact v0.22.4 tag for both desktop packages and the PDF source. The build downloads pinned archives from [artifacts.json](../tools/artifacts.json). The first launch installs the selected upstream components into local application data after a SHA-256 check. [Component sources and licenses](COMPONENTS.md) list their origins.

1. Check out the tag. Run `node --test "test/*.test.cjs"` with Node.js 24. Build and verify the desktop packages using the steps in the manual workflow. Use disposable environments for installation and removal tests.
2. The Windows runner tests the hidden setup window with a fake payload, including the transition from launching Kite to closing setup. It checks release metadata with offline fixtures. It then downloads the public 0.22.3 installer, verifies its pinned SHA-256 and extracts the embedded MSI. It installs the prior version, stages sample data and upgrades with the new installer. The runner compares the workspace and printer byte for byte and checks downgrade refusal, repair, launch and uninstall. Without -PreviousSetup the script can still build a synthetic older fixture for development.
3. On the Mac runners, validate the disk image, copy the app from the mounted volume and run the installed copy. Both processors must test identical bytes. On a host without WebGL 2 the viewport can render in software. It simplifies lighting, and very large previews sample older layers. Slicing and the selected layer use the original data.
4. To reproduce the two-page guide, install `reportlab` and `pypdf` and run `python tools/quickstart.py` from the repository root. Check both rendered pages and the links. The guide uses the bundled Inter typeface and project artwork.

[Windows and macOS results](https://github.com/OopsItsLucy/Kite-Slicer/actions/workflows/desktop.yml) include first launch and a second run with the components already installed. They check automatic profile suggestions with synthetic local printer responses. They also exercise a small model on Creality K1, Anycubic Kobra 2 Pro, Anycubic Kobra S1 and Bambu Lab A1 presets. Physical printing, device firmware, camera availability and operating-system trust decisions remain separate checks. This release has a locally signed Mac app without notarization and an unsigned Windows installer.

## Keeping the update path working

- Increase `package.json` before rebuilding. A public release tag has the form `vMAJOR.MINOR.PATCH`. Set the previous version and its pinned digest in the Windows upgrade trial, update the handout links and test both platforms again.
- Keep the installer asset names **Kite-Slicer-Windows.exe** and **Kite-Slicer-macOS.dmg**. Publish both together. Include **Kite-Slicer-Quick-Start.pdf** and **SHA256SUMS.txt**. GitHub provides source archives for the tag. Keep optional videos and examples in separate releases.
- Upload a draft, check every digest against the local artifacts, then publish as the latest regular release. Use a new version if the files change. Verify the public download links without an account. When available, use trusted publisher signing and Apple notarization before distribution and rerun verification on the signed packages.
- The app reads [GitHub's latest release endpoint](https://docs.github.com/en/rest/releases/releases#get-the-latest-release). It rejects prereleases, drafts, arbitrary links and assets with a missing digest. It compares the size and SHA-256 hash before offering to open a file, and checks again immediately before opening. The update verifier relies on GitHub and the repository maintainers. It does not establish an independent publisher identity.
- Put up to four plain bullet points of at most 185 characters between the language markers below. The updater displays plain text only. Other release text is kept on GitHub.

```markdown
<!-- kite-de -->
- Kurz beschreiben, was sich für den Anwender ändert.
<!-- /kite-de -->
<!-- kite-en -->
- Briefly explain what changes for the user.
<!-- /kite-en -->
```

## Older private editions

Kite keeps the active workspace, connections and inventory in the user's `SlicerDesktop` data folder. Older custom builds can also contain a private `resources/app/local` folder. With Kite closed, back up your data and use `node tools/migrate-presets.cjs "<private local folder>" "<existing SlicerDesktop data folder>"` if you have such a build. This copies compatible Creality preset deltas and selected filament settings to `printer-presets-v1`. The command refuses to overwrite an existing migration. Verify the printer, process, slot order and purge settings before switching copies. Never commit or distribute the private data.
