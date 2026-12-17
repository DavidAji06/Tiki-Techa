FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py valuation_model.joblib ./
USER nobody
CMD ["uvicorn", "valuation_service:app", "--host", "0.0.0.0", "--port", "8000"]
