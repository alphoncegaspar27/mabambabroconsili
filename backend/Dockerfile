FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install Python dependencies separately to keep application rebuilds cached.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Run Django as an unprivileged user while keeping uploads and collected static
# files writable across container starts.
RUN groupadd --system mabamba \
    && useradd --system --gid mabamba --home-dir /app mabamba \
    && mkdir -p /app/media /app/private_profile_media /app/staticfiles \
    && chown -R mabamba:mabamba /app

COPY --chown=mabamba:mabamba . .

USER mabamba

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/static/admin/css/base.css', timeout=3)" || exit 1

# Apply schema updates and collect Django/admin assets before serving requests.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py collectstatic --noinput && exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 60 --access-logfile - --error-logfile -"]
