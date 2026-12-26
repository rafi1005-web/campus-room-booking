# Hasil pengujian

| No | Skenario | Hasil |
|---|---|---|
| 1 | Login dengan password salah | Ditolak: Username atau password salah |
| 2 | Reservasi ruang kosong | Reservasi dikonfirmasi |
| 3 | Jadwal tumpang tindih | Kartu sudah dipesan, tombol Pesan nonaktif |
| 4 | Peserta melebihi kapasitas | Ditolak: Melebihi kapasitas (30 orang) |
| 5 | Pembatalan reservasi | Reservasi dibatalkan |
| 6 | User biasa POST /api/rooms | Ditolak: Khusus administrator |
| 7 | Room Service dimatikan | Retry 3x, circuit breaker terbuka, Booking Service tetap berjalan |
| 8 | Room Service dinyalakan lagi | Reservasi kembali berhasil |

## Bukti
- [Log circuit breaker](log-circuit-breaker.txt)
- [Log event asynchronous](log-event.txt)
- [Status container](docker-ps.txt)
