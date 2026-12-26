import json, os, threading, time, datetime
import pika, psycopg
from psycopg.rows import dict_row
from flask import Flask, request, jsonify

def log(level, event, **data):
    print(json.dumps({"time": datetime.datetime.now(datetime.UTC).isoformat(), "level": level, "service": "room-service", "event": event, **data}), flush=True)

def db():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=2)

def init():
    while True:
        try:
            with db() as c:
                c.execute("CREATE TABLE IF NOT EXISTS rooms(id SERIAL PRIMARY KEY, name TEXT UNIQUE, capacity INT, active BOOLEAN DEFAULT TRUE)")
                c.execute("CREATE TABLE IF NOT EXISTS slots(booking_id INT PRIMARY KEY, room_id INT, date TEXT, start_time TEXT, end_time TEXT)")
                if not c.execute("SELECT 1 FROM rooms LIMIT 1").fetchone():
                    for r in [("Ruang Seminar A", 40), ("Laboratorium 02", 30), ("Ruang Rapat B", 12), ("Auditorium", 120)]:
                        c.execute("INSERT INTO rooms(name,capacity) VALUES(%s,%s)", r)
            return
        except psycopg.OperationalError:
            time.sleep(2)

def on_event(ch, method, props, body):
    b = json.loads(body)
    with db() as c:
        if method.routing_key == "booking.confirmed":
            c.execute("INSERT INTO slots VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING", (b["id"], b["room_id"], b["date"], b["start"], b["end"]))
        else:
            c.execute("DELETE FROM slots WHERE booking_id=%s", (b["id"],))
    ch.basic_ack(method.delivery_tag)
    log("info", method.routing_key, booking_id=b["id"], request_id=b.get("request_id"))

def consume():
    while True:
        try:
            ch = pika.BlockingConnection(pika.URLParameters(os.environ["RABBITMQ_URL"])).channel()
            ch.exchange_declare("campus", "topic", durable=True)
            ch.queue_declare("room.availability", durable=True)
            ch.queue_bind("room.availability", "campus", "booking.*")
            ch.basic_consume("room.availability", on_event)
            ch.start_consuming()
        except Exception as e:
            log("error", "consumer_retry", error=str(e))
            time.sleep(3)

app = Flask(__name__)

@app.after_request
def access(res):
    log("info", "request", method=request.method, path=request.path, status=res.status_code, request_id=request.headers.get("x-request-id"))
    return res

@app.before_request
def guard():
    if request.method != "GET" and request.headers.get("x-role") != "admin":
        return jsonify(message="Khusus administrator"), 403

@app.get("/rooms")
def rooms():
    q = request.args
    with db() as c:
        return jsonify(c.execute("""SELECT id,name,capacity, NOT EXISTS(SELECT 1 FROM slots s WHERE s.room_id=rooms.id
            AND s.date=%s AND s.start_time<%s AND s.end_time>%s) AS available FROM rooms WHERE active ORDER BY id""",
            (q.get("date", ""), q.get("end", ""), q.get("start", ""))).fetchall())

@app.get("/rooms/<int:i>")
def room(i):
    with db() as c:
        r = c.execute("SELECT * FROM rooms WHERE id=%s AND active", (i,)).fetchone()
    return jsonify(r) if r else (jsonify(message="Ruangan tidak ditemukan"), 404)

@app.post("/rooms")
@app.put("/rooms/<int:i>")
def save(i=None):
    b = request.get_json(silent=True) or {}
    name, cap = str(b.get("name", "")).strip(), b.get("capacity")
    if not name or type(cap) is not int or cap < 1:
        return jsonify(message="Nama dan kapasitas (> 0) wajib diisi"), 400
    try:
        with db() as c:
            if i: c.execute("UPDATE rooms SET name=%s,capacity=%s WHERE id=%s", (name, cap, i))
            else: c.execute("INSERT INTO rooms(name,capacity) VALUES(%s,%s)", (name, cap))
    except psycopg.errors.UniqueViolation:
        return jsonify(message="Nama ruangan sudah dipakai"), 409
    return jsonify(message="Ruangan disimpan")

@app.delete("/rooms/<int:i>")
def remove(i):
    with db() as c:
        c.execute("UPDATE rooms SET active=FALSE WHERE id=%s", (i,))
    return jsonify(message="Ruangan dinonaktifkan")

init()
threading.Thread(target=consume, daemon=True).start()
app.run(host="0.0.0.0", port=3001, threaded=True)
