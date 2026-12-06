# ☁️ Panduan Deploy Cloud Gratis SIGAP (Vercel + Hugging Face Spaces + TiDB Cloud)

Panduan ini menjelaskan langkah demi langkah untuk memindahkan SIGAP dari laptop lokal/Cloudflare Tunnel ke cloud **100% gratis tanpa kartu kredit**, agar web selalu online 24/7 meskipun laptop dimatikan.

---

## 🏗️ Arsitektur Cloud

1. **Database (MySQL 8.0):** **TiDB Cloud Serverless** (Gratis, *always-on*).
2. **Backend (FastAPI):** **Hugging Face Spaces — Docker** (Gratis, 16 GB RAM, 2 vCPU).
3. **Frontend (React + Vite):** **Vercel** (Gratis, CDN cepat, otomatis proxy `/api/*` dan `/uploads/*` ke backend via `Frontend/vercel.json`).

---

## Langkah 1 — Buat Database MySQL Gratis di TiDB Cloud

1. Buka **[tidbcloud.com](https://tidbcloud.com/)** dan daftar/login gratis (bisa pakai akun GitHub/Google).
2. Buat cluster baru bertipe **Serverless** (pilih region terdekat, misalnya Singapore `ap-southeast-1`).
3. Setelah cluster aktif, klik tombol **Connect** → pilih **General / Python (PyMySQL)**.
4. Buat password database, lalu salin informasi koneksinya (`Host`, `Port: 4000`, `User`, `Password`, `Database: test`).
5. Susun URL koneksi dalam format SQLAlchemy PyMySQL seperti ini:
   ```text
   mysql+pymysql://USER_ANDA:PASSWORD_ANDA@HOST_ANDA:4000/test
   ```
   *(Catatan: backend SIGAP sudah otomatis mengaktifkan SSL/TLS jika mendeteksi domain `tidbcloud.com` dan otomatis membuat tabel + akun demo saat pertama kali menyala).*

---

## Langkah 2 — Deploy Backend ke Hugging Face Spaces

1. Buka **[huggingface.co/spaces](https://huggingface.co/spaces)** dan login/daftar gratis.
2. Klik **Create new Space**:
   - **Space name:** misalnya `sigap-backend`
   - **Space SDK:** pilih **Docker** → template **Blank**
   - **Hardware:** pilih **CPU basic (16GB RAM · 2 vCPU · Free)**
   - **Visibility:** Public (agar dapat diakses langsung oleh Vercel)
3. Masuk ke tab **Settings** pada Space yang baru dibuat, lalu tambahkan **Variables and secrets** (Secrets):
   - `PORT` = `7860` *(wajib agar sesuai dengan port default Hugging Face)*
   - `DATABASE_URL` = `mysql+pymysql://USER_ANDA:PASSWORD_ANDA@HOST_ANDA:4000/test`
   - `JWT_SECRET_KEY` = `(buat string acak rahasia yang panjang)`
   - `ALLOWED_ORIGINS` = `*` *(atau isi dengan URL Vercel Anda nanti setelah Langkah 3)*
4. Upload isi folder **`backend/sigap-backend/`** ke repository Space tersebut:
   - Cara termudah lewat terminal (dari root proyek SIGAP):
     ```bash
     git clone https://huggingface.co/spaces/USERNAME_HF/sigap-backend /tmp/hf-sigap
     cp -r backend/sigap-backend/. /tmp/hf-sigap/
     rm -rf /tmp/hf-sigap/.env /tmp/hf-sigap/__pycache__ /tmp/hf-sigap/sigap.db
     cd /tmp/hf-sigap
     git add .
     git commit -m "Deploy SIGAP FastAPI backend"
     git push
     ```
5. Tunggu status Space menjadi **Running** (± 3 menit).
6. Catat URL backend Space Anda, formatnya:
   `https://USERNAME_HF-sigap-backend.hf.space`
   *(Coba buka `https://USERNAME_HF-sigap-backend.hf.space/health` di browser — jika muncul `{"status":"ok",...}`, backend sudah sukses online!).*

---

## Langkah 3 — Deploy Frontend ke Vercel

1. Buka file [`Frontend/vercel.json`](../Frontend/vercel.json) di proyek ini.
2. Ganti tulisan `GANTI-DENGAN-URL-HF-SPACE-ANDA` dengan domain HF Space Anda dari Langkah 2 (contoh: `username-sigap-backend`), lalu simpan dan `git push` ke GitHub:
   ```json
   {
     "rewrites": [
       {
         "source": "/api/:path*",
         "destination": "https://username-sigap-backend.hf.space/api/:path*"
       },
       {
         "source": "/uploads/:path*",
         "destination": "https://username-sigap-backend.hf.space/uploads/:path*"
       },
       {
         "source": "/(.*)",
         "destination": "/index.html"
       }
     ]
   }
   ```
3. Buka **[vercel.com](https://vercel.com/)** dan login dengan akun GitHub Anda.
4. Klik **Add New... → Project** → pilih repository SIGAP Anda.
5. Pada pengaturan proyek:
   - **Root Directory:** klik **Edit** dan pilih **`Frontend`**
   - **Framework Preset:** `Vite` (otomatis terdeteksi)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
6. Klik **Deploy**. Dalam ± 1 menit, website SIGAP Anda sudah online di URL seperti `https://sigap-xxx.vercel.app`!

---

## ✅ Akun Demo Otomatis (Terbuat Sendiri saat Startup)
Saat backend pertama kali terhubung ke TiDB Cloud, sistem otomatis mengisi data awal:
- **Admin / Guru BK:** NIP `198001012026` / Password `admin123`
- **Siswa:** NISN `1234567890` / Password `siswa123`
- **7 Kategori Yuridis** sudah otomatis tersedia.

> [!WARNING]
> **Catatan Penyimpanan Upload (`uploads/`):** Pada tier gratis Hugging Face Spaces, file foto/PDF bukti yang diunggah ke folder `uploads/` bersifat sementara (akan terhapus jika Space di-restart/rebuild). Untuk keperluan pengisian kuesioner & demo sidang, data tetap aman selama Space tidak di-rebuild.
