from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from datetime import datetime
from collections import deque
import numpy as np
from PIL import Image
import io
from tensorflow import keras

IMG_SIZE = 224
CLASS_NAMES = ["DEFECTIVE", "NORMAL"]
MODEL_PATH = "cv_risk_model.h5"

model = None
risk_log = deque(maxlen=20)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model
    model = keras.models.load_model(MODEL_PATH)
    print(f"Model loaded from {MODEL_PATH}")
    yield


app = FastAPI(title="CV Risk Detection API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/detect")
async def detect(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image.")

    contents = await file.read()
    try:
        img = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Could not decode image.")

    img = img.resize((IMG_SIZE, IMG_SIZE))
    arr = np.array(img, dtype="float32") / 255.0
    arr = np.expand_dims(arr, axis=0)

    preds = model.predict(arr, verbose=0)
    class_idx = int(np.argmax(preds[0]))
    confidence = round(float(preds[0][class_idx]) * 100, 1)
    label = CLASS_NAMES[class_idx]
    timestamp = datetime.utcnow().isoformat() + "Z"

    entry = {"label": label, "confidence": confidence, "timestamp": timestamp}
    risk_log.appendleft(entry)

    return entry


@app.get("/risk-log")
def get_risk_log():
    return list(risk_log)
