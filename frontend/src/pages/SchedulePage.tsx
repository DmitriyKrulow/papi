import React, { useState, useEffect } from "react"
import { Trash2, AlertTriangle, XCircle, CheckCircle, Check, Plus } from "lucide-react"

interface ScheduleItem {
  id: number; name: string; scheduled_date: string; check_category: string; check_type: string;
  status: "scheduled" | "in_progress" | "completed" | "cancelled" | "overdue";
  target_type?: string; target_id?: number; target_name?: string; responsible_id?: number; responsible_name?: string; comment?: string;
}

interface CalendarData { calendar: Record<string, ScheduleItem[]>; total: number; }
interface UpcomingCheck { id: number; name: string; target_name?: string; scheduled_date: string; days_until: number; responsible_id?: number; }
interface ScheduleStats { scheduled: number; in_progress: number; completed: number; overdue: number; rooms_checked_last_6_months: number; total_rooms: number; coverage_percent: number; }
interface CheckTypeCategory { id: string; name: string; types: string[]; }
interface TypesData { categories: CheckTypeCategory[]; type_labels: Record<string, string>; }
interface AutoGeneratePayload { category: string; check_type: string; target_type: string; months: number; start_date?: string; }
interface EditSchedulePayload { scheduled_date?: string; status?: string; comment?: string; responsible_id?: number; }
interface AutoGenCategory { id: string; name: string; check_type: string; target_type: string; min_interval_months?: number; }
interface HolidayDay { day: number; is_working: boolean; is_weekend: boolean; is_holiday: boolean; }
interface HolidayData { year: number; working_days: string[]; all_days: HolidayDay[]; fixed_holidays: {month:number;day:number;name:string}[]; transferred_days: {year:number;month:number;day:number}[]; }

const CHECK_TYPE_LABELS: Record<string, string> = {
  room: "Проверка помещения", flash_drive: "Проверка флеш-накопителей", token: "Проверка электронных токенов",
  signature: "Проверка ЭЦП", seal_stamp: "Проверка печатей", vehicle: "Проверка автомобилей",
  fire_extinguisher: "Проверка огнетушителей", ppe: "Проверка СИЗ", security_drill: "Учения по ИБ",
  fire_safety: "Учения по пожарной безопасности", employee_appearance: "Проверка внешнего вида сотрудников",
};
const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  scheduled: { label: "Запланировано", color: "text-blue-700", bg: "bg-blue-100" },
  in_progress: { label: "В процессе", color: "text-yellow-700", bg: "bg-yellow-100" },
  completed: { label: "Выполнено", color: "text-green-700", bg: "bg-green-100" },
  cancelled: { label: "Отменено", color: "text-gray-700", bg: "bg-gray-100" },
  overdue: { label: "Просрочено", color: "text-red-700", bg: "bg-red-100" },
};
const MONTHS_RU = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const DAYS_RU = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
function getDaysInMonth(y: number, m: number){return new Date(y,m+1,0).getDate();}
function getFirstDayOfMonth(y: number, m: number){const d=new Date(y,m,1).getDay();return d===0?6:d-1;}
function getStatusConfig(s: string){return STATUS_CONFIG[s]||{label:s,color:"text-gray-700",bg:"bg-gray-100"};}
function isWeekend(y: number, m: number, d: number): boolean {
  const day = new Date(y, m, d).getDay();
  return day === 0 || day === 6;
}
function isHoliday(y: number, m: number, d: number): boolean {
  const holidays = [
    {m:0,d:1},{m:0,d:2},{m:0,d:3},{m:0,d:4},{m:0,d:5},{m:0,d:6},{m:0,d:7},{m:0,d:8},
    {m:1,d:23},{m:2,d:8},{m:4,d:1},{m:4,d:9},{m:5,d:12},{m:10,d:4}
  ];
  return holidays.some(h => h.m === m && h.d === d);
}

function SchedulePage() {
  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [calendarData, setCalendarData] = useState<ScheduleItem[]>([]);
  const [upcomingChecks, setUpcomingChecks] = useState<UpcomingCheck[]>([]);
  const [stats, setStats] = useState<ScheduleStats | null>(null);
  const [typesData, setTypesData] = useState<TypesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState("");
  const [filterType, setFilterType] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedItems, setSelectedItems] = useState<ScheduleItem[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAutoGenerateModal, setShowAutoGenerateModal] = useState(false);
  const [showAutoGenerateAllModal, setShowAutoGenerateAllModal] = useState(false);
  const [showManualCreateModal, setShowManualCreateModal] = useState(false);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [editData, setEditData] = useState<EditSchedulePayload>({scheduled_date:"",status:"scheduled",comment:"",responsible_id:undefined});
  const [autoGenData, setAutoGenData] = useState<AutoGeneratePayload>({category:"room",check_type:"room",target_type:"room",months:6,start_date:new Date().toISOString().split("T")[0]});
  const [autoGenAllData, setAutoGenAllData] = useState<{months:number;start_date:string}>({months:6,start_date:new Date().toISOString().split("T")[0]});
  const [manualCreateData, setManualCreateData] = useState<{name:string;check_type:string;check_category:string;target_name:string}>({name:"",check_type:"room",check_category:"room",target_name:""});
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [creatingManual, setCreatingManual] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [statusUpdating, setStatusUpdating] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoGenCategories, setAutoGenCategories] = useState<AutoGenCategory[]>([]);
  const [holidayData, setHolidayData] = useState<HolidayData | null>(null);
  const [toast, setToast] = useState<{type:"success"|"error";message:string} | null>(null);

  useEffect(()=>{try{const u=JSON.parse(localStorage.getItem("user")||"{}");setIsAdmin(u.role==="admin"||u.is_admin===true)}catch{setIsAdmin(false)}},[]);

  // Toast auto-dismiss
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(null),4000);return()=>clearTimeout(t)}},[toast]);

  useEffect(()=>{if(isAdmin){const token=localStorage.getItem("token");fetch("/api/inventory-schedule/auto-generate-categories",{headers:token?{Authorization:"Bearer "+token}:{} }).then(r=>r.json()).then(d=>{if(d.categories)setAutoGenCategories(d.categories)}).catch(()=>{})}},[isAdmin]);

  // Load holiday data
  useEffect(()=>{
    const token=localStorage.getItem("token");
    const h:Record<string,string>={}; if(token)h.Authorization="Bearer "+token;
    fetch("/api/inventory-schedule/holidays?year="+currentYear+"&month="+(currentMonth+1),{headers:h})
      .then(r=>r.ok?r.json():null).then(d=>setHolidayData(d)).catch(()=>{});
  },[currentMonth,currentYear]);

  const showToast = (type: "success"|"error", message: string) => setToast({type, message});

  const fetchData = async ()=>{
    setLoading(true); setError(null);
    try{
      const token=localStorage.getItem("token"); const h:Record<string,string>={}; if(token)h.Authorization="Bearer "+token;
      const[cr,ur,sr,tr]=await Promise.all([
        fetch("/api/inventory-schedule/calendar?month="+(currentMonth+1)+"&year="+currentYear+(filterCategory?"&check_category="+filterCategory:"")+(filterType?"&check_type="+filterType:""),{headers:h}),
        fetch("/api/inventory-schedule/upcoming?days_ahead=30",{headers:h}),
        fetch("/api/inventory-schedule/stats",{headers:h}),
        fetch("/api/inventory-schedule/types",{headers:h}),
      ]);
      if(!cr.ok||!ur.ok||!sr.ok||!tr.ok)throw new Error("Ошибка загрузки");
      const[cd,ud,sd,td]=await Promise.all([cr.json() as Promise<CalendarData>,ur.json() as Promise<{upcoming:UpcomingCheck[];total:number}>,sr.json() as Promise<ScheduleStats>,tr.json() as Promise<TypesData>]);
      const items:ScheduleItem[]=[]; if(cd.calendar)Object.values(cd.calendar).forEach(di=>items.push(...Array.isArray(di)?di:[]));
      setCalendarData(items); setUpcomingChecks(Array.isArray(ud.upcoming)?ud.upcoming:[]); setStats(sd); setTypesData(td);
    }catch(e:any){setError(e.message||"Ошибка")}finally{setLoading(false)}
  };
  useEffect(()=>{fetchData()},[currentMonth,currentYear,filterCategory,filterType]);

  // Handlers for delete, reset, move
  const handleDeleteEvent = async (itemId: number) => {
    if (!window.confirm("Удалить это событие?")) return;
    setDeletingId(itemId);
    try {
      const token = localStorage.getItem("token");
      const r = await fetch("/api/inventory-schedule/" + itemId, {
        method: "DELETE",
        headers: { "Authorization": "Bearer " + token },
      });
      if (!r.ok) {
        const e = await r.json();
        throw new Error(e.detail || "Ошибка удаления");
      }
      showToast("success", "Событие удалено");
      fetchData();
    } catch (e: any) {
      showToast("error", "Ошибка удаления: " + (e.message || "неизвестная ошибка"));
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetCalendar = async () => {
    if (!window.confirm("Вы уверены? Будут удалены ВСЕ запланированные события календаря (scheduled, in_progress, overdue). Выполненные и отменённые останутся.")) {
      return;
    }
    setResetting(true);
    try {
      const token = localStorage.getItem("token");
      const r = await fetch("/api/inventory-schedule/", {
        method: "DELETE",
        headers: { "Authorization": "Bearer " + token },
      });
      if (!r.ok) {
        const e = await r.json();
        throw new Error(e.detail || "Ошибка сброса");
      }
      const data = await r.json();
      showToast("success", data.message || "Календарь сброшен");
      setShowResetConfirmModal(false);
      fetchData();
    } catch (e: any) {
      showToast("error", "Ошибка сброса: " + (e.message || "неизвестная ошибка"));
    } finally {
      setResetting(false);
    }
  };

  const handleMoveEvent = async (itemId: number, newDate: string) => {
    try {
      const token = localStorage.getItem("token");
      const r = await fetch("/api/inventory-schedule/" + itemId, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
        body: JSON.stringify({ scheduled_date: newDate }),
      });
      if (!r.ok) {
        const e = await r.json();
        throw new Error(e.detail || "Ошибка переноса");
      }
      showToast("success", "Событие перенесено на " + newDate);
      fetchData();
    } catch (e: any) {
      showToast("error", "Ошибка переноса: " + (e.message || "неизвестная ошибка"));
    }
  };

  const daysInMonth=getDaysInMonth(currentYear,currentMonth); const firstDay=getFirstDayOfMonth(currentYear,currentMonth);
  const pmN=currentMonth===0?11:currentMonth-1, pmY=currentMonth===0?currentYear-1:currentYear, pmD=getDaysInMonth(pmY,pmN);
  const calDays:{day:number;cm:boolean;ds?:string;items?:ScheduleItem[]}[]=[];
  for(let i=firstDay-1;i>=0;i--)calDays.push({day:pmD-i,cm:false});
  for(let d=1;d<=daysInMonth;d++){const ds=currentYear+"-"+String(currentMonth+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");const items=calendarData.filter((item:ScheduleItem)=>item.scheduled_date.startsWith(ds));calDays.push({day:d,cm:true,ds,items});}
  const tc=calDays.length,rem=42-tc; for(let i=1;i<=rem;i++)calDays.push({day:i,cm:false});

  const handleDateClick=(day:number)=>{const ds=currentYear+"-"+String(currentMonth+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");const items=calendarData.filter((item:ScheduleItem)=>item.scheduled_date.startsWith(ds));setSelectedDate(ds);setSelectedItems(items);if(items.length>0){setEditData({scheduled_date:ds,status:items[0].status,comment:items[0].comment||"",responsible_id:items[0].responsible_id});setShowEditModal(true)}else{setManualCreateData({name:"",check_type:"room",check_category:"room",target_name:""});setShowManualCreateModal(true)}};
  const handleSaveEdit=async()=>{if(selectedDate&&selectedItems.length>0){setSaving(true);try{await Promise.all(selectedItems.map((it:ScheduleItem)=>fetch("/api/inventory-schedule/"+it.id,{method:"PUT",headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},body:JSON.stringify({scheduled_date:editData.scheduled_date||selectedDate,status:editData.status,comment:editData.comment,responsible_id:editData.responsible_id})})));setShowEditModal(false);fetchData()}catch(e:any){alert("Ошибка сохранения: "+(e.message||"неизвестная ошибка"))}finally{setSaving(false)}}};
  const handleAutoGenerate=async()=>{setGenerating(true);try{const r=await fetch("/api/inventory-schedule/auto-generate",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},body:JSON.stringify(autoGenData)});if(!r.ok){const e=await r.json();throw new Error(e.detail||"Ошибка генерации")}setShowAutoGenerateModal(false);fetchData()}catch(e:any){alert("Ошибка генерации: "+(e.message||"неизвестная ошибка"))}finally{setGenerating(false)}};
  const handleAutoGenerateAll=async()=>{setGeneratingAll(true);try{const r=await fetch("/api/inventory-schedule/auto-generate-all",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},body:JSON.stringify(autoGenAllData)});if(!r.ok){const e=await r.json();throw new Error(e.detail||"Ошибка генерации")}const d=await r.json();setShowAutoGenerateAllModal(false);fetchData();showToast("success",d.message)}catch(e:any){showToast("error","Ошибка генерации: "+(e.message||"неизвестная ошибка"))}finally{setGeneratingAll(false)}};
  const handleManualCreate=async()=>{if(!manualCreateData.name||!selectedDate){showToast("error","Заполните название и выберите дату");return}setCreatingManual(true);try{const r=await fetch("/api/inventory-schedule/manual-create",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},body:JSON.stringify({...manualCreateData,scheduled_date:selectedDate+"T00:00:00"})});if(!r.ok){const e=await r.json();throw new Error(e.detail||"Ошибка создания")}showToast("success","Событие создано");setShowManualCreateModal(false);setManualCreateData({name:"",check_type:"room",check_category:"room",target_name:""});fetchData()}catch(e:any){showToast("error","Ошибка создания: "+(e.message||"неизвестная ошибка"))}finally{setCreatingManual(false)}};
  const handleStatusUpdate=async(itemId:number,newStatus:string)=>{setStatusUpdating(itemId);try{const r=await fetch("/api/inventory-schedule/"+itemId+"/status",{method:"PUT",headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},body:JSON.stringify({status:newStatus})});if(!r.ok){const e=await r.json();throw new Error(e.detail||"Ошибка")}showToast("success","Статус обновлён");fetchData()}catch(e:any){showToast("error","Ошибка: "+(e.message||"неизвестная ошибка"))}finally{setStatusUpdating(null)}};
  const prevMonth=()=>{if(currentMonth===0){setCurrentMonth(11);setCurrentYear(currentYear-1)}else{setCurrentMonth(currentMonth-1)}};
  const nextMonth=()=>{if(currentMonth===11){setCurrentMonth(0);setCurrentYear(currentYear+1)}else{setCurrentMonth(currentMonth+1)}};
  const goToday=()=>{setCurrentMonth(now.getMonth());setCurrentYear(now.getFullYear())};
  const totalItems=stats?.scheduled+stats?.in_progress+stats?.completed+stats?.overdue||0;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-graphite-950">
      {/* Toast notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-[100] max-w-sm">
          <div className={`rounded-lg shadow-lg p-4 flex items-center gap-3 ${
            toast.type === "success"
              ? "bg-green-600 text-white"
              : "bg-red-600 text-white"
          }`}>
            {toast.type === "success" ? <CheckCircle className="w-5 h-5 flex-shrink-0" /> : <XCircle className="w-5 h-5 flex-shrink-0" />}
            <span className="text-sm font-medium">{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-auto flex-shrink-0 hover:opacity-70">
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div><h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-gray-100">Расписание</h1></div>
          <div className="flex gap-2">
            {(isAdmin &&
              <button onClick={()=>setShowResetConfirmModal(true)} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />Сброс календаря
              </button>
            )}
            {(isAdmin &&
              <button onClick={()=>setShowAutoGenerateAllModal(true)} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition text-sm font-medium flex items-center gap-2">
                🔄 Все типы
              </button>
            )}
            {(isAdmin &&
              <button onClick={()=>setShowAutoGenerateModal(true)} className="btn-primary-modern">Автогенерация</button>
            )}
          </div>
        </div>
        {(error && <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg text-sm" role="alert">{error}</div>)}
        {(stats && <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="card-modern p-5">
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Всего</p><p className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">{totalItems}</p></div>
          <div className="card-modern p-5">
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Запланировано</p><p className="text-2xl font-bold text-blue-600 mt-1">{stats.scheduled}</p></div>
          <div className="card-modern p-5">
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Выполнено</p><p className="text-2xl font-bold text-green-600 mt-1">{stats.completed}</p></div>
          <div className="card-modern p-5">
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Просрочено</p><p className="text-2xl font-bold text-red-600 mt-1">{stats.overdue}</p></div>
        </div>)}
        <div className="card-modern p-5">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button onClick={prevMonth} className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition text-sm">Назад</button>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{MONTHS_RU[currentMonth]} {currentYear}</h2>
              <button onClick={nextMonth} className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition text-sm">Вперёд</button>
              <button onClick={goToday} className="px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-lg hover:bg-blue-200 dark:hover:bg-blue-900/50 transition text-sm">Сегодня</button>
            </div>
            <div className="flex gap-2">
              <select value={filterCategory} onChange={e=>setFilterCategory(e.target.value)} className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                <option value="">Все категории</option>
                {typesData?.categories && Array.isArray(typesData.categories) && typesData.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={filterType} onChange={e=>setFilterType(e.target.value)} className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                <option value="">Все типы</option>
                {typesData?.type_labels && Array.isArray(Object.entries(typesData.type_labels)) && Object.entries(typesData.type_labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {DAYS_RU.map((d, i) => (
              <div key={i} className={`text-center text-xs font-medium py-2 ${i >= 5 ? "text-red-500 dark:text-red-400" : "text-gray-500 dark:text-gray-400"}`}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.isArray(calDays) && calDays.map((cd, i) => {
              const isWknd = cd.cm && isWeekend(currentYear, currentMonth, cd.day);
              const isHoli = cd.cm && isHoliday(currentYear, currentMonth, cd.day);
              const isWkOrHoli = isWknd || isHoli;
              const dayEventsCount = cd.items?.length || 0;
              return (
                <div key={i}
                  onClick={() => cd.cm && handleDateClick(cd.day)}
                  className={`min-h-[80px] p-1 rounded-lg border transition cursor-pointer relative ${
                    isWkOrHoli
                      ? "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50"
                      : cd.cm
                        ? "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750"
                        : "bg-gray-50 dark:bg-gray-800/50 border-gray-100 dark:border-gray-800 text-gray-400"
                  }`}
                >
                  <div className={`text-sm font-medium ${isWkOrHoli ? "text-red-600 dark:text-red-400" : cd.cm ? "text-gray-900 dark:text-gray-100" : "text-gray-400 dark:text-gray-600"}`}>
                    {cd.day}
                    {isHoli && <span className="ml-0.5 text-xs">🎉</span>}
                    {isWknd && !isHoli && <span className="ml-0.5 text-xs">🔴</span>}
                  </div>
                  {/* Event count badge */}
                  {dayEventsCount > 0 && (
                    <div className="absolute top-1 right-1">
                      <span className={`inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold rounded-full ${
                        dayEventsCount >= 2
                          ? "bg-amber-500 text-white"
                          : "bg-blue-500 text-white"
                      }`}>
                        {dayEventsCount}
                      </span>
                    </div>
                  )}
                  {cd.items !== undefined && cd.items.map((it) => (
                    <div key={it.id} className={`text-xs mt-0.5 px-1 py-0.5 rounded truncate ${getStatusConfig(it.status).bg} ${getStatusConfig(it.status).color}`}>
                      {it.name}
                    </div>
                  ))}
                  {/* Add button for empty days */}
                  {cd.cm && dayEventsCount === 0 && (
                    <div className="mt-1 flex justify-center">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDateClick(cd.day); }}
                        className="w-6 h-6 flex items-center justify-center text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded text-sm font-bold transition"
                        title="Добавить событие"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="card-modern p-5">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">Предстоящие проверки</h3>
          {upcomingChecks.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-sm">Нет предстоящих проверок</p>
          ) : (
            <div className="space-y-2">
              {Array.isArray(upcomingChecks) && upcomingChecks.map((uc) => (
                <div key={uc.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{uc.name}</p>
                    {uc.target_name !== undefined && <p className="text-xs text-gray-500 dark:text-gray-400">{uc.target_name}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-red-600">{uc.days_until} дн.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {(showEditModal && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
              {selectedDate}
              {selectedItems.length > 1 && <span className="text-sm font-normal text-gray-500 ml-2">({selectedItems.length} событий)</span>}
            </h3>
            {/* Bulk actions */}
            <div className="flex gap-2 mb-3">
              <div className="flex-1"><label className="block text-xs font-medium text-gray-500 mb-1">Дата</label>
                <input type="date" value={editData.scheduled_date} onChange={e=>setEditData({...editData,scheduled_date:e.target.value})} className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="flex-1"><label className="block text-xs font-medium text-gray-500 mb-1">Статус</label>
                <select value={editData.status} onChange={e=>setEditData({...editData,status:e.target.value})} className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  <option value="scheduled">Запланировано</option>
                  <option value="completed">Выполнено</option>
                  <option value="cancelled">Отменено</option>
                </select>
              </div>
            </div>
            <div className="mb-3"><label className="block text-xs font-medium text-gray-500 mb-1">Комментарий</label>
              <textarea value={editData.comment} onChange={e=>setEditData({...editData,comment:e.target.value})} className="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" rows={2} />
            </div>
            {/* Events list with individual actions */}
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 max-h-48 overflow-y-auto space-y-2">
              {selectedItems.map((it) => (
                <div key={it.id} className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{it.name}</p>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${getStatusConfig(it.status).bg} ${getStatusConfig(it.status).color}`}>{getStatusConfig(it.status).label}</span>
                    </div>
                    {/* Delete */}
                    <button onClick={()=>handleDeleteEvent(it.id)} disabled={deletingId===it.id} className="p-1 text-red-600 hover:bg-red-100 dark:hover:bg-red-900/30 rounded transition ml-2 flex-shrink-0 disabled:opacity-50" title="Удалить">
                      {deletingId===it.id ? <span className="inline-block w-3 h-3 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></span> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    {/* Move */}
                    <input type="date" defaultValue={it.scheduled_date?.split("T")[0]||selectedDate||""} onChange={(e)=>{if(e.target.value&&e.target.value!==it.scheduled_date?.split("T")[0])handleMoveEvent(it.id,e.target.value)}} className="flex-1 px-1.5 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" title="Перенести" />
                    {/* Complete */}
                    <button onClick={()=>handleStatusUpdate(it.id,"completed")} disabled={statusUpdating===it.id||it.status==="completed"||it.status==="cancelled"} className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition disabled:opacity-40 flex items-center gap-1" title="Отметить выполненным">
                      {statusUpdating===it.id ? <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span> : <Check className="w-3 h-3" />}
                      <span>Готово</span>
                    </button>
                    {/* Cancel */}
                    <button onClick={()=>handleStatusUpdate(it.id,"cancelled")} disabled={statusUpdating===it.id||it.status==="completed"||it.status==="cancelled"} className="px-2 py-1 text-xs bg-amber-500 text-white rounded hover:bg-amber-600 transition disabled:opacity-40" title="Отменить">
                      ✕ Отмена
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleSaveEdit} disabled={saving} className="btn-primary-modern flex-1">{saving?<span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>:<span>Применить</span>}</button>
              <button onClick={()=>setShowEditModal(false)} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition text-sm">Закрыть</button>
            </div>
          </div>
        </div>)}
        {(showAutoGenerateModal && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Автогенерация расписания</h3>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Категория</label>
                <select value={autoGenData.category} onChange={e=>{const cat=autoGenCategories.find(c=>c.id===e.target.value);if(cat)setAutoGenData({...autoGenData,category:cat.id,check_type:cat.check_type,target_type:cat.target_type})}} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  {autoGenCategories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Месяцев</label>
                <select value={autoGenData.months} onChange={e=>setAutoGenData({...autoGenData,months:parseInt(e.target.value)})} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  <option value="3">3 месяца</option>
                  <option value="6">6 месяцев</option>
                  <option value="12">12 месяцев</option>
                </select>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Дата начала</label>
                <input type="date" value={autoGenData.start_date} onChange={e=>setAutoGenData({...autoGenData,start_date:e.target.value})} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-3">
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  ✅ Рабочие дни РФ (без выходных и праздников)
                </p>
                <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                  ✅ Максимум 2 события на один день
                </p>
                {(() => {
                  const selectedCat = autoGenCategories.find(c => c.id === autoGenData.category);
                  if (!selectedCat?.min_interval_months) return null;
                  const interval = selectedCat.min_interval_months;
                  const intervalText = interval === 1 ? '1 месяц' : interval < 5 ? `${interval} месяца` : `${interval} месяцев`;
                  const expected = Math.max(1, Math.floor(autoGenData.months / interval));
                  const evText = expected === 1 ? '1 проверку' : expected < 5 ? `${expected} проверки` : `${expected} проверок`;
                  return (
                    <>
                      <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                        ✅ Минимальный интервал: {intervalText} (не чаще)
                      </p>
                      <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                        ✅ На {autoGenData.months} мес. будет создано ~{evText}
                      </p>
                    </>
                  );
                })()}
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleAutoGenerate} disabled={generating} className="btn-primary-modern flex-1">{generating?<span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>:<span>Создать</span>}</button>
              <button onClick={()=>setShowAutoGenerateModal(false)} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition text-sm">Отмена</button>
            </div>
          </div>
        </div>)}

        {/* Auto-generate all types modal */}
        {(showAutoGenerateAllModal && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Автогенерация всех типов</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Будет создано расписание для всех 9 типов проверок: помещения, флеш-накопители, токены, ЭЦП, печати, огнетушители, СИЗ, учения ИБ, учения пожарной безопасности.
            </p>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Месяцев</label>
                <select value={autoGenAllData.months} onChange={e=>setAutoGenAllData({...autoGenAllData,months:parseInt(e.target.value)})} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  <option value="3">3 месяца</option>
                  <option value="6">6 месяцев</option>
                  <option value="12">12 месяцев</option>
                </select>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Дата начала</label>
                <input type="date" value={autoGenAllData.start_date} onChange={e=>setAutoGenAllData({...autoGenAllData,start_date:e.target.value})} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-700 rounded-lg p-3">
                <p className="text-xs text-purple-700 dark:text-purple-300">📋 Помещения — равномерно по всем рабочим дням</p>
                <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">📋 Остальные типы — проверки повторяются в пределах периода</p>
                <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">📋 Интервал понимается как «не чаще чем»: при занятости дня берётся следующий свободный</p>
                <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">📋 Не больше 2 проверок на один рабочий день</p>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleAutoGenerateAll} disabled={generatingAll} className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2">
                {generatingAll ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <span>🔄 Сгенерировать всё</span>
                )}
              </button>
              <button onClick={()=>setShowAutoGenerateAllModal(false)} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition text-sm">Отмена</button>
            </div>
          </div>
        </div>)}

        {/* Reset calendar confirmation modal */}
        {(showResetConfirmModal && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Сброс календаря</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">Это действие нельзя отменить</p>
              </div>
            </div>
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 mb-4">
              <p className="text-sm text-red-700 dark:text-red-300">
                Будут удалены все события со статусами: <strong>Запланировано</strong>, <strong>В процессе</strong>, <strong>Просрочено</strong>.
              </p>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                Выполненные и отменённые события останутся.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleResetCalendar} disabled={resetting} className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2">
                {resetting ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Удалить всё
              </button>
              <button onClick={()=>setShowResetConfirmModal(false)} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition text-sm">Отмена</button>
            </div>
          </div>
        </div>)}

        {/* Manual create modal */}
        {(showManualCreateModal && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
              ✏️ Новое событие — {selectedDate || "выберите дату"}
            </h3>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input type="text" value={manualCreateData.name} onChange={e=>setManualCreateData({...manualCreateData,name:e.target.value})} placeholder="Например: Проверка огнетушителей" className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Тип проверки</label>
                <select value={manualCreateData.check_type} onChange={e=>setManualCreateData({...manualCreateData,check_type:e.target.value,check_category:e.target.value==="room"?"room":"other"})} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  {Object.entries(CHECK_TYPE_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Цель (необязательно)</label>
                <input type="text" value={manualCreateData.target_name} onChange={e=>setManualCreateData({...manualCreateData,target_name:e.target.value})} placeholder="Название помещения или объекта" className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleManualCreate} disabled={creatingManual} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2">
                {creatingManual ? <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span> : <Plus className="w-4 h-4" />}
                Создать
              </button>
              <button onClick={()=>setShowManualCreateModal(false)} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition text-sm">Отмена</button>
            </div>
          </div>
        </div>)}
      </main>
    </div>
  );
};

export default SchedulePage;
