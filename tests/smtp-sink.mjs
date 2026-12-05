// Servidor SMTP local de teste: grava cada e-mail recebido em <dir>/<n>.eml. Uso: node tests/smtp-sink.mjs <porta> <dir>
import { SMTPServer } from "smtp-server";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
const [port = "2525", dir = "/tmp/mail-sink"] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
new SMTPServer({
  authOptional: true,
  disabledCommands: ["STARTTLS"],
  onData(stream, _s, cb) {
    let raw = "";
    stream.on("data", (c) => (raw += c));
    stream.on("end", () => { writeFileSync(`${dir}/${readdirSync(dir).length + 1}.eml`, raw); cb(); });
  },
}).listen(Number(port), "127.0.0.1");
