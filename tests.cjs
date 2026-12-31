const test = require("node:test"),
  assert = require("node:assert/strict");
const engine = require("./engine.cjs"),
  zip = require("./lib/index.js");
test("Unique IDs and rectangular beds", () => {
  assert.ok(engine.catalog.length, "Build the profiles bundle first");
  assert.equal(
    new Set(engine.catalog.map((m) => m.id)).size,
    engine.catalog.length,
  );
  for (const x of engine.catalog) assert.ok(x.W > 0 && x.D > 0 && x.H > 0);
});
test("Each printer gets its own machine settings", () => {
  for (let item of engine.catalog) {
    let a = engine.config({ id: item.id });
    assert.equal(a.printer_settings_id, item.machine);
    assert.equal(a.filament_colour.length, item.multi ? 4 : 1);
    assert.equal(a.printer_select_mac, undefined);
    assert.deepEqual(a.post_process, []);
  }
});
test("3MF records explicit process options and escapes model labels", () => {
  let data = engine.project({
    settings: { wall_loops: "4" },
    models: [{ name: "<test>", slot: 1, points: [1, 1, 1, 2, 1, 1, 2, 2, 1] }],
  });
  let files = zip.unzipSync(data);
  assert.equal(
    JSON.parse(zip.strFromU8(files["Metadata/project_settings.config"]))
      .wall_loops,
    "4",
  );
  assert.ok(
    !zip.strFromU8(files["Metadata/model_settings.config"]).includes("<test>"),
  );
});
test("Reject geometry below bed", () =>
  assert.throws(
    () =>
      engine.project({
        models: [
          { name: "test", slot: 1, points: [0, 0, -1, 1, 1, 0, 1, 0, 0] },
        ],
      }),
    /Druckbereich/,
  ));
