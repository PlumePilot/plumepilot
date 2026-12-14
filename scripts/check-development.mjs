import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = execFileSync("git", ["ls-files", "--cached", "-z", "--", "*.js", "*.mjs", "*.cjs", "*.json"], {
  cwd: root,
  encoding: "utf8",
}).split("\0").filter(Boolean);

let scripts = 0;
let json = 0;
for (const file of files) {
  if (file.endsWith(".json")) {
    try {
      JSON.parse(readFileSync(path.join(root, file), "utf8"));
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error });
    }
    json += 1;
  } else {
    execFileSync(process.execPath, ["--check", `./${file}`], { cwd: root, stdio: "inherit" });
    scripts += 1;
  }
}
console.log(`Sintassi verificata per ${scripts} file JavaScript e ${json} file JSON.`);
