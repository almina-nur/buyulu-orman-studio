FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 studio

ENV HOME=/home/studio
WORKDIR /home/studio/app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=studio:studio forest/ forest/
COPY --chown=studio:studio web/ web/
COPY --chown=studio:studio models/ models/

USER studio
# A trained classifier needs the matching, checksum-verified landmark asset.
RUN if [ -f models/gesture_model.joblib ]; then python -m forest.prepare; fi

EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn forest.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
