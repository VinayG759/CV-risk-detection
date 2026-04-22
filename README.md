# CV-Based Risk Detection System for Smart Supply Chains

> Real-time visual defect detection powered by Transfer Learning, deployed as a full-stack web application for Industry 4.0 quality control pipelines.

---

## Table of Contents

- [Overview](#overview)
- [Motivation](#motivation)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Dataset](#dataset)
- [Model & Performance](#model--performance)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Sample Predictions](#sample-predictions)
- [Future Improvements](#future-improvements)
- [Research Context](#research-context)

---

## Overview

This project implements an end-to-end **Computer Vision (CV) risk detection system** designed for automated quality control in manufacturing supply chains. A fine-tuned **MobileNetV2** model classifies surface images of magnetic tiles as either `DEFECTIVE` or `NORMAL` in real time. Detections are served through a **FastAPI** backend and visualized in a **React + TypeScript** dashboard with live statistics, a scrollable risk log, and a confidence-scored result card per inspection.

The system is designed to be lightweight, fast, and deployable on standard CPU hardware — making it accessible for small-to-medium manufacturers who cannot afford GPU inference infrastructure.

---

## Motivation

Manual visual inspection in manufacturing is:

- **Slow** — human inspectors average 2–5 seconds per unit
- **Inconsistent** — fatigue and subjectivity introduce variance
- **Expensive** — skilled QA labor is a significant operational cost
- **Unscalable** — throughput is limited by headcount

Automated CV-based inspection addresses all four problems. This project demonstrates that a pre-trained lightweight model (MobileNetV2, 3.4M parameters) fine-tuned on a small domain-specific dataset (114 images) can achieve **86.96% validation accuracy** — sufficient for a first-stage triage system that flags high-risk items for human review.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        USER BROWSER                             │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │          React + TypeScript Dashboard (Vite)            │   │
│   │                                                         │   │
│   │  ┌──────────────────┐    ┌───────────────────────────┐  │   │
│   │  │  Upload Zone     │    │  Live Stats Sidebar       │  │   │
│   │  │  (Drag & Drop)   │    │  • Total Scans            │  │   │
│   │  │                  │    │  • Defects Found          │  │   │
│   │  │  Detection Card  │    │  • Defect Rate %          │  │   │
│   │  │  DEFECTIVE (red) │    │  • Model Accuracy         │  │   │
│   │  │  NORMAL (green)  │    │                           │  │   │
│   │  │                  │    │  Risk Log (last 20)       │  │   │
│   │  └──────────────────┘    └───────────────────────────┘  │   │
│   └────────────────────────────┬────────────────────────────┘   │
│                                │  HTTP (REST)                   │
└────────────────────────────────┼────────────────────────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │    FastAPI Backend       │
                    │    localhost:8000        │
                    │                         │
                    │  POST /detect           │
                    │  GET  /health           │
                    │  GET  /risk-log         │
                    │                         │
                    │  ┌───────────────────┐  │
                    │  │   Pillow / NumPy  │  │
                    │  │   Preprocessing   │  │
                    │  │   224×224 resize  │  │
                    │  │   /255 normalize  │  │
                    │  └────────┬──────────┘  │
                    │           │             │
                    │  ┌────────▼──────────┐  │
                    │  │  TensorFlow/Keras │  │
                    │  │  MobileNetV2      │  │
                    │  │  cv_risk_model.h5 │  │
                    │  └───────────────────┘  │
                    └─────────────────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │      Dataset            │
                    │  dataset/defective/     │
                    │  dataset/normal/        │
                    │  (57 + 57 JPG images)   │
                    └─────────────────────────┘
```

### Request Flow

```
Browser                     FastAPI                    Model
  │                            │                         │
  │── POST /detect (image) ───▶│                         │
  │                            │── resize 224×224 ──────▶│
  │                            │── normalize /255 ───────▶│
  │                            │                         │── forward pass ──▶
  │                            │◀── softmax scores ──────│
  │◀── { label, confidence, ───│
  │       timestamp }          │
```

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Model** | TensorFlow 2.21 / Keras | Transfer learning, inference |
| **Base Architecture** | MobileNetV2 (ImageNet) | Feature extraction backbone |
| **Backend** | FastAPI + Uvicorn | REST API, image preprocessing |
| **Image Processing** | Pillow, NumPy | Resize, normalize, array conversion |
| **Frontend** | React 18 + TypeScript | Interactive dashboard UI |
| **Build Tool** | Vite 6 | Fast dev server, HMR, bundling |
| **Styling** | Tailwind CSS v4 | Utility-first dark theme |
| **Data Science** | scikit-learn | Train/val split, class weights |
| **Visualization** | Matplotlib | Training curves, prediction grids |

---

## Dataset

**Source:** Magnetic Tile Defect Dataset — a publicly available industrial inspection benchmark containing surface images of magnetic tiles with and without manufacturing defects.

### Preprocessing Applied

| Step | Detail |
|---|---|
| Format normalization | Removed duplicate `.png` copies, kept `.jpg` only |
| Class balancing | Undersampled majority class to achieve 1:1 ratio |
| Final split | 80% train / 20% validation, stratified |
| Augmentation | `rotation_range=15`, `horizontal_flip=True`, `zoom_range=0.1` |
| Normalization | Pixel values divided by 255 → `[0.0, 1.0]` |
| Input size | Resized to `224 × 224 × 3` |

### Class Distribution

```
Before balancing:        After balancing:
  Normal:    143  ████████████████████   Normal:     57  ████████
  Defective:  57  ████████               Defective:  57  ████████
  Ratio: 2.5:1                           Ratio: 1:1  ✓
```

---

## Model & Performance

### Architecture

```
Input (224, 224, 3)
        │
        ▼
MobileNetV2 (frozen)        ← 2,257,984 non-trainable params
ImageNet pretrained weights
        │
        ▼
GlobalAveragePooling2D       ← reduces spatial dims to 1280-d vector
        │
        ▼
Dense(128, relu)             ← domain-specific feature learning
        │
        ▼
Dropout(0.3)                 ← regularization
        │
        ▼
Dense(2, softmax)            ← binary classification output
```

**Total parameters:** 2,422,210  
**Trainable parameters:** 164,226 (6.8% of total)  
**Optimizer:** Adam (lr=1e-4)  
**Loss:** Sparse Categorical Crossentropy

### Training Configuration

| Hyperparameter | Value |
|---|---|
| Epochs | 15 |
| Batch size | 32 |
| Image size | 224 × 224 |
| Base model | Frozen (ImageNet weights) |
| Class weights | Balanced (1.0 : 1.0 — dataset pre-balanced) |
| Train samples | 91 |
| Val samples | 23 |

### Results

| Metric | Value |
|---|---|
| **Final Validation Accuracy** | **86.96%** |
| Final Validation Loss | 0.4532 |
| Final Training Accuracy | 74.58% |

> Training accuracy below validation accuracy is expected — Dropout and data augmentation are active during training only, acting as strong regularizers on a small dataset.

### Training Curves

Training curves are saved to `training_results.png` after running `train.py`.

The validation accuracy trend across epochs:

```
Epoch  1 → Val Acc: 60.87%
Epoch  4 → Val Acc: 86.96%
Epoch  9 → Val Acc: 78.26%   ← augmentation variance on small val set
Epoch 13 → Val Acc: 91.30%   ← peak
Epoch 15 → Val Acc: 86.96%   ← final
```

---

## Project Structure

```
cv-risk-detection/
│
├── dataset/
│   ├── defective/          # 57 × .jpg  (MT_Crack images)
│   └── normal/             # 57 × .jpg  (MT_Free images)
│
├── backend/
│   ├── main.py             # FastAPI server (3 endpoints)
│   └── requirements.txt    # Backend Python dependencies
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx         # Full dashboard (upload, results, stats, log)
│   │   ├── main.tsx        # React entry point
│   │   └── index.css       # Tailwind v4 import + resets
│   ├── vite.config.ts      # Vite + Tailwind plugin config
│   └── package.json
│
├── train.py                # Model training script
├── cv_risk_model.h5        # Saved trained model
├── training_results.png    # Accuracy + loss curves
├── sample_predictions.png  # 6 val-set predictions with confidence
└── README.md
```

---

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- pip

### 1. Clone & install Python dependencies

```bash
git clone <repo-url>
cd cv-risk-detection

pip install tensorflow fastapi uvicorn python-multipart pillow numpy \
            matplotlib scikit-learn
```

### 2. Train the model (optional — pre-trained model included)

```bash
python train.py
```

This will:
- Load and preprocess images from `dataset/`
- Train MobileNetV2 for 15 epochs
- Save `cv_risk_model.h5`, `training_results.png`, `sample_predictions.png`

### 3. Start the backend

```bash
uvicorn backend.main:app --reload --port 8000
```

API will be live at `http://localhost:8000`  
Interactive API docs: `http://localhost:8000/docs`

### 4. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Dashboard will be live at `http://localhost:5173`

### API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Returns `{ "status": "ok" }` |
| `POST` | `/detect` | Upload image → returns label + confidence + timestamp |
| `GET` | `/risk-log` | Returns last 20 detections |

#### Example `/detect` response

```json
{
  "label": "DEFECTIVE",
  "confidence": 94.3,
  "timestamp": "2026-04-22T10:15:33.421Z"
}
```

---

## Sample Predictions

Sample predictions from the validation set are saved automatically after training to `sample_predictions.png`. Each panel shows the true label, predicted label, and confidence percentage. Correct predictions are shown in green, incorrect in red.

The dashboard also renders live predictions with:
- A full-screen image preview in the upload zone
- A gradient result card (red for DEFECTIVE, green for NORMAL) with a flashing border animation on defect detection
- An animated confidence progress bar
- A live-updating risk log with per-row color coding

---

## Future Improvements

### Model
- **Fine-tune deeper layers** — unfreeze the top MobileNetV2 blocks and train end-to-end with a lower learning rate for potential accuracy gains
- **Multi-class classification** — extend beyond binary to detect specific defect types (cracks, blowhole, break, fray, uneven)
- **Data augmentation expansion** — add brightness jitter, elastic distortion, and cutout to improve robustness
- **Model compression** — apply post-training quantization (INT8) for embedded/edge deployment
- **Ensemble** — combine MobileNetV2 with EfficientNetB0 predictions for higher precision

### Dataset
- **Scale up** — collect 500+ images per class; current 57-per-class limits generalization
- **Hard negative mining** — add borderline normal samples that visually resemble defects
- **Cross-domain augmentation** — synthetically generate defect textures using GAN-based augmentation

### System
- **Batch inference endpoint** — `POST /detect-batch` for processing ZIP archives of images
- **WebSocket streaming** — push detections to dashboard in real time without polling
- **Persistent storage** — replace in-memory log with SQLite or PostgreSQL
- **Authentication** — JWT-secured API for production deployment
- **Dockerize** — single `docker-compose up` to launch backend + frontend
- **CI/CD pipeline** — GitHub Actions for automated retraining when new labeled data is pushed
- **Edge deployment** — export to TensorFlow Lite for on-device inference on Raspberry Pi / Jetson Nano

---

## Research Context

### Industry 4.0 & Smart Supply Chains

The Fourth Industrial Revolution (Industry 4.0) is characterized by the convergence of cyber-physical systems, the Internet of Things (IoT), cloud computing, and artificial intelligence in manufacturing. A key pillar of this transformation is **automated quality assurance** — moving from periodic sampling-based inspection to **100% inline inspection** at production speed.

Traditional rule-based machine vision systems (threshold filtering, edge detection, template matching) require manual parameter tuning per product SKU and fail to generalize across surface variation. **Deep learning-based CV systems** learn discriminative features directly from data, generalizing across lighting conditions, orientations, and surface textures without hand-crafted rules.

### Transfer Learning in Low-Data Industrial Settings

A recurring challenge in industrial CV is the scarcity of labeled defect images — defects are rare by design, making balanced datasets difficult to acquire. **Transfer learning** from large-scale image classification models (ImageNet) addresses this by providing rich general-purpose visual features that can be fine-tuned to a target domain with as few as dozens of labeled examples.

MobileNetV2 was selected for this project specifically because:
1. Its depthwise separable convolutions achieve competitive accuracy at a fraction of standard CNN compute cost
2. Its inverted residual blocks with linear bottlenecks are well-suited to small feature-space classification heads
3. It is deployable on CPU without GPU infrastructure, reducing barrier to adoption in small manufacturers

### Relevant Literature

- Howard, A. et al. (2017). *MobileNets: Efficient Convolutional Neural Networks for Mobile Vision Applications.* arXiv:1704.04861
- Sandler, M. et al. (2018). *MobileNetV2: Inverted Residuals and Linear Bottlenecks.* CVPR 2018
- Huang, Y. et al. (2020). *Surface Defect Saliency of Magnetic Tile.* Visual Cognition, 28(9)
- Weimer, D. et al. (2016). *Design of deep convolutional neural network architectures for automated feature extraction in industrial inspection.* CIRP Annals, 65(1)

---

## License

This project is released for educational and research purposes.  
Dataset: Magnetic Tile Defect Dataset — original collection by Huang et al.

---

*Built as part of a Computer Vision & Smart Supply Chain research initiative.*
