// electron-builder never copies directories named `node_modules` via
// extraResources, so the standalone server's dependencies are copied here,
// after packing and before the installer is built.
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const projectDir = context.packager.projectDir;
  const from = path.join(projectDir, ".next", "standalone", "node_modules");
  const resources =
    context.electronPlatformName === "darwin"
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(context.appOutDir, "resources");
  const to = path.join(resources, "server", "node_modules");

  if (!fs.existsSync(from)) throw new Error(`Missing ${from} — run \`npm run build\` first.`);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true, dereference: true });

  const engine = path.join(to, ".prisma", "client");
  if (!fs.existsSync(engine)) throw new Error("Prisma client was not copied into the server bundle.");
  console.log(`  • copied server node_modules → ${path.relative(projectDir, to)}`);
};
