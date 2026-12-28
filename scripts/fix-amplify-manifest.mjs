import fs from "node:fs";

const manifestPath = ".amplify/deployment-manifest.json";
const MAX_SOURCE_LEN = 800;

if (!fs.existsSync(manifestPath)) {
  console.log(`[fix-amplify-manifest] no manifest at ${manifestPath}; skipping`);
  process.exit(0);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const routes = manifest.routes ?? [];
let changed = false;

const splitRoute = (route) => {
  const source = route.source ?? "";
  if (source.length <= MAX_SOURCE_LEN) return [route];

  const match =
    source.match(/^\^\/\(\?:([\s\S]*)\)\/\?\$$/) ||
    source.match(/^\^\/\(\?:([\s\S]*)\)\$$/);
  if (!match) return [route];

  const parts = match[1].split("|");
  const suffix = source.endsWith("/?$") ? "/?$" : "$";
  const chunks = [];
  let current = [];

  for (const part of parts) {
    const candidate = [...current, part].join("|");
    const candidateSource = `^/(?:${candidate})${suffix}`;
    if (current.length > 0 && candidateSource.length > MAX_SOURCE_LEN) {
      chunks.push(current);
      current = [part];
    } else {
      current.push(part);
    }
  }
  if (current.length > 0) chunks.push(current);
  if (chunks.length <= 1) return [route];

  changed = true;
  return chunks.map((chunk) => ({
    ...route,
    source: `^/(?:${chunk.join("|")})${suffix}`,
  }));
};

manifest.routes = routes.flatMap(splitRoute);

if (changed) {
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  console.log(
    `[fix-amplify-manifest] split oversized route(s) in ${manifestPath} (routes: ${routes.length} -> ${manifest.routes.length})`
  );
} else {
  console.log(`[fix-amplify-manifest] no oversized routes found in ${manifestPath}`);
}
