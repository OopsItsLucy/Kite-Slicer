# Kite Slicer

**[Download for Windows · EXE](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Windows.exe)** &nbsp; · &nbsp; **[Download for Mac · DMG](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-macOS.dmg)** &nbsp; · &nbsp; [Source code · ZIP](https://github.com/OopsItsLucy/Kite-Slicer/archive/refs/tags/v0.23.0.zip)

[Quick start · PDF](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Quick-Start.pdf) · [Install and update](docs/INSTALL.md) · [Deutsch · Installation und Updates](docs/INSTALL.md#kite-slicer-installieren) · [Find your printer](docs/PRINTERS.md) · [Print over LAN / Direkt drucken](docs/LAN-PRINTING.md) · [Release notes and checksums](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest)

[![Kite Slicer with a printable badge, spiral vessel, spool and gear](docs/media/kite-slicer.jpg)](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest)

Kite Slicer is an open-source desktop app for filament 3D printing. Choose a printer and nozzle, prepare a plate, inspect the layers, and track your filament and print history in one workspace. Start with **Easy** presets or fine-tune the process in **Advanced** and **Expert** modes.

| System | Installation | One-time download inside Kite |
| --- | --- | --- |
| [Windows x64](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Windows.exe) | Run the installer and open Kite from the Start menu | 438 MB |
| [macOS 13+ · Apple Silicon](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-macOS.dmg) | Drag Kite Slicer to Applications | 551 MB |
| [macOS 13+ · Intel](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-macOS.dmg) | Use the same universal DMG | 558 MB |

On first launch, Kite downloads and verifies its slicing components. You can also use the [offline setup](docs/INSTALL.md#first-launch). You do not need another slicer or a cloud account. The Windows installer has no trusted publisher certificate and the Mac app has local signing only, without Apple notarization. Your system may warn or block installation. Keep its protections enabled.

**New in 0.23** · [Design a part in Kite CAD](docs/CAD.md), choose different filaments and spools for each plate, and [review OrcaSlicer printer, filament and print profiles](docs/PROFILTRANSFER.md#orca-bundles). The new Finder layout shows where to drag Kite Slicer on macOS.

**Find your printer** · During setup and in **Printers → Add printer**, Kite can find [compatible printers and print servers](docs/LAN-PRINTING.md#print-over-lan) on the local network. Check the detected model, nozzle and address before pairing. Manual setup and offline slicing remain available.

**Schon Kite installiert?** Ab Version 0.22.2 findest du unter **Kite → Nach Updates suchen** die neue Version. Bei älteren Ausgaben installierst du das passende Paket einmal von Hand. [Deutscher Einstieg](docs/EINSTIEG.md) · [English quick start](docs/ENGLISH.md) · [Contribute](CONTRIBUTING.md)

**Kobra 2 Pro over Wi-Fi** · Select **Anycubic Cloud** in Preview and sign in to the account paired with your printer. Approve a single-material G-code file, verify it in the cloud and start from the Anycubic app. This [experimental workflow](docs/ANYCUBIC.md#anycubic-cloud-in-english) requires no printer IP address. Users who already run the Anycubic Cloud integration in Home Assistant can also [try a reviewed direct start](docs/ANYCUBIC.md#home-assistant) from a freshly sliced, single-material plate on a Kobra 2 Pro, Plus or Max.

Choose English or German during setup. Press Ctrl+K or Command+K to search for tools and settings. Some detailed tools and handbook chapters are still in German.

| Prepare a model | Inspect the layers |
| --- | --- |
| [![Mint spiral cup on the build plate](docs/media/prepare.jpg)](docs/media/prepare.jpg) | [![Layer preview of the same cup](docs/media/layers.jpg)](docs/media/layers.jpg) |
| **Edit an involute gear pair** | **Choose a spool for one plate** |
| [![Kite CAD showing two editable spur gears](docs/media/cad-gears.png)](docs/CAD.md) | [![Selecting blue PETG for an enclosure lid](docs/media/plate-filament.png)](docs/MULTIPLATE.md) |
| **Design a printable bore** | **Track filament** |
| [![Bore with a short bridging roof](docs/media/bores.jpg)](docs/media/bores.jpg) | [![Sample inventory of eight spools](docs/media/spools.jpg)](docs/media/spools.jpg) |

The screenshots use the included examples and a synthetic inventory. [Component sources](docs/COMPONENTS.md) · [License](LICENSE)

## From a model to a job

1. Choose a machine, the actual nozzle, a plate and a material. Use an easy preset or show the advanced and expert settings.
2. Load a model, arrange a batch, paint materials and supports, inspect the mesh or cut and modify parts. The local project format keeps multiple plates and their individual processes.
3. Slice and inspect layer paths, extrusion, tool changes, overhangs and estimated costs. Compare alternative settings and material usage on the same geometry before accepting a change.
4. Export G-code, a print packet or a ZIP with a plate schedule. When a matching LAN printer supports direct start, **Upload only** and **Start print** are separate choices. A start requires explicit confirmation. See [printer connection notes](docs/INSTALL.md#first-printer-test).
5. Link real spools to known slots, review observed consumption and reconcile weights and history. The workshop provides synthetic calibration bodies and a log of measurements.
6. Monitor a configured printer in a detached window or pin its camera inside the workspace. Recording starts on request. Trim the local image sequence and export JPEG, ZIP or silent VP8 WebM. Review observed jobs against confirmed transfers.

Print profiles can be [reviewed and transferred](docs/PROFILTRANSFER.md) from JSON, INI and CURAPROFILE files. Re-slice a plate with the proposed changes, then selectively merge them or save a separate copy. A local printer nickname can be changed without reconnecting or editing the machine profile.

## A personal workspace

- [Compare up to four printers](docs/VERGLEICH.md) on the same geometry. Search by machine, alias, bed, nozzle and material system. Slice the current plate or a sample, check layer height, time, mass and unsupported paths, then save an independent 3MF or a CSV report.

Enter your own printer name at first launch or use the pencil next to **Drucker**. Each device can have its own coloured initials or photo. The selected crop stays on the computer and is omitted from exported backups and projects. If several local printers use the same hardware profile, search their names in the printer picker.

- Open the built-in handbook with Ctrl+F1 or through F1. Search the German help pages offline, bookmark specific sections, adjust text size and jump directly to a related tool.
- Open the [toolbox](docs/ARBEITSPLAETZE.md) with Ctrl+J or Command+J. Search for an operation, try one of the sample parts, pin frequent tools and assign keyboard shortcuts. Ctrl+Shift+J opens named workspace settings with light, dark and scheduled night themes. Shared layouts exclude machine, project, network and history data.
- The [material book](docs/MATERIALBUCH.md) groups physical spools by product. It includes batch registration, storage checks, corrections and per-spool measurement history.
- [Local adhesion pads](docs/HAFTUNG.md) and [perforated panels](docs/LEICHTBAU.md) show geometry and actual toolpath comparisons before adding a copy to the project.
- Read about the [original Elegoo Centauri Carbon](docs/ELEGOO-LAN.md) and [Duet and DSF](docs/DUET-LAN.md) local adapters. Availability of a slicing profile does not imply remote control. These adapters do not start a print.

## File-based printers and print quality

- [USB and memory cards](docs/DATENTRAEGER.md) work with an offline printer, an optional independent local camera and manually linked spools. Check the combined material demand, copy several plates in order and verify each file against the prepared data.
- [Offline print records](docs/OFFLINE.md) separate a verified file copy from the result of a physical print. Choose an existing history entry or record the outcome and material use after printing.
- [Print troubleshooting](docs/DRUCKHILFE.md) turns observed defects into checks, including comparisons on the generated toolpaths. [Breakaway supports](docs/STUETZPUNKTE.md) compare local support points to automatic support and unsupported spans.
- [Material changers](docs/FILAMENTWECHSLER.md) document supported paths and confirmation of optional equipment. Inspect the machine setup before using a new printer profile.

## Measurement and recurring jobs

- The [model library](docs/BIBLIOTHEK.md) stores parts, plates and projects on this computer. Reuse an assembly without giving the model access to a printer.
- [Precision tools](docs/PRAEZISION.md) measure faces, cylinder axes and wall thickness. Inspect the remaining clearance between the actual polygons of two parts.
- [Bridge directions](docs/BRUECKEN.md) can be tested for a whole plate or for two to twelve separate objects. The comparison measures actual sliced paths and checks the combined plate again before copying object angles. A channel can keep its shape while a different bridge direction shortens its free spans. Inspect orange ends and run a test print.
- **Bridge test** prepares five marked spans along the chosen direction. Slice the test plate and inspect the printed undersides. Matching settings can show the last user-rated reference beside a new comparison. The stored observation never changes the ranking or consumes inventory.
- [Permanent ramps and ribs](docs/SCHRAEGEN.md) add material under selected ledges and around hollow flanges. Compare real toolpath estimates for the original, automatic supports and the modified part. Check fit before printing.
- [Support-free holes](docs/BOHRUNGEN.md) compare a horizontal bore or a downward-facing counterbore with locally modified solid geometry. Compare actual sliced paths, including bridges and loose ends, before using a new plate.
- The [material lab](docs/MATERIALLABOR.md) checks calibration series in generated toolpaths. Record physical observations before applying a result. [Multi-material checks](docs/MEHRFARBIG.md) compare extrusion and routing across tools. On supported IDEX copy and mirror profiles, assign the second spool to account for both parts.

## Print orientation, cutting and exchange

- Compare the current orientation, a rotated copy and a split with the actual slicer. Review support paths, free spans, time and mass. Copy the chosen layout onto new plates.
- Place round, hexagonal or square connectors in the cross section, with total clearance, additional depth and a minimum wall. Compare the assembled and printable views. Only a physical fit test can establish a suitable tolerance.
- [Multi-plate 3MF](docs/MULTIPLATE.md) can retain per-plate data for reimport. The sharing command omits the print profile by default. Names and geometry, including visible text, are still part of the file.
- The [printer file browser](docs/DRUCKERSPEICHER.md) reads stored jobs on demand. On CFS-equipped machines it separates historical tool routing, current colors and linked spools. Text G-code is opened in inspection mode.

## Material planning and painting

[Colour layers](docs/FARBSTUFEN.md) compare a solid-colour design with a thin colour skin and a stepped version. For a test key fob on the K1 CFS-C preset, two layers per colour brought the change count from 13 to 5 at equal height or to 3 with stepped faces. The stepped option changes the shape. Single-slot profiles can generate a plan with confirmed pause locations.

The [spool forecast](docs/REICHWEITE.md) maps the recorded filament feed back to the layer preview. Inspect the estimated balance with a reserve, try a different weight without changing inventory, export a CSV, or review a suggested pause. For a single filament, try up to eight partial spools. Kite assigns whole layers, previews the color bands on actual paths and tests pauses on a separate copy before offering to add it. The built-in Kite key fob is an original four-part print that adapts to one through four material slots.

- [Print journal and reports](docs/DRUCKTAGEBUCH.md) track quality, failures, rework and material across filtered time periods.
- [Image reliefs](docs/FARBRELIEF.md) build actual printable height maps, with either height transitions or painted faces.
- [Plate optimization](docs/NESTING.md) fits shapes into gaps and holes while keeping the footprint of a purge tower free. Check with an optional local slice.
- [Anycubic profiles and validation](docs/ANYCUBIC.md) describe the supported Kobra series, machine boundaries and remaining limitations.
- [Inventory and forecasting](docs/LAGER.md) covers serialised rolls, scale measurements, reconciliation, local CSV exchange, replenishment goals, planned jobs and per-slot shortages. The journal preserves the material and swatch on new transactions.
- The [painting workspace](docs/MALEN.md) includes surface sampling, mirrored strokes, connected regions, stripes, visible-surface projection, lettering and image stencils. Inspect the sliced result to see which painted details remain printable.

## Surface lettering and inspection

- Press T and select a face or create a label from the add menu. Flat, ray-projected and radial mapping are supported. A cut, raised face or flush inlay is computed as a solid. Choose a built-in font, a local TTF or OTF, filled SVG outlines, or a QR payload. A batch can use one line per item or a numbering pattern.
- Generated primitives and eligible labels keep editable parameters in the local project. Imported font files and SVG documents are not copied into the project. Text saved as a parameter is readable in project metadata. Text and codes remain visible in the geometry even when parameters are omitted.
- The layer microscope projects the extruded segments at a selected height, can measure distances and save the current view as PNG. It can try reading QR codes from the actual toolpaths at multiple optical scales and simulated width offsets. Decoded text is never executed or opened as a link. A reader can also match a local spool ID to its record.

## What has been tested

The [printer catalogue](docs/PRINTERS.md) lists bed dimensions, nozzle sizes, material slots and disabled profiles, grouped by vendor. The checked-in [compatibility matrix](compatibility.json) describes **1,244 stock printer and nozzle combinations**. The baseline Windows smoke test produced G-code for 1,230. These are digital checks of an offset cube, profile identifiers, toolpaths and material usage. They do not establish hardware or firmware compatibility. Belt printers, special extrusion sizes, mixed nozzle sizes and one ambiguous nozzle offset are disabled where applicable. Hardware additions such as a CFS, AMS or MMU require the matching machine, firmware, material paths and configuration. Printer profiles and direct network connectivity have separate coverage.

Open **Drucker wählen → Profiltests** to search the offline measurements in German or English. The same viewer is available as a self-contained HTML file. The 0.21 run used the same pendant for 1,230 single-colour and 208 four-colour printer and nozzle combinations. Each run includes a fresh slice after a 3MF round trip. The measurements also include two overhang studies and checks for manual spool changes on 479 profiles with 0.4 mm nozzles. Profiles may require extra hardware.

For the 0.22 bridge study, 479 enabled profiles with 0.4 mm nozzles sliced a common channel with no supports. The first four directions shortened the longest external bridge-fill span in 351 cases. With fine search the count reached 377, with automatic direction retained for 102 profiles. The 5,143 slices include each starting point and the first four directions. The original, quick pass and fine pass remain separately visible in the profile viewer.

Each of these 479 profiles also generated a five-piece test plate at 46 degrees with 14, 17, 20, 23 and 26 mm openings. After a 3MF round trip all measured spans matched the first slice to the reported precision. The desktop viewer exports this test as a 3MF for the selected stock profile. These results concern the example models and chosen profile defaults. They do not measure sag or actual print success.

The 0.21 Windows check covered 592 tool cases across 384 printer and nozzle profiles. Four Raise3D single-head profiles now use one material slot each. Separate tests check the physical nozzle, temperatures, filament indexing and 3MF round trip on both the Pro3 and Pro3 Plus. The [Anycubic tests](docs/ANYCUBIC.md) included 772 positive slices and 57 expected rejections. The 0.15 checks included all 596 tool cases defined at the time and the full Anycubic set. An additional 145 feature cases passed on Windows. The 0.19 recheck produced the same 1,230 passes and 14 disabled profiles. Layer counting now recognises overlapping comment formats in 82 profiles. All 207 [colour planning checks](docs/FARBSTUFEN.md) passed, including six process presets for the Anycubic Kobra 2 Pro.

For 0.23.0, the [packaging tests](https://github.com/OopsItsLucy/Kite-Slicer/actions/workflows/desktop.yml) run the same disk image on Intel and Apple Silicon and upgrade the published 0.22.3 Windows installation. They cover first launch, automatic discovery with simulated printers, an editable CAD gear pair, component checks, local slicing for the K1, Kobra 2 Pro, Kobra S1 and Bambu Lab A1, and an offline relaunch. Printer command tests use simulated devices.

## Build a standalone copy

Most people only need the [desktop downloads](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest). To reproduce the public packages, see the [release checklist](docs/RELEASE.md) and [manual desktop build](.github/workflows/desktop.yml). The Windows installer wraps a per-user MSI. The universal macOS build uses `python3 tools/mac_release.py dist/Kite-Slicer-macOS.dmg` on macOS. Both install their verified components on first launch.

The following steps build a development copy with bundled components.

Use Node.js 24 and Python 3.11 or newer. The packaging script fetches the pinned inputs in [tools/artifacts.json](tools/artifacts.json) and checks their digests. Network access is required once for the build cache. No npm install is needed for packaging or the unit tests. Use an empty target path. On Windows set `PYTHON` to the path to python.exe if it is unavailable on PATH.

```sh
node --test "test/*.test.cjs"
node tools/assemble.cjs --platform win-x64
python tools/verify_build.py dist/Kite-Slicer-win-x64
```

The optional offline Windows installer uses CPython 3.11 or 3.12 on Windows. See the [package and validation guide](docs/PAKETE.md).

On macOS use the native disk image tools and select the target processor. On other build hosts add `--sevenzip` and the path to a suitable 7-Zip executable for macOS packages. On macOS installations with only `python3` use that command in place of `python`.

```sh
node tools/assemble.cjs --platform mac-arm64
python3 tools/verify_build.py dist/Kite-Slicer-mac-arm64.zip
node tools/assemble.cjs --platform mac-x64
python3 tools/verify_build.py dist/Kite-Slicer-mac-x64.zip
```

Run `Kite Slicer.exe` in the Windows folder, keeping the files together. A local macOS development build requires an appropriate signing setup for distribution. Keep the platform's security protections enabled.

## Development and verification

For a live source checkout install the exact Electron version in [package.json](package.json) with `npm install`. Point the checkout at the resources in a **generic** assembled build. A Windows PowerShell example follows.

```powershell
$bundle = (Resolve-Path .\dist\Kite-Slicer-win-x64\resources\app).Path
$env:SLICER_RUNTIME = Join-Path $bundle "runtime"
$env:PROFILE_PACK = Join-Path $bundle "profiles.gz"
$env:SLICER_COVERS = Join-Path $bundle "covers"
node tools/features.cjs
node tools/matrix.cjs --all
npm start
```

Additional offline checks use the same local build. The printer comparison reimports each saved project and slices it again. Each report needs a new filename.

```powershell
node tools/check-tools.cjs --extended
node tools/printer-check.cjs --source=badge --nozzle=all --material=@stock --report=badge.ndjson
node tools/printer-check.cjs --source=colour --nozzle=all --material=@stock --report=colour.ndjson
node tools/relay-check.cjs --report=pauses.ndjson
node tools/bridges.cjs Kite-Bridges.3mf
node tools/bridge-check.cjs --example=corner --fine --report=bridges.ndjson
node tools/bridge-probe.cjs --target=20 --step=3 --angle=46 --roundtrip --report=probes.ndjson
node tools/ledge-matrix.cjs --example=shelf --detailed --report=shelf.ndjson
node tools/ledge-matrix.cjs --example=flange --detailed --report=flange.ndjson
node tools/stock-report.cjs --badge=badge.ndjson --colour=colour.ndjson --pauses=pauses.ndjson --shelf=shelf.ndjson --flange=flange.ndjson --bridges=bridges.ndjson --probes=probes.ndjson --out=measurements.html
```

To export the bundled reference independently of a slicing backend, use `node tools/stock-report.cjs --out=reference.html`. The six-input version validates the coverage, profile assignments and measurement ranges. It picks model and material names from the stock catalogue. To replace the embedded data in a development checkout, append `--write` to a complete run after reviewing the measurements. The HTML export has no external dependencies.

The corresponding resources on macOS are in `Kite Slicer.app/Contents/Resources/app`. The matrix runner keeps its output in `report/` and supports a case-insensitive regular expression and `--failures`. Review a complete generic run before replacing the reference matrix. The feature suite checks synthetic geometry on several printer families. Unit tests use in-memory device responses and temporary local stores. No tests require starting a printer.

The extended suite exercises round and rectangular custom beds, centred origins, limits, 2.85 mm filament, exclusions and START_PRINT temperatures. For selected CFS and AMS templates it verifies eight and sixteen active colours as well as a job with only channels 1 and 16. The channel count is a software ceiling for an equipped printer. Ensure the specific feeder system, firmware and extensions match the job. See the [AMS description](https://blog.bambulab.com/ams/), [CFS configuration](https://wiki.creality.com/zh/cfs/configure-k2-plus) and [Creality Hi comparison](https://store.creality.com/eu/blogs/buying-guides/sparkx-i7-vs-creality-hi-vs-ender-v3-se).

## Design

- `desktop.cjs` owns the sandboxed renderer, native file dialogs and typed IPC commands. The app uses a private local scheme. No web server is required.
- `core/catalog.cjs` and `core/config.cjs` resolve profile inheritance. `core/project.cjs` serializes a controlled intermediate project from geometry and validated settings. `core/native.cjs` invokes a packaged engine in a fresh working directory.
- `core/motion.mjs` parses toolpaths. `core/support.mjs` estimates bead overlap. `core/overhang.mjs` plans adaptive layer heights. `core/production.mjs` and `core/schedule.mjs` evaluate multi-material alternatives and multi-plate estimates.
- `ui/` contains the viewport, model tools, profile editors, preview, printer panel, material ledger, history and workshop. Geometry and analysis jobs use workers.
- `core/devices.cjs` communicates with configured LAN devices. `core/ledger.mjs` accounts for observed material changes. `core/plates.cjs` holds transient print results separately from project files and saved jobs.

## Local monitoring

Use a trusted local network. The device editor accepts an explicit private IPv4 address. API keys and passwords use the OS-backed Electron key store when available. HTTP transports on the LAN are unencrypted. Keep credentials out of camera paths. The UI supports MJPEG, periodic JPEG or PNG and full-screen camera viewing.

| Printer or host | In this release |
| --- | --- |
| Compatible Creality K1 and K2 families, Hi, selected Ender, CR and SPARKX models | Send a plate or request a reviewed start. A finished job can release the printer once it signals full completion, standby and both heater targets off. Review the CFS slots and clear the plate. |
| Moonraker, OctoPrint and [PrusaLink v1](https://github.com/prusa3d/Prusa-Link-Web/blob/master/spec/openapi.yaml) | Use your configured printer host with a matching profile. Direct start requires a fresh idle state and an exact file readback. |
| Bambu Lab | Pair the local file connection to send print packages. Supported single-nozzle models accept start requests when their firmware allows local control. Review the AMS mapping. For H2C, H2D, H2D Pro and X2D start at the machine. |
| Anycubic | Select Anycubic LAN for compatible Kobra 3, 4, S1 and X models. Direct start depends on local control and file access. Check ACE slots. The stock Kobra 2 Pro supports USB or the [Anycubic Cloud file handoff](docs/ANYCUBIC.md#anycubic-cloud-in-english). Start in the Anycubic app after checking the file. The optional [Home Assistant connection](docs/ANYCUBIC.md#home-assistant) supports a separate, experimental start request for new single-material slices. |
| Supported Duet, DSF and original Elegoo Centauri Carbon configurations | Review and start a single-colour job on compatible hardware. When using CANVAS start on the device. |

See the [setup guide, exact model list and limitations](docs/LAN-PRINTING.md). Every direct start requires your confirmation. If the printer does not confirm the job, check the device before doing anything else.

- An upload is a confirmed file transfer. The app associates the resulting filename and device with a locally observed job. A measured length takes priority. The optional PrusaLink estimate is single-use, requires an uninterrupted session and a confirmed single roll, and can be reversed.
- The notification list is session-only. An optional temporary desktop window and an independent read-only monitor use a separate preload without machine commands. Desktop alerts are disabled by default.
- Recordings are stored separately under `timelapse-v1` in the local app data folder. No camera originals are kept before a user requests recording or saves a snapshot. A recording has a limit of 1,800 frames and 400 MiB. The album has a 1.5 GiB limit. It is excluded from backup and project files.
- Video encoding uses [WebCodecs](https://www.w3.org/TR/webcodecs/) with VP8. The local writer follows the [WebM guidelines](https://www.webmproject.org/docs/container/) and [Matroska element definitions](https://www.matroska.org/technical/elements.html). The original JPEG sequence is also available for export.

## Privacy and release status

With update checks enabled, Kite reads public GitHub release information at startup and once a day while it is running. The interactive Windows installer also checks for a newer stable installer. Update checks send no projects, printer details or credentials. Printing through a cloud provider sends the approved job to that provider. The optional Home Assistant connection stores its sign-in locally using the OS key store. From 0.22.3 you can opt in to downloading and verifying future updates automatically. You decide when to install. See [Updates and earlier copies](docs/INSTALL.md#updates-and-earlier-copies).

Keep personal builds, devices, backups, user presets, camera frames and job files private. The `--personal` argument creates a local build that can contain a LAN address, profile names and machine adjustments. Never include these in a public release. The source checkout works without any personal folder. Connecting a device is an explicit choice in a generic build.

Kite is an independent open-source project. Check dimensions, nozzle, material limits, start and end sequences, first-layer clearance and the actual tool order on your own hardware. A path analysis is an estimate, and automated checks cannot certify a physical print. Commands that change a printer require confirmation.

The application source uses [GNU AGPL v3](LICENSE). Upstream components retain their own notices. Review the [source inventory and distribution checklist](docs/COMPONENTS.md) before publishing binaries.
