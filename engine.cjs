const fs = require("fs"),
  p = require("path"),
  os = require("os"),
  zip = require("./lib/index.js"),
  cp = require("child_process");
const win = process.platform === "win32",
  read = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")),
  exists = fs.existsSync;
const base = process.env.SLICER_DATA || p.join(__dirname, "local");
const exe =
  process.env.SLICER_ENGINE ||
  p.join(__dirname, "runtime", win ? "CrealityPrint.exe" : "CrealityPrint");
const resources = process.env.SLICER_PROFILES || p.join(__dirname, "profiles");
const bundles = exists(p.join(__dirname, "profiles.gz"))
  ? JSON.parse(
      require("zlib")
        .gunzipSync(fs.readFileSync(p.join(__dirname, "profiles.gz")))
        .toString(),
    )
  : {};
let { saved = [], ip = "" } = exists(p.join(base, "device.json"))
  ? read(p.join(base, "device.json"))
  : {};
const catalog = [],
  machines = new Map(),
  skip =
    "name type inherits instantiation from version setting_id base_id printer_select_mac compatible_printers compatible_prints filament_id description".split(
      " ",
    );
function vendor(v) {
  let db = bundles[v] || { machine: {}, filament: {}, process: {} };
  function scan(dir) {
    if (!exists(dir)) return;
    for (let f of fs.readdirSync(dir, { withFileTypes: true })) {
      let path = p.join(dir, f.name);
      if (f.isDirectory()) scan(path);
      else if (f.name.endsWith(".json"))
        try {
          let a = read(path),
            t = p.basename(dir);
          if (Object.hasOwn(db, t) && a.name) db[t][a.name] = a;
        } catch {}
    }
  }
  scan(p.join(resources, v));
  scan(p.join(base, "system", v));
  if (v === "Creality") scan(p.join(base, "user"));
  const memo = new Map();
  function preset(t, n, depth = 0) {
    let key = t + n;
    if (memo.has(key)) return memo.get(key);
    let a = db[t][n];
    if (!a || depth > 12) throw Error("Profil fehlt: " + n);
    let result = {
      ...(a.inherits ? preset(t, a.inherits, depth + 1) : {}),
      ...Object.assign(
        {},
        ...(a.include || []).map((n) => preset(t, n, depth + 1)),
      ),
      ...a,
    };
    memo.set(key, result);
    return result;
  }
  for (let [machine, raw] of Object.entries(db.machine))
    try {
      if (raw.instantiation !== "true" && raw.from !== "User") continue;
      let m = preset("machine", machine),
        area = [m.printable_area]
          .flat()
          .join(",")
          .split(",")
          .map((s) => s.split("x").map(Number));
      if (
        area.length !== 4 ||
        !m.machine_start_gcode ||
        !m.machine_end_gcode ||
        +m.nozzle_diameter !== 0.4
      )
        continue;
      let W = Math.max(...area.map((a) => a[0])),
        D = Math.max(...area.map((a) => a[1])),
        H = +m.printable_height;
      if (
        !(W > 0 && D > 0 && H > 0) ||
        new Set(area.map(String)).size !== 4 ||
        area.some(([x, y]) => ![0, W].includes(x) || ![0, D].includes(y))
      )
        continue;
      let info = saved.find((a) => a.machine === machine),
        multi =
          m.printer_model === "Creality K1" &&
          info?.flush_volumes_matrix?.split("|").length === 16 &&
          info?.filament_colors?.split(",").length === 4 &&
          !!info?.flush_volumes_vector;
      let colors = multi ? info.filament_colors.split(",") : ["#9477ec"],
        proc = info?.process || m.default_print_profile,
        fil = info?.filament || [m.default_filament_profile].flat()[0];
      const baseName = raw.from === "User" ? raw.inherits : machine;
      function compatible(t, n) {
        let a = db[t][n];
        if (!a || a.instantiation === "false") return false;
        try {
          let x = preset(t, n),
            c = x.compatible_printers;
          return (
            (t === "process" || String(x.filament_type).includes("PLA")) &&
            (n ===
              (t === "process"
                ? m.default_print_profile
                : [m.default_filament_profile].flat()[0]) ||
              c?.includes(baseName) ||
              c?.includes(machine) ||
              n.endsWith("@" + baseName) ||
              (!c?.length && t === "filament" && /Generic PLA$/.test(n)))
          );
        } catch {
          return false;
        }
      }
      let plist = Object.keys(db.process).filter((n) =>
          compatible("process", n),
        ),
        flist = Object.keys(db.filament)
          .filter((n) => compatible("filament", n))
          .sort(
            (a, b) =>
              Number(/CF|carbon/i.test(a)) - Number(/CF|carbon/i.test(b)),
          );
      if (!plist.length || !flist.length) continue;
      if (!plist.includes(proc))
        proc = plist.find((n) => n.startsWith("0.20")) || plist[0];
      if (!flist.includes(fil))
        fil = flist.find((n) => n.includes("Generic PLA")) || flist[0];
      let id = v + "/" + machine;
      let machineInfo = {
        id,
        v,
        machine,
        W,
        D,
        H,
        Y: multi ? D - 5 : D,
        multi: !!multi,
        offset: m.z_offset || "0",
        colors,
        proc,
        fil,
        filaments: flist,
        available: !!exe && exists(exe),
        ip: multi ? ip : "",
      };
      catalog.push({
        id,
        v,
        machine,
        W,
        D,
        H,
        multi: !!multi,
        personal: raw.from === "User",
      });
      machines.set(id, { machineInfo, info, m, preset, plist });
    } catch {}
}
for (let v of Object.keys(bundles).length
  ? Object.keys(bundles)
  : exists(resources)
    ? fs
        .readdirSync(resources, { withFileTypes: true })
        .filter((x) => x.isDirectory())
        .map((x) => x.name)
    : ["Creality"])
  vendor(v);
const tested = exists(p.join(__dirname, "compatibility.json"))
  ? read(p.join(__dirname, "compatibility.json"))
  : {};
for (let item of catalog) item.passed = tested[item.id];
let first =
  catalog.find((a) => a.multi && a.personal) ||
  catalog.find((a) => a.multi) ||
  catalog.find((a) => a.machine === "Creality K1 0.4 nozzle") ||
  catalog[0];
function getMeta(id = first?.id) {
  let data = machines.get(id);
  if (!data)
    throw Error("Keine passenden Profile. Profildaten im App-Ordner prüfen.");
  let { machineInfo, plist, preset } = data;
  return {
    ...machineInfo,
    catalog,
    processes: plist.map((n) => preset("process", n)),
  };
}
function config(job) {
  let { machineInfo: i, info, m, preset } = machines.get(job.id || first.id),
    { machine, colors, multi } = i;
  let pr = job.process || i.proc,
    material = job.material || i.fil,
    a = {},
    f = preset("filament", material),
    q = preset("process", pr);
  for (let obj of [m, q, f])
    for (let [k, v] of Object.entries(obj))
      if (!skip.includes(k))
        a[k] = obj === f ? Array(colors.length).fill([v].flat()[0]) : v;
  for (let k of [
    "printable_area",
    "bed_exclude_area",
    "color_bed_exclude_area",
    "extruder_offset",
    "extruder_colour",
  ])
    if (typeof a[k] === "string") a[k] = a[k].split(",");
  if (a.tree_support_wall_count === "-1") a.tree_support_wall_count = "0";
  if (
    m.printer_model?.startsWith("Anycubic") &&
    a.before_layer_change_gcode?.trim() ===
      ";BEFORE_LAYER_CHANGE\n[layer_num] @ [layer_z]mm"
  ) {
    a.before_layer_change_gcode =
      ";BEFORE_LAYER_CHANGE\n;[layer_num] @ [layer_z]mm\nG92 E0";
    if (a.layer_change_gcode?.startsWith(";AFTER_LAYER_CHANGE\n["))
      a.layer_change_gcode = a.layer_change_gcode.replace("\n[", "\n;[");
  }
  return {
    ...a,
    ...job.settings,
    printer_settings_id: machine,
    print_settings_id: pr,
    filament_settings_id: colors.map(() => material),
    filament_ids: colors.map(() => f.filament_id || ""),
    filament_colour: colors,
    ...(multi
      ? {
          flush_volumes_matrix: info.flush_volumes_matrix.split("|"),
          flush_volumes_vector: info.flush_volumes_vector.split("|"),
          wipe_tower_x: ["12"],
          wipe_tower_y: ["155"],
          enable_prime_tower: "1",
        }
      : { enable_prime_tower: "0" }),
    curr_bed_type: job.bed || "Textured PEI Plate",
    post_process: [],
  };
}

function project(job) {
  const { W, Y, H } = getMeta(job.id);
  let res = "",
    items = "",
    objects = "",
    plate = "";
  job.models.forEach(({ points, slot, name }, i) => {
    let id = i * 2 + 2,
      vs = [],
      map = new Map(),
      ts = [],
      label = name.replace(/[<>&"]/g, "_");
    for (let j = 0; j < points.length; j += 9) {
      let ids = [];
      for (let k = j; k < j + 9; k += 3) {
        let [x, y, z] = points.slice(k, k + 3);
        if (!(x >= 0 && x <= W && y >= 0 && y <= Y && z >= 0 && z <= H))
          throw Error("Außerhalb des Druckbereichs");
        let key = [x, y, z].join(",");
        if (!map.has(key)) {
          map.set(key, vs.length);
          vs.push('<vertex x="' + x + '" y="' + y + '" z="' + z + '"/>');
        }
        ids.push(map.get(key));
      }
      if (new Set(ids).size === 3)
        ts.push(
          '<triangle v1="' +
            ids[0] +
            '" v2="' +
            ids[1] +
            '" v3="' +
            ids[2] +
            '"/>',
        );
    }
    res +=
      '<object id="' +
      (id - 1) +
      '" type="model"><mesh><vertices>' +
      vs.join("") +
      "</vertices><triangles>" +
      ts.join("") +
      '</triangles></mesh></object><object id="' +
      id +
      '" type="model"><components><component objectid="' +
      (id - 1) +
      '"/></components></object>';
    items +=
      '<item objectid="' +
      id +
      '" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>';
    objects +=
      '<object id="' +
      id +
      '"><metadata key="name" value="' +
      label +
      '"/><metadata key="extruder" value="' +
      slot +
      '"/><part id="' +
      (id - 1) +
      '" subtype="normal_part"><metadata key="name" value="' +
      label +
      '"/></part></object>';
    plate +=
      '<model_instance><metadata key="object_id" value="' +
      id +
      '"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="' +
      id +
      '"/></model_instance>';
  });
  let xml = (s) => zip.strToU8('<?xml version="1.0" encoding="UTF-8"?>\n' + s);
  return zip.zipSync(
    {
      "[Content_Types].xml": xml(
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
      ),
      "_rels/.rels": xml(
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
      ),
      "3D/3dmodel.model": xml(
        '<model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">Creality_Print V7.3.0</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><resources>' +
          res +
          "</resources><build>" +
          items +
          "</build></model>",
      ),
      "Metadata/model_settings.config": xml(
        "<config>" +
          objects +
          '<plate><metadata key="plater_id" value="1"/>' +
          plate +
          "</plate></config>",
      ),
      "Metadata/studio.json": zip.strToU8(
        JSON.stringify({
          ...job,
          models: job.models.map(({ name, slot }) => ({ name, slot })),
        }),
      ),
      "Metadata/project_settings.config": zip.strToU8(
        JSON.stringify(config(job), null, 2),
      ),
    },
    { level: 2 },
  );
}
module.exports = { getMeta, catalog, ip, project, exe, config };
