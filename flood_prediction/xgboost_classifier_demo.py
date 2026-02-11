import matplotlib.pyplot as plt
from sklearn.metrics import (
    confusion_matrix,
    roc_curve,
    auc,
    precision_recall_curve
)

import pandas as pd
import numpy as np

from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
from xgboost import XGBClassifier

# =========================================================
# 1. Load data (as requested path – Windows)
# =========================================================
data_path = r"C:\Hackathon Project Model\data_Varanasi.csv"
df = pd.read_csv(data_path)

# =========================================================
# 2. Basic preprocessing
# =========================================================
# Drop index-like column
df = df.drop(columns=["Unnamed: 0"])

# Convert time to datetime
df["time"] = pd.to_datetime(df["time"])

# Sort by time (important for hydrology)
df = df.sort_values("time")

# =========================================================
# 3. Feature engineering (time-based)
# =========================================================
df["year"] = df["time"].dt.year
df["month"] = df["time"].dt.month
df["day"] = df["time"].dt.day
df["hour"] = df["time"].dt.hour

# =========================================================
# 4. Create flood label from WSE
# =========================================================
flood_threshold = 63.0   # <-- adjust as needed

df["Flood"] = (df["WSE"] >= flood_threshold).astype(int)

# =========================================================
# 5. Feature / target split
# =========================================================
X = df[["WSE", "year", "month", "day", "hour"]]
y = df["Flood"]

# =========================================================
# 6. Train-test split (time-aware)
# =========================================================
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, shuffle=False
)

# =========================================================
# 7. XGBoost model
# =========================================================
model = XGBClassifier(
    n_estimators=300,
    max_depth=5,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    objective="binary:logistic",
    eval_metric="logloss",
    random_state=42
)

model.fit(X_train, y_train)

# =========================================================
# 8. Evaluation
# =========================================================
y_pred = model.predict(X_test)

print("Accuracy:", accuracy_score(y_test, y_pred))
print(classification_report(y_test, y_pred))

y_proba = model.predict_proba(X_test)[:, 1]

cm = confusion_matrix(y_test, y_pred)

plt.figure()
plt.imshow(cm)
plt.title("Confusion Matrix")
plt.colorbar()
plt.xlabel("Predicted")
plt.ylabel("Actual")
plt.xticks([0, 1], ["No Flood", "Flood"])
plt.yticks([0, 1], ["No Flood", "Flood"])

for i in range(cm.shape[0]):
    for j in range(cm.shape[1]):
        plt.text(j, i, cm[i, j], ha="center", va="center")

plt.show()

fpr, tpr, _ = roc_curve(y_test, y_proba)
roc_auc = auc(fpr, tpr)

plt.figure()
plt.plot(fpr, tpr, label=f"AUC = {roc_auc:.3f}")
plt.plot([0, 1], [0, 1], linestyle="--")
plt.xlabel("False Positive Rate")
plt.ylabel("True Positive Rate")
plt.title("ROC Curve")
plt.legend()
plt.show()

precision, recall, _ = precision_recall_curve(y_test, y_proba)

plt.figure()
plt.plot(recall, precision)
plt.xlabel("Recall")
plt.ylabel("Precision")
plt.title("Precision–Recall Curve")
plt.show()

importances = model.feature_importances_
features = X.columns

plt.figure()
plt.bar(features, importances)
plt.xlabel("Features")
plt.ylabel("Importance")
plt.title("Feature Importance (XGBoost)")
plt.show()

plt.figure()
plt.hist(y_proba[y_test == 0], bins=30, alpha=0.7, label="No Flood")
plt.hist(y_proba[y_test == 1], bins=30, alpha=0.7, label="Flood")
plt.xlabel("Predicted Flood Probability")
plt.ylabel("Frequency")
plt.title("Prediction Probability Distribution")
plt.legend()
plt.show()
