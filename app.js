import * as T from "three";
import { OrbitControls } from "./lib/OrbitControls.js";
import { STLLoader } from "./lib/STLLoader.js";
import { OBJLoader } from "./lib/OBJLoader.js";
const $ = (id) => document.getElementById(id),
  msg = (t) => ($("msg").textContent = t);
document.title = brand.textContent;
const prefs = JSON.parse(
    localStorage.studio ||
      '{"level":0,"theme":"studio","accent":"#bdaaff","showgrid":true,"showbox":true,"copies":[],"saved":[]}',
  ),
  persist = () => (localStorage.studio = JSON.stringify(prefs));
let response = await fetch(
  "/meta" + (prefs.id ? "?id=" + encodeURIComponent(prefs.id) : ""),
);
if (!response.ok) {
  delete prefs.id;
  persist();
  response = await fetch("/meta");
}
if (!response.ok) {
  msg(await response.text());
  throw Error("Profile fehlen");
}
const M = await response.json(),
  { W, D, Y, H } = M,
  key = prefs.copy || M.id;
function populate(el) {
  el.replaceChildren();
  for (let item of [...prefs.copies, ...M.catalog].filter((a) =>
    M.catalog.some((b) => b.id === a.id),
  )) {
    let o = new Option(
      (item.key
        ? "★ "
        : item.personal
          ? "● "
          : item.passed === true
            ? "✓ "
            : item.passed === false
              ? "! "
              : "○ ") + item.machine,
      item.key || item.id,
    );
    el.add(o);
  }
  el.value = key;
}
function switchTo(value) {
  let copy = prefs.copies.find((c) => c.key === value);
  prefs.id = copy?.id || value;
  prefs.copy = copy?.key;
  persist();
  location.reload();
}
populate($("machine"));
$("machine").onchange = () => {
  if (
    models.some((m) => !m.example) &&
    !confirm("Beim Druckerwechsel wird die Platte geleert. Fortfahren?")
  ) {
    $("machine").value = key;
    return;
  }
  switchTo($("machine").value);
};
$("name").textContent =
  prefs.copies.find((c) => c.key === key)?.machine ||
  M.machine.split(" 0.4")[0];
$("volume").textContent =
  [W, D, H].join(" × ") + " mm  ·  Ø 0,4  ·  Z " + M.offset;
$("device").hidden = $("online").hidden = !M.multi;
$("count").textContent =
  M.catalog.length +
  " lokale Maschinenprofile · " +
  new Set(M.catalog.map((a) => a.v)).size +
  " Profilordner · FDM, 0,4 mm";
$("prefs").onclick = () => $("preferences").showModal();
$("clone").onclick = () => {
  let name = prompt("Name des Druckers · aktuelle Platte wird geleert");
  if (name?.trim()) {
    let c = { key: crypto.randomUUID(), id: M.id, machine: name.trim() };
    prefs.copies.push(c);
    switchTo(c.key);
  }
};
$("drop").hidden = !prefs.copy;
$("drop").onclick = () => {
  if (confirm("Kopie entfernen und Platte leeren?")) {
    prefs.copies = prefs.copies.filter((c) => c.key !== key);
    switchTo(M.id);
  }
};
$("machine").title = "● Eigenes Maschinenprofil    ★ Eigene Kopie";
$("bed").title =
  "Platte am Gerät prüfen. Die Auswahl bestimmt die Temperatur aus dem Filamentprofil.";
$("colors").title =
  "Objekt anklicken, dann Projektfarbe wählen. Tatsächliche Spule vor dem Druck zuordnen.";
$("best").title =
  "Vergleicht sechs Grundpositionen und die aktuelle Lage nach der projizierten Überhangfläche.";
$("heat").title =
  "Markiert nach unten gerichtete Flächen ab 45° Neigung von der Vertikalen.";
$("cfs").textContent = M.multi ? "CFS" : "Einfarbig";

const options = (id, list, val) => {
  let el = $(id);
  el.replaceChildren();
  for (let x of list)
    el.add(new Option(x.replace(" @Creality K1 0.4 nozzle", ""), x));
  el.value = val;
};
options(
  "process",
  M.processes.map((a) => a.name),
  M.proc,
);
options("material", M.filaments, M.fil);
let fields = {},
  checks = {},
  state = {},
  models = [],
  sel,
  hot = false,
  code = "",
  layers = [],
  lines,
  revision = 0;
let stock = JSON.parse(
    localStorage.stock || '{"rolls":[],"jobs":[],"links":{}}',
  ),
  booked = -1;
function storeStock() {
  localStorage.stock = JSON.stringify(stock);
}
const fmt = (n) =>
    Number(n).toLocaleString("de-DE", { maximumFractionDigits: 2 }),
  roll = (id) => stock.rolls.find((s) => s.id === id);
function entry(parent, ...parts) {
  let row = document.createElement("div");
  row.className = "row";
  row.append(...parts);
  $(parent).append(row);
  return row;
}
function updateLabels() {
  let a = stock.links[key] || [];
  [...$("colors").children].forEach((el, i) => {
    let r = roll(a[i]);
    el.title = r ? r.name + " · " + fmt(r.g) + " g" : "Projektfarbe " + (i + 1);
  });
  $("current").textContent = models.length
    ? [...new Set(models.map((m) => m.slot))]
        .map((s) => {
          let r = roll(a[s - 1]);
          return r
            ? "Platz " + s + " · " + r.name + " · " + fmt(r.g) + " g"
            : "Platz " + s + " · Spule zuordnen";
        })
        .join("   /   ")
    : "Spulen verwalten";
}
function inventory() {
  let jobs = stock.jobs,
    minutes = jobs.reduce((a, j) => a + j.minutes, 0);
  $("totals").textContent =
    jobs.length +
    " Drucke　 ·　 " +
    jobs.filter((j) => j.outcome === "Fertig").length +
    " fertig　 ·　 " +
    fmt(minutes / 60) +
    " h　 ·　 " +
    fmt(jobs.reduce((a, j) => a + j.grams, 0)) +
    " g verbraucht　 ·　 " +
    fmt(stock.rolls.reduce((a, r) => a + r.g, 0)) +
    " g übrig";
  $("rolls").replaceChildren();
  $("history").replaceChildren();
  $("assign").replaceChildren();
  for (let r of stock.rolls) {
    let dot = document.createElement("span");
    dot.className = "dot";
    dot.style.backgroundColor = r.color;
    let b = document.createElement("button");
    b.textContent = "Bestand korrigieren";
    b.onclick = () => {
      let value = prompt("Restgewicht in Gramm", r.g);
      if (!value?.trim()) return;
      let n = Number(value.replace(",", "."));
      if (n >= 0 && n <= 50000) {
        r.g = n;
        storeStock();
        inventory();
      }
    };
    entry(
      "rolls",
      dot,
      r.name + " · " + fmt(r.g) + " g" + (r.g < 100 ? " · Fast leer" : ""),
      b,
    );
  }
  let weights =
    code
      .match(/^; filament used \[g\] = (.+)/m)?.[1]
      .split(",")
      .map(Number) || [];
  let t =
    code.match(/; estimated printing time .*?= (.+)/)?.[1] ||
    code.match(/total estimated time: (.+)/)?.[1] ||
    "";
  $("duration").value = Math.ceil(
    (+t.match(/(\d+)h/)?.[1] || 0) * 60 +
      (+t.match(/(\d+)m/)?.[1] || 0) +
      (+t.match(/(\d+)s/)?.[1] || 0) / 60,
  );
  $("jobName").value = models
    .map((m) => m.name)
    .join(" + ")
    .slice(0, 100);
  let links = (stock.links[key] ??= []);
  M.colors.forEach((c, i) => {
    let s = document.createElement("select"),
      g = document.createElement("input"),
      dot = document.createElement("span");
    dot.className = "dot";
    dot.style.backgroundColor = c;
    s.add(new Option("Spule wählen", ""));
    for (let r of stock.rolls)
      s.add(new Option(r.name + " · " + fmt(r.g) + " g", r.id));
    s.value = links[i] || "";
    s.onchange = () => {
      links[i] = s.value;
      storeStock();
      updateLabels();
    };
    Object.assign(g, {
      type: "number",
      step: ".01",
      min: "0",
      max: "50000",
      value: booked === revision ? 0 : weights[i] || 0,
    });
    entry("assign", dot, "Platz " + (i + 1), s, g, "g");
  });
  for (let j of [...jobs].reverse()) {
    let r = entry(
      "history",
      new Date(j.date).toLocaleDateString("de-DE") +
        " · " +
        j.name +
        " · " +
        j.machine +
        " · " +
        j.outcome +
        " · " +
        j.minutes +
        " min · " +
        j.items.map((x) => x.name + " " + fmt(x.g) + " g").join(", "),
    );
    if (j === jobs.at(-1)) {
      let undo = document.createElement("button");
      undo.textContent = "Rückgängig";
      undo.onclick = () => {
        if (confirm("Letzte Buchung zurücknehmen und Material gutschreiben?")) {
          for (let x of j.items) roll(x.id).g += x.g;
          jobs.pop();
          booked = -1;
          storeStock();
          inventory();
        }
      };
      r.append(undo);
    }
  }
  updateLabels();
}
$("newspool").onsubmit = (e) => {
  e.preventDefault();
  stock.rolls.push({
    id: crypto.randomUUID(),
    name: $("spoolName").value,
    color: $("swatch").value,
    g: +$("grams").value,
  });
  storeStock();
  e.target.reset();
  inventory();
};
$("record").onsubmit = (e) => {
  e.preventDefault();
  let items = [],
    links = stock.links[key],
    note = (t) => ($("note").textContent = t);
  for (let [i, g] of [...$("assign").querySelectorAll("input")].entries()) {
    if (!g.checkValidity()) return note("Grammwert prüfen.");
    if (+g.value === 0) continue;
    let r = roll(links[i]);
    if (!r) return note("Spule für Platz " + (i + 1) + " wählen.");
    let x = items.find((a) => a.id === r.id);
    if (!x) {
      x = { id: r.id, name: r.name, g: 0 };
      items.push(x);
    }
    x.g += +g.value;
    if (x.g > r.g + 0.00001) return note("Nicht genug Material auf " + r.name);
  }
  if (!items.length) return note("Bitte Verbrauch in Gramm eintragen.");
  if (
    !confirm(
      "Vom Bestand abziehen? " +
        items.map((x) => x.name + " " + fmt(x.g) + " g").join(", "),
    )
  )
    return;
  for (let x of items)
    roll(x.id).g = Math.round((roll(x.id).g - x.g) * 100) / 100;
  stock.jobs.push({
    name: $("jobName").value,
    machine: $("name").textContent,
    date: Date.now(),
    outcome: $("outcome").value,
    items,
    grams: items.reduce((a, x) => a + x.g, 0),
    minutes: +$("duration").value,
  });
  booked = revision;
  storeStock();
  inventory();
  note("Druck gebucht · Bestand aktualisiert.");
};
$("backup").onclick = () =>
  save(new Blob([JSON.stringify(stock, null, 2)]), "lager.json");
$("restore").onclick = () => $("backupFile").click();
$("backupFile").onchange = async (e) => {
  try {
    let s = JSON.parse(await e.target.files[0].text());
    if (
      !Array.isArray(s.rolls) ||
      !Array.isArray(s.jobs) ||
      !s.links ||
      typeof s.links !== "object" ||
      !Object.values(s.links).every(Array.isArray) ||
      !s.rolls.every(
        (r) =>
          typeof r.name === "string" &&
          typeof r.id === "string" &&
          Number.isFinite(r.g) &&
          r.g >= 0,
      ) ||
      !s.jobs.every(
        (j) =>
          Number.isFinite(j.grams) &&
          Number.isFinite(j.minutes) &&
          Array.isArray(j.items) &&
          j.items.every(
            (x) => Number.isFinite(x.g) && s.rolls.some((r) => r.id === x.id),
          ),
      )
    )
      throw Error();
    if (
      confirm(
        "Lokales Lager und Verlauf vollständig durch diese Sicherung ersetzen?",
      )
    ) {
      localStorage.stock = JSON.stringify(s);
      stock = s;
      inventory();
    }
  } catch {
    $("note").textContent = "Ungültige Sicherung.";
  }
  e.target.value = "";
};
$("stock").onclick = $("current").onclick = () => {
  $("note").textContent = "";
  inventory();
  $("inventory").showModal();
};

function group(name, rows, tip = "", expanded = false) {
  let d = document.createElement("details");
  d.open = expanded;
  d.innerHTML = "<summary>" + name + "</summary>";
  $("settings").append(d);
  for (let row of rows) {
    let [k, label, a, b, step = 1] = row,
      l = document.createElement("label"),
      el = document.createElement(typeof a === "object" ? "select" : "input");
    l.append(label, el);
    d.append(l);
    fields[k] = el;
    if (typeof a === "object")
      for (let [v, s] of Object.entries(a)) el.add(new Option(s, v));
    else if (a == null) {
      el.type = "checkbox";
      checks[k] = true;
    } else Object.assign(el, { type: "number", min: a, max: b, step });
    el.oninput = () => {
      invalidate();
      if (k === "make_overhang_printable" && el.checked)
        msg(
          "Achtung · Die Engine verändert die Form. Maße und Bohrungen prüfen.",
        );
    };
  }
  if (tip) {
    let p = document.createElement("p");
    p.textContent = tip;
    d.append(p);
  }
  return d;
}
group(
  "Qualität & Füllung",
  [
    ["layer_height", "Schichthöhe · mm", 0.08, 0.3, 0.01],
    ["wall_loops", "Wandlinien", 1, 10],
    ["sparse_infill_density", "Füllung · %", 0, 100],
    [
      "sparse_infill_pattern",
      "Muster",
      {
        grid: "Gitter",
        gyroid: "Gyroid",
        cubic: "Kubisch",
        rectilinear: "Linien",
        honeycomb: "Waben",
        crosshatch: "Kreuz",
        adaptivecubic: "Adaptiv",
        lightning: "Blitz",
      },
    ],
  ],
  "",
  true,
);
let over = group(
  "Überhänge & Brücken",
  [
    ["detect_overhang_wall", "Überhänge erkennen"],
    ["enable_overhang_speed", "Tempo anpassen"],
    ["extra_perimeters_on_overhangs", "Zusätzliche Wände"],
    ["overhang_reverse", "Richtung wechseln"],
    ["overhang_2_4_speed", "50 % · mm/s", 0, 150],
    ["overhang_3_4_speed", "75 % · mm/s", 0, 150],
    ["overhang_4_4_speed", "100 % · mm/s", 0, 150],
    ["bridge_speed", "Brücken · mm/s", 5, 120],
    ["make_overhang_printable", "Form verändern"],
    ["make_overhang_printable_angle", "Grenzwinkel · °", 15, 85],
  ],
  "Die Formanpassung fügt Material hinzu und kann Passungen verändern. Freie Inseln brauchen eventuell Stützen.",
  true,
);
let quick = document.createElement("button");
quick.textContent = "Ohne Stützen testen";
over.children[0].after(quick);
quick.style.marginTop = "10px";
quick.onclick = () => {
  apply({
    ...settings(),
    enable_support: "0",
    detect_overhang_wall: "1",
    enable_overhang_speed: "1",
    extra_perimeters_on_overhangs: "1",
    overhang_reverse: "1",
    make_overhang_printable: "0",
    overhang_2_4_speed: "40",
    overhang_3_4_speed: "25",
    overhang_4_4_speed: "10",
    bridge_speed: "30",
  });
  hot = true;
  refresh();
  msg(
    "Testprofil · Stützen aus. Rot markierte Unterseiten und erste freie Schichten prüfen.",
  );
};
group("Stützen & Haftung", [
  ["enable_support", "Stützen aktiv"],
  ["support_type", "Typ", { "normal(auto)": "Normal", "tree(auto)": "Baum" }],
  ["support_threshold_angle", "Schwelle · °", 0, 85],
  ["support_on_build_plate_only", "Nur ab Druckbett"],
  ["support_top_z_distance", "Z-Abstand · mm", 0, 0.6, 0.01],
  [
    "brim_type",
    "Rand",
    {
      auto_brim: "Automatisch",
      no_brim: "Keiner",
      outer_only: "Außen",
      brim_ears: "Ohren",
    },
  ],
  ["brim_width", "Breite · mm", 0, 20, 0.5],
]);
group(
  "Oberfläche & Tempo",
  [
    [
      "wall_generator",
      "Wandgenerator",
      { classic: "Klassisch", arachne: "Arachne" },
    ],
    [
      "seam_position",
      "Naht",
      {
        aligned: "Bündig",
        back: "Hinten",
        random: "Zufällig",
        nearest: "Nächste",
      },
    ],
    [
      "ironing_type",
      "Glätten",
      {
        "no ironing": "Aus",
        top: "Oberseiten",
        topmost: "Oberste",
        solid: "Vollflächen",
      },
    ],
    ["top_shell_layers", "Deckschichten", 1, 20],
    ["bottom_shell_layers", "Bodenschichten", 1, 20],
    ["outer_wall_speed", "Außen · mm/s", 5, 300],
    ["inner_wall_speed", "Innen · mm/s", 5, 400],
    ["reduce_crossing_wall", "Wände meiden"],
    ["flush_into_infill", "In Füllung spülen"],
  ],
  "Ein PLA-Profil für alle vier Farben. Bei hellen Außenwänden kann gespültes Material durchscheinen.",
);
function settings() {
  return Object.fromEntries(
    Object.entries(fields)
      .filter(
        ([k, e]) =>
          !e.disabled && e.value !== "" && (checks[k] || e.checkValidity()),
      )
      .map(([k, e]) => [
        k,
        checks[k]
          ? String(+e.checked)
          : e.value + (k === "sparse_infill_density" ? "%" : ""),
      ]),
  );
}
function apply(a) {
  for (let [k, e] of Object.entries(fields)) {
    if (a[k] == null) {
      e.disabled = true;
      continue;
    }
    e.disabled = false;
    if (e.tagName === "SELECT" && ![...e.options].some((o) => o.value === a[k]))
      e.add(new Option(a[k], a[k]));
    if (checks[k]) e.checked = +a[k] === 1;
    else e.value = String(a[k] ?? "").replace("%", "");
  }
  invalidate();
}
$("process").onchange = () =>
  apply(M.processes.find((a) => a.name === $("process").value));
$("material").onchange = () => invalidate();

const view = $("view"),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(36, 1, 0.1, 4000),
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
view.append(renderer.domElement);
camera.up.set(0, 0, 1);
let control = new OrbitControls(camera, renderer.domElement);
control.maxPolarAngle = Math.PI * 0.94;
function home() {
  let K = Math.max(W, D) / 220;
  camera.position.set(W / 2 + 228 * K, D / 2 - 360 * K, 315 * K);
  control.target.set(W * 0.42, D * 0.45, 24);
  control.update();
}
$("home").onclick = home;
home();
scene.add(new T.HemisphereLight(0xfffaff, 0x737293, 1.8));
let sun = new T.DirectionalLight(0xffffff, 2.1);
sun.position.set(-80, -120, 200);
scene.add(sun);
let rim = new T.DirectionalLight(0xd0dfff, 1.6);
rim.position.set(30, 150, 80);
scene.add(rim);
let bed = new T.Mesh(
  new T.BoxGeometry(W, D, 4),
  new T.MeshStandardMaterial({ color: 0x414059 }),
);
bed.position.set(W / 2, D / 2, -2.1);
scene.add(bed);
let grid = new T.GridHelper(W, Math.round(W / 10), 0xa79fc6, 0x67677e);
grid.scale.z = D / W;
grid.rotation.x = Math.PI / 2;
grid.position.set(W / 2, D / 2, 0);
scene.add(grid);
let strip = new T.Mesh(
  new T.PlaneGeometry(W, 5),
  new T.MeshBasicMaterial({
    color: 0xde9677,
    opacity: 0.65,
    transparent: true,
  }),
);
strip.position.set(W / 2, D - 2.5, 0.1);
strip.visible = M.multi;
scene.add(strip);
let box = new T.Box3Helper(new T.Box3(), 0x9884e9);
scene.add(box);
function render() {
  renderer.render(scene, camera);
}
control.addEventListener("change", render);
new ResizeObserver(() => {
  camera.aspect = view.clientWidth / view.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(view.clientWidth, view.clientHeight);
  render();
}).observe(view);
const V = T.Vector3,
  world = (m) => {
    m.updateMatrixWorld();
    return m.geometry.clone().applyMatrix4(m.matrixWorld);
  },
  bounds = (m) => new T.Box3().setFromObject(m, true);
function ground(m) {
  m.position.z = 0;
  m.position.z = -bounds(m).min.z;
}
function add(g, name, slot = 1, x = W / 2, y = D / 2) {
  if (g.index) g = g.toNonIndexed();
  if (!g.attributes.position?.count || g.attributes.position.count % 3)
    throw Error("Leeres oder ungültiges Netz");
  g.center();
  g.computeVertexNormals();
  let m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.48,
      side: T.DoubleSide,
    }),
  );
  m.name = name;
  m.slot = slot;
  m.position.set(x, y, 0);
  ground(m);
  models.push(m);
  scene.add(m);
  sel = m;
  return m;
}
function remove(m) {
  scene.remove(m);
  models.splice(models.indexOf(m), 1);
  m.geometry.dispose();
  m.material.dispose();
  sel = models.at(-1);
}
function analyze(m, paint) {
  let a = m.geometry.attributes.position,
    arr = paint ? new Float32Array(a.count * 3) : null,
    c = new T.Color(M.colors[m.slot - 1]),
    red = new T.Color("#ff414b"),
    risk = 0,
    u = new V(),
    v = new V(),
    w = new V();
  m.updateMatrixWorld();
  for (let i = 0; i < a.count; i += 3) {
    u.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
    v.fromBufferAttribute(a, i + 1).applyMatrix4(m.matrixWorld);
    w.fromBufferAttribute(a, i + 2).applyMatrix4(m.matrixWorld);
    let h = Math.max(u.z, v.z, w.z),
      n = v.sub(u).cross(w.sub(u)),
      area = n.length() / 2,
      bad = h > 0.04 && n.z < -1.414214 * area;
    if (bad) risk -= n.z / 2;
    if (paint)
      for (let k = 0; k < 3; k++)
        (bad && hot ? red : c).toArray(arr, (i + k) * 3);
  }
  if (paint) m.geometry.setAttribute("color", new T.BufferAttribute(arr, 3));
  return risk;
}
function invalidate() {
  revision++;
  code = "";
  layers = [];
  if (lines) {
    lines.geometry.dispose();
    lines.material.dispose();
    scene.remove(lines);
    lines = null;
  }
  mode(false);
  msg("Platte geändert · Neu slicen");
}
function refresh(change = true) {
  updateLabels();
  if (change) invalidate();
  let risk = 0;
  for (let m of models) risk += analyze(m, true);
  $("model").replaceChildren(
    ...models.map((m, i) => new Option(i + 1 + " · " + m.name, i)),
  );
  $("model").selectedIndex = models.indexOf(sel);
  box.visible = !!sel;
  $("edit").hidden = !sel;
  if (sel) {
    box.box.copy(bounds(sel));
    let s = box.box.getSize(new V());
    $("info").textContent =
      s
        .toArray()
        .map((n) => n.toFixed(1))
        .join(" × ") +
      " mm\n" +
      (hot ? "Kritische Projektion · " + Math.round(risk) + " mm²\n" : "") +
      [W, D, H].join(" × ") +
      " mm";
    for (let [k, v] of Object.entries({
      x: sel.position.x,
      y: sel.position.y,
      scale: sel.scale.x * 100,
      rx: (sel.rotation.x * 180) / Math.PI,
      ry: (sel.rotation.y * 180) / Math.PI,
      rz: (sel.rotation.z * 180) / Math.PI,
    }))
      $(k).value = +v.toFixed(2);
  } else $("info").textContent = "";
  [...$("colors").children].forEach((b, i) =>
    b.classList.toggle("active", sel?.slot === i + 1),
  );
  $("heat").classList.toggle("on", hot);
  render();
}
for (let [i, c] of M.colors.entries()) {
  let b = document.createElement("button"),
    dot = document.createElement("span");
  dot.style.background = c;
  b.append(dot, String(i + 1));
  b.title = "Objekt auf Projektfarbe " + (i + 1);
  b.onclick = () => {
    if (sel) {
      sel.slot = i + 1;
      refresh();
    }
  };
  $("colors").append(b);
}
for (let [k, title] of Object.entries({
  x: "X · mm",
  y: "Y · mm",
  scale: "Größe · %",
  rx: "X · °",
  ry: "Y · °",
  rz: "Z · °",
})) {
  let l = document.createElement("label"),
    e = document.createElement("input");
  e.type = "number";
  e.id = k;
  e.step = k.startsWith("r") ? 15 : 1;
  l.append(title, e);
  $("transform").append(l);
  e.onchange = () => {
    if (k === "scale") sel.scale.setScalar(Math.max(0.001, +e.value / 100));
    else if (k.startsWith("r"))
      sel.rotation[k[1]] = T.MathUtils.degToRad(+e.value);
    else sel.position[k] = +e.value;
    ground(sel);
    refresh();
  };
}
$("heat").onclick = () => {
  hot = !hot;
  refresh(false);
  msg(
    hot
      ? "Rot · Mehr als 45° von der Vertikalen. Näherung nach Flächennormalen."
      : "Farben nach Projektplatz",
  );
};
$("model").onchange = () => {
  sel = models[$("model").selectedIndex];
  refresh(false);
};
$("delete").onclick = () => {
  remove(sel);
  refresh();
};
$("copy").onclick = () => {
  let m = sel,
    n = add(m.geometry.clone(), m.name, m.slot);
  n.scale.copy(m.scale);
  n.rotation.copy(m.rotation);
  ground(n);
  arrange();
};
function arrange() {
  let x = 5,
    y = 5,
    row = 0;
  for (let m of models) {
    let b = bounds(m),
      s = b.getSize(new V());
    if (x + s.x > W - 5) {
      x = 5;
      y += row + 6;
      row = 0;
    }
    m.position.x += x - b.min.x;
    m.position.y += y - b.min.y;
    x += s.x + 6;
    row = Math.max(row, s.y);
  }
  if (models.length) {
    let b = new T.Box3();
    models.forEach((m) => b.union(bounds(m)));
    let mid = b.getCenter(new V());
    for (let m of models) {
      m.position.x += W / 2 - mid.x;
      m.position.y += Y / 2 - mid.y;
    }
  }
  refresh();
}
$("arrange").onclick = arrange;
$("best").onclick = () => {
  if (!sel) return;
  let start = sel.rotation.clone(),
    best = start,
    score = Infinity,
    old = analyze(sel, false);
  for (let r of [
    start,
    ...[
      [0, 0],
      [90, 0],
      [-90, 0],
      [180, 0],
      [0, 90],
      [0, -90],
    ].map(([x, y]) => new T.Euler((x * Math.PI) / 180, (y * Math.PI) / 180, 0)),
  ]) {
    sel.rotation.copy(r);
    ground(sel);
    let s = bounds(sel).getSize(new V()),
      a = analyze(sel, false);
    if (s.x <= W && s.y <= Y && s.z <= H && a < score) {
      score = a;
      best = r;
    }
  }
  sel.rotation.copy(best);
  ground(sel);
  hot = true;
  refresh();
  msg(
    "Überhangprojektion " +
      Math.round(old) +
      " → " +
      Math.round(analyze(sel, false)) +
      " mm² · Standfläche prüfen",
  );
};
let down;
view.onpointerdown = (e) => (down = [e.clientX, e.clientY]);
view.onclick = (e) => {
  if (
    !down ||
    Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 ||
    lines?.visible
  )
    return;
  let r = view.getBoundingClientRect(),
    ray = new T.Raycaster();
  ray.setFromCamera(
    {
      x: ((e.clientX - r.left) / r.width) * 2 - 1,
      y: 1 - ((e.clientY - r.top) / r.height) * 2,
    },
    camera,
  );
  let hit = ray.intersectObjects(models)[0];
  if (hit) {
    sel = hit.object;
    refresh(false);
  }
};

function demo() {
  let shape = new T.Shape(),
    ring = (s, r) => {
      for (let i = 0; i < 180; i++) {
        let t = (i * Math.PI) / 90,
          rad = r + 3 * Math.sin(12 * t);
        s[i ? "lineTo" : "moveTo"](rad * Math.cos(t), rad * Math.sin(t));
      }
      s.closePath();
    };
  ring(shape, 37);
  let hole = new T.Path();
  ring(hole, 33);
  shape.holes.push(hole);
  let g = new T.ExtrudeGeometry(shape, {
      depth: 86,
      steps: 65,
      bevelEnabled: false,
    }),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let z = a.getZ(i),
      t = z * 0.012,
      x = a.getX(i),
      y = a.getY(i),
      f = 1 - 0.19 * Math.sin((Math.PI * z) / 86);
    a.setXY(
      i,
      f * (x * Math.cos(t) - y * Math.sin(t)),
      f * (x * Math.sin(t) + y * Math.cos(t)),
    );
  }
  add(g, "Helix · Beispiel").example = true;
}
async function loadFiles(files) {
  try {
    let imported = [],
      projectData = null;
    for (let f of files) {
      let data = await f.arrayBuffer(),
        g;
      if (/\.stl$/i.test(f.name)) g = new STLLoader().parse(data);
      else if (/\.obj$/i.test(f.name)) {
        let obj = new OBJLoader().parse(new TextDecoder().decode(data)),
          arrays = [];
        obj.traverse((m) => {
          if (m.isMesh) arrays.push(m.geometry.attributes.position.array);
        });
        g = new T.BufferGeometry();
        g.setAttribute(
          "position",
          new T.Float32BufferAttribute(
            arrays.flatMap((a) => Array.from(a)),
            3,
          ),
        );
      } else if (/\.3mf$/i.test(f.name)) {
        if (files.length === 1) {
          const { unzipSync, strFromU8 } = await import("./lib/fflate.js");
          let dataFile = unzipSync(new Uint8Array(data), {
            filter: (x) =>
              x.name === "Metadata/studio.json" && x.originalSize < 500000,
          })["Metadata/studio.json"];
          if (dataFile) projectData = JSON.parse(strFromU8(dataFile));
        }
        let { ThreeMFLoader } = await import("./lib/3MFLoader.js"),
          obj = new ThreeMFLoader().parse(data);
        obj.updateMatrixWorld(true);
        obj.traverse((m) => {
          if (m.isMesh) imported.push([world(m), f.name]);
        });
        continue;
      } else throw Error("STL, OBJ oder 3MF wählen");
      imported.push([g, f.name]);
    }
    if (!imported.length) throw Error("Keine Geometrie gefunden");
    if (projectData) {
      let a = projectData,
        pr = M.processes.find((x) => x.name === a.process);
      if (a.id !== M.id) throw Error("Zuerst Drucker wählen · " + String(a.id));
      if (
        !pr ||
        !M.filaments.includes(a.material) ||
        ![...$("bed").options].some((o) => o.value === a.bed) ||
        !Array.isArray(a.models) ||
        a.models.length !== imported.length ||
        a.models.some(
          (m) =>
            !Number.isInteger(m.slot) ||
            m.slot < 1 ||
            m.slot > M.colors.length ||
            typeof m.name !== "string",
        )
      )
        throw Error("Projektprofile oder Farbplätze passen nicht.");
      if (
        models.some((m) => !m.example) &&
        !confirm("Aktuelle Platte durch das Projekt ersetzen?")
      )
        return;
      for (let m of [...models]) remove(m);
      for (let [i, [g]] of imported.entries()) {
        g.computeBoundingBox();
        let c = g.boundingBox.getCenter(new V()),
          m = a.models[i];
        add(g, m.name, m.slot, c.x, c.y);
      }
      $("process").value = a.process;
      $("material").value = a.material;
      $("bed").value = a.bed;
      apply({ ...pr, ...a.settings });
      easy();
      home();
      refresh();
      msg("Projekt geladen · Druckprofil und Farben vor dem Slicen prüfen.");
      return;
    }

    for (let m of [...models]) if (m.example) remove(m);
    for (let [g, n] of imported) add(g, n);
    arrange();
    home();
    msg(
      "Geometrie geladen · " +
        (files.some((f) => /3mf$/i.test(f.name))
          ? "3MF neu angeordnet. Farben und Einstellungen neu zuweisen."
          : "Maße und Farbe prüfen."),
    );
  } catch (e) {
    refresh();
    msg("Import fehlgeschlagen · " + e.message);
  }
}
$("importer").onclick = () => $("files").click();
$("files").onchange = (e) => {
  loadFiles([...e.target.files]);
  e.target.value = "";
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  loadFiles([...e.dataTransfer.files]);
};
function mode(show) {
  if (show && !code) return msg("Bitte zuerst die Platte slicen.");
  for (let m of models) m.visible = !show;
  box.visible = !show && !!sel;
  if (lines) lines.visible = show;
  $("layers").hidden = !show;
  $("tools").style.display = show ? "none" : "flex";
  $("edit").hidden = show || !sel;
  $("info").hidden = show;
  $("prep").classList.toggle("on", !show);
  $("preview").classList.toggle("on", show);
  render();
}
$("prep").onclick = () => mode(false);
$("preview").onclick = () => mode(true);
function drawCode() {
  let pos = [],
    colors = [],
    col = new T.Color(M.colors[0]),
    x = 0,
    y = 0,
    z = 0,
    changes = 0,
    tool = -1,
    active = false;
  layers = [];
  for (let l of code.split("\n")) {
    if (/^; *(LAYER_CHANGE|CHANGE_LAYER)/.test(l)) {
      active = true;
      layers.push({ start: pos.length / 3, z: 0 });
      continue;
    }
    if (/^; *(Z|Z_HEIGHT):/.test(l) && active) {
      z = parseFloat(l.split(":")[1]);
      layers.at(-1).z = z;
      continue;
    }
    if (/^T[0-3]\b/.test(l)) {
      let n = +l[1];
      if (tool >= 0 && tool !== n) changes++;
      tool = n;
      col.set(M.colors[n]);
      continue;
    }
    if (!/^G[0123] /.test(l)) continue;
    let a = {},
      re = /([XYE])(-?[\d.]+)/g,
      r;
    l = l.split(";")[0];
    while ((r = re.exec(l))) a[r[1]] = Number(r[2]);
    let nx = a.X ?? x,
      ny = a.Y ?? y;
    if (
      active &&
      a.E > 0 &&
      (nx !== x || ny !== y) &&
      nx >= 0 &&
      ny >= 0 &&
      nx <= W &&
      ny <= D
    ) {
      pos.push(x, y, z, nx, ny, z);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
    x = nx;
    y = ny;
  }
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  lines = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ vertexColors: true }),
  );
  scene.add(lines);
  $("layer").max = layers.length;
  $("layer").value = layers.length;
  let time = code.match(/; estimated printing time .*?= (.+)/)?.[1] || "–",
    mass = code.match(/; total filament used .*?= (.+)/)?.[1] || "–";
  $("stats").textContent =
    time +
    "   ·   " +
    mass +
    " g   ·   " +
    changes +
    " Farbwechsel   ·   " +
    layers.length +
    " Schichten";
  mode(true);
  updateLayer();
}
function updateLayer() {
  let i = +$("layer").value - 1,
    l = layers[i],
    start = $("only").checked ? l.start : 0;
  lines.geometry.setDrawRange(
    start,
    (layers[i + 1]?.start ?? lines.geometry.attributes.position.count) - start,
  );
  $("num").textContent = i + 1 + " / " + layers.length + "　Z " + l.z + " mm　";
  render();
}
$("layer").oninput = updateLayer;
$("only").onchange = updateLayer;
function job() {
  if (!models.length) throw Error("Bitte Modell laden");
  for (let [k, e] of Object.entries(fields))
    if (!e.disabled && !checks[k] && (!e.value || !e.checkValidity())) {
      e.closest("details").open = true;
      e.focus();
      throw Error(
        "Eingabe prüfen · " + e.parentElement.textContent.slice(0, 20),
      );
    }
  for (let [i, m] of models.entries()) {
    let b = bounds(m);
    if (
      b.min.x < -0.00001 ||
      b.max.x > W + 0.00001 ||
      b.min.y < -0.00001 ||
      b.max.y > Y + 0.00001 ||
      b.max.z > H + 0.00001
    )
      throw Error(
        "Modell " +
          (i + 1) +
          " außerhalb des Bereichs " +
          [W, Y, H].join(" × ") +
          " mm",
      );
    for (let n of models.slice(0, i))
      if (b.clone().expandByScalar(-0.001).intersectsBox(bounds(n)))
        throw Error("Objektbereiche überlappen. Bitte neu anordnen.");
  }
  return {
    id: M.id,
    bed: $("bed").value,
    settings: settings(),
    material: $("material").value,
    process: $("process").value,
    models: models.map((m) => ({
      name: m.name,
      slot: m.slot,
      points: Array.from(
        world(m).attributes.position.array,
        (n) => Math.round(n * 1e5) / 1e5,
      ),
    })),
  };
}
function save(blob, ext) {
  let a = document.createElement("a");
  a.download = "Platte." + ext;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("download").onclick = () => save(new Blob([code]), "gcode");
for (let act of ["slice", "project", "quit"])
  $(act).onclick = async () => {
    if (
      act === "quit" &&
      !confirm("Slicer beenden? Nicht gespeicherte Modelle gehen verloren.")
    )
      return;
    try {
      if (act === "slice") invalidate();
      let rev = revision;
      msg("Verarbeite Platte …");
      $(act).disabled = true;
      let res = await fetch("/" + act, {
        method: "POST",
        headers: { "X-Slicer": "1" },
        body: act === "quit" ? "" : JSON.stringify(job()),
      });
      if (!res.ok) throw Error(await res.text());
      if (act === "quit") {
        msg("Slicer wurde beendet. Fenster schließen.");
        window.close();
        return;
      }
      if (rev !== revision)
        return msg("Platte geändert · Vorgang wiederholen.");
      if (act === "project") {
        save(await res.blob(), "3mf");
        msg("3MF erstellt · Spulen und Druckplatte vor dem Start prüfen.");
      }
      if (act === "slice") {
        let result = await res.text();
        if (rev !== revision) return;
        code = result;
        drawCode();
        msg(
          "Geslicet · " + $("bed").value + " · Druckwege und Material prüfen.",
        );
      }
    } catch (e) {
      msg(e.message);
    } finally {
      $(act).disabled = false;
    }
  };
$("device").onclick = () => {
  $("monitor").showModal();
  $("cam").src = "/camera";
};
$("close").onclick = () => $("monitor").close();
const frame = $("controlPanel");
$("panel").onclick = () => {
  frame.hidden = !frame.hidden;
  if (!frame.hidden && /^[\d.]+$/.test(M.ip))
    frame.src = "http://" + M.ip + "/";
  else frame.removeAttribute("src");
  $("cam").hidden = !frame.hidden;
  $("panel").textContent = frame.hidden
    ? "Druckersteuerung anzeigen"
    : "Zur Kamera";
};
$("monitor").onclose = () => {
  if (!frame.hidden) $("panel").click();
  $("cam").removeAttribute("src");
};
async function poll() {
  try {
    let s = await (await fetch("/status")).json(),
      num = (k) => (s[k] == null ? "–" : Math.round(+s[k]));
    $("actual").textContent = s.online
      ? "K1 · Gemeldeter Materialverbrauch " +
        s.usedMaterialLength +
        " (Rohwert) · keine automatische Spulenerkennung"
      : "";
    $("online").textContent = s.online
      ? "●  K1 online　" + num("nozzleTemp") + " °C"
      : "○  K1 offline";
    $("online").style.color = s.online ? "#95e4bf" : "#bcb8ca";
    $("cfs").textContent =
      s.online && +s.cfsConnect === 1 ? "CFS verbunden" : "CFS · 4 Farben";
    $("live").textContent = s.online
      ? "Düse " +
        num("nozzleTemp") +
        " / " +
        num("targetNozzleTemp") +
        " °C　 •　 Bett " +
        num("bedTemp0") +
        " / " +
        num("targetBedTemp0") +
        " °C　 •　 " +
        num("realTimeSpeed") +
        " mm/s"
      : "Keine Live-Daten";
    $("progress").value = s.online ? +s.printProgress || 0 : 0;
    $("remaining").textContent = s.online
      ? num("printProgress") +
        " %　 ·　 Schicht " +
        num("layer") +
        " / " +
        num("TotalLayer") +
        "　 ·　 Restzeit ca. " +
        Math.ceil((s.printLeftTime || 0) / 60) +
        " min"
      : "Verbindung prüfen";
  } catch {
    $("online").textContent = "Studio offline";
    $("live").textContent = "Keine Verbindung zum lokalen Dienst";
  }
}
function theme() {
  document.body.dataset.theme = prefs.theme;
  document.documentElement.style.setProperty("--accent", prefs.accent);
  grid.visible = prefs.showgrid;
  box.material.visible = prefs.showbox;
  render();
}
for (let k of ["theme", "accent", "showgrid", "showbox"]) {
  let el = $(k),
    prop = el.type === "checkbox" ? "checked" : "value";
  el[prop] = prefs[k];
  el.oninput = () => {
    prefs[k] = el[prop];
    persist();
    theme();
  };
}
theme();
function level(n) {
  prefs.level = n;
  persist();
  document.body.dataset.level = n;
  [...$("levels").children].forEach((el, i) =>
    el.classList.toggle("chosen", n === i),
  );
  for (let [k, e] of Object.entries(fields))
    e.parentElement.hidden =
      n === 1 &&
      ![
        "layer_height",
        "wall_loops",
        "sparse_infill_density",
        "sparse_infill_pattern",
        "enable_support",
        "support_type",
        "brim_type",
        "outer_wall_speed",
        "overhang_reverse",
        "bridge_speed",
        "extra_perimeters_on_overhangs",
        "ironing_type",
        "seam_position",
      ].includes(k);
}
[...$("levels").children].forEach((el, i) => (el.onclick = () => level(i)));
function easy() {
  $("easy").replaceChildren();
  let profiles = M.processes
    .filter(
      (a) =>
        +a.layer_height >= 0.08 && +a.layer_height <= 0.3 && a.from !== "User",
    )
    .sort((a, b) => a.layer_height - b.layer_height);
  if (!profiles.length) profiles = M.processes;
  let used = new Set();
  for (let [label, a] of [
    [
      "Standard",
      profiles.reduce((a, b) =>
        Math.abs(+a.layer_height - 0.2) <= Math.abs(+b.layer_height - 0.2)
          ? a
          : b,
      ),
    ],
    ["Schnell", profiles.at(-1)],
    ["Detail", profiles[0]],
  ]) {
    if (used.has(a.name)) continue;
    used.add(a.name);
    let b = document.createElement("button");
    b.textContent = label + " · " + a.layer_height + " mm";
    b.title = a.name;
    b.classList.toggle("chosen", a.name === $("process").value);
    b.onclick = () => {
      $("process").value = a.name;
      $("process").onchange();
      easy();
      msg(a.name + " · Profil geladen");
    };
    $("easy").append(b);
  }
  let q = document.createElement("small");
  q.textContent = "Aktiv · " + $("process").selectedOptions[0]?.textContent;
  $("easy").append(q);
}
function savedList() {
  $("favorites").replaceChildren(
    ...prefs.saved
      .map((a, i) => (a.key === key ? new Option(a.name, i) : null))
      .filter(Boolean),
  );
  $("load").disabled = $("forget").disabled = !$("favorites").options.length;
}
$("save").onclick = () => {
  let name = prompt("Profilname");
  if (!name?.trim()) return;
  prefs.saved.push({
    key,
    name,
    p: $("process").value,
    m: $("material").value,
    a: settings(),
    bed: $("bed").value,
  });
  persist();
  savedList();
  $("favorites").value = prefs.saved.length - 1;
  msg("Profil lokal gespeichert.");
};
$("forget").onclick = () => {
  if (confirm("Profil löschen?")) {
    prefs.saved.splice(+$("favorites").value, 1);
    persist();
    savedList();
  }
};
$("load").onclick = () => {
  let a = prefs.saved[+$("favorites").value];
  $("process").value = a.p;
  $("material").value = a.m;
  $("bed").value = a.bed;
  apply(a.a);
  easy();
  msg("Eigenes Profil · " + a.name);
};
$("process").addEventListener("change", easy);
$("bed").onchange = () => invalidate();
if (M.multi) {
  poll();
  setInterval(poll, 2500);
}
$("process").onchange();
demo();
refresh();
level(prefs.level);
easy();
savedList();
msg(
  M.catalog.find((a) => a.id === M.id)?.passed === false
    ? "Profiltest fehlgeschlagen · Profil und Platte prüfen."
    : "Beispiel · STL, OBJ oder 3MF hier ablegen. " +
        (M.multi
          ? ""
          : "Experimentelles Profil · G-Code vor dem Druck prüfen."),
);
function intro() {
  populate($("startPrinter"));
  $("startLevel").value = prefs.level;
  $("startTheme").value = prefs.theme;
  $("welcome").showModal();
}
$("how").onclick = intro;
$("go").onclick = () => {
  if (
    $("startPrinter").value !== key &&
    models.some((m) => !m.example) &&
    !confirm("Drucker wechseln und Platte leeren?")
  )
    return;
  prefs.welcome = true;
  prefs.theme = $("startTheme").value;
  $("theme").value = prefs.theme;
  level(+$("startLevel").value);
  theme();
  $("welcome").close();
  if ($("startPrinter").value !== key) switchTo($("startPrinter").value);
};
if (!prefs.welcome) intro();
