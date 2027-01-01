FROM python:3.12-slim-bookworm

COPY --from=ghcr.io/astral-sh/uv:0.11.31 /uv /uvx /bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY manage.py ./
COPY gl_project ./gl_project
COPY medqueue ./medqueue
COPY templates ./templates

RUN DJANGO_SECRET_KEY=build-only-placeholder DJANGO_DEBUG=false \
    python manage.py collectstatic --noinput \
    && useradd --create-home --uid 10001 medqueue \
    && chown -R medqueue:medqueue /app

USER medqueue

EXPOSE 8000

CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-8000} --workers ${GUNICORN_WORKERS:-2} --access-logfile - --error-logfile - gl_project.wsgi:application"]