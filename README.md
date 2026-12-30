# MEDQUIZ — Platform CBT Bank Soal Kedokteran

Platform Computer Based Test (CBT) untuk mahasiswa kedokteran dengan 6 kategori soal (376 soal & 14 gambar medis), login Mahasiswa & Admin, Mode Latihan (koreksi langsung centang hijau / silang merah + pembahasan), dan Mode Simulasi Ujian.

## Kategori Soal
1. UAM 3.3 Calcaneus (59 soal)
2. UAS 3.3 Calcaneus (98 soal)
3. UAM 3.3 Aldosteron (30 soal)
4. UAS 3.3 Aldosteron (71 soal)
5. UAM 3.3 Cerebrum (75 soal)
6. UAS 3.3 Cerebrum (43 soal)

## Menjalankan Secara Lokal
```bash
npm install
npm start
```
Buka `http://localhost:3000`.

### Akun Demo Default
- **Mahasiswa**: `mahasiswa` / `medquiz123`
- **Admin**: `admin` / `admin123`

## Deploy ke Render.com (Untuk Share Link Publik)
1. Hubungkan repository ini di [Render.com](https://render.com) sebagai **Web Service**.
2. **Build Command**: `npm install`
3. **Start Command**: `npm start`
4. Tambahkan Environment Variable `MEDQUIZ_SECRET` dengan string acak.
