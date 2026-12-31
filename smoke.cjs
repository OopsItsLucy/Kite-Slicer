// Local CLI smoke test. Never contacts a printer.
const fs = require("fs"),
  p = require("path"),
  os = require("os"),
  cp = require("child_process"),
  e = require("./engine.cjs");
const vertices = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
const faces = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3,
  7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
];
const results = {};
if (!e.catalog.length) throw Error("No profiles found");
for (const a of e.catalog) {
  if (a.personal || (process.argv[2] && !a.id.includes(process.argv[2])))
    continue;
  const dir = fs.mkdtempSync(p.join(os.tmpdir(), "slicer-test-"));
  try {
    let file = p.join(dir, "sample.3mf"),
      models = [
        {
          name: "Cube",
          slot: 1,
          points: faces.flatMap((i) =>
            vertices[i].map((x, j) => x * 8 + [a.W / 2 - 4, a.D / 2 - 4, 0][j]),
          ),
        },
      ];
    fs.writeFileSync(file, e.project({ id: a.id, models }));
    let r = cp.spawnSync(
      e.exe,
      ["--cli", "--slice", "0", "--need-gcode-file", "--outputdir", dir, file],
      {
        cwd: dir,
        env: { ...process.env, APPDATA: dir, LOCALAPPDATA: dir },
        windowsHide: true,
        encoding: "utf8",
        timeout: 20000,
      },
    );
    if (r.status !== 0) throw Error(r.stderr?.slice(-180) || "CLI " + r.status);
    const code = fs.readFileSync(p.join(dir, "plate_1.gcode"), "utf8");
    if (
      !code.includes("; printer_settings_id = " + a.machine) ||
      !/^; *(LAYER_CHANGE|CHANGE_LAYER)/m.test(code) ||
      !/^G1 .*E[\d.]+/m.test(code)
    )
      throw Error("Missing profile or extrusion");
    results[a.id] = true;
  } catch (err) {
    results[a.id] = false;
    console.log(a.id, err.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.writeFileSync("smoke-results.json", JSON.stringify(results, null, 2));
}
console.log(
  "Pass",
  Object.values(results).filter(Boolean).length,
  "/",
  Object.keys(results).length,
);
