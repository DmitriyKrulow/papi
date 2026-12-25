// frontend/src/types/index.ts

// ========== Активы ==========
export interface AssetTypeConfig {
  code: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  default_depreciation_years: number;
  default_maintenance_type?: string;
  maintenance_interval_months?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceEvent {
  id: number;
  asset_id: number;
  event_type: string;
  event_date: string;
  description?: string;
  cost?: number;
  performed_by?: string;
  next_event_date?: string;
  result?: string;
  document_number?: string;
  created_at: string;
}

export interface Asset {
  id: number;
  inventory_number: string;
  name: string;
  description?: string;
  model?: string;
  asset_type?: string;
  status: 'active' | 'maintenance' | 'reserved' | 'decommissioned' | 'lost' | 'written_off';
  purchase_price?: number;
  current_value?: number;
  quantity?: number;
  department_code?: string;
  department_name?: string;
  responsible_person?: string;
  employee_name?: string;
  assigned_employee_id?: number;
  employee_id?: number;
  location_address?: string;
  manufacturer_code?: string;
  manufacturer_name?: string;
  purchase_date?: string;
  commissioning_date?: string;
  warranty_expiry?: string;
  serial_number?: string;
  capacity?: number;
  power?: string;
  weight?: string;
  consumable_type?: string;
  crypto_wallet_address?: string;
  crypto_token_symbol?: string;
  depreciation_years?: number;
  next_maintenance_date?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  // Поля инвентаризации
  last_inventory_date?: string;
  last_inventory_by_id?: number;
  last_inventory_confirmed?: boolean;
  last_inventory_source?: 'manual' | 'rfid';
  // RFID
  rfid_tag?: string;
  // Адрес хранения
  storage_address_id?: number;
  storage_address_name?: string;
  warehouse_location_id?: number;
  warehouse_location_name?: string;
}

// ========== Складские локации ==========
export interface WarehouseLocation {
  id: number;
  room_id: number;
  room_name?: string;
  code?: string;
  name: string;
  description?: string;
  location_type: 'receiving' | 'storage' | 'shipping' | 'returns' | 'quarantine';
  capacity?: number;
  current_count: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  storage_addresses_count?: number;
  full_name?: string;
  by_level?: {
    rack?: { count: number; assets: number; capacity: number };
    shelf?: { count: number; assets: number; capacity: number };
    cell?: { count: number; assets: number; capacity: number };
  };
  total_assets?: number;
}

export interface WarehouseStats {
  room_id?: number;
  total_locations: number;
  total_storage_addresses: number;
  total_assets: number;
  by_type: Record<string, { count: number; total_capacity: number; total_assets: number }>;
}

// ========== Адресное хранение (стеллажи, полки, ячейки) ==========
export interface StorageAddress {
  id: number;
  name: string;
  code?: string;
  level: string; // building, floor, zone, aisle, rack, shelf, cell
  parent_id?: number;
  room_id?: number;
  room_name?: string;
  warehouse_location_id?: number;
  warehouse_location_name?: string;
  capacity?: number;
  current_count: number;
  children?: StorageAddress[];
  full_address?: string;
}

export interface WarehouseRoom {
  id: number;
  name: string;
  department_id: number;
  department_name: string;
  floor?: string;
  building?: string;
  room_type: string;
}

export interface WarehouseLocationItem {
  id: number;
  name: string;
  code?: string;
  location_type: string;
  description?: string;
  room_id: number;
  room_name: string;
  capacity?: number;
  current_count: number;
  storage_addresses_count: number;
  full_name?: string;
  by_level?: {
    rack?: { count: number; assets: number; capacity: number };
    shelf?: { count: number; assets: number; capacity: number };
    cell?: { count: number; assets: number; capacity: number };
  };
  total_assets?: number;
  assets?: Array<{
    id: number;
    inventory_number: string;
    name: string;
    model?: string;
    responsible_person?: string;
    storage_address_id?: number;
    full_address?: string;
  }>;
}

// ========== Пользователи ==========
export interface User {
  id: number;
  email: string;
  username: string;
  full_name?: string;
  phone?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ========== Заявки на ремонт ==========
export interface RepairRequest {
  id: number;
  asset_id: number;
  asset_name?: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'draft' | 'submitted' | 'approved' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
  created_by: number;
  creator_name?: string;
  created_at: string;
  assigned_to?: number;
  assigned_to_name?: string;
  estimated_cost?: number;
  actual_cost?: number;
  desired_completion_date?: string;
  deadline?: string;
  completion_notes?: string;
  rejection_reason?: string;
}

// ========== Подразделения (размещения) ==========
export interface Department {
  id: number;
  name: string;
  code: string;
  parent_id?: number;
  head?: string;
  phone?: string;
  email?: string;
  location?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DepartmentOption {
  id: number;
  name: string;
  code: string;
  location: string;
  full_name: string;
}

export interface Room {
  id: number;
  department_id: number;
  name: string;
  floor?: string;
  building?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

// ========== Сотрудники ==========
export interface Employee {
  id: number;
  first_name: string;
  last_name: string;
  middle_name?: string;
  full_name: string;
  position?: string;
  position_code?: string;
  phone?: string;
  email?: string;
  employee_number?: string;
  department_id?: number;
  department_name?: string;
  department_code?: string;
  room_id?: number | null;
  room_name?: string;
  room_full_name?: string;
  user_id?: number;
  username?: string;
  max_user_id?: string;
  hire_date?: string;
  termination_date?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface EmployeeOption {
  id: number;
  full_name: string;
  position: string;
  department_name: string;
  department_code: string;
}

// ========== Общие типы ==========
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

export interface ApiError {
  error: string;
  message: string;
  details?: Record<string, any>;
}

// ========== Статусы ==========
export const AssetStatusMap = {
  active: { label: 'Активен', color: 'green' },
  maintenance: { label: 'На ремонте', color: 'yellow' },
  reserved: { label: 'В резерве', color: 'blue' },
  decommissioned: { label: 'Выведен', color: 'gray' },
  lost: { label: 'Утерян', color: 'red' },
  written_off: { label: 'Списан', color: 'red' },
} as const;

export const RepairStatusMap = {
  draft: { label: 'Черновик', color: 'gray' },
  submitted: { label: 'Подана', color: 'blue' },
  approved: { label: 'Одобрена', color: 'green' },
  in_progress: { label: 'В работе', color: 'yellow' },
  completed: { label: 'Выполнена', color: 'green' },
  rejected: { label: 'Отклонена', color: 'red' },
  cancelled: { label: 'Отменена', color: 'gray' },
} as const;

export const PriorityMap = {
  low: { label: 'Низкий', color: 'gray' },
  medium: { label: 'Средний', color: 'blue' },
  high: { label: 'Высокий', color: 'orange' },
  urgent: { label: 'Срочный', color: 'red' },
} as const;

// ========== Типы активов ==========
export const AssetTypeNames: Record<string, { label: string; icon: string; color: string }> = {
  furniture: { label: 'Мебель', icon: '🪑', color: 'amber' },
  fire_extinguisher: { label: 'Огнетушители', icon: '🧯', color: 'red' },
  crypto_token: { label: 'Криптотокены', icon: '🔑', color: 'orange' },
  printer: { label: 'Принтеры', icon: '🖨️', color: 'blue' },
  computer: { label: 'Компьютеры', icon: '💻', color: 'gray' },
  consumables: { label: 'Расходники', icon: '📦', color: 'green' },
  ventilation: { label: 'Системы вентиляции и кондиционирования', icon: '❄️', color: 'cyan' },
  electrical: { label: 'Электрооборудование', icon: '⚡', color: 'yellow' },
  it_network: { label: 'Серверное оборудование', icon: '🖧', color: 'blue' },
  power_supply: { label: 'Источники питания', icon: '🔋', color: 'green' },
  security: { label: 'Системы безопасности', icon: '🛡️', color: 'red' },
  plumbing: { label: 'Сантехника и водоснабжение', icon: '🚿', color: 'blue' },
  doors_windows: { label: 'Окна и двери', icon: '🚪', color: 'amber' },
  tools: { label: 'Инструмент', icon: '🔧', color: 'orange' },
  appliances: { label: 'Электроприборы', icon: '🔌', color: 'blue' },
  multifunction: { label: 'МФУ и копировальная техника', icon: '🖥️', color: 'blue' },
  furniture_server: { label: 'Серверные стойки и шкафы', icon: '🗄️', color: 'gray' },
  furniture_storage: { label: 'Стеллажи и архивная мебель', icon: '📚', color: 'amber' },
  parking: { label: 'Инфраструктура парковки', icon: '🅿️', color: 'green' },
  communication: { label: 'Связь и телефония', icon: '📞', color: 'blue' },
  ops_communication_station: { label: 'Установка (станция, пульт) оперативной (административной) связи', icon: '📟', color: 'blue' },
  city_phone: { label: 'Телефон городской автоматической телефонной станции', icon: '☎️', color: 'blue' },
  departmental_phone: { label: 'Телефон ведомственной АТС', icon: '☎️', color: 'blue' },
  caller_id_device: { label: 'Устройство определения номера вызывающего абонента (телефон с Евро-АОН)', icon: '📞', color: 'blue' },
  fax: { label: 'Факсимильный аппарат (телефакс)', icon: '📠', color: 'blue' },
  voice_message_recorder: { label: 'Многофункциональный регистратор речевых сообщений', icon: '🎙️', color: 'blue' },
  video_audio_recording: { label: 'Средства видео- и аудиофиксации', icon: '🎥', color: 'red' },
  mobile_radio: { label: 'Радиостанция возимая', icon: '📻', color: 'blue' },
  portable_radio: { label: 'Радиостанция носимая', icon: '📻', color: 'blue' },
  cell_phone: { label: 'Телефон сотовой связи', icon: '📱', color: 'blue' },
  workstation: { label: 'Рабочая станция/рабочая станция, защищенная от утечки информации', icon: '🖥️', color: 'gray' },
  portable_computer: { label: 'Портативный компьютер', icon: '💻', color: 'gray' },
  es_key_media: { label: 'Носитель ключа электронной подписи', icon: '🔑', color: 'orange' },
  server: { label: 'Серверное оборудование', icon: '🖧', color: 'blue' },
  network_equipment: { label: 'Сетевое оборудование', icon: '🖧', color: 'blue' },
  internet_workstation: { label: 'Автоматизированное рабочее место для работы в сети Интернет', icon: '🌐', color: 'gray' },
  isod_mobile_device: { label: 'Мобильное устройство удаленного доступа к сервисам ИСОД МВД России', icon: '📲', color: 'gray' },
  mono_copier: { label: 'Монохромный копировально-множительный аппарат', icon: '🖨️', color: 'blue' },
  mono_mfp: { label: 'Многофункциональное устройство (интегрированный офисный аппарат)/монохромное печатающее устройство (монохромный принтер)', icon: '🖨️', color: 'blue' },
  color_printer: { label: 'Полноцветное печатающее устройство (цветной) принтер', icon: '🖨️', color: 'blue' },
  matrix_printer: { label: 'Специальный (матричный) принтер', icon: '🖨️', color: 'blue' },
  ups: { label: 'Источник бесперебойного питания', icon: '🔋', color: 'green' },
  paper_shredder: { label: 'Бумагоуничтожающая машина', icon: '🗑️', color: 'gray' },
  scanner: { label: 'Сканер', icon: '📄', color: 'blue' },
  laminator: { label: 'Ламинатор', icon: '📄', color: 'blue' },
  binding_machine: { label: 'Настольная переплетная машина (брошюратор)', icon: '📚', color: 'amber' },
  digital_video_camera: { label: 'Видеокамера цифровая', icon: '📹', color: 'gray' },
  tv: { label: 'Телевизор', icon: '📺', color: 'gray' },
  video_player: { label: 'Видеопроигрыватель', icon: '📼', color: 'gray' },
  digital_photo_camera: { label: 'Фотоаппарат цифровой', icon: '📷', color: 'gray' },
  fingerprint_stationary_complex: { label: 'Стационарный комплекс для регистрации и оперативной проверки иностранных граждан по дактилоскопической информации и фотоизображениям', icon: '🖐️', color: 'red' },
  fingerprint_portable_complex: { label: 'Переносной комплекс для регистрации и оперативной проверки лиц по дактилоскопической информации и фотоизображениям', icon: '🖐️', color: 'red' },
  document_reader: { label: 'Считыватель документов', icon: '🪪', color: 'red' },
  electronic_fingerprint_tech: { label: 'Техника для электронной дактилоскопии', icon: '🖐️', color: 'red' },
  signature_tablet: { label: 'Планшетное устройство ввода электронной подписи (графический планшет)', icon: '✍️', color: 'orange' },
  certified_storage: { label: 'Внешние запоминающие устройства', icon: '💾', color: 'orange' },
  document_verifier: { label: 'Устройство для проверки документов', icon: '🔍', color: 'red' },
  photo_cutter: { label: 'Штамп для вырубки фотографий', icon: '📷', color: 'gray' },
  metal_detector_frame: { label: 'Стационарный рамочный металлодетектор', icon: '🚪', color: 'red' },
  queue_management_system: { label: 'Система управления электронной очередью', icon: '🎫', color: 'blue' },
  vehicle_video_complex: { label: 'Аппаратно-программный комплекс видеонаблюдения для фиксации дорожной обстановки, аудио- и видео-записи внутри автомобиля', icon: '🚔', color: 'red' },
  wearable_dvr: { label: 'Видеорегистратор носимый', icon: '🎥', color: 'red' },
  desk_two_pedestal: { label: 'Стол двухтумбовый', icon: '🪑', color: 'amber' },
  conference_table: { label: 'Стол для заседаний', icon: '🪑', color: 'amber' },
  side_table: { label: 'Стол приставной', icon: '🪑', color: 'amber' },
  computer_table: { label: 'Стол для компьютера', icon: '🪑', color: 'amber' },
  phone_table: { label: 'Стол для телефонов', icon: '🪑', color: 'amber' },
  water_table: { label: 'Стол для питьевого прибора', icon: '🪑', color: 'amber' },
  office_chair: { label: 'Кресло рабочее', icon: '🪑', color: 'amber' },
  chairs: { label: 'Стулья', icon: '🪑', color: 'amber' },
  wardrobe: { label: 'Шкаф платяной', icon: '🚪', color: 'amber' },
  bookcase: { label: 'Шкаф книжный', icon: '📚', color: 'amber' },
  metal_cabinet: { label: 'Шкаф металлический', icon: '🗄️', color: 'amber' },
  soft_furniture_set: { label: 'Набор мягкой мебели', icon: '🛋️', color: 'amber' },
  refrigerator: { label: 'Холодильник', icon: '🧊', color: 'blue' },
  carafe: { label: 'Графин (кувшин)', icon: '🫗', color: 'gray' },
  glasses: { label: 'Стаканы', icon: '🥛', color: 'gray' },
  fan_conditioner: { label: 'Вентилятор (кондиционер)', icon: '🌀', color: 'cyan' },
  desk_one_pedestal: { label: 'Стол однотумбовый', icon: '🪑', color: 'amber' },
  metal_cabinet_two_cell: { label: 'Шкаф металлический 2 ячеечный', icon: '🗄️', color: 'amber' },
  records_archive: { label: 'Архив для хранения учетных дел', icon: '🗂️', color: 'amber' },
  stationary_shelving: { label: 'Стеллаж (стационарный)', icon: '📚', color: 'amber' },
  wall_clock: { label: 'Часы настенные', icon: '🕐', color: 'gray' },
  info_stand_large: { label: 'Стенд для документации большой', icon: '📋', color: 'amber' },
  info_stand_small: { label: 'Стенд для документации малый', icon: '📋', color: 'amber' },
  info_sign: { label: 'Информационная табличка', icon: '🪧', color: 'gray' },
  desktop_demo_system: { label: 'Информационная настольная демонстрационная система', icon: '🖥️', color: 'amber' },
  water_cooler: { label: 'Кулер', icon: '💧', color: 'blue' },
  booklet_stand: { label: 'Стойка для информационных буклетов (до 10 ячеек)', icon: '📑', color: 'amber' },
  waste_basket: { label: 'Корзина для мусора', icon: '🗑️', color: 'gray' },
  electric_heater: { label: 'Электрообогреватель', icon: '🔥', color: 'blue' },
  air_conditioner: { label: 'Кондиционер', icon: '❄️', color: 'cyan' },
  blinds: { label: 'Жалюзи или полузанавески', icon: '🪟', color: 'amber' },
  safe: { label: 'Сейф (для документов строгой учёты, бланков)', icon: '🔐', color: 'amber' },
  stamps: { label: 'Штампы печати', icon: '🔖', color: 'gray' },
  office_cabinet: { label: 'Шкаф канцелярский (деревянный)', icon: '🗄️', color: 'amber' },
  coat_rack: { label: 'Вешалка напольная / гардеробная стойка', icon: '🧥', color: 'amber' },
  reception_table: { label: 'Стол для приёма граждан (стойка приёма)', icon: '🪑', color: 'amber' },
  projection_equipment: { label: 'Проекционное оборудование (панель/проектор для совещаний)', icon: '📽️', color: 'blue' },
  turnstile: { label: 'Турникет/ограждение зала обслуживания', icon: '🚧', color: 'red' },
  ppe: { label: 'СИЗ и спецодежда', icon: '🦺', color: 'yellow' },
  gas_mask: { label: 'Противогаз', icon: '🥽', color: 'yellow' },
  other: { label: 'Прочее', icon: '📋', color: 'gray' },
};

export const MaintenanceEventTypes: Record<string, { label: string; icon: string }> = {
  cleaning: { label: 'Чистка', icon: '🧹' },
  refilling: { label: 'Заправка', icon: '💧' },
  toner_replacement: { label: 'Замена тонера', icon: '🖨️' },
  repair: { label: 'Ремонт', icon: '🔧' },
  inspection: { label: 'Инвентаризация', icon: '📋' },
  warranty_check: { label: 'Гарантийное обслуживание', icon: '🛡️' },
  battery_replacement: { label: 'Замена батареи', icon: '🔋' },
  software_update: { label: 'Обновление ПО', icon: '💾' },
  calibration: { label: 'Калибровка', icon: '🎯' },
};