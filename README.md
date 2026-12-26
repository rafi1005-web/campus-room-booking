# CampusSpace

## Studi kasus
Sistem reservasi ruangan kampus yang mencegah jadwal bertabrakan.

## Fitur
Login JWT (user/admin), daftar ruangan dan ketersediaan, reservasi, penolakan bentrok/kapasitas, riwayat, pembatalan, kelola ruangan.

## Technology stack
React + Vite | API Gateway: Express | Room Service: Python Flask + PostgreSQL | Booking Service: Express + MySQL | RabbitMQ | Docker Compose

## Arsitektur
```mermaid
flowchart LR
  UI[React] --> GW[API Gateway + JWT]
  GW --> R[Room Service Flask]
  GW --> B[Booking Service Express]
  B -- REST: cek ruangan --> R
  B -- booking.confirmed / cancelled --> MQ[(RabbitMQ)]
  MQ --> R
  R --> PG[(PostgreSQL)]
  B --> MY[(MySQL)]
```
Resilience (Booking ke Room): timeout 2 detik, retry 3x, circuit breaker (terbuka 15 detik setelah 3 panggilan gagal).
Logging: JSON satu baris dengan request_id/requestId lintas service.

## Konfigurasi dan menjalankan
1. `copy .env.example .env`, lalu isi nilainya (password database: huruf dan angka saja).
2. `docker compose up --build`
3. Buka http://localhost:5173. Akun: admin (ADMIN_PASSWORD), rafi dan budi (USER_PASSWORD).

## Pengujian
Lihat docs/TESTING.md. API: docs/API.md.
