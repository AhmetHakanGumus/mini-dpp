#!/usr/bin/env bash
# Sunucuda kullanıcı ekler: ./add-user.sh
# Şifre ekrana ve komut geçmişine yazılmaz; .env içine yalnızca tuzlu özeti (scrypt) girer.
set -euo pipefail
cd "$(dirname "$0")"

read -rp "Kullanıcı adı: " username
read -rp "Rol (yetkili/tuketici): " role
read -rsp "Şifre: " password; echo
read -rsp "Şifre (tekrar): " password2; echo
[[ "$password" == "$password2" ]] || { echo "Şifreler aynı değil."; exit 1; }
[[ ${#password} -ge 8 ]] || { echo "Şifre en az 8 karakter olmalı."; exit 1; }
[[ "$username" =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "Kullanıcı adında yalnızca harf, rakam, _ . - olabilir."; exit 1; }

line=$(PASSWORD="$password" docker compose run --rm --no-deps -e PASSWORD mcp node dist/hashPassword.js "$username" "$role")
unset password password2

# Aynı kullanıcı varsa çıkarıp yenisini ekle
current=$(grep -E '^AUTH_USERS=' .env | cut -d= -f2- || true)
others=$(echo "$current" | tr ',' '\n' | grep -v -E "^${username}:" | paste -sd, - || true)
users="${others:+$others,}$line"
sed -i "s|^AUTH_USERS=.*|AUTH_USERS=$users|" .env

docker compose up -d mcp >/dev/null
echo "Kullanıcı eklendi: $username ($role). Giriş sunucusu yeniden başlatıldı."
