// AUTH_USERS için kullanıcı satırı üretir.
// Kullanım: npm run hash-password -- <kullanici> <tuketici|yetkili> <sifre>
// Şifre komut satırında görünmesin istenirse PASSWORD ortam değişkeniyle de verilebilir.
import { hashPassword } from "./auth.js";

const [username, role, argPassword] = process.argv.slice(2);
const password = argPassword ?? process.env.PASSWORD;
if (!username || !password || (role !== "tuketici" && role !== "yetkili")) {
  console.error("Kullanım: npm run hash-password -- <kullanici> <tuketici|yetkili> <sifre>");
  process.exit(1);
}

const { salt, hash } = hashPassword(password);
console.log(`${username}:${role}:${salt}:${hash}`);
