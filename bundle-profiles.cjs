// Build input: an unpacked directory with <vendor>/{machine,process,filament} files.
const fs = require("fs"),
  p = require("path"),
  z = require("zlib"),
  root = process.argv[2];
if (!root) throw Error("node bundle-profiles.cjs <profiles directory>");
let bundles = {};
function scan(dir, db) {
  for (let f of fs.readdirSync(dir, { withFileTypes: true })) {
    let path = p.join(dir, f.name);
    if (f.isDirectory()) scan(path, db);
    else if (f.name.endsWith(".json") && Object.hasOwn(db, p.basename(dir)))
      try {
        let obj = JSON.parse(
          fs.readFileSync(path, "utf8").replace(/^\uFEFF/, ""),
        );
        if (obj.name) db[p.basename(dir)][obj.name] = obj;
      } catch {
        console.warn("Skipped", path);
      }
  }
}
for (let v of fs.readdirSync(root, { withFileTypes: true }))
  if (v.isDirectory()) {
    let db = (bundles[v.name] = { machine: {}, filament: {}, process: {} });
    scan(p.join(root, v.name), db);
  }
fs.writeFileSync(
  p.join(__dirname, "profiles.gz"),
  z.gzipSync(JSON.stringify(bundles)),
);
