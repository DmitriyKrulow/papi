# src/main.py
import os
import logging
import sys
from datetime import datetime

print("=== MAIN MODULE IMPORTING ===", flush=True)
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, HTMLResponse, RedirectResponse

print("=== FASTAPI IMPORTED ===", flush=True)

from src.infrastructure.db.init_db import init_db, get_or_create_admin, run_migrations
from src.infrastructure.db.session import SessionLocal
from src.infrastructure.db.models.asset_type_config import seed_asset_types
from src.core.services.notification_scheduler import NotificationScheduler
import logging

logging.basicConfig(level=logging.INFO, stream=sys.stdout, format='%(asctime)s %(levelname)s %(name)s %(message)s')
logger = logging.getLogger(__name__)

# Создаем необходимые папки
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "uploads")
os.makedirs(os.path.join(UPLOAD_DIR, "documents"), exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "reports"), exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "inventory"), exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "asset_photos"), exist_ok=True)

app = FastAPI(
    title="PAPI Backend",
    description="""
    ## PAPI — Система управления активами
    
    Полнофункциональная система управления активами с поддержкой:
    
    - **RFID-сканирование** — пассивное сканирование помещений, приёмка, перемещение
    - **Адресное хранение** — иерархия стеллажей, полок, ячеек
    - **Система МОЛ** — передача/возврат активов между сотрудниками
    - **Аналитика** — тренды поломок, расхождения, рекомендации по закупкам
    - **Списание** — дисциплина списания с немедленным отражением выбытия
    - **Календарь инвентаризаций** — выборочная проверка по помещениям
    - **Ежемесячная сверка** — reconciliation с бухгалтерией
    - **Нормативные документы** — оснащение, должностные обязанности, ответственность
    
    ### Авторизация
    
    #### JWT Token (для веб-интерфейса)
    ```
    Authorization: Bearer <token>
    ```
    
    #### API Key (для RFID-сканера)
    ```
    X-API-Key: rfid_abc123def456...
    ```
    
    ### Основные endpoints
    
    | Category | Base Path |
    |----------|-----------|
    | Assets | `/api/assets` |
    | RFID | `/api/rfid` |
    | Handovers | `/api/handovers` |
    | Storage | `/api/storage-addresses` |
    | Analytics | `/api/analytics` |
    | Disposal | `/api/disposal` |
    | Schedule | `/api/inventory-schedule` |
    | Reconciliation | `/api/reconciliation` |
    | Regulatory | `/api/regulatory` |
    | Inventory | `/api/inventory-checks` |
    | Marking | `/api/marking` |
    | Audit | `/api/audit` |
    
    ### Документация
    
    - **Swagger UI:** `/docs`
    - **ReDoc:** `/redoc`
    - **OpenAPI JSON:** `/openapi.json`
    """,
    version="2.0.0",
    contact={
        "name": "PAPI Support",
        "url": "https://papi.local",
    },
    license_info={
        "name": "Proprietary",
    },
    redirect_slashes=True,
)


@app.get("/", tags=["root"])
async def root():
    """Корневой endpoint — редирект на документацию API."""
    return RedirectResponse(url="/docs")


@app.get("/api/db-check")
def db_check():
    try:
        from sqlalchemy import text
        from src.infrastructure.db.session import SessionLocal, engine
        db = SessionLocal()
        result = db.execute(text("SELECT current_database(), current_user, version()")).fetchone()
        db.close()
        return {
            "status": "connected",
            "database": result[0] if result else "unknown",
            "user": result[1] if result else "unknown",
            "version": str(result[2])[:60] if result else "unknown",
        }
    except Exception as e:
        return {"status": "disconnected", "error": str(e)}


@app.get("/health")
def health_check():
    """Общий endpoint здоровья приложения (для load balancer и мониторинга)."""
    try:
        from sqlalchemy import text
        from src.infrastructure.db.session import SessionLocal
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        db.close()
        db_status = "ok"
    except Exception:
        db_status = "error"
    
    return {
        "status": "healthy" if db_status == "ok" else "degraded",
        "database": db_status,
        "timestamp": datetime.now().isoformat(),
    }


def seed_notification_templates(db):
    """Создать шаблоны уведомлений по умолчанию"""
    from src.infrastructure.db.models.notification_template import NotificationTemplate
    
    templates = [
        {
            "key": "inventory_started",
            "name": "Инвентаризация начата",
            "title_template": "📋 Начата инвентаризация: {check_name}",
            "message_template": "Начата инвентаризация «{check_name}». Пожалуйста, проверьте наличие вашего имущества.\n\nНайдено: {found}\nОтсутствует: {missing}",
            "type": "inventory",
        },
        {
            "key": "inventory_completed",
            "name": "Инвентаризация завершена",
            "title_template": "✅ Инвентаризация завершена: {check_name}",
            "message_template": "Инвентаризация «{check_name}» завершена.\n\nИтого активов: {total}\nНайдено: {found}\nОтсутствует: {missing}",
            "type": "inventory",
        },
        {
            "key": "repair_created",
            "name": "Заявка на ремонт создана",
            "title_template": "🔧 Новая заявка на ремонт: {repair_id}",
            "message_template": "Создана заявка на ремонт актива «{asset_name}».\n\nЗаявка #{repair_id}\nСтатус: {status}",
            "type": "repair",
        },
        {
            "key": "manual",
            "name": "Ручное уведомление",
            "title_template": "📢 Уведомление",
            "message_template": "{message}",
            "type": "general",
        },
    ]
    
    for tpl in templates:
        existing = db.query(NotificationTemplate).filter(
            NotificationTemplate.key == tpl["key"]
        ).first()
        if not existing:
            db.add(NotificationTemplate(**tpl))
    
    db.commit()


def seed_notification_settings(db):
    """Создать настройки уведомлений по умолчанию"""
    from src.infrastructure.db.models.notification_settings import NotificationSettings
    
    if not db.query(NotificationSettings).first():
        db.add(NotificationSettings())
        db.commit()


@app.on_event("startup")
def startup_event():
    """Запуск при старте приложения."""
    global notification_scheduler
    
    print("=== STARTUP EVENT STARTING ===", flush=True)
    logger.info("=== Startup sequence starting ===")
    
    # 1. Применяем миграции БД (защитный механизм — авто-применение alembic)
    try:
        print("  [1/5] Running migrations...", flush=True)
        run_migrations()
        logger.info("Migrations completed successfully")
        print("  [1/5] OK", flush=True)
    except Exception as e:
        logger.error(f"Migrations failed: {e}", exc_info=True)
        print(f"  [1/5] FAILED: {e}", flush=True)
    
    # 2. Обновляем схему SQLAlchemy ПОСЛЕ миграций — чтобы модели видели новые колонки
    try:
        print("  [1.5/5] Refreshing SQLAlchemy schema cache...", flush=True)
        _refresh_schema_cache()
        logger.info("Schema cache refreshed")
        print("  [1.5/5] OK", flush=True)
    except Exception as e:
        logger.warning(f"Schema refresh failed (non-critical): {e}")
        print(f"  [1.5/5] WARNING: {e}", flush=True)
    
    # 2.5. Регистрируем роутеры — ПОСЛЕ миграций и refresh схемы
    try:
        print("  [1.7/5] Registering routers...", flush=True)
        register_routers()
        logger.info("Routers registered")
        print("  [1.7/5] OK", flush=True)
    except Exception as e:
        logger.error(f"Router registration failed: {e}", exc_info=True)
        print(f"  [1.7/5] FAILED: {e}", flush=True)
    
    # 3. Инициализируем таблицы и админа
    try:
        print("  [2/5] init_db...", flush=True)
        init_db()
        logger.info("init_db() completed")
        print("  [2/5] OK", flush=True)
    except Exception as e:
        logger.error(f"init_db() failed: {e}", exc_info=True)
        print(f"  [2/5] FAILED: {e}", flush=True)
    
    try:
        print("  [3/5] get_or_create_admin...", flush=True)
        get_or_create_admin()
        logger.info("get_or_create_admin() completed")
        print("  [3/5] OK", flush=True)
    except Exception as e:
        logger.error(f"get_or_create_admin() failed: {e}", exc_info=True)
        print(f"  [3/5] FAILED: {e}", flush=True)
    
    try:
        print("  [4/5] seed data...", flush=True)
        db = SessionLocal()
        seed_asset_types(db)
        seed_notification_templates(db)
        seed_notification_settings(db)
        db.close()
        logger.info("Seed data completed")
        print("  [4/5] OK", flush=True)
    except Exception as e:
        logger.warning(f"Could not seed data: {e}", exc_info=True)
        print(f"  [4/5] WARNING: {e}", flush=True)
    
    # Запуск планировщика уведомлений
    try:
        print("  [5/5] Notification scheduler...", flush=True)
        notification_scheduler = NotificationScheduler(interval_seconds=3600)  # 1 час
        notification_scheduler.start()
        logger.info("Notification scheduler started")
        print("  [5/5] Scheduler OK", flush=True)
        
        # Запускаем генерацию уведомлений при старте
        try:
            results = notification_scheduler.run_once()
            total = sum(results.values())
            if total > 0:
                logger.info(f"Startup notification generation: {total} notifications created")
        except Exception as e:
            logger.error(f"Failed to generate notifications at startup: {e}", exc_info=True)
            print(f"  [5/5] Scheduler run_once error: {e}", flush=True)
    except Exception as e:
        logger.error(f"Notification scheduler failed: {e}", exc_info=True)
        print(f"  [5/5] Scheduler FAILED: {e}", flush=True)
    
    print("=== STARTUP EVENT COMPLETE ===", flush=True)
    logger.info("=== Application started successfully ===")


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    logger.error(f"Validation error: {exc.errors()}")
    return JSONResponse(status_code=422, content={"detail": exc.errors()})

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Global exception: {exc}", exc_info=True)
    return JSONResponse(status_code=500, content={"detail": str(exc)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://localhost:80", "http://localhost:5173", "https://localhost", "https://localhost:443"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_request(request: Request, call_next):
    import logging
    logger = logging.getLogger(__name__)
    
    # Обрабатываем preflight OPTIONS запросы
    if request.method == "OPTIONS":
        response = JSONResponse(status_code=200, content={"detail": "OK"})
        response.headers['Access-Control-Allow-Origin'] = 'http://localhost:5173'
        response.headers['Access-Control-Allow-Credentials'] = 'true'
        response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, PATCH, OPTIONS'
        response.headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        response.headers['Access-Control-Expose-Headers'] = 'Authorization'
        return response
    
    logger.info(f"[Request] {request.method} {request.url.path}")
    headers_dict = dict(request.headers)
    logger.info(f"[Request] Headers: {headers_dict}")
    content_type = headers_dict.get('content-type', '')
    logger.info(f"[Request] Content-Type: {content_type}")
    # Публичные endpoints не требуют авторизации
    public_paths = ("/docs", "/openapi.json", "/redoc", "/health", "/api/db-check")
    if 'authorization' not in headers_dict and not request.url.path.startswith(public_paths):
        logger.warning(f"[Request] No Authorization header for {request.url.path}")
    response = await call_next(request)
    return response


def _refresh_schema_cache():
    """Принудительно перечитываем ВСЕ таблицы из БД после миграций.
    
    SQLAlchemy кэширует схему при первом импорте модели.
    После миграций нужно обновить __table__ у всех моделей.
    """
    try:
        from sqlalchemy import MetaData, Table, inspect
        from src.infrastructure.db.session import SessionLocal, engine
        from src.infrastructure.db.models import Base
        import gc
        
        db = SessionLocal()
        bind = db.get_bind()
        
        # Отражаем ВСЕ таблицы из БД
        meta = MetaData()
        meta.reflect(bind=bind)
        
        # Обновляем __table__ у каждой модели
        for model_class in Base.__subclasses__():
            tablename = getattr(model_class, '__tablename__', None)
            if tablename and tablename in meta.tables:
                model_class.__table__ = meta.tables[tablename]
        
        db.close()
        
        # Инвалидируем кэш inspector
        inspector = inspect(bind)
        if hasattr(inspector, '_metadata'):
            inspector._metadata.clear()
        
        # Собираем мусор чтобы удалить старые объекты
        gc.collect()
        
        print(f"  [schema] Refreshed schema for all models", flush=True)
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"Schema refresh failed (non-critical): {e}")


def register_routers():
    """Регистрирует все API роутеры"""
    
    from src.presentation.http.routers.assets import router as assets_router
    from src.presentation.http.routers.asset_types import router as asset_types_router
    from src.presentation.http.routers.maintenance_events import router as maintenance_events_router
    from src.presentation.http.routers.placements import router as placements_router
    from src.presentation.http.routers.employees import router as employees_router
    from src.presentation.http.routers.placement_assignments import router as placement_assignments_router
    from src.presentation.http.routers.asset_documents import router as asset_documents_router
    from src.presentation.http.routers.inventory_checks import router as inventory_checks_router
    from src.presentation.http.routers.marking import router as marking_router
    from src.presentation.http.routers.password_reset import public_router as password_reset_public_router
    from src.presentation.http.routers.password_reset import admin_router as password_reset_admin_router
    from src.presentation.http.routers.notifications import router as notifications_router
    from src.presentation.http.routers.notification_settings import router as notification_settings_router
    from src.presentation.http.routers.system_settings import router as system_settings_router
    from src.presentation.http.routers.audit import router as audit_router
    from src.presentation.http.routers.data_export import router as data_export_router
    from src.presentation.http.routers.rfid import router as rfid_router
    from src.presentation.http.routers.rfid_keys import router as rfid_keys_router
    from src.presentation.http.routers.rfid_1c import router as rfid_1c_router
    from src.presentation.http.routers.handovers import router as handovers_router
    from src.presentation.http.routers.storage_addresses import router as storage_addresses_router
    from src.presentation.http.routers.analytics import router as analytics_router
    from src.presentation.http.routers.disposal import router as disposal_router
    from src.presentation.http.routers.inventory_schedule import router as inventory_schedule_router
    from src.presentation.http.routers.reconciliation import router as reconciliation_router
    from src.presentation.http.routers.regulatory_documents import router as regulatory_documents_router
    from src.presentation.http.routers.transfer_acts import router as transfer_acts_router
    from src.presentation.http.routers.asset_units import router as asset_units_router
    from src.presentation.http.routers.asset_split import router as asset_split_router
    from src.presentation.http.routers.norms import router as norms_router
    from src.presentation.http.routers.email_verification import router as email_verification_router
    from src.presentation.http.routers.admin_import import router as admin_import_router
    from src.presentation.http.routers.assets_export import router as assets_export_router
    from src.presentation.http.routers.assets_restore import router as assets_restore_router
    from src.presentation.http.routers.users import router as users_router
    from src.presentation.http.routers.auth import router as auth_router
    from src.presentation.http.routers.repairs import router as repairs_router
    from src.presentation.http.routers.documents import router as documents_router
    from src.presentation.http.routers.asset_photos import router as asset_photos_router
    from src.presentation.http.routers.reports import router as reports_router
    from src.presentation.http.routers.admin import router as admin_router
    from src.presentation.http.routers.inventory_import import router as inventory_import_router

    app.include_router(admin_import_router, prefix="/api")
    app.include_router(assets_router, prefix="/api")
    app.include_router(assets_export_router)
    app.include_router(assets_restore_router)
    app.include_router(data_export_router)
    app.include_router(users_router, prefix="/api")
    app.include_router(auth_router, prefix="/api")
    app.include_router(repairs_router, prefix="/api")
    app.include_router(documents_router, prefix="/api")
    app.include_router(asset_photos_router, prefix="/api")
    app.include_router(reports_router, prefix="/api")
    app.include_router(admin_router, prefix="/api")
    app.include_router(asset_types_router, prefix="/api")
    app.include_router(maintenance_events_router, prefix="/api")
    app.include_router(placements_router, prefix="/api")
    app.include_router(employees_router, prefix="/api")
    app.include_router(placement_assignments_router, prefix="/api")
    app.include_router(asset_documents_router, prefix="/api")
    app.include_router(inventory_checks_router, prefix="/api")
    app.include_router(marking_router, prefix="/api")
    app.include_router(password_reset_public_router, prefix="/api")
    app.include_router(password_reset_admin_router, prefix="/api")
    app.include_router(notifications_router, prefix="/api")
    app.include_router(notification_settings_router, prefix="/api")
    app.include_router(system_settings_router, prefix="/api")
    app.include_router(audit_router)
    app.include_router(rfid_router)
    app.include_router(rfid_keys_router)
    app.include_router(rfid_1c_router)
    app.include_router(handovers_router)
    app.include_router(storage_addresses_router)
    app.include_router(analytics_router)
    app.include_router(disposal_router)
    app.include_router(inventory_schedule_router)
    app.include_router(reconciliation_router)
    app.include_router(regulatory_documents_router)
    app.include_router(transfer_acts_router, prefix="/api")
    app.include_router(asset_units_router, prefix="/api")
    app.include_router(asset_split_router, prefix="/api")
    app.include_router(norms_router, prefix="/api")
    app.include_router(email_verification_router, prefix="/api")


# НЕ регистрируем роутеры при импорте — делаем это в startup_event()
# после применения миграций, чтобы SQLAlchemy увидел актуальную схему