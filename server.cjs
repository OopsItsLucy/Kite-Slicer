const fs = require("fs"),
  p = require("path"),
  os = require("os"),
  http = require("http"),
  cp = require("child_process"),
  { getMeta, ip: address, project, exe } = require("./engine.cjs");
const ip = /^(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(
  address,
)
  ? address
  : "";
const port = Number(process.env.SLICER_PORT || 47831),
  origin = "http://127.0.0.1:" + port;
let status = {},
  ws,
  last = 0;
function connect() {
  if (!ip || !global.WebSocket) return;
  ws = new WebSocket("ws://" + ip + ":9999");
  ws.onmessage = (e) => {
    try {
      let a = JSON.parse(e.data);
      for (let k of "model state printProgress nozzleTemp bedTemp0 boxTemp layer TotalLayer printLeftTime realTimeSpeed cfsConnect targetBedTemp0 targetNozzleTemp usedMaterialLength printJobTime printId".split(
        " ",
      ))
        if (k in a) status[k] = a[k];
      last = Date.now();
    } catch {}
  };
  ws.onclose = () => {
    last = 0;
    setTimeout(connect, 5000);
  };
  ws.onerror = () => ws.close();
}
let busy = false;
const rules = {
  layer_height: [0.08, 0.3],
  wall_loops: [1, 10],
  sparse_infill_density: [0, 100],
  top_shell_layers: [1, 20],
  bottom_shell_layers: [1, 20],
  outer_wall_speed: [5, 300],
  inner_wall_speed: [5, 400],
  bridge_speed: [5, 120],
  make_overhang_printable_angle: [15, 85],
  support_threshold_angle: [0, 85],
  support_top_z_distance: [0, 0.6],
  overhang_2_4_speed: [0, 150],
  overhang_3_4_speed: [0, 150],
  overhang_4_4_speed: [0, 150],
  brim_width: [0, 20],
  sparse_infill_pattern:
    "grid|gyroid|cubic|rectilinear|honeycomb|crosshatch|adaptivecubic|lightning",
  wall_generator: "classic|arachne",
  support_type: "normal(auto)|tree(auto)",
  seam_position: "aligned|back|random|nearest",
  brim_type: "auto_brim|no_brim|outer_only|brim_ears",
  ironing_type: "no ironing|top|topmost|solid",
  ...Object.fromEntries(
    "enable_support support_on_build_plate_only enable_overhang_speed detect_overhang_wall extra_perimeters_on_overhangs overhang_reverse make_overhang_printable flush_into_infill reduce_crossing_wall"
      .split(" ")
      .map((k) => [k, "0|1"]),
  ),
};
function validate(j, meta) {
  if (
    ![
      "Textured PEI Plate",
      "High Temp Plate",
      "Cool Plate",
      "Engineering Plate",
    ].includes(j.bed)
  )
    throw Error("Druckplatte prüfen");
  if (
    !meta.processes.some((x) => x.name === j.process) ||
    !meta.filaments.includes(j.material) ||
    !j.models.length ||
    j.models.some(
      (x) =>
        !Number.isInteger(x.slot) ||
        x.slot < 1 ||
        x.slot > meta.colors.length ||
        !x.points.length ||
        x.points.length % 9 ||
        !x.points.every(Number.isFinite),
    )
  )
    throw Error("Modelle und Profile prüfen");
  j.slots = meta.colors;
  for (let [k, v] of Object.entries(j.settings)) {
    if (
      Object.hasOwn(rules, k) &&
      meta.processes.find((p) => p.name === j.process)[k] === v
    )
      continue;
    let r = rules[k],
      n = Number(String(v).replace(/%$/, ""));
    if (
      !Object.hasOwn(rules, k) ||
      typeof v !== "string" ||
      (typeof r === "string"
        ? !r.split("|").includes(v)
        : !(n >= r[0] && n <= r[1]))
    )
      throw Error("Wert prüfen · " + k);
  }
}
const server = http.createServer(async (req, res) => {
  let path = req.url;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  function send(data, type = "application/json") {
    res.setHeader("Content-Type", type);
    res.end(data);
  }
  try {
    if (
      "http://" + req.headers.host !== origin ||
      (req.headers.origin && req.headers.origin !== origin) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      throw Error("Lokal öffnen");
    if (path.startsWith("/meta"))
      return send(
        JSON.stringify(
          getMeta(new URL(path, origin).searchParams.get("id") || undefined),
        ),
      );
    if (path === "/status")
      return send(
        JSON.stringify({ ...status, online: Date.now() - last < 12000 }),
      );
    if (path === "/camera" && ip) {
      let stream = http.get("http://" + ip + ":8080/?action=stream", (r) => {
        res.setHeader(
          "Content-Type",
          r.headers["content-type"] || "image/jpeg",
        );
        r.pipe(res);
        r.on("error", () => res.destroy());
      });
      res.on("close", () => stream.destroy());
      stream.on("error", () => res.destroy());
      stream.setTimeout(12000, () => stream.destroy());
      return;
    }
    if (
      ["/slice", "/project", "/quit"].includes(path) &&
      req.method === "POST" &&
      req.headers.origin === origin &&
      req.headers["x-slicer"] === "1"
    ) {
      if (busy) throw Error("Engine beschäftigt");
      if (path === "/quit") {
        res.end();
        return setTimeout(() => process.exit(), 200);
      }
      let chunks = [],
        size = 0;
      for await (let b of req) {
        if ((size += b.length) > 180e6) throw Error("Modell zu groß");
        chunks.push(b);
      }
      let j = JSON.parse(Buffer.concat(chunks));
      let meta = getMeta(j.id);
      validate(j, meta);
      let data = project(j);
      if (path === "/project") return send(data, "application/octet-stream");
      if (!meta.available) throw Error("Eingebettete Engine fehlt");
      let dir = fs.mkdtempSync(p.join(os.tmpdir(), "Slicer-")),
        file = p.join(dir, "Platte.3mf");
      fs.writeFileSync(file, data);
      busy = true;
      try {
        await new Promise((ok, no) =>
          cp.execFile(
            exe,
            [
              "--cli",
              "--slice",
              "0",
              "--need-gcode-file",
              "--outputdir",
              dir,
              file,
            ],
            {
              cwd: p.dirname(exe),
              env: { ...process.env, APPDATA: dir, LOCALAPPDATA: dir },
              windowsHide: true,
              timeout: 600000,
              maxBuffer: 16000000,
            },
            (err, out, stderr) =>
              err
                ? no(Error((stderr || out || err.message).slice(-450)))
                : ok(),
          ),
        );
        let g = fs.readFileSync(p.join(dir, "plate_1.gcode"), "utf8");
        if (
          (meta.multi && !g.includes("; z_offset = " + meta.offset)) ||
          !g.includes("; printer_settings_id = " + meta.machine) ||
          (meta.multi && !g.includes("START_PRINT")) ||
          !/^; *(LAYER_CHANGE|CHANGE_LAYER)/m.test(g) ||
          (meta.multi &&
            j.models.some(
              (m) => !new RegExp("^T" + (m.slot - 1) + "\\b", "m").test(g),
            ))
        )
          throw Error(
            "Druckerprofil oder Farbwechsel nicht bestätigt. Bitte 3MF prüfen.",
          );
        let tower = g
          .match(/^; WIPE_TOWER_BOUNDING = (.+)/m)?.[1]
          .split(",")
          .map(Number);
        if (
          tower &&
          tower[3] > tower[0] &&
          new Set(j.models.map((m) => m.slot)).size > 1
        ) {
          if (
            tower[4] > 215 ||
            tower[0] < 0 ||
            j.models.some((m) => {
              let l = 220,
                r = 0,
                b = 215,
                t = 0;
              for (let i = 0; i < m.points.length; i += 3) {
                l = Math.min(l, m.points[i]);
                r = Math.max(r, m.points[i]);
                b = Math.min(b, m.points[i + 1]);
                t = Math.max(t, m.points[i + 1]);
              }
              return (
                l < tower[3] + 3 &&
                r > tower[0] - 3 &&
                t > tower[1] - 3 &&
                b < tower[4] + 3
              );
            })
          )
            throw Error(
              "Spülturm hinten links braucht mehr Platz. Modelle verschieben.",
            );
        }
        send(g, "text/plain");
      } finally {
        busy = false;
        fs.rmSync(dir, { recursive: true, force: true });
      }
      return;
    }
    if (path === "/") path = "/index.html";
    if (!/^\/(index\.html|app\.js|style\.css|lib\/\w+\.js)$/.test(path))
      throw Error("Unbekannter Pfad");
    send(
      fs.readFileSync(p.join(__dirname, path)),
      path.endsWith(".html")
        ? "text/html; charset=utf-8"
        : path.endsWith(".css")
          ? "text/css"
          : "text/javascript",
    );
  } catch (e) {
    res.statusCode = 400;
    res.end(e.message);
  }
});
module.exports = { server, origin };
server.listen(port, "127.0.0.1", () => {
  connect();
  console.log(origin);
});
