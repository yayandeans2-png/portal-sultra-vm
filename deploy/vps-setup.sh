#!/usr/bin/env bash
set -euo pipefail

echo "=== [1/5] Update sistem & pasang paket dasar ==="
sudo apt-get update -y
sudo apt-get install -y curl git build-essential nginx ufw certbot python3-certbot-nginx

echo "=== [2/5] Tambah Swap 2GB (mencegah OOM saat vite build di VPS 2GB RAM) ==="
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  if ! grep -q '/swapfile' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  fi
fi

echo "=== [3/5] Pasang Node.js 22 LTS & PM2 ==="
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo npm install -g pm2

echo "=== [4/5] Konfigurasi Firewall UFW (SSH 22, HTTP 80, HTTPS 443) ==="
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

echo "=== [5/5] Selesai! Versi terpasang: ==="
node -v
npm -v
pm2 -v
nginx -v
echo "Lanjutkan dengan clone repo, buat .env berisi NEON_DATABASE_URL, lalu build & jalankan PM2."
