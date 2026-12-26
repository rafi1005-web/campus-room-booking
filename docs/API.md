# API (base http://localhost:3000)
Selain login, wajib header `Authorization: Bearer <token>`.

| Method | Path | Akses | Body / query | Respons |
|---|---|---|---|---|
| POST | /api/login | publik | username, password | 200 token, 401 |
| GET | /api/rooms | login | ?date&start&end | 200 |
| GET | /api/rooms/:id | login | | 200, 404 |
| POST | /api/rooms | admin | name, capacity | 200, 400, 403, 409 |
| PUT | /api/rooms/:id | admin | name, capacity | 200, 400, 403, 409 |
| DELETE | /api/rooms/:id | admin | | 200, 403 |
| GET | /api/bookings | login | | 200 |
| POST | /api/bookings | login | room_id, date, start, end, participants | 201, 400, 404, 409, 503 |
| PATCH | /api/bookings/:id/cancel | pemilik | | 200, 404, 409 |
