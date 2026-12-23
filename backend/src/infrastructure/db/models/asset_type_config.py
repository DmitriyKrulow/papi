import logging
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from . import Base

logger = logging.getLogger(__name__)


# Стандартные категории фотографий
DEFAULT_PHOTO_CATEGORIES = [
    "general_view",           # Общий вид
    "placement",              # Место размещения
    "inventory_number",       # Инвентарный номер
    "current_location",       # Текущее место расположения
    "condition",              # Состояние
    "malfunction",            # Неисправность
    "general_condition",      # Общее состояние
    "scan_receipt",           # Скан-копии расписок о передаче имущества
]

# Категории фотографий по типам активов (умолчания)
DEFAULT_PHOTO_CATEGORIES_BY_TYPE = {
    # Мебель
    "furniture": ["general_view", "inventory_number", "condition", "placement"],
    # Огнетушители
    "fire_extinguisher": ["general_view", "inventory_number", "condition", "malfunction"],
    # Криптотокены
    "crypto_token": ["general_view", "inventory_number"],
    # Принтеры
    "printer": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Компьютеры
    "computer": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Расходники
    "consumables": ["general_view", "inventory_number"],
    # Вентиляция и кондиционирование
    "ventilation": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Электрооборудование
    "electrical": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Серверное оборудование
    "it_network": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Источники питания
    "power_supply": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Системы безопасности
    "security": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Сантехника
    "plumbing": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Окна и двери
    "doors_windows": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Инструмент
    "tools": ["general_view", "inventory_number", "condition", "malfunction"],
    # Электроприборы
    "appliances": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # МФУ
    "multifunction": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # Серверные стойки
    "furniture_server": ["general_view", "inventory_number", "condition", "placement"],
    # Стеллажи
    "furniture_storage": ["general_view", "inventory_number", "placement"],
    # Парковка
    "parking": ["general_view", "inventory_number", "condition", "malfunction"],
    # Связь
    "communication": ["general_view", "inventory_number", "condition", "malfunction", "placement"],
    # СИЗ
    "ppe": ["general_view", "inventory_number"],
    # Противогазы
    "gas_mask": ["general_view", "inventory_number", "condition"],
    # Штампы печати
    "stamps": ["general_view", "inventory_number", "condition"],
    # Прочее
    "other": ["general_view", "inventory_number", "condition"],
}


class AssetTypeConfig(Base):
    """Конфигурация типа актива с полями и настройками"""
    __tablename__ = "asset_type_configs"

    id = Column(Integer, primary_key=True)
    code = Column(String(50), nullable=False, unique=True, index=True)
    name = Column(String(255), nullable=False)
    icon = Column(String(20), nullable=False, default="📦")
    category = Column(String(50), nullable=False, default="general")
    description = Column(Text, nullable=True)

    assets = relationship("Asset", back_populates="asset_type_config")

    default_depreciation_years = Column(Integer, nullable=False, default=5)
    default_maintenance_type = Column(String(100), nullable=True)
    maintenance_interval_months = Column(Integer, nullable=True)

    # JSONB поле: список разрешённых категорий фотографий для этого типа актива
    # Пример: ["general_view", "inventory_number", "condition"]
    photo_categories = Column(Text, nullable=True)

    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.now)
    updated_at = Column(
        DateTime, nullable=False, default=datetime.now, onupdate=datetime.now
    )

    def __repr__(self) -> str:
        return f"<AssetTypeConfig(code='{self.code}', name='{self.name}')>"

    def get_photo_categories(self) -> list[str]:
        """Возвращает список разрешённых категорий фотографий."""
        if self.photo_categories:
            try:
                import json
                return json.loads(self.photo_categories)
            except (json.JSONDecodeError, TypeError):
                return []
        return []

    def set_photo_categories(self, categories: list[str]) -> None:
        """Устанавливает список разрешённых категорий фотографий."""
        import json
        self.photo_categories = json.dumps(categories, ensure_ascii=False)

    def add_photo_category(self, category: str) -> None:
        """Добавляет категорию фотографий (если ещё нет)."""
        cats = self.get_photo_categories()
        if category not in cats:
            cats.append(category)
            self.set_photo_categories(cats)

    def remove_photo_category(self, category: str) -> None:
        """Удаляет категорию фотографий (если есть)."""
        cats = self.get_photo_categories()
        if category in cats:
            cats.remove(category)
            self.set_photo_categories(cats)


def _normalize_type_name(name: str) -> str:
    """Нормализует название типа для поиска дублей (регистр, пробелы, ё/е)."""
    return (name or '').strip().lower().replace('ё', 'е')


# Устаревшие (дублирующие) типы: код -> код канонического типа.
# Активы переносятся на канонический тип, дубликат деактивируется.
DEPRECATED_TYPE_CODES = {
    # «Портьеры (жалюзи)» — дубль «Жалюзи или полузанавески»
    "curtains_blinds": "blinds",
    # «Стол или стойка» — обобщённый тип, переносится в «Мебель»
    "table_or_stand": "furniture",
    # «Стул или скамья» — обобщённый тип, переносится в «Стулья»
    "chair_or_bench": "chairs",
    # «Сервер» — дубль «Серверное оборудование»
    "server": "it_network",
    # «Паспортер» — дубль «Специальный (матричный) принтер»
    "passport_printer": "matrix_printer",
}


def _merge_deprecated_types(db) -> None:
    """
    Переносит активы с устаревших дублирующих типов на канонические
    и деактивирует сами дубликаты, чтобы они не отображались в выборе.
    """
    from .asset import Asset

    for old_code, new_code in DEPRECATED_TYPE_CODES.items():
        old_type = db.query(AssetTypeConfig).filter_by(code=old_code).first()
        if old_type is None:
            continue

        new_type = db.query(AssetTypeConfig).filter_by(code=new_code).first()
        if new_type is None:
            logger.warning(
                "Типы имущества: не найден канонический тип '%s' для '%s'",
                new_code,
                old_code,
            )
            continue

        moved = db.query(Asset).filter(Asset.asset_type == old_code).update(
            {Asset.asset_type: new_code}, synchronize_session=False
        )
        db.query(Asset).filter(Asset.asset_type_config_id == old_type.id).update(
            {Asset.asset_type_config_id: new_type.id}, synchronize_session=False
        )
        old_type.is_active = False
        if moved:
            logger.info(
                "Типы имущества: '%s' объединён с '%s', перенесено активов: %s",
                old_code,
                new_code,
                moved,
            )



def seed_asset_types(db):
    """Создаёт предустановленные типы активов, если они ещё не существуют"""
    default_types = [
        {
            "code": "furniture",
            "name": "Мебель",
            "icon": "🪑",
            "category": "office",
            "description": "Офисная и производственная мебель",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "fire_extinguisher",
            "name": "Огнетушители",
            "icon": "🧯",
            "category": "safety",
            "description": "Огнетушители и средства пожаротушения",
            "default_depreciation_years": 3,
            "default_maintenance_type": "refilling",
            "maintenance_interval_months": 12,
        },
        {
            "code": "crypto_token",
            "name": "Криптотокены",
            "icon": "🔑",
            "category": "digital",
            "description": "USB-носители, карты и ключи доступа для пользователей",
            "default_depreciation_years": 3,
            "default_maintenance_type": "software_update",
            "maintenance_interval_months": 6,
        },
        {
            "code": "printer",
            "name": "Принтеры",
            "icon": "🖨️",
            "category": "equipment",
            "description": "Принтеры, МФУ и копировальная техника",
            "default_depreciation_years": 5,
            "default_maintenance_type": "toner_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "computer",
            "name": "Компьютеры",
            "icon": "💻",
            "category": "equipment",
            "description": "Компьютеры, ноутбуки и периферия (без серверного оборудования)",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "consumables",
            "name": "Расходники",
            "icon": "📦",
            "category": "supplies",
            "description": "Расходные материалы и канцелярия",
            "default_depreciation_years": 1,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 0,
        },
        {
            "code": "ventilation",
            "name": "Системы вентиляции и кондиционирования",
            "icon": "❄️",
            "category": "engineering",
            "description": "Вентиляционные системы, кондиционеры, сплит-системы, климатическое оборудование",
            "default_depreciation_years": 10,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "electrical",
            "name": "Электрооборудование",
            "icon": "⚡",
            "category": "engineering",
            "description": "Электрощиты, трансформаторы, генераторы, системы электроснабжения, розетки и выключатели",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "it_network",
            "name": "Серверное оборудование",
            "icon": "🖧",
            "category": "it",
            "description": "Серверы и серверное оборудование",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "power_supply",
            "name": "Источники питания",
            "icon": "🔋",
            "category": "engineering",
            "description": "ИБП, генераторы, ДГУ, стабилизаторы напряжения, аккумуляторы",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "security",
            "name": "Системы безопасности",
            "icon": "🛡️",
            "category": "security",
            "description": "Камеры видеонаблюдения, СКУД, домофоны, системы пожарной сигнализации, датчики дыма",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "plumbing",
            "name": "Сантехника и водоснабжение",
            "icon": "🚿",
            "category": "engineering",
            "description": "Краны, смесители, унитазы, раковины, водонагреватели, трубы, системы водоотведения",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "doors_windows",
            "name": "Окна и двери",
            "icon": "🚪",
            "category": "building",
            "description": "Оконные блоки, дверные блоки, замки, доводчики, домофонные панели",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "tools",
            "name": "Инструмент",
            "icon": "🔧",
            "category": "general",
            "description": "Ручной и электроинструмент, измерительные приборы, слесарный инструмент",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "appliances",
            "name": "Электроприборы",
            "icon": "🔌",
            "category": "general",
            "description": "Бытовая и специальная электроника, чайники, обогреватели, увлажнители, вентиляторы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "multifunction",
            "name": "МФУ и копировальная техника",
            "icon": "🖥️",
            "category": "it",
            "description": "Многофункциональные устройства, копировальные аппараты, сканеры, факсы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "toner_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "furniture_server",
            "name": "Серверные стойки и шкафы",
            "icon": "🗄️",
            "category": "it",
            "description": "Серверные стойки, кроссовые шкафы, шкафы управления, напольные и навесные шкафы",
            "default_depreciation_years": 15,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "furniture_storage",
            "name": "Стеллажи и архивная мебель",
            "icon": "📚",
            "category": "general",
            "description": "Складские стеллажи, архивные шкафы, металлические шкафы для одежды и вещей",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "parking",
            "name": "Инфраструктура парковки",
            "icon": "🅿️",
            "category": "building",
            "description": "Шлагбаумы, паркоматы, разметка, знаки, освещение парковки, погрузочные платформы",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "communication",
            "name": "Связь и телефония",
            "icon": "📞",
            "category": "it",
            "description": "IP-телефоны, АТС, радиостанции, рации, системы оповещения и громкой связи",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "ppe",
            "name": "СИЗ и спецодежда",
            "icon": "🦺",
            "category": "safety",
            "description": "Средства индивидуальной защиты, спецодежда, защитные каски, перчатки, очки",
            "default_depreciation_years": 1,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 0,
        },
        {
            "code": "gas_mask",
            "name": "Противогаз",
            "icon": "🥽",
            "category": "safety",
            "description": "Противогазы и средства защиты органов дыхания",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "ops_communication_station",
            "name": "Установка (станция, пульт) оперативной (административной) связи",
            "icon": "📟",
            "category": "communication",
            "description": "Станции и пульты оперативной (административной) связи",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "city_phone",
            "name": "Телефон городской автоматической телефонной станции",
            "icon": "☎️",
            "category": "communication",
            "description": "Телефонные аппараты городской АТС",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "departmental_phone",
            "name": "Телефон ведомственной АТС",
            "icon": "☎️",
            "category": "communication",
            "description": "Телефонные аппараты ведомственной АТС",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "caller_id_device",
            "name": "Устройство определения номера вызывающего абонента (телефон с Евро-АОН)",
            "icon": "📞",
            "category": "communication",
            "description": "Устройства определения номера вызывающего абонента, телефоны с Евро-АОН",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "fax",
            "name": "Факсимильный аппарат (телефакс)",
            "icon": "📠",
            "category": "communication",
            "description": "Факсимильные аппараты и телефаксы",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "voice_message_recorder",
            "name": "Многофункциональный регистратор речевых сообщений",
            "icon": "🎙️",
            "category": "communication",
            "description": "Регистраторы речевых сообщений",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "video_audio_recording",
            "name": "Средства видео- и аудиофиксации",
            "icon": "🎥",
            "category": "security",
            "description": "Средства видео- и аудиофиксации",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "mobile_radio",
            "name": "Радиостанция возимая",
            "icon": "📻",
            "category": "communication",
            "description": "Возимые (мобильные) радиостанции",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "portable_radio",
            "name": "Радиостанция носимая",
            "icon": "📻",
            "category": "communication",
            "description": "Носимые (портативные) радиостанции",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "cell_phone",
            "name": "Телефон сотовой связи",
            "icon": "📱",
            "category": "communication",
            "description": "Мобильные телефоны сотовой связи",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "workstation",
            "name": "Рабочая станция/рабочая станция, защищенная от утечки информации",
            "icon": "🖥️",
            "category": "it",
            "description": "Рабочие станции, в том числе защищённые от утечки информации",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "portable_computer",
            "name": "Портативный компьютер",
            "icon": "💻",
            "category": "it",
            "description": "Ноутбуки и портативные компьютеры",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "es_key_media",
            "name": "Носитель ключа электронной подписи",
            "icon": "🔑",
            "category": "digital",
            "description": "Защищённые носители ключей электронной подписи",
            "default_depreciation_years": 3,
            "default_maintenance_type": "software_update",
            "maintenance_interval_months": 6,
        },
        {
            "code": "network_equipment",
            "name": "Сетевое оборудование",
            "icon": "🖧",
            "category": "it",
            "description": "Коммутаторы, маршрутизаторы, точки доступа и иное сетевое оборудование",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "internet_workstation",
            "name": "Автоматизированное рабочее место для работы в сети Интернет",
            "icon": "🌐",
            "category": "it",
            "description": "АРМ для работы в сети Интернет",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "isod_mobile_device",
            "name": "Мобильное устройство удаленного доступа к сервисам ИСОД МВД России",
            "icon": "📲",
            "category": "it",
            "description": "Мобильные устройства удалённого доступа к сервисам ИСОД МВД России",
            "default_depreciation_years": 5,
            "default_maintenance_type": "software_update",
            "maintenance_interval_months": 6,
        },
        {
            "code": "mono_copier",
            "name": "Монохромный копировально-множительный аппарат",
            "icon": "🖨️",
            "category": "equipment",
            "description": "Монохромные копировально-множительные аппараты",
            "default_depreciation_years": 5,
            "default_maintenance_type": "toner_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "mono_mfp",
            "name": "Многофункциональное устройство (интегрированный офисный аппарат)/монохромное печатающее устройство (монохромный принтер)",
            "icon": "🖨️",
            "category": "equipment",
            "description": "МФУ (интегрированные офисные аппараты) и монохромные принтеры",
            "default_depreciation_years": 5,
            "default_maintenance_type": "toner_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "color_printer",
            "name": "Полноцветное печатающее устройство (цветной) принтер",
            "icon": "🖨️",
            "category": "equipment",
            "description": "Цветные печатающие устройства",
            "default_depreciation_years": 5,
            "default_maintenance_type": "toner_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "matrix_printer",
            "name": "Специальный (матричный) принтер",
            "icon": "🖨️",
            "category": "equipment",
            "description": "Специальные матричные принтеры",
            "default_depreciation_years": 5,
            "default_maintenance_type": "ribbon_replacement",
            "maintenance_interval_months": 6,
        },
        {
            "code": "ups",
            "name": "Источник бесперебойного питания",
            "icon": "🔋",
            "category": "engineering",
            "description": "Источники бесперебойного питания (ИБП)",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "paper_shredder",
            "name": "Бумагоуничтожающая машина",
            "icon": "🗑️",
            "category": "equipment",
            "description": "Шредеры и бумагоуничтожающие машины",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "scanner",
            "name": "Сканер",
            "icon": "📄",
            "category": "equipment",
            "description": "Сканеры документов",
            "default_depreciation_years": 5,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 12,
        },
        {
            "code": "laminator",
            "name": "Ламинатор",
            "icon": "📄",
            "category": "equipment",
            "description": "Ламинаторы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "binding_machine",
            "name": "Настольная переплетная машина (брошюратор)",
            "icon": "📚",
            "category": "equipment",
            "description": "Настольные переплётные машины (брошюраторы)",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "digital_video_camera",
            "name": "Видеокамера цифровая",
            "icon": "📹",
            "category": "equipment",
            "description": "Цифровые видеокамеры",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "tv",
            "name": "Телевизор",
            "icon": "📺",
            "category": "equipment",
            "description": "Телевизоры",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "video_player",
            "name": "Видеопроигрыватель",
            "icon": "📼",
            "category": "equipment",
            "description": "Видеопроигрыватели",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "digital_photo_camera",
            "name": "Фотоаппарат цифровой",
            "icon": "📷",
            "category": "equipment",
            "description": "Цифровые фотоаппараты",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "fingerprint_stationary_complex",
            "name": "Стационарный комплекс для регистрации и оперативной проверки иностранных граждан по дактилоскопической информации и фотоизображениям",
            "icon": "🖐️",
            "category": "security",
            "description": "Стационарные дактилоскопические комплексы регистрации и проверки иностранных граждан",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "fingerprint_portable_complex",
            "name": "Переносной комплекс для регистрации и оперативной проверки лиц по дактилоскопической информации и фотоизображениям",
            "icon": "🖐️",
            "category": "security",
            "description": "Переносные дактилоскопические комплексы регистрации и проверки лиц",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "document_reader",
            "name": "Считыватель документов",
            "icon": "🪪",
            "category": "security",
            "description": "Считыватели документов",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "electronic_fingerprint_tech",
            "name": "Техника для электронной дактилоскопии",
            "icon": "🖐️",
            "category": "security",
            "description": "Технические средства электронной дактилоскопии",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "signature_tablet",
            "name": "Планшетное устройство ввода электронной подписи (графический планшет)",
            "icon": "✍️",
            "category": "digital",
            "description": "Планшетные устройства ввода электронной подписи (графические планшеты)",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 6,
        },
        {
            "code": "certified_storage",
            "name": "Внешние запоминающие устройства",
            "icon": "💾",
            "category": "digital",
            "description": "Внешние запоминающие устройства",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "document_verifier",
            "name": "Устройство для проверки документов",
            "icon": "🔍",
            "category": "security",
            "description": "Устройства для проверки документов",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "photo_cutter",
            "name": "Штамп для вырубки фотографий",
            "icon": "📷",
            "category": "equipment",
            "description": "Штампы для вырубки фотографий",
            "default_depreciation_years": 3,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "metal_detector_frame",
            "name": "Стационарный рамочный металлодетектор",
            "icon": "🚪",
            "category": "security",
            "description": "Стационарные рамочные металлодетекторы",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "queue_management_system",
            "name": "Система управления электронной очередью",
            "icon": "🎫",
            "category": "it",
            "description": "Системы управления электронной очередью",
            "default_depreciation_years": 5,
            "default_maintenance_type": "software_update",
            "maintenance_interval_months": 6,
        },
        {
            "code": "vehicle_video_complex",
            "name": "Аппаратно-программный комплекс видеонаблюдения для фиксации дорожной обстановки, аудио- и видео-записи внутри автомобиля",
            "icon": "🚔",
            "category": "security",
            "description": "Аппаратно-программные комплексы видеонаблюдения в автомобиле",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "wearable_dvr",
            "name": "Видеорегистратор носимый",
            "icon": "🎥",
            "category": "security",
            "description": "Носимые видеорегистраторы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "desk_two_pedestal",
            "name": "Стол двухтумбовый",
            "icon": "🪑",
            "category": "office",
            "description": "Двухтумбовые письменные столы",
            "default_depreciation_years": 15,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "conference_table",
            "name": "Стол для заседаний",
            "icon": "🪑",
            "category": "office",
            "description": "Столы для заседаний и совещаний",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "side_table",
            "name": "Стол приставной",
            "icon": "🪑",
            "category": "office",
            "description": "Приставные столы",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "computer_table",
            "name": "Стол для компьютера",
            "icon": "🪑",
            "category": "office",
            "description": "Столы для компьютера",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "phone_table",
            "name": "Стол для телефонов",
            "icon": "🪑",
            "category": "office",
            "description": "Столы для телефонов",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "water_table",
            "name": "Стол для питьевого прибора",
            "icon": "🪑",
            "category": "office",
            "description": "Столы для питьевого прибора",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "office_chair",
            "name": "Кресло рабочее",
            "icon": "🪑",
            "category": "office",
            "description": "Рабочие кресла",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "chairs",
            "name": "Стулья",
            "icon": "🪑",
            "category": "office",
            "description": "Стулья",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "wardrobe",
            "name": "Шкаф платяной",
            "icon": "🚪",
            "category": "office",
            "description": "Платяные шкафы",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "bookcase",
            "name": "Шкаф книжный",
            "icon": "📚",
            "category": "office",
            "description": "Книжные шкафы",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "metal_cabinet",
            "name": "Шкаф металлический",
            "icon": "🗄️",
            "category": "office",
            "description": "Металлические шкафы",
            "default_depreciation_years": 20,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "soft_furniture_set",
            "name": "Набор мягкой мебели",
            "icon": "🛋️",
            "category": "office",
            "description": "Наборы мягкой мебели (диваны, кресла)",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "refrigerator",
            "name": "Холодильник",
            "icon": "🧊",
            "category": "appliances",
            "description": "Холодильники",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "carafe",
            "name": "Графин (кувшин)",
            "icon": "🫗",
            "category": "general",
            "description": "Графины и кувшины",
            "default_depreciation_years": 3,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 0,
        },
        {
            "code": "glasses",
            "name": "Стаканы",
            "icon": "🥛",
            "category": "general",
            "description": "Стаканы",
            "default_depreciation_years": 3,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 0,
        },
        {
            "code": "fan_conditioner",
            "name": "Вентилятор (кондиционер)",
            "icon": "🌀",
            "category": "appliances",
            "description": "Вентиляторы и кондиционеры",
            "default_depreciation_years": 10,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "desk_one_pedestal",
            "name": "Стол однотумбовый",
            "icon": "🪑",
            "category": "office",
            "description": "Однотумбовые письменные столы",
            "default_depreciation_years": 15,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "metal_cabinet_two_cell",
            "name": "Шкаф металлический 2 ячеечный",
            "icon": "🗄️",
            "category": "office",
            "description": "Металлические шкафы с двумя ячейками",
            "default_depreciation_years": 20,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "records_archive",
            "name": "Архив для хранения учетных дел",
            "icon": "🗂️",
            "category": "office",
            "description": "Архивы для хранения учётных дел",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "stationary_shelving",
            "name": "Стеллаж (стационарный)",
            "icon": "📚",
            "category": "office",
            "description": "Стационарные стеллажи",
            "default_depreciation_years": 20,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "wall_clock",
            "name": "Часы настенные",
            "icon": "🕐",
            "category": "general",
            "description": "Настенные часы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "info_stand_large",
            "name": "Стенд для документации большой",
            "icon": "📋",
            "category": "office",
            "description": "Большие стенды для документации",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "info_stand_small",
            "name": "Стенд для документации малый",
            "icon": "📋",
            "category": "office",
            "description": "Малые стенды для документации",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "info_sign",
            "name": "Информационная табличка",
            "icon": "🪧",
            "category": "general",
            "description": "Информационные таблички",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "desktop_demo_system",
            "name": "Информационная настольная демонстрационная система",
            "icon": "🖥️",
            "category": "office",
            "description": "Информационные настольные демонстрационные системы",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "water_cooler",
            "name": "Кулер",
            "icon": "💧",
            "category": "appliances",
            "description": "Кулеры для воды",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "booklet_stand",
            "name": "Стойка для информационных буклетов (до 10 ячеек)",
            "icon": "📑",
            "category": "office",
            "description": "Стойки для информационных буклетов (до 10 ячеек)",
            "default_depreciation_years": 7,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "waste_basket",
            "name": "Корзина для мусора",
            "icon": "🗑️",
            "category": "general",
            "description": "Корзины для мусора",
            "default_depreciation_years": 3,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 0,
        },
        {
            "code": "electric_heater",
            "name": "Электрообогреватель",
            "icon": "🔥",
            "category": "appliances",
            "description": "Электрообогреватели",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "air_conditioner",
            "name": "Кондиционер",
            "icon": "❄️",
            "category": "appliances",
            "description": "Кондиционеры",
            "default_depreciation_years": 10,
            "default_maintenance_type": "cleaning",
            "maintenance_interval_months": 6,
        },
        {
            "code": "blinds",
            "name": "Жалюзи или полузанавески",
            "icon": "🪟",
            "category": "building",
            "description": "Жалюзи и полузанавески",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "safe",
            "name": "Сейф (для документов строгой учёты, бланков)",
            "icon": "🔐",
            "category": "office",
            "description": "Сейфы для документов строгой учёты и бланков",
            "default_depreciation_years": 20,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "stamps",
            "name": "Штампы печати",
            "icon": "🔖",
            "category": "office",
            "description": "Штампы печати организаций и подразделений",
            "default_depreciation_years": 3,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "office_cabinet",
            "name": "Шкаф канцелярский (деревянный)",
            "icon": "🗄️",
            "category": "office",
            "description": "Деревянные канцелярские шкафы",
            "default_depreciation_years": 15,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "coat_rack",
            "name": "Вешалка напольная / гардеробная стойка",
            "icon": "🧥",
            "category": "office",
            "description": "Напольные вешалки и гардеробные стойки",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 24,
        },
        {
            "code": "reception_table",
            "name": "Стол для приёма граждан (стойка приёма)",
            "icon": "🪑",
            "category": "office",
            "description": "Столы и стойки для приёма граждан",
            "default_depreciation_years": 15,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "projection_equipment",
            "name": "Проекционное оборудование (панель/проектор для совещаний)",
            "icon": "📽️",
            "category": "equipment",
            "description": "Проекторы и панели для совещаний",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "turnstile",
            "name": "Турникет/ограждение зала обслуживания",
            "icon": "🚧",
            "category": "security",
            "description": "Турникеты и ограждения залов обслуживания",
            "default_depreciation_years": 10,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
        {
            "code": "other",
            "name": "Прочее",
            "icon": "📋",
            "category": "general",
            "description": "Оборудование и активы, не вошедшие в другие категории",
            "default_depreciation_years": 5,
            "default_maintenance_type": "inspection",
            "maintenance_interval_months": 12,
        },
    ]

    existing_names = {
        _normalize_type_name(t.name)
        for t in db.query(AssetTypeConfig).all()
        if t.name
    }

    for type_data in default_types:
        existing = db.query(AssetTypeConfig).filter_by(code=type_data["code"]).first()
        if existing:
            for key, value in type_data.items():
                setattr(existing, key, value)
            # Устанавливаем категории фотографий по умолчанию для типа
            if not existing.get_photo_categories():
                code = type_data["code"]
                default_cats = DEFAULT_PHOTO_CATEGORIES_BY_TYPE.get(code, DEFAULT_PHOTO_CATEGORIES)
                existing.set_photo_categories(default_cats)
        else:
            # Не создаём дубль, если тип с таким названием уже есть в БД
            # (например, был добавлен вручную с другим кодом).
            normalized_name = _normalize_type_name(type_data["name"])
            if normalized_name in existing_names:
                continue
            # Создаём новый тип с категориями фотографий
            type_obj = AssetTypeConfig(**type_data)
            code = type_data["code"]
            default_cats = DEFAULT_PHOTO_CATEGORIES_BY_TYPE.get(code, DEFAULT_PHOTO_CATEGORIES)
            type_obj.set_photo_categories(default_cats)
            db.add(type_obj)
            existing_names.add(normalized_name)

    _merge_deprecated_types(db)
    db.commit()


