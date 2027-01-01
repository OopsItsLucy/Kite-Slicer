# Components and sources

Kite Slicer is an independent project. Brand names and model names identify profiles or protocols. A model profile does not imply endorsement or a tested network integration. The sources for the app, its own artwork, profile compiler, settings adapters, analysis and build recipes are available in this repository under the [GNU Affero General Public License, version 3](../LICENSE). The license identifier for the application's own code is `AGPL-3.0-only`. Distributions also contain separate works.

## Desktop distributions

| Component | Origin | Purpose |
| --- | --- | --- |
| [Electron 45.8.3](https://github.com/electron/electron/releases/tag/v45.8.3) | MIT and separate Chromium, Node.js and third-party notices supplied with the runtime | Sandboxed desktop host |
| [Creality Print 7.3.4](https://github.com/CrealityOfficial/CrealityPrint/releases/tag/v7.3.4) | [Source revision](https://github.com/CrealityOfficial/CrealityPrint/tree/0ca06cbc37a23d96681dc9641e4c22516590fb18), GNU AGPL v3 and third-party notices | Native FFF slicing, printer and material presets |
| [OrcaSlicer 2.5.5](https://github.com/OrcaSlicer/OrcaSlicer/releases/tag/v2.5.5) | [Source revision](https://github.com/OrcaSlicer/OrcaSlicer/tree/3c88cf761ea11187b6b7fb48b2e0dd85ddf8a49a), GNU AGPL v3 and third-party notices | Native FFF slicing, print packets and profiles |
| [rcedit](https://github.com/electron/rcedit/releases/tag/v2.0.0) | MIT | Windows build tool for user-facing metadata and artwork |

The app creates a temporary 3MF and runs the appropriate backend as a local child process. The Windows builder selects runtime files from upstream releases. The macOS builder preserves the embedded native application bundles. Electron metadata, launch names and application icons are adapted. Filtered profiles are combined in a gzipped catalogue. Printer thumbnails come from vendor profile directories. They remain subject to the respective artwork and profile terms. Release input URLs and full SHA-256 digests are recorded in [artifacts.json](../tools/artifacts.json).

## Catalogue illustrations

Kite draws original simplified SVG illustrations for printer entries without a bundled picture. They indicate the general shape of a printer. Bed dimensions, tool count and settings come from the selected profile. References for these families include the [Anycubic model sources](ANYCUBIC-ALT.md), the [Wanhao D9](https://wanhao.store/es/products/wanhao-duplicator-d9-300-mk2) and the [Goofoo Velo+](https://www.goofoo3d.com/Product_Consumer_1/23.html). The source repository contains the illustration code. Personal photographs and device nicknames stay in the local workspace.

## Libraries included in the repository

| Package | Version | Upstream project and notices |
| --- | --- | --- |
| three, selected examples and typeface data | 0.170.0 | [Three.js](https://github.com/mrdoob/three.js/tree/r170), [MIT](../lib/three-LICENSE), [font license](../assets/fonts/LICENSE) |
| three-mesh-bvh | 0.10.1 | [Source](https://github.com/gkjohnson/three-mesh-bvh/tree/3db180e5d24e44036b88a76fbdb6579278b80730), [MIT](../lib/bvh-LICENSE) |
| fflate | 0.8.2 | [Source](https://github.com/101arrowz/fflate), [MIT](../lib/fflate-LICENSE). The browser module is included in Three.js examples. |
| manifold-3d | 4.0.0 | [Source](https://github.com/elalish/manifold/tree/2800e3b453e4c16b4c28530d8cdaa6451d423369), [Apache 2.0](../lib/manifold/LICENSE) |
| occt-import-js | 0.0.23 | [Source](https://github.com/kovacsv/occt-import-js/tree/c2148e54b456b571238d35cac037d304053d64b2), [LGPL 2.1](../lib/occt/license.occt-import-js.txt) |
| Open CASCADE Technology | OCCT submodule at d2abb6d | [Source](https://github.com/Open-Cascade-SAS/OCCT/tree/d2abb6d844231cb8f29be6894440874a4700e4a5), [license](../lib/occt/license.occt.txt) |
| opentype.js | 2.0.2 | [Source](https://github.com/opentypejs/opentype.js/tree/3d9b274507f1b0ea70d4724dabbcf0bbdd02d662), [MIT](../lib/opentype-LICENSE) |
| qrcode-generator | 2.0.4 | [Source](https://github.com/kazuhikoarase/qrcode-generator/tree/83b7e8fe3fddd3b0368dbafd6ce56995bd25e3c8), [MIT](../lib/qrcode-LICENSE) |
| jsQR | 1.4.0 | [Source](https://github.com/cozmo/jsQR/tree/49a9633931fb8030ac2fc9cecc121d6e5a19f9a3), [Apache 2.0](../lib/jsQR-LICENSE) |
| lucide-static | 1.98.0 | [Lucide](https://github.com/lucide-icons/lucide), [ISC and upstream notices](../assets/lucide-LICENSE) |
| @expo-google-fonts/inter, static fonts | 0.4.3 | [Inter](https://github.com/rsms/inter), [OFL 1.1](../assets/fonts/inter-print-LICENSE) |
| @fontsource-variable/inter | 6.0.2 | [Inter](https://github.com/rsms/inter), [OFL 1.1](../assets/fonts/inter-LICENSE) |

The JavaScript, WebAssembly, fonts and SVG sprite are taken from the package members listed in [vendor.json](../tools/vendor.json). For the CAD reader, place the OCCT source at `occt/` inside the occt-import-js source and follow its Emscripten build instructions. The reader runs in its own worker. Its JavaScript and WASM can be rebuilt and replaced together in `lib/occt/` in a development checkout. The build uses no code obfuscation or license checks to prevent replacement.

## Verification and release checklist

```sh
python tools/provenance.py
python tools/provenance.py --sources upstream-snapshots.zip
```

The first command verifies the vendored package members. The second additionally collects the source snapshots listed in [sources.json](../tools/sources.json), including the exact OCCT submodule revision. Use `--cache PATH --offline` with a populated local cache. The output is intended to accompany a source checkout. It is not a full audit of upstream binary contents.

Before distributing a public binary, check the following for that specific release.

- Build from a clean, tagged tree without private device data, test histories, user presets, or a `local` directory. Keep corresponding sources, changes and build scripts available. See [GNU AGPL v3, sections 5, 6 and 13](https://spdx.org/licenses/AGPL-3.0-only.html).
- Verify the correspondence of each prebuilt upstream executable to the recorded sources and build options. Review native dependencies, linked libraries, media rights and notices separately. When that cannot be established, distribute the reviewed source and build scripts only, or build the relevant component from a verified source tree.
- Run the unit, native and profile tests. Confirm the application starts offline on a clean target machine. Test a representative set of physical printers with authorized operators. Mark unverified firmware combinations accordingly.
- Sign release binaries with the project's credentials and notarize macOS builds. Run the package verifier on the final distribution and publish its checksum separately from the archive.
