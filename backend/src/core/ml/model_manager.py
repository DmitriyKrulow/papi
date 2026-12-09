# src/core/ml/model_manager.py
"""
Управление ML-моделями: обучение, инференс, сохранение/загрузка.
Веса моделей хранятся на volume, а не внутри контейнера.
"""
from __future__ import annotations

import logging
import os
from datetime import datetime
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.preprocessing import StandardScaler

from .feature_extractor import FeatureExtractor

logger = logging.getLogger(__name__)

# Путь к сохранённым моделям (volume)
MODELS_DIR = os.environ.get("ML_MODELS_DIR", "/app/models")
os.makedirs(MODELS_DIR, exist_ok=True)

# Имена моделей
WEAR_MODEL_NAME = "wear_classifier.joblib"
DISPOSAL_MODEL_NAME = "disposal_candidate.joblib"
SCALER_NAME = "scaler.joblib"


class ModelManager:
    """
    Управляет жизненным циклом ML-моделей:
    - Обучение на накопленных данных
    - Инференс на новых записях
    - Сохранение/загрузка весов на volume
    """

    # Признаки для моделей (без asset_id, inventory_number)
    FEATURE_NAMES = [
        "age_days", "purchase_price", "current_value", "wear_ratio",
        "repairs_last_year", "total_repairs",
        "status_active", "status_maintenance", "status_reserved",
        "status_decommissioned", "status_lost", "status_written_off",
        "idle_days", "depreciation_per_year", "remaining_life_days",
    ]

    def __init__(self, db):
        self.db = db
        self.scaler = StandardScaler()
        self.wear_model: Optional[GradientBoostingClassifier] = None
        self.disposal_model: Optional[RandomForestClassifier] = None

    # ==================== СОХРАНЕНИЕ / ЗАГРУЗКА ====================

    def save_model(self) -> None:
        """Сохраняет все модели и скейлер на volume."""
        try:
            # Сохраняем скейлер всегда
            joblib.dump(self.scaler, os.path.join(MODELS_DIR, SCALER_NAME))

            # Сохраняем модели только если они обучены
            if self.wear_model is not None:
                joblib.dump(self.wear_model, os.path.join(MODELS_DIR, WEAR_MODEL_NAME))
            if self.disposal_model is not None:
                joblib.dump(self.disposal_model, os.path.join(MODELS_DIR, DISPOSAL_MODEL_NAME))

            logger.info("Models saved to %s", MODELS_DIR)
        except Exception as e:
            logger.error("Failed to save models: %s", e)

    def load_model(self) -> bool:
        """
        Загружает модели с volume.
        Возвращает True если модели успешно загружены.
        """
        try:
            wear_path = os.path.join(MODELS_DIR, WEAR_MODEL_NAME)
            disposal_path = os.path.join(MODELS_DIR, DISPOSAL_MODEL_NAME)
            scaler_path = os.path.join(MODELS_DIR, SCALER_NAME)

            if not os.path.exists(scaler_path):
                logger.info("No scaler found, will train from scratch")
                return False

            # Загружаем скейлер
            self.scaler = joblib.load(scaler_path)

            # Загружаем wear модель если есть
            if os.path.exists(wear_path):
                self.wear_model = joblib.load(wear_path)
                logger.info("Wear model loaded")

            # Загружаем disposal модель если есть
            if os.path.exists(disposal_path):
                self.disposal_model = joblib.load(disposal_path)
                logger.info("Disposal model loaded")

            return True
        except Exception as e:
            logger.error("Failed to load models: %s", e)
            return False

    # ==================== ОБУЧЕНИЕ ====================

    def train(self) -> dict:
        """
        Обучает модели на накопленных данных.
        Для начального обучения используются эвристические метки на основе правил.
        """
        logger.info("Starting model training...")

        # 1. Извлекаем признаки
        extractor = FeatureExtractor(self.db)
        df = extractor.extract_as_dataframe()

        if df.empty or len(df) < 10:
            logger.warning("Not enough data for training (need >= 10 assets)")
            return {"status": "skipped", "reason": "insufficient_data"}

        X = df[self.FEATURE_NAMES].values

        # 2. Генерируем эвристические метки для обучения
        y_wear = self._generate_wear_labels(df)
        y_disposal = self._generate_disposal_labels(df)

        # 3. Скейлим признаки
        X_scaled = self.scaler.fit_transform(X)

        # 4. Обучаем модель износа (только если есть >= 2 класса)
        n_wear_classes = len(np.unique(y_wear))
        if n_wear_classes < 2:
            logger.warning(
                "Only %d wear class(es) found, skipping wear model training. "
                "All assets have similar wear. Using rule-based recommendations.",
                n_wear_classes
            )
            self.wear_model = None
        else:
            self.wear_model = GradientBoostingClassifier(
                n_estimators=100,
                max_depth=4,
                learning_rate=0.1,
                random_state=42,
                min_samples_split=5,
            )
            self.wear_model.fit(X_scaled, y_wear)
            logger.info("Wear model trained on %d classes", n_wear_classes)

        # 5. Обучаем модель кандидата на утилизацию (только если есть >= 2 класса)
        n_disposal_classes = len(np.unique(y_disposal))
        if n_disposal_classes < 2:
            logger.warning(
                "Only %d disposal class(es) found, skipping disposal model training. "
                "All assets are either candidates or not. Using rule-based recommendations.",
                n_disposal_classes
            )
            self.disposal_model = None
        else:
            self.disposal_model = RandomForestClassifier(
                n_estimators=100,
                max_depth=6,
                random_state=42,
                min_samples_split=5,
            )
            self.disposal_model.fit(X_scaled, y_disposal)
            logger.info("Disposal model trained on %d classes", n_disposal_classes)

        # 6. Сохраняем (только обученные модели)
        self.save_model()

        # 7. Статистика
        result = {
            "status": "trained",
            "n_assets": len(df),
            "wear_class_distribution": {str(k): int(v) for k, v in zip(*np.unique(y_wear, return_counts=True))},
            "disposal_class_distribution": {str(k): int(v) for k, v in zip(*np.unique(y_disposal, return_counts=True))},
            "wear_feature_importance": dict(zip(
                self.FEATURE_NAMES,
                [round(float(x), 4) for x in self.wear_model.feature_importances_]
            )),
        }

        logger.info("Training complete: %s", result)
        return result

    def _generate_wear_labels(self, df: pd.DataFrame) -> np.ndarray:
        """
        Генерирует метки для модели износа на основе эвристик.
        0 = низкий износ (<50%), 1 = средний (50-80%), 2 = высокий (>80%)
        """
        wear_ratios = df["wear_ratio"].values
        labels = np.zeros(len(wear_ratios), dtype=int)
        labels[wear_ratios >= 0.8] = 2
        labels[(wear_ratios >= 0.5) & (wear_ratios < 0.8)] = 1
        return labels

    def _generate_disposal_labels(self, df: pd.DataFrame) -> np.ndarray:
        """
        Генерирует метки для модели утилизации.
        0 = не кандидат, 1 = кандидат на утилизацию.
        Критерии:
        - Износ > 80% ИЛИ
        - Простой > 180 дней ИЛИ
        - Статус decommissioned / written_off / lost
        """
        labels = np.zeros(len(df), dtype=int)

        high_wear = df["wear_ratio"].values > 0.8
        long_idle = df["idle_days"].values > 180
        bad_status = (
            (df["status_decommissioned"].values == 1) |
            (df["status_written_off"].values == 1) |
            (df["status_lost"].values == 1)
        )

        labels[high_wear | long_idle | bad_status] = 1
        return labels

    # ==================== ИНФЕРЕНС ====================

    def predict_wear(self, features_vector: list[float]) -> dict:
        """
        Предсказывает класс износа для одного актива.
        Возвращает вероятности по классам.
        """
        if self.wear_model is None:
            # Fallback: оцениваем износ по wear_ratio из признаков
            wear_ratio = features_vector[3]  # wear_ratio — 4-й признак
            if wear_ratio > 0.8:
                return {
                    "predicted_class": "high",
                    "predicted_label": "Высокий (>80%)",
                    "probabilities": {"low": 0.0, "medium": 0.0, "high": 0.9},
                }
            elif wear_ratio > 0.5:
                return {
                    "predicted_class": "medium",
                    "predicted_label": "Средний (50-80%)",
                    "probabilities": {"low": 0.0, "medium": 0.8, "high": 0.0},
                }
            else:
                return {
                    "predicted_class": "low",
                    "predicted_label": "Низкий (<50%)",
                    "probabilities": {"low": 0.9, "medium": 0.0, "high": 0.0},
                }

        X = np.array([features_vector]).reshape(1, -1)
        X_scaled = self.scaler.transform(X)

        probs = self.wear_model.predict_proba(X_scaled)[0]
        pred_class = int(self.wear_model.predict(X_scaled)[0])

        class_labels = {0: "low", 1: "medium", 2: "high"}
        class_names = {0: "Низкий (<50%)", 1: "Средний (50-80%)", 2: "Высокий (>80%)"}

        return {
            "predicted_class": class_labels.get(pred_class, "unknown"),
            "predicted_label": class_names.get(pred_class, "Unknown"),
            "probabilities": {
                "low": round(float(probs[0]), 4),
                "medium": round(float(probs[1]), 4),
                "high": round(float(probs[2]), 4),
            },
        }

    def predict_disposal(self, features_vector: list[float]) -> dict:
        """
        Предсказывает, является ли актив кандидатом на утилизацию.
        """
        if self.disposal_model is None:
            # Fallback: эвристика
            idle_days = features_vector[12]  # idle_days — 13-й признак
            wear_ratio = features_vector[3]
            is_candidate = idle_days > 180 or wear_ratio > 0.8
            prob = min(1.0, (idle_days / 365) + wear_ratio) if is_candidate else 0.1
            return {
                "is_candidate": is_candidate,
                "probability": round(prob, 4),
                "not_candidate_prob": round(1 - prob, 4),
                "candidate_prob": round(prob, 4),
            }
        X = np.array([features_vector]).reshape(1, -1)
        X_scaled = self.scaler.transform(X)

        probs = self.disposal_model.predict_proba(X_scaled)[0]
        pred_class = int(self.disposal_model.predict(X_scaled)[0])

        return {
            "is_candidate": pred_class == 1,
            "probability": round(float(probs[1]), 4),
            "not_candidate_prob": round(float(probs[0]), 4),
            "candidate_prob": round(float(probs[1]), 4),
        }
