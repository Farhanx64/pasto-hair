// Creates the D1 database and R2 bucket named in wrangler.jsonc if they don't
// exist yet, and writes the database id into wrangler.jsonc for this run only.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";

const DB = "pasto-hair-db";
const BUCKET = "pasto-hair-media";

const wrangler = (...args) =>
  execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const findDb = () => JSON.parse(wrangler("d1", "list", "--json")).find((d) => d.name === DB);

let db = findDb();
let fresh = false;
if (!db) {
  console.log(`Creating D1 database ${DB}`);
  wrangler("d1", "create", DB, "--update-config=false");
  db = findDb();
  fresh = true;
}
const dbId = db?.uuid ?? db?.id;
if (!dbId) throw new Error(`Could not find D1 database ${DB}`);

try {
  wrangler("r2", "bucket", "info", BUCKET);
} catch {
  console.log(`Creating R2 bucket ${BUCKET}`);
  try {
    wrangler("r2", "bucket", "create", BUCKET, "--update-config=false");
  } catch (err) {
    console.error(String(err.stderr ?? err));
    throw new Error("Could not create the R2 bucket. R2 has to be turned on in the Cloudflare dashboard first.");
  }
}

const config = readFileSync("wrangler.jsonc", "utf8");
if (!config.includes('"DATABASE_ID"')) throw new Error("wrangler.jsonc has no DATABASE_ID placeholder");
writeFileSync("wrangler.jsonc", config.replace('"DATABASE_ID"', JSON.stringify(dbId)));

if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `fresh=${fresh}\n`);
