require("dotenv").config();
const { spawnSync } = require("child_process");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL belum diisi di .env");
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
const dbName = decodeURIComponent(url.pathname.slice(1));
const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);

// Pengaman: schema.sql menghapus tabel, jadi database remote wajib dikonfirmasi
if (!isLocal && process.env.CONFIRM_DB !== dbName) {
  console.error(`DIBATALKAN: target "${dbName}" ada di server remote ${url.hostname}.`);
  console.error(`Jika memang yakin, tambahkan CONFIRM_DB=${dbName} di depan perintah.`);
  process.exit(1);
}

const run = (cmd, args) => spawnSync(cmd, args, { stdio: "inherit" }).status ?? 1;

if (process.argv[2] === "create") {
  const admin = new URL(url);
  admin.pathname = "/postgres";
  run("createdb", [`--maintenance-db=${admin}`, dbName]); // abaikan jika sudah ada
} else {
  process.exit(run("psql", [url.href, "-v", "ON_ERROR_STOP=1", "-f", process.argv[2]]));
}
