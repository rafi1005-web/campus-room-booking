FROM python:3.13-alpine
WORKDIR /app
RUN pip install --no-cache-dir flask==3.1.1 "psycopg[binary]==3.2.9" pika==1.3.2
COPY app.py .
CMD ["python","-u","app.py"]
