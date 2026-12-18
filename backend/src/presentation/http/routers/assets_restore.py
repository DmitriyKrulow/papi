# backend/src/presentation/http/routers/assets_restore.py
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from openpyxl import load_workbook
from io import BytesIO
from datetime import datetime
from decimal import Decimal

from src.infrastructure.db.init_db import get_db
from src.infrastructure.db.models.asset import Asset
from src.infrastructure.db.models.user import User
from src.presentation.http.dependencies.auth import get_current_admin

router = APIRouter(prefix="/api/admin/assets", tags=["assets-restore"])


@router.post("/restore-from-excel")
async def restore_assets_from_excel(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin),
):
    """
    Обновить активы из Excel файла (формат экспорта).
    Существующие активы обновляются по инв. номеру, новые — создаются.
    Другие таблицы не затрагиваются.
    
    Формат файла — результат экспорта с вкладки "Экспорт" на странице активов.
    """
    try:
        # Читаем сырое тело запроса как байты
        body = await request.body()
        if not body:
            raise HTTPException(status_code=400, detail="Файл не передан")
        
        wb = load_workbook(filename=BytesIO(body))
        ws = wb.active
        
        # Читаем заголовки из первой строки
        headers = []
        for cell in ws[1]:
            headers.append(str(cell.value).strip() if cell.value else '')
        
        # Пропускаем пустые строки в начале
        data_rows = []
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row and any(v is not None for v in row):
                data_rows.append(row)
        
        if not data_rows:
            raise HTTPException(status_code=400, detail="Файл не содержит данных")
        
        updated_count = 0
        created_count = 0
        errors = []
        
        for idx, row in enumerate(data_rows, start=2):
            try:
                # Создаём словарь из заголовков и данных строки
                row_data = {}
                for h, v in zip(headers, row):
                    row_data[h] = v
                
                # Ищем нужные колонки по разным возможным названиям
                inv_number = str(row_data.get('Инв. номер', '') or row_data.get('Инв.номер', '') or '')
                name = str(row_data.get('Название', '') or '')
                
                if not inv_number or not name:
                    errors.append(f"Строка {idx}: пропущена (нет инв. номера или названия)")
                    continue
                
                # Парсим данные
                purchase_price = None
                val = row_data.get('Стоимость', 0)
                if val:
                    try:
                        purchase_price = Decimal(str(float(val)))
                    except:
                        pass
                
                quantity = 1
                val = row_data.get('Количество', 1)
                if val:
                    try:
                        quantity = int(float(val))
                    except:
                        pass
                
                asset_status = 'active'
                status_val = row_data.get('Статус', '')
                if status_val:
                    status_map = {
                        'активен': 'active',
                        'active': 'active',
                        'на ремонте': 'maintenance',
                        'maintenance': 'maintenance',
                        'в резерве': 'reserved',
                        'reserved': 'reserved',
                        'списан': 'written_off',
                        'written_off': 'written_off',
                        'утерян': 'lost',
                        'lost': 'lost',
                    }
                    asset_status = status_map.get(str(status_val).strip().lower(), 'active')
                
                # Парсим дату постановки на учет
                commissioning_date_str = str(row_data.get('Дата постановки на учет', '') or '')
                commissioning_date = None
                if commissioning_date_str:
                    try:
                        parts = commissioning_date_str.split('.')
                        if len(parts) == 3:
                            commissioning_date = datetime(int(parts[2]), int(parts[1]), int(parts[0])).date()
                    except:
                        pass
                
                # Вычисляем depreciation_years из даты окончания полезного срока
                end_use_date_str = str(row_data.get('Дата окончания полезного срока эксплуатации', '') or '')
                depreciation_years = None
                if end_use_date_str and commissioning_date:
                    try:
                        parts = end_use_date_str.split('.')
                        if len(parts) == 3:
                            end_date = datetime(int(parts[2]), int(parts[1]), int(parts[0]))
                            diff_years = end_date.year - commissioning_date.year
                            if diff_years > 0:
                                depreciation_years = diff_years
                    except:
                        pass
                
                # Ищем существующий актив
                existing = db.query(Asset).filter(
                    Asset.inventory_number == inv_number
                ).first()
                
                if existing:
                    # Обновляем существующий актив
                    existing.name = name
                    existing.asset_type = str(row_data.get('Тип', '') or '') or None
                    existing.status = asset_status
                    existing.purchase_price = purchase_price
                    existing.current_value = purchase_price
                    existing.quantity = quantity
                    existing.location_address = str(row_data.get('Расположение', '') or '') or None
                    existing.responsible_person = str(row_data.get('Кому выдан', '') or '') or None
                    existing.department_code = str(row_data.get('Подразделение', '') or '') or None
                    
                    if commissioning_date:
                        existing.commissioning_date = commissioning_date
                    if depreciation_years:
                        existing.depreciation_years = depreciation_years
                    
                    updated_count += 1
                else:
                    # Создаём новый актив
                    asset = Asset(
                        inventory_number=inv_number,
                        name=name,
                        description=str(row_data.get('Описание', '') or '') or None,
                        model=str(row_data.get('Модель', '') or '') or None,
                        asset_type=str(row_data.get('Тип', '') or '') or None,
                        status=asset_status,
                        purchase_price=purchase_price,
                        current_value=purchase_price,
                        quantity=quantity,
                        department_code=str(row_data.get('Подразделение', '') or '') or None,
                        responsible_person=str(row_data.get('Кому выдан', '') or '') or None,
                        location_address=str(row_data.get('Расположение', '') or '') or None,
                        manufacturer_code=str(row_data.get('Код производителя', '') or '') or None,
                        manufacturer_name=str(row_data.get('Производитель', '') or '') or None,
                        commissioning_date=commissioning_date,
                        depreciation_years=depreciation_years,
                        is_active=True,
                        created_at=datetime.now(),
                        updated_at=datetime.now(),
                    )
                    
                    db.add(asset)
                    created_count += 1
                
            except Exception as e:
                errors.append(f"Строка {idx}: ошибка - {str(e)}")
                continue
        
        db.commit()
        
        return {
            "message": f"Активы обновлены: обновлено {updated_count}, создано {created_count}",
            "updated": updated_count,
            "created": created_count,
            "errors": errors[:10],
        }
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
