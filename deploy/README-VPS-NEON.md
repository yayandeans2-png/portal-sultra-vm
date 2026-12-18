# Panduan Deploy Portal Pendataan Sultra di VPS IDCloudHost + Database Neon

Panduan ini khusus untuk VPS **`portal-sultra-vm`** (`157.20.97.27`, Ubuntu 26.04 LTS, 2 vCPU / 2 GB RAM) dengan database **Neon PostgreSQL**, tanpa menggunakan Vercel dan tanpa mengganggu web lama yang memakai Supabase.

---

## 1. Login SSH ke VPS IDCloudHost
Buka **Terminal** di panel IDCloudHost (atau PowerShell/SSH dari laptop Anda):
```bash
ssh neon@157.20.97.27
```

## 2. Siapkan VPS (Node.js 22, PM2, Nginx, Swap 2GB, Firewall)
Clone project ini ke folder `/var/www/portal-sultra` (atau unggah hasil export/GitHub):
```bash
sudo mkdir -p /var/www/portal-sultra
sudo chown -R $USER:$USER /var/www/portal-sultra
cd /var/www/portal-sultra

# Clone dari GitHub Anda (ganti URL repo Anda):
git clone <URL_REPO_GITHUB_ANDA> .

# Jalankan skrip setup VPS sekali saja:
chmod +x deploy/vps-setup.sh
./deploy/vps-setup.sh
```

> **Catatan Firewall IDCloudHost:** Pastikan di tab **Firewall** pada dashboard IDCloudHost, port **80 (HTTP)** dan **443 (HTTPS)** dibuka (inbound allow). Port **3000** tidak perlu dibuka ke publik karena diakses lewat Nginx di `127.0.0.1:3000`.

## 3. Pasang Koneksi Database Neon (`.env`)
Buat file `.env` di `/var/www/portal-sultra/.env`:
```bash
cat <<'EOF' > /var/www/portal-sultra/.env
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
NEON_DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
EOF

chmod 600 /var/www/portal-sultra/.env
```
Ganti isi `NEON_DATABASE_URL` dengan **Pooled connection string** dari console.neon.tech (region Singapore `ap-southeast-1` sangat cepat dari VPS SouthJKT Jakarta).

## 4. Install Dependensi, Build, dan Jalankan dengan PM2
```bash
cd /var/www/portal-sultra
npm install --legacy-peer-deps
npm run build
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```
*(Salin dan jalankan perintah `sudo env PATH=...` yang ditampilkan oleh `pm2 startup` agar aplikasi otomatis hidup kembali jika VPS reboot.)*

Cek status aplikasi:
```bash
pm2 status
curl http://127.0.0.1:3000/api/health
```
Pastikan responnya: `{"ok":true,"dbConfigured":true}`. Seluruh 8 tabel Neon akan terbuat otomatis saat pertama kali diakses.

## 5. Aktifkan Nginx Reverse Proxy
```bash
sudo cp /var/www/portal-sultra/deploy/nginx.conf /etc/nginx/sites-available/portal-sultra
sudo ln -sf /etc/nginx/sites-available/portal-sultra /etc/nginx/sites-enabled/portal-sultra
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```
Sekarang aplikasi sudah bisa dibuka di `http://157.20.97.27`.

## 6. Pasang Domain & HTTPS SSL Gratis (Disarankan untuk Login Google Admin)
1. Arahkan **A Record** domain/subdomain Anda (mis. `portal.namadomain.id`) ke IP **`157.20.97.27`**.
2. Edit `server_name` di `/etc/nginx/sites-available/portal-sultra`, lalu jalankan:
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d portal.namadomain.id
   ```
3. **Penting untuk Login Google Admin:** Buka **Firebase Console → Authentication → Settings → Authorized domains**, lalu tambahkan domain Anda (mis. `portal.namadomain.id` dan/atau `157.20.97.27`).

## 7. Auto-Deploy Otomatis via GitHub Actions (Tanpa Terminal)
Workflow `.github/workflows/deploy-vps.yml` sudah tersedia. Cukup tambahkan **Repository Secrets** berikut sekali saja di GitHub (**Settings → Secrets and variables → Actions → New repository secret**):
- `VPS_HOST` = `157.20.97.27`
- `VPS_USER` = `neon`
- `VPS_SSH_KEY` = isi private key SSH dari VPS *(atau gunakan `VPS_PASSWORD` berisi password VPS jika tidak memakai SSH key)*

Setelah itu, setiap kali Anda push ke branch `main` dari AI Studio, VPS akan otomatis menarik kode baru, build, dan me-restart PM2 sendiri.

## 8. Cara Update Manual di Terminal (Opsional)
```bash
cd /var/www/portal-sultra
git pull
npm install --legacy-peer-deps
npm run build
pm2 restart portal-sultra
```
