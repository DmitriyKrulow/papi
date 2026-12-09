# src/core/ml/recommendation_engine.py
"""
Формирование рекомендаций.
Результат — не сырой прогноз, а объяснимое действие:
- «вероятность критического износа 82%, рекомендован выездной осмотр»
- «объект не используется 14 месяцев, candidate на утилизацию по регламенту X»
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta
from typing import Optional

from .feature_extractor import FeatureExtractor, AssetFeatures
from .model_manager import ModelManager

logger = logging.getLogger(__name__)


@dataclass
class Recommendation:
    """Одна рекомендация по активу."""
    asset_id: int = 0
    inventory_number: str = ""
    asset_name: str = ""

    # Тип рекомендации
    category: str = ""  # "wear", "disposal", "maintenance", "idle"

    # Уровень серьёзности
    severity: str = "low"  # "low", "medium", "high", "critical"

    # Вероятность (0-1)
    probability: float = 0.0

    # Объяснимое действие
    action: str = ""

    # Детали для пользователя
    details: str = ""

    # Регламент/документ для ссылки
    regulation_ref: str = ""

    # ML-вероятности по классам
    wear_probs: dict = field(default_factory=dict)
    disposal_probs: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RecommendationsResult:
    """Результат работы recommendation engine."""
    generated_at: str = ""
    total_assets_analyzed: int = 0
    total_recommendations: int = 0
    critical_count: int = 0
    high_count: int = 0
    medium_count: int = 0
    low_count: int = 0
    recommendations: list[Recommendation] = field(default_factory=list)
    model_version: str = ""
    feature_importance: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "generated_at": self.generated_at,
            "total_assets_analyzed": self.total_assets_analyzed,
            "total_recommendations": self.total_recommendations,
            "severity_summary": {
                "critical": self.critical_count,
                "high": self.high_count,
                "medium": self.medium_count,
                "low": self.low_count,
            },
            "recommendations": [r.to_dict() for r in self.recommendations],
            "model_version": self.model_version,
            "feature_importance": self.feature_importance,
        }


class RecommendationEngine:
    """
    Формирует объяснимые рекомендации по активам на основе ML-моделей.
    """

    def __init__(self, db, model_manager: ModelManager):
        self.db = db
        self.model_manager = model_manager
        self.extractor = FeatureExtractor(db)

    @staticmethod
    def _format_status(feat: AssetFeatures) -> str:
        """Человекочитаемый статус актива из one-hot признаков."""
        statuses = [
            ("status_active", "в эксплуатации"),
            ("status_maintenance", "на обслуживании"),
            ("status_reserved", "в резерве"),
            ("status_decommissioned", "выведен из эксплуатации"),
            ("status_lost", "утрачен"),
            ("status_written_off", "списан"),
        ]
        active = [label for field_name, label in statuses if getattr(feat, field_name, 0)]
        return ", ".join(active) if active else "не определён"

    def generate(self) -> RecommendationsResult:
        """
        Генерирует рекомендации для всех активных активов.
        """
        result = RecommendationsResult(
            generated_at=datetime.now().isoformat(),
            model_version="1.0.0",
        )

        # Загружаем feature importance из модели износа
        if self.model_manager.wear_model is not None:
            result.feature_importance = {
                name: round(float(imp), 4)
                for name, imp in zip(
                    ModelManager.FEATURE_NAMES,
                    self.model_manager.wear_model.feature_importances_
                )
            }

        # Извлекаем признаки всех активов
        features_list = self.extractor.extract_all()
        result.total_assets_analyzed = len(features_list)

        if not features_list:
            logger.warning("No assets found for recommendations")
            return result

        # Проверяем, обучена ли модель
        if self.model_manager.wear_model is None or self.model_manager.disposal_model is None:
            logger.warning("Models not trained — generating rule-based recommendations only")
            self._generate_rule_based_recommendations(features_list, result)
            # Ограничим количество рекомендаций
            if len(result.recommendations) > 100:
                result.recommendations = result.recommendations[:100]
            # Подсчёт по серьёзности для rule-based
            for rec in result.recommendations:
                if rec.severity == "critical":
                    result.critical_count += 1
                elif rec.severity == "high":
                    result.high_count += 1
                elif rec.severity == "medium":
                    result.medium_count += 1
                else:
                    result.low_count += 1
            result.total_recommendations = len(result.recommendations)
            return result

        # Для каждого актива: ML-прогноз + бизнес-правила
        for feat in features_list:
            recs = self._analyze_asset(feat)
            result.recommendations.extend(recs)

        # Сортируем: критические primero, затем по вероятности
        result.recommendations.sort(
            key=lambda r: {"critical": 0, "high": 1, "medium": 2, "low": 3}.get(r.severity, 4)
        )

        # Ограничим количество рекомендаций (топ-100)
        max_recommendations = 100
        if len(result.recommendations) > max_recommendations:
            result.recommendations = result.recommendations[:max_recommendations]

        # Подсчёт по серьёзности
        for rec in result.recommendations:
            if rec.severity == "critical":
                result.critical_count += 1
            elif rec.severity == "high":
                result.high_count += 1
            elif rec.severity == "medium":
                result.medium_count += 1
            else:
                result.low_count += 1

        result.total_recommendations = len(result.recommendations)
        logger.info(
            "Generated %d recommendations (%d critical, %d high, %d medium, %d low)",
            result.total_recommendations,
            result.critical_count,
            result.high_count,
            result.medium_count,
            result.low_count,
        )

        return result

    def _analyze_asset(self, feat: AssetFeatures) -> list[Recommendation]:
        """Анализирует один актив и возвращает список рекомендаций."""
        recs: list[Recommendation] = []
        vector = feat.to_feature_vector()

        # 1. ML-прогноз износа
        wear_result = self.model_manager.predict_wear(vector)
        feat.wear_probs = wear_result.get("probabilities", {})

        # 2. ML-прогноз утилизации
        disposal_result = self.model_manager.predict_disposal(vector)
        feat.disposal_probs = disposal_result

        # 3. Рекомендация по износу
        if wear_result.get("predicted_class") == "high":
            prob_high = feat.wear_probs.get("high", 0)
            if prob_high > 0.3:
                recs.append(Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="wear",
                    severity="critical" if prob_high > 0.7 else "high",
                    probability=prob_high,
                    action=f"Вероятность критического износа {prob_high*100:.0f}%, рекомендован выездной осмотр",
                    details=(
                        f"Износ актива: {feat.wear_ratio*100:.1f}%. "
                        f"Возраст: {feat.age_days} дней. "
                        f"Количество ремонтов: {feat.total_repairs}."
                    ),
                    regulation_ref="Регламент осмотра активов с износом >80%",
                    wear_probs=feat.wear_probs,
                    disposal_probs=disposal_result,
                ))
        elif wear_result.get("predicted_class") == "medium":
            prob_medium = feat.wear_probs.get("medium", 0)
            if prob_medium > 0.4:
                recs.append(Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="wear",
                    severity="medium",
                    probability=prob_medium,
                    action=f"Вероятность среднего износа {prob_medium*100:.0f}%, запланировать плановый осмотр",
                    details=(
                        f"Износ актива: {feat.wear_ratio*100:.1f}%. "
                        f"Рекомендуется включить в плановый осмотр на следующий квартал."
                    ),
                    regulation_ref="Регламент плановых осмотров",
                    wear_probs=feat.wear_probs,
                    disposal_probs=disposal_result,
                ))

        # 4. Рекомендация по утилизации
        if disposal_result.get("is_candidate") and disposal_result.get("candidate_prob", 0) > 0.4:
            prob_disposal = disposal_result.get("candidate_prob", 0)
            recs.append(Recommendation(
                asset_id=feat.asset_id,
                inventory_number=feat.inventory_number,
                asset_name=feat.asset_name,
                category="disposal",
                severity="high" if prob_disposal > 0.7 else "medium",
                probability=prob_disposal,
                action=(
                    f"Объект не используется {feat.idle_days} дней, "
                    f"candidate на утилизацию по регламенту X "
                    f"(вероятность {prob_disposal*100:.0f}%)"
                ),
                details=(
                    f"Простой: {feat.idle_days} дней. "
                    f"Износ: {feat.wear_ratio*100:.1f}%. "
                    f"Статус: {self._format_status(feat)}."
                ),
                regulation_ref="Регламент утилизации активов (Приказ №X)",
                wear_probs=feat.wear_probs,
                disposal_probs=disposal_result,
            ))

        # 5. Рекомендация по обслуживанию (на основе бизнес-правил)
        if feat.repairs_last_year >= 3:
            recs.append(Recommendation(
                asset_id=feat.asset_id,
                inventory_number=feat.inventory_number,
                asset_name=feat.asset_name,
                category="maintenance",
                severity="high",
                probability=min(1.0, feat.repairs_last_year / 5),
                action=f"Высокая частота ремонтов ({feat.repairs_last_year} за год), рассмотреть замену актива",
                details=(
                    f"Количество ремонтов за последний год: {feat.repairs_last_year}. "
                    f"Общее количество ремонтов: {feat.total_repairs}. "
                    f"Рекомендуется рассмотреть приобретение нового актива."
                ),
                regulation_ref="Регламент замены часто ломающихся активов",
                wear_probs=feat.wear_probs,
                disposal_probs=disposal_result,
            ))

        # 6. Рекомендация по простоям
        if feat.idle_days > 365:
            recs.append(Recommendation(
                asset_id=feat.asset_id,
                inventory_number=feat.inventory_number,
                asset_name=feat.asset_name,
                category="idle",
                severity="high",
                probability=min(1.0, feat.idle_days / 730),
                action=f"Актив не используется {feat.idle_days} дней (>1 года), рассмотреть перераспределение или утилизацию",
                details=(
                    f"Последняя инвентаризация: {feat.idle_days} дней назад. "
                    f"Текущая стоимость: {feat.current_value:.2f} руб."
                ),
                regulation_ref="Регламент перераспределения неиспользуемых активов",
                wear_probs=feat.wear_probs,
                disposal_probs=disposal_result,
            ))

        return recs

    def _generate_rule_based_recommendations(self, features: list[AssetFeatures], result: RecommendationsResult):
        """
        Генерирует рекомендации на основе бизнес-правил (без ML).
        Используется как fallback до обучения моделей.
        """
        for feat in features:
            rec = None

            # 1. Критический износ
            if feat.wear_ratio > 0.8:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="wear",
                    severity="critical",
                    probability=feat.wear_ratio,
                    action=f"Критический износ {feat.wear_ratio*100:.0f}%, рекомендован выездной осмотр",
                    details=f"Износ: {feat.wear_ratio*100:.1f}%. Возраст: {feat.age_days} дней.",
                    regulation_ref="Регламент осмотра активов с износом >80%",
                )
            # 2. Средний износ
            elif feat.wear_ratio > 0.5:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="wear",
                    severity="medium",
                    probability=feat.wear_ratio,
                    action=f"Износ {feat.wear_ratio*100:.0f}%, запланировать осмотр",
                    details=f"Износ: {feat.wear_ratio*100:.1f}%. Рекомендуется включить в плановый осмотр.",
                    regulation_ref="Регламент плановых осмотров",
                )
            # 3. Простой > 365 дней
            elif feat.idle_days > 365:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="idle",
                    severity="high",
                    probability=min(1.0, feat.idle_days / 730),
                    action=f"Актив не используется {feat.idle_days} дней (>1 года), рассмотреть перераспределение",
                    details=f"Простой: {feat.idle_days} дней.",
                    regulation_ref="Регламент перераспределения неиспользуемых активов",
                )
            # 4. Простой > 180 дней
            elif feat.idle_days > 180:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="idle",
                    severity="medium",
                    probability=min(1.0, feat.idle_days / 365),
                    action=f"Актив не используется {feat.idle_days} дней, проверить необходимость",
                    details=f"Простой: {feat.idle_days} дней.",
                    regulation_ref="Регламент перераспределения неиспользуемых активов",
                )
            # 5. Частые ремонты
            elif feat.repairs_last_year >= 3:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="maintenance",
                    severity="high",
                    probability=min(1.0, feat.repairs_last_year / 5),
                    action=f"Высокая частота ремонтов ({feat.repairs_last_year}/год), рассмотреть замену",
                    details=f"Ремонтов за год: {feat.repairs_last_year}. Всего: {feat.total_repairs}.",
                    regulation_ref="Регламент замены часто ломающихся активов",
                )
            # 6. Подозрительно маленький срок амортизации для возраста > 1 года
            elif feat.age_days > 365 and feat.wear_ratio < 0.1:
                rec = Recommendation(
                    asset_id=feat.asset_id,
                    inventory_number=feat.inventory_number,
                    asset_name=feat.asset_name,
                    category="data_quality",
                    severity="low",
                    probability=0.3,
                    action="Актив используется более года, но износ не определён — проверьте данные",
                    details=f"Возраст: {feat.age_days} дней, износ: {feat.wear_ratio*100:.1f}%. Рекомендуется провести инвентаризацию.",
                    regulation_ref="Регламент инвентаризации",
                )
            # 7. Новый актив (< 6 месяцев) — рекомендация провести инвентаризацию (топ-50 по стоимости)
            elif feat.age_days < 180 and feat.age_days > 30:
                if not rec:  # не дублируем если уже есть рекомендация
                    rec = Recommendation(
                        asset_id=feat.asset_id,
                        inventory_number=feat.inventory_number,
                        asset_name=feat.asset_name,
                        category="data_quality",
                        severity="low",
                        probability=0.2,
                        action=f"Актив зарегистрирован {feat.age_days} дней назад — рекомендуется провести первичную инвентаризацию",
                        details=f"Актив новый. Рекомендуется проверить соответствие данных, провести фотофиксацию и привязать к ответственному лицу.",
                        regulation_ref="Регламент первичной инвентаризации",
                    )

            if rec:
                result.recommendations.append(rec)
