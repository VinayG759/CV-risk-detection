import os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from sklearn.utils.class_weight import compute_class_weight
from sklearn.model_selection import train_test_split
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.layers import GlobalAveragePooling2D, Dense, Dropout, Input
from tensorflow.keras.models import Model
from tensorflow.keras.preprocessing.image import ImageDataGenerator, load_img, img_to_array
from tensorflow.keras.optimizers import Adam

IMG_SIZE = 224
BATCH_SIZE = 32
EPOCHS = 20
DATASET_DIR = "dataset"
CLASS_NAMES = ["defective", "normal"]

# ---------- Load images ----------
images, labels = [], []
for label_idx, class_name in enumerate(CLASS_NAMES):
    folder = os.path.join(DATASET_DIR, class_name)
    for fname in os.listdir(folder):
        if fname.lower().endswith(".jpg"):
            path = os.path.join(folder, fname)
            img = load_img(path, target_size=(IMG_SIZE, IMG_SIZE))
            images.append(img_to_array(img) / 255.0)
            labels.append(label_idx)

images = np.array(images, dtype="float32")
labels = np.array(labels)
print(f"Loaded {len(images)} images — defective: {np.sum(labels==0)}, normal: {np.sum(labels==1)}")

# ---------- Train / val split ----------
X_train, X_val, y_train, y_val = train_test_split(
    images, labels, test_size=0.2, random_state=42, stratify=labels
)
print(f"Train: {len(X_train)}  |  Val: {len(X_val)}")

# ---------- Class weights ----------
weights = compute_class_weight("balanced", classes=np.unique(labels), y=labels)
class_weight = {i: w for i, w in enumerate(weights)}
print(f"Class weights: {class_weight}")

# ---------- Data augmentation ----------
aug = ImageDataGenerator(
    rotation_range=20,
    horizontal_flip=True,
    zoom_range=0.15,
    width_shift_range=0.1,
    height_shift_range=0.1,
)
train_gen = aug.flow(X_train, y_train, batch_size=BATCH_SIZE)
val_gen = ImageDataGenerator().flow(X_val, y_val, batch_size=BATCH_SIZE)

# ---------- Model ----------
base = MobileNetV2(weights="imagenet", include_top=False, input_shape=(IMG_SIZE, IMG_SIZE, 3))
base.trainable = False

inputs = Input(shape=(IMG_SIZE, IMG_SIZE, 3))
x = base(inputs, training=False)
x = GlobalAveragePooling2D()(x)
x = Dense(256, activation="relu")(x)
x = Dropout(0.4)(x)
x = Dense(128, activation="relu")(x)
x = Dropout(0.3)(x)
outputs = Dense(2, activation="softmax")(x)
model = Model(inputs, outputs)

model.compile(optimizer=Adam(1e-4), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
model.summary()

# ---------- Train ----------
history = model.fit(
    train_gen,
    steps_per_epoch=len(X_train) // BATCH_SIZE or 1,
    epochs=EPOCHS,
    validation_data=val_gen,
    validation_steps=len(X_val) // BATCH_SIZE or 1,
    class_weight=class_weight,
)

# ---------- Save model ----------
model.save("cv_risk_model.h5")
print("Model saved -> cv_risk_model.h5")

# ---------- Print final metrics ----------
final_train_acc = history.history["accuracy"][-1]
final_val_acc   = history.history["val_accuracy"][-1]
final_val_loss  = history.history["val_loss"][-1]
print(f"\n{'='*40}")
print(f"Final Training Accuracy  : {final_train_acc*100:.2f}%")
print(f"Final Validation Accuracy: {final_val_acc*100:.2f}%")
print(f"Final Validation Loss    : {final_val_loss:.4f}")
print(f"{'='*40}\n")

# ---------- training_results.png ----------
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))

ax1.plot(history.history["accuracy"],     label="Train Acc")
ax1.plot(history.history["val_accuracy"], label="Val Acc")
ax1.set_title("Accuracy")
ax1.set_xlabel("Epoch")
ax1.set_ylabel("Accuracy")
ax1.legend()
ax1.grid(True)

ax2.plot(history.history["loss"],     label="Train Loss")
ax2.plot(history.history["val_loss"], label="Val Loss")
ax2.set_title("Loss")
ax2.set_xlabel("Epoch")
ax2.set_ylabel("Loss")
ax2.legend()
ax2.grid(True)

plt.tight_layout()
plt.savefig("training_results.png", dpi=150)
plt.close()
print("Saved -> training_results.png")

# ---------- sample_predictions.png ----------
indices = np.random.choice(len(X_val), size=min(6, len(X_val)), replace=False)
sample_imgs   = X_val[indices]
sample_labels = y_val[indices]
preds = model.predict(sample_imgs, verbose=0)
pred_classes = np.argmax(preds, axis=1)
confidences  = np.max(preds, axis=1) * 100

fig, axes = plt.subplots(2, 3, figsize=(12, 8))
axes = axes.flatten()
for i, ax in enumerate(axes):
    ax.imshow(sample_imgs[i])
    true_label = CLASS_NAMES[sample_labels[i]]
    pred_label = CLASS_NAMES[pred_classes[i]]
    conf       = confidences[i]
    color = "green" if true_label == pred_label else "red"
    ax.set_title(f"True: {true_label}\nPred: {pred_label} ({conf:.1f}%)", color=color, fontsize=10)
    ax.axis("off")

plt.suptitle("Sample Predictions (green=correct, red=wrong)", fontsize=13)
plt.tight_layout()
plt.savefig("sample_predictions.png", dpi=150)
plt.close()
print("Saved -> sample_predictions.png")
