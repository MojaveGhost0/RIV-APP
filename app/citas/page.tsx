'use client';

import { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon, Clock, Plus, X, User, ShieldAlert, Trash2,
  CheckCheck, AlertCircle, Edit2, Save, Sparkles, ChevronLeft, ChevronRight,
  Search, Filter, RotateCcw, ChevronDown, ChevronUp, CheckCircle2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { normalize } from '../lib/searchEngine';
import { getCitaTime, isCitaPasada, useNow, todayISO, nowHHMM, validarFechaHoraCita } from '../lib/citas';
import BrandLogo from '../components/BrandLogo';

const TIPO_GRADIENTE: Record<string, string> = {
  'Cita en Oficina':   'from-blue-500 to-blue-600',
  'Mostrar Propiedad': 'from-[#D4AF37] to-[#E6C96C]',
  'Captar Propiedad':  'from-emerald-500 to-emerald-600',
};

export default function GestorCitas() {
  const { user, isAdmin, getAllUsers } = useAuth();
  const { appointments, addAppointment, deleteAppointment, updateAppointmentStatus, updateAppointment } = useData();
  const { showToast, confirm } = useToast();
  const allUsers = getAllUsers();
  const now = useNow();

  const [activeTab, setActiveTab] = useState<'proximas' | 'historico'>('proximas');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    tipo: 'Mostrar Propiedad',
    titulo: '',
    cliente: '',
    fecha: '',
    hora: '',
    asesoresIds: user?.id ? [user.id] : [],
  });

  // Estados para Calendario Interactivo (Requerimiento 4)
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [isCalendarOpen, setIsCalendarOpen] = useState(true);

  // Estados para Búsqueda y Filtros en tiempo real (disponibles en Próximas e Histórico)
  const [historicoSearch, setHistoricoSearch] = useState('');
  const [historicoDesde, setHistoricoDesde] = useState('');
  const [historicoHasta, setHistoricoHasta] = useState('');
  const [historicoEstado, setHistoricoEstado] = useState<'Todas' | 'Completada' | 'Vencida'>('Todas');
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);

  const hasActiveFilters = Boolean(
    historicoSearch.trim() ||
    historicoDesde ||
    historicoHasta ||
    (activeTab === 'historico' && historicoEstado !== 'Todas') ||
    selectedCalendarDate
  );

  // REGLA DE NEGOCIO (DT-04: normalize compartido desde searchEngine.ts):
  // - Asesor solo ve sus propias citas.
  // - Admin ve todas las citas de la agencia.
  // - Próximas: pendientes cuya fecha+hora aún NO ha pasado (orden ascendente).
  // - Histórico: completadas, canceladas o pendientes ya vencidas (orden descendente).
  // - Si el usuario selecciona un día específico en el calendario, se muestran todas las citas de ese día
  //   (respetando el rol) para que los puntos del calendario siempre arrojen resultados inmediatos.
  const myNombre = normalize(user?.nombre ?? '');
  const citasVisibles = appointments
    .filter(cita => {
      const esMia = cita.asesores.some(a => normalize(a) === myNombre);
      if (!isAdmin && !esMia) return false;
      const pasada = isCitaPasada(cita, now);

      // Si eligió un día exacto en el calendario, filtramos por ese día sin ocultarlo por la pestaña
      if (selectedCalendarDate) {
        if (cita.fecha !== selectedCalendarDate) return false;
      } else {
        // Filtro por Tab cuando no hay día específico seleccionado en calendario
        if (activeTab === 'proximas') {
          if (cita.estado !== 'Pendiente' || pasada) return false;
        } else if (activeTab === 'historico') {
          if (cita.estado === 'Pendiente' && !pasada) return false;

          // Filtro rápido de estado en histórico
          if (historicoEstado === 'Completada' && cita.estado !== 'Completada') return false;
          if (historicoEstado === 'Vencida') {
            const esVencida = cita.estado === 'Vencida' || (cita.estado === 'Pendiente' && pasada);
            if (!esVencida) return false;
          }
        }
      }

      // Filtro de búsqueda instantánea (cliente, título, tipo, asesor o fecha) en ambas pestañas
      if (historicoSearch.trim()) {
        const q = normalize(historicoSearch);
        const matchCliente = normalize(cita.cliente || '').includes(q);
        const matchTitulo = normalize(cita.titulo || '').includes(q);
        const matchTipo = normalize(cita.tipo || '').includes(q);
        const matchAsesor = (cita.asesores || []).some(a => normalize(a).includes(q));
        const matchFecha = (cita.fecha || '').includes(historicoSearch.trim());
        if (!matchCliente && !matchTitulo && !matchTipo && !matchAsesor && !matchFecha) return false;
      }

      // Filtro de rango de fechas
      if (historicoDesde && cita.fecha < historicoDesde) return false;
      if (historicoHasta && cita.fecha > historicoHasta) return false;

      return true;
    })
    .sort((a, b) => activeTab === 'proximas'
      ? getCitaTime(a) - getCitaTime(b)
      : getCitaTime(b) - getCitaTime(a));

  // ─── LÓGICA DE CALENDARIO MENSUAL (Requerimiento 4) ──────────────────────
  const MONTH_NAMES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  const calYear = calendarMonth.getFullYear();
  const calMonth = calendarMonth.getMonth();

  const daysInMonth = useMemo(() => new Date(calYear, calMonth + 1, 0).getDate(), [calYear, calMonth]);
  const firstDayIndex = useMemo(() => {
    // 0 = Domingo en JS -> convertimos a Lunes = 0, ..., Domingo = 6
    const day = new Date(calYear, calMonth, 1).getDay();
    return (day + 6) % 7;
  }, [calYear, calMonth]);

  const prevMonth = () => setCalendarMonth(new Date(calYear, calMonth - 1, 1));
  const nextMonth = () => setCalendarMonth(new Date(calYear, calMonth + 1, 1));
  const goToToday = () => {
    const d = new Date();
    setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    setSelectedCalendarDate(todayStr);
  };

  // Citas por fecha para los indicadores visuales del calendario
  const calendarDayIndicators = useMemo(() => {
    const map: Record<string, { hasPending: boolean; hasCompleted: boolean; hasExpired: boolean; count: number }> = {};
    
    appointments.forEach(cita => {
      const esMia = cita.asesores.some(a => normalize(a) === myNombre);
      if (!isAdmin && !esMia) return;

      const f = cita.fecha;
      if (!f) return;

      if (!map[f]) {
        map[f] = { hasPending: false, hasCompleted: false, hasExpired: false, count: 0 };
      }

      map[f].count++;
      const pasada = isCitaPasada(cita, now);
      if (cita.estado === 'Pendiente' && !pasada) {
        map[f].hasPending = true;
      } else if (cita.estado === 'Completada') {
        map[f].hasCompleted = true;
      } else {
        map[f].hasExpired = true;
      }
    });

    return map;
  }, [appointments, isAdmin, myNombre, now]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // LOG-04: handleSubmit async con try/catch; no cierra el modal si falla
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Si admin asignó asesores específicos, usarlos; si no, usar el usuario actual
    const asesoresAsignados = isAdmin
      ? formData.asesoresIds.map(id => allUsers.find(u => u.id === id)?.nombre).filter(Boolean) as string[]
      : [user?.nombre ?? 'Asesor'];

    if (asesoresAsignados.length === 0) {
      setSubmitError("Debes seleccionar al menos un asesor.");
      return;
    }

    // No se permiten citas en el pasado (validación en handler, además de min en inputs)
    const fechaError = validarFechaHoraCita(formData.fecha, formData.hora, Date.now());
    if (fechaError) {
      setSubmitError(fechaError);
      return;
    }

    setIsSubmitting(true);
    try {
      await addAppointment({
        tipo: formData.tipo,
        titulo: formData.titulo.trim(),
        cliente: formData.cliente.trim(),
        fecha: formData.fecha,
        hora: formData.hora,
        asesores: asesoresAsignados,
      });
      setIsModalOpen(false);
      setFormData({ tipo: 'Mostrar Propiedad', titulo: '', cliente: '', fecha: '', hora: '', asesoresIds: user?.id ? [user.id] : [] });
      showToast('¡Cita agendada! Tus cambios han sido guardados.');
    } catch (err: any) {
      console.error('Error al guardar cita (LOG-04):', err);
      setSubmitError(err?.message || 'Error al guardar la cita en el servidor. Revisa tu conexión.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleComplete = async (id: string) => {
    const targetCita = appointments.find(c => c.id === id);
    const hoyStr = todayISO(now);
    if (targetCita && targetCita.fecha !== hoyStr) {
      showToast('Solo puedes marcar una cita como completada el mismo día programado de la cita.', 'error');
      return;
    }
    try {
      await updateAppointmentStatus(id, 'Completada');
      showToast('Cita marcada como completada.');
    } catch {
      showToast('No se pudo actualizar la cita. Inténtalo de nuevo.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: '¿Eliminar esta cita?',
      message: 'Esta acción no se puede deshacer.',
      confirmText: 'Eliminar',
    });
    if (!ok) return;
    try {
      await deleteAppointment(id);
      showToast('Cita eliminada correctamente.');
    } catch {
      showToast('No se pudo eliminar la cita. Inténtalo de nuevo.', 'error');
    }
  };

  // Estado para editar cita
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingCitaId, setEditingCitaId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState({
    tipo: 'Mostrar Propiedad',
    titulo: '',
    cliente: '',
    fecha: '',
    hora: '',
    asesoresIds: [] as string[],
  });
  const [editSubmitError, setEditSubmitError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  // Fecha/hora originales: solo se exige "no pasado" si el usuario reprograma la cita
  const [editOriginal, setEditOriginal] = useState({ fecha: '', hora: '' });
  const editReprogramada = editFormData.fecha !== editOriginal.fecha || editFormData.hora !== editOriginal.hora;

  // Límites para los selectores (bloquean fechas/horas pasadas)
  const minFecha = todayISO(now);
  const minHora = nowHHMM(now);

  const handleOpenEditModal = (cita: any) => {
    setEditingCitaId(cita.id);
    const matchedIds = allUsers
      .filter(u => cita.asesores.some((a: string) => normalize(a) === normalize(u.nombre)))
      .map(u => u.id);

    setEditFormData({
      tipo: cita.tipo,
      titulo: cita.titulo,
      cliente: cita.cliente,
      fecha: cita.fecha,
      hora: cita.hora,
      asesoresIds: matchedIds.length > 0 ? matchedIds : (user?.id ? [user.id] : []),
    });
    setEditOriginal({ fecha: cita.fecha, hora: cita.hora });
    setEditSubmitError(null);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCitaId) return;
    setEditSubmitError(null);

    const asesoresAsignados = isAdmin
      ? editFormData.asesoresIds.map(id => allUsers.find(u => u.id === id)?.nombre).filter(Boolean) as string[]
      : [user?.nombre ?? 'Asesor'];

    if (asesoresAsignados.length === 0) {
      setEditSubmitError("Debes seleccionar al menos un asesor.");
      return;
    }

    if (editReprogramada) {
      const fechaError = validarFechaHoraCita(editFormData.fecha, editFormData.hora, Date.now());
      if (fechaError) {
        setEditSubmitError(fechaError);
        return;
      }
    }

    setIsSavingEdit(true);
    try {
      await updateAppointment(editingCitaId, {
        tipo: editFormData.tipo,
        titulo: editFormData.titulo.trim(),
        cliente: editFormData.cliente.trim(),
        fecha: editFormData.fecha,
        hora: editFormData.hora,
        asesores: asesoresAsignados,
      });
      setIsEditModalOpen(false);
      setEditingCitaId(null);
      showToast('Tus cambios han sido guardados.');
    } catch (err: any) {
      console.error('Error al editar cita:', err);
      setEditSubmitError(err?.message || 'Error al guardar los cambios.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="bg-[#F3F4F6] min-h-[100dvh] page-content relative overflow-hidden">
      {/* Luces de fondo ambientales de lujo */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-vinotinto/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute top-1/2 left-0 w-72 h-72 bg-dorado/5 rounded-full blur-3xl pointer-events-none -ml-20" />

      {/* HEADER CON GLASSMORPHISM */}
      <header className="bg-white/85 backdrop-blur-md px-4 pt-safe pt-6 pb-4 flex justify-between items-center shadow-xs border-b border-gray-100 sticky top-0 z-30 transition-all">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Agenda</h1>
          <p className="text-xs text-gray-500 font-medium mt-0.5">{isAdmin ? 'Vista global de la agencia' : `Mis citas · ${user?.nombre}`}</p>
        </div>
        <BrandLogo size="xs" className="shrink-0 drop-shadow-xs" />
      </header>

      {/* TABS CON GLASSMORPHISM */}
      <div className="px-4 py-4 relative z-10">
        <div className="relative flex bg-white/80 backdrop-blur-md p-1 rounded-2xl border border-gray-200/80 shadow-xs">
          <button
            onClick={() => setActiveTab('proximas')}
            className={`relative flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${activeTab === 'proximas' ? 'text-vinotinto font-extrabold' : 'text-gray-500 hover:text-gray-800'}`}
          >
            {activeTab === 'proximas' && (
              <motion.span layoutId="citas-tab-pill" className="absolute inset-0 bg-white rounded-xl shadow-sm border border-gray-100" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
            )}
            <span className="relative z-10">Próximas Citas</span>
          </button>

          {/* HISTÓRICO: SOLO visible para ADMIN */}
          {isAdmin ? (
            <button
              onClick={() => setActiveTab('historico')}
              className={`relative flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${activeTab === 'historico' ? 'text-vinotinto font-extrabold' : 'text-gray-500 hover:text-gray-800'}`}
            >
              {activeTab === 'historico' && (
                <motion.span layoutId="citas-tab-pill" className="absolute inset-0 bg-white rounded-xl shadow-sm border border-gray-100" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
              )}
              <span className="relative z-10">Histórico General</span>
            </button>
          ) : (
            <div className="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl opacity-35 cursor-not-allowed" title="Solo para Administradores">
              <ShieldAlert size={13} className="text-gray-500" />
              <span className="text-xs font-bold text-gray-500">Histórico</span>
            </div>
          )}
        </div>
      </div>

      {/* SECCIÓN CALENDARIO INTERACTIVO (Requerimiento 4) */}
      <div className="px-4 mb-4 relative z-10">
        <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-gray-100 shadow-xs overflow-hidden transition-all">
          {/* Header del Calendario */}
          <div className="p-3.5 sm:p-4 flex items-center justify-between border-b border-gray-100/80">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-vinotinto/10 text-vinotinto flex items-center justify-center">
                <CalendarIcon size={16} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 leading-none">
                  {MONTH_NAMES[calMonth]} {calYear}
                </h3>
                <p className="text-[10px] text-gray-400 mt-0.5">Calendario de Agenda</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goToToday}
                className="px-2.5 py-1 text-[11px] font-bold text-vinotinto bg-vinotinto/5 hover:bg-vinotinto/10 border border-vinotinto/20 rounded-lg transition-colors cursor-pointer"
              >
                Hoy
              </button>
              <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="p-1.5 text-gray-600 hover:text-vinotinto hover:bg-gray-50 transition-colors cursor-pointer"
                  title="Mes anterior"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="w-[1px] h-4 bg-gray-200" />
                <button
                  type="button"
                  onClick={nextMonth}
                  className="p-1.5 text-gray-600 hover:text-vinotinto hover:bg-gray-50 transition-colors cursor-pointer"
                  title="Mes siguiente"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsCalendarOpen(v => !v)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer ml-1"
                title={isCalendarOpen ? 'Ocultar calendario' : 'Mostrar calendario'}
              >
                {isCalendarOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>

          {/* Grilla Mensual Desplegable */}
          <AnimatePresence initial={false}>
            {isCalendarOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="p-3 sm:p-4">
                  {/* Encabezado de Días de la Semana */}
                  <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
                    {DAY_NAMES.map((d, idx) => (
                      <span key={d} className={`text-[10px] font-bold uppercase tracking-wider ${idx >= 5 ? 'text-gray-400' : 'text-gray-500'}`}>
                        {d}
                      </span>
                    ))}
                  </div>

                  {/* Celdas del Calendario */}
                  <div className="grid grid-cols-7 gap-1">
                    {/* Días en blanco antes del inicio del mes */}
                    {Array.from({ length: firstDayIndex }).map((_, i) => (
                      <div key={`blank-${i}`} className="h-10 sm:h-12 rounded-xl bg-gray-50/40" />
                    ))}

                    {/* Días del mes */}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const dayNumber = i + 1;
                      const padMonth = String(calMonth + 1).padStart(2, '0');
                      const padDay = String(dayNumber).padStart(2, '0');
                      const dateStr = `${calYear}-${padMonth}-${padDay}`;

                      const isSelected = selectedCalendarDate === dateStr;
                      const isToday = dateStr === todayISO(now);
                      const indicator = calendarDayIndicators[dateStr];

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          onClick={() => setSelectedCalendarDate(isSelected ? null : dateStr)}
                          className={`h-10 sm:h-12 rounded-xl flex flex-col items-center justify-between p-1 transition-all cursor-pointer relative group ${
                            isSelected
                              ? 'bg-vinotinto text-white shadow-md shadow-vinotinto/30 scale-102 z-10'
                              : isToday
                              ? 'bg-vinotinto/5 text-vinotinto font-extrabold border border-vinotinto/40 hover:bg-vinotinto/10'
                              : 'bg-white hover:bg-gray-50 text-gray-700 border border-gray-100 hover:border-dorado/40'
                          }`}
                        >
                          <span className={`text-xs font-semibold leading-none mt-0.5 ${isSelected ? 'text-white font-bold' : ''}`}>
                            {dayNumber}
                          </span>

                          {/* Indicadores de citas por estado */}
                          <div className="flex items-center justify-center gap-0.5 h-2 mb-0.5">
                            {indicator ? (
                              <>
                                {indicator.hasPending && (
                                  <span
                                    title="Cita pendiente"
                                    className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300 ring-1 ring-white' : 'bg-amber-500'}`}
                                  />
                                )}
                                {indicator.hasCompleted && (
                                  <span
                                    title="Cita completada"
                                    className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-300 ring-1 ring-white' : 'bg-emerald-500'}`}
                                  />
                                )}
                                {indicator.hasExpired && (
                                  <span
                                    title="Cita vencida/cancelada"
                                    className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-rose-300 ring-1 ring-white' : 'bg-rose-500'}`}
                                  />
                                )}
                              </>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Leyenda de Estados */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-3 mt-3 border-t border-gray-100 text-[10px] text-gray-500">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500" /> Pendiente
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Completada
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500" /> Vencida / Cancelada
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Banner de fecha seleccionada en calendario */}
        {selectedCalendarDate && (
          <div className="mt-2.5 flex items-center justify-between bg-vinotinto/10 border border-vinotinto/25 rounded-xl px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <CalendarIcon size={14} className="text-vinotinto" />
              <span className="text-gray-800 font-semibold">
                Filtrando citas del día:{' '}
                <strong className="text-vinotinto">{selectedCalendarDate}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCalendarDate(null)}
              className="px-2.5 py-1 bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 text-[11px] font-bold rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1"
            >
              <RotateCcw size={11} /> Ver todas
            </button>
          </div>
        )}
      </div>

      {/* BUSCADOR Y FILTROS EN TIEMPO REAL (siempre accesibles, con contador inmediato) */}
      <div className="px-4 mb-4 relative z-10">
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 border border-gray-100 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Filter size={14} className="text-vinotinto shrink-0" />
              <h3 className="text-[11px] font-extrabold text-gray-800 uppercase tracking-wider truncate">
                {activeTab === 'historico' ? 'Filtros del Histórico' : 'Buscar y Filtrar Citas'}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-vinotinto/10 text-vinotinto shrink-0">
                {citasVisibles.length} {citasVisibles.length === 1 ? 'cita' : 'citas'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setHistoricoSearch('');
                    setHistoricoDesde('');
                    setHistoricoHasta('');
                    setHistoricoEstado('Todas');
                    setSelectedCalendarDate(null);
                  }}
                  className="text-[11px] font-bold text-vinotinto hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} /> Limpiar
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFiltersExpanded(v => !v)}
                className="text-[11px] font-bold text-gray-500 hover:text-vinotinto bg-gray-100 hover:bg-vinotinto/10 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                {isFiltersExpanded || activeTab === 'historico' ? 'Ocultar' : 'Fechas'}
                {isFiltersExpanded || activeTab === 'historico' ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            </div>
          </div>

          {/* Buscador instantáneo por cliente, título, tipo o asesor */}
          <div className="relative group">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-vinotinto transition-colors" />
            <input
              type="text"
              value={historicoSearch}
              onChange={e => {
                const val = e.target.value;
                setHistoricoSearch(val);
                if (val.trim()) {
                  // Evitar que una fecha previa del calendario bloquee resultados y mostrar resultados arriba al instante
                  if (selectedCalendarDate) setSelectedCalendarDate(null);
                  if (isCalendarOpen) setIsCalendarOpen(false);
                }
              }}
              placeholder="Buscar por cliente, inmueble, asesor o tipo..."
              className="w-full pl-9 pr-8 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-vinotinto/20 focus:border-vinotinto transition-all"
            />
            {historicoSearch && (
              <button
                type="button"
                onClick={() => setHistoricoSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Rango de fechas y filtro rápido por estado */}
          {(activeTab === 'historico' || isFiltersExpanded) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-gray-100">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Fecha desde</label>
                  <input
                    type="date"
                    value={historicoDesde}
                    onChange={e => {
                      setHistoricoDesde(e.target.value);
                      if (e.target.value) {
                        if (selectedCalendarDate) setSelectedCalendarDate(null);
                        if (isCalendarOpen) setIsCalendarOpen(false);
                      }
                    }}
                    className="w-full p-2 bg-gray-50/80 border border-gray-200/80 rounded-xl text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-vinotinto/20"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Fecha hasta</label>
                  <input
                    type="date"
                    value={historicoHasta}
                    onChange={e => {
                      setHistoricoHasta(e.target.value);
                      if (e.target.value) {
                        if (selectedCalendarDate) setSelectedCalendarDate(null);
                        if (isCalendarOpen) setIsCalendarOpen(false);
                      }
                    }}
                    className="w-full p-2 bg-gray-50/80 border border-gray-200/80 rounded-xl text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-vinotinto/20"
                  />
                </div>
              </div>

              {activeTab === 'historico' && (
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Estado de la Cita</label>
                  <div className="flex bg-gray-100 p-0.5 rounded-xl">
                    {(['Todas', 'Completada', 'Vencida'] as const).map(st => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setHistoricoEstado(st);
                          if (selectedCalendarDate) setSelectedCalendarDate(null);
                          if (isCalendarOpen) setIsCalendarOpen(false);
                        }}
                        className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                          historicoEstado === st
                            ? 'bg-white text-vinotinto shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* LISTA DE CITAS */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="px-4 pb-28 space-y-3.5 relative z-10"
      >
        {citasVisibles.length === 0 ? (
          <div className="text-center py-14 bg-white/80 backdrop-blur-md rounded-2xl border border-gray-100 mt-2 shadow-xs px-4">
            <CalendarIcon className="mx-auto text-gray-300 mb-3" size={44} />
            <p className="text-gray-700 font-bold">
              {hasActiveFilters ? 'No se encontraron citas con ese filtro' : 'No hay citas en esta vista'}
            </p>
            <p className="text-xs sm:text-sm text-gray-400 mt-1">
              {hasActiveFilters
                ? 'Prueba limpiando los filtros o cambiando de pestaña (Próximas / Histórico).'
                : 'Toca el botón + para agendar una nueva cita.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setHistoricoSearch('');
                  setHistoricoDesde('');
                  setHistoricoHasta('');
                  setHistoricoEstado('Todas');
                  setSelectedCalendarDate(null);
                }}
                className="mt-3 px-4 py-2 bg-vinotinto text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-95 transition cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <AnimatePresence initial={false}>
          {citasVisibles.map((cita) => {
            const vencida = cita.estado === 'Pendiente' && isCitaPasada(cita, now);
            const gradiente = TIPO_GRADIENTE[cita.tipo] ?? 'from-gray-400 to-gray-500';
            return (
            <motion.div 
              layout="position"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.18 } }}
              whileHover={{ y: -2 }}
              key={cita.id} 
              className="bg-white/90 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_10px_28px_rgba(128,0,32,0.06)] hover:border-dorado/30 relative overflow-hidden transition-all group"
            >
              {/* Barra lateral indicadora de tipo con gradiente */}
              <div className={`absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl bg-gradient-to-b ${gradiente}`}></div>

              <div className="pl-3">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-600 bg-gray-100/80 px-2.5 py-0.5 rounded-full border border-gray-200/50">
                    {cita.tipo}
                  </span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                    vencida
                      ? 'bg-rose-50 text-rose-600 border-rose-200'
                      : cita.estado === 'Pendiente'
                      ? 'bg-amber-50 text-amber-600 border-amber-200'
                      : cita.estado === 'Cancelada'
                      ? 'bg-gray-50 text-gray-400 border-gray-200'
                      : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                  }`}>
                    ● {vencida ? 'Vencida' : cita.estado}
                  </span>
                </div>

                <h3 className="font-extrabold text-gray-900 text-base mb-3 leading-snug group-hover:text-vinotinto transition-colors">
                  {cita.titulo}
                </h3>

                <div className="space-y-2 text-xs sm:text-sm text-gray-600">
                  {cita.cliente?.trim() ? (
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-lg bg-vinotinto/10 flex items-center justify-center shrink-0">
                        <User size={12} className="text-vinotinto" />
                      </div>
                      <span>Cliente: <strong className="text-gray-800">{cita.cliente}</strong></span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-gray-400">
                      <div className="w-5 h-5 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                        <User size={12} className="text-gray-400" />
                      </div>
                      <span className="italic text-xs">Sin cliente asignado</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-lg bg-vinotinto/10 flex items-center justify-center shrink-0">
                      <CalendarIcon size={12} className="text-vinotinto" />
                    </div>
                    <span className="font-medium text-gray-700">{cita.fecha}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-lg bg-dorado/15 flex items-center justify-center shrink-0">
                      <Clock size={12} className="text-dorado-dark" />
                    </div>
                    <span className="font-semibold text-gray-800">{cita.hora}</span>
                  </div>
                </div>

                {/* Asesor + Acciones */}
                <div className="flex items-center gap-2 pt-3 mt-3 border-t border-gray-100">
                  <div className="w-5 h-5 rounded-full bg-vinotinto/10 flex items-center justify-center shrink-0">
                    <User size={10} className="text-vinotinto" />
                  </div>
                  <span className="text-xs text-gray-500 flex-1 truncate">
                    {isAdmin ? (
                      <>Asesores: <span className="font-semibold text-gray-700">{cita.asesores.join(', ')}</span></>
                    ) : (
                      <>Asesor(es): <span className="font-semibold text-gray-700">{cita.asesores.join(', ')}</span></>
                    )}
                  </span>

                  {/* Acciones */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {cita.estado === 'Pendiente' && (
                      cita.fecha === minFecha ? (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleComplete(cita.id)}
                          className="flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-xl transition cursor-pointer"
                          title="Marcar cita de hoy como completada"
                        >
                          <CheckCheck size={12} />
                          Completar
                        </motion.button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleComplete(cita.id)}
                          className="flex items-center gap-1 text-xs text-gray-400 font-semibold bg-gray-100/80 border border-gray-200 px-2.5 py-1 rounded-xl transition cursor-not-allowed"
                          title="Solo se puede marcar como completada el mismo día de la cita"
                        >
                          <CheckCheck size={12} />
                          Completar (Solo el día)
                        </button>
                      )
                    )}
                    {(isAdmin || cita.asesores.some(a => normalize(a) === myNombre)) && (
                      <>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleOpenEditModal(cita)}
                          className="flex items-center justify-center w-7 h-7 text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition"
                          title="Editar cita"
                        >
                          <Edit2 size={12} />
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleDelete(cita.id)}
                          className="flex items-center justify-center w-7 h-7 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition"
                          title="Eliminar cita"
                        >
                          <Trash2 size={12} />
                        </motion.button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
            );
          })}
          </AnimatePresence>
        )}
      </motion.div>
      </AnimatePresence>

      {/* FAB FLOTANTE CON GRADIENTE VINOTINTO */}
      <motion.button
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
        onClick={() => setIsModalOpen(true)}
        className="fixed bottom-[calc(70px+env(safe-area-inset-bottom)+1rem)] right-5 w-14 h-14 bg-gradient-to-r from-vinotinto to-vinotinto-light text-white rounded-full flex items-center justify-center shadow-xl shadow-vinotinto/35 border border-white/20 active:scale-90 transition-all z-20"
        title="Agendar nueva cita"
      >
        <Plus size={28} />
      </motion.button>

      {/* MODAL */}
      <AnimatePresence>
      {isModalOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="modal-container bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800">Agendar Cita</h2>
                <button onClick={() => { setIsModalOpen(false); setSubmitError(null); }} className="p-2 bg-gray-100 rounded-full text-gray-500 hover:bg-gray-200 transition">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="modal-form-content space-y-4">
                {submitError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0 text-red-500" />
                    <span>{submitError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de Cita</label>
                  <select name="tipo" value={formData.tipo} onChange={handleInputChange}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none font-medium text-gray-800">
                    <option value="Cita en Oficina">🏢 Cita en Oficina</option>
                    <option value="Mostrar Propiedad">🏡 Mostrar Propiedad</option>
                    <option value="Captar Propiedad">📝 Captar Propiedad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Propiedad o Asunto</label>
                  <input type="text" name="titulo" value={formData.titulo} onChange={handleInputChange} required
                    placeholder="Ej: Visita Villa Costa Azul"
                    className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nombre del Cliente <span className="text-gray-400 font-normal text-xs">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    name="cliente"
                    value={formData.cliente}
                    onChange={handleInputChange}
                    placeholder="Ej: María López (dejar vacío si no aplica)"
                    className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
                    <input type="date" name="fecha" value={formData.fecha} min={minFecha} onChange={handleInputChange} required
                      className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none touch-manipulation" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
                    <input type="time" name="hora" value={formData.hora} min={formData.fecha === minFecha ? minHora : undefined} onChange={handleInputChange} required
                      className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none touch-manipulation" />
                  </div>
                </div>

                {/* Asesores: Checkboxes si Admin, info fija si Asesor */}
                {isAdmin ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Asignar Asesores</label>
                    <div className="space-y-2 border border-gray-200 p-3 rounded-xl max-h-40 overflow-y-auto bg-gray-50">
                      {allUsers.map(u => (
                        <label key={u.id} className="flex items-center gap-2 cursor-pointer p-1">
                          <input
                            type="checkbox"
                            checked={formData.asesoresIds.includes(u.id)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setFormData(prev => ({
                                ...prev,
                                asesoresIds: checked 
                                  ? [...prev.asesoresIds, u.id]
                                  : prev.asesoresIds.filter(id => id !== u.id)
                              }));
                            }}
                            className="w-4 h-4 text-vinotinto rounded focus:ring-vinotinto"
                          />
                          <span className="text-sm text-gray-800">{u.nombre} <span className="text-xs text-gray-400">({u.rol})</span></span>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-vinotinto/5 border border-vinotinto/10 p-3 rounded-lg flex items-center gap-2">
                    <User size={16} className="text-vinotinto shrink-0" />
                    <p className="text-xs text-vinotinto/80 leading-tight">
                      Registrado como: <span className="font-bold">{user?.nombre}</span>
                    </p>
                  </div>
                )}

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 bg-gradient-to-r from-vinotinto to-vinotinto-light text-white rounded-xl font-bold shadow-lg shadow-vinotinto/20 transition-all disabled:opacity-50"
                >
                  {isSubmitting ? 'Guardando...' : 'Guardar Cita'}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        </>
      )}
      </AnimatePresence>

      {/* MODAL DE EDICIÓN DE CITA */}
      <AnimatePresence>
      {isEditModalOpen && (
        <div className="modal-overlay fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="modal-container bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <Edit2 size={20} className="text-vinotinto" />
                <h2 className="text-xl font-bold text-gray-800">Editar Cita</h2>
              </div>
              <button onClick={() => { setIsEditModalOpen(false); setEditSubmitError(null); }} className="p-2 bg-gray-100 rounded-full text-gray-500 hover:bg-gray-200 transition">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="modal-form-content space-y-4">
              {editSubmitError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0 text-red-500" />
                  <span>{editSubmitError}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de Cita</label>
                <select
                  name="tipo"
                  value={editFormData.tipo}
                  onChange={e => setEditFormData({ ...editFormData, tipo: e.target.value })}
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none font-medium text-gray-800"
                >
                  <option value="Cita en Oficina">🏢 Cita en Oficina</option>
                  <option value="Mostrar Propiedad">🏡 Mostrar Propiedad</option>
                  <option value="Captar Propiedad">📝 Captar Propiedad</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Propiedad o Asunto</label>
                <input
                  type="text"
                  name="titulo"
                  value={editFormData.titulo}
                  onChange={e => setEditFormData({ ...editFormData, titulo: e.target.value })}
                  required
                  placeholder="Ej: Visita Villa Costa Azul"
                  className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre del Cliente <span className="text-gray-400 font-normal text-xs">(Opcional)</span>
                </label>
                <input
                  type="text"
                  name="cliente"
                  value={editFormData.cliente}
                  onChange={e => setEditFormData({ ...editFormData, cliente: e.target.value })}
                  placeholder="Ej: María López (dejar vacío si no aplica)"
                  className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    name="fecha"
                    value={editFormData.fecha}
                    min={minFecha}
                    onChange={e => setEditFormData({ ...editFormData, fecha: e.target.value })}
                    required
                    className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium touch-manipulation"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
                  <input
                    type="time"
                    name="hora"
                    value={editFormData.hora}
                    min={editFormData.fecha === minFecha ? minHora : undefined}
                    onChange={e => setEditFormData({ ...editFormData, hora: e.target.value })}
                    required
                    className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium touch-manipulation"
                  />
                </div>
              </div>

              {/* Asesores */}
              {isAdmin ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Asignar Asesores</label>
                  <div className="space-y-2 border border-gray-200 p-3 rounded-xl max-h-40 overflow-y-auto bg-gray-50">
                    {allUsers.map(u => (
                      <label key={u.id} className="flex items-center gap-2 cursor-pointer p-1">
                        <input
                          type="checkbox"
                          checked={editFormData.asesoresIds.includes(u.id)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditFormData(prev => ({
                              ...prev,
                              asesoresIds: checked 
                                ? [...prev.asesoresIds, u.id]
                                : prev.asesoresIds.filter(id => id !== u.id)
                            }));
                          }}
                          className="w-4 h-4 text-vinotinto rounded focus:ring-vinotinto"
                        />
                        <span className="text-sm text-gray-800">{u.nombre} <span className="text-xs text-gray-400">({u.rol})</span></span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-vinotinto/5 border border-vinotinto/10 p-3 rounded-lg flex items-center gap-2">
                  <User size={16} className="text-vinotinto shrink-0" />
                  <p className="text-xs text-vinotinto/80 leading-tight">
                    Asignado a: <span className="font-bold">{user?.nombre}</span>
                  </p>
                </div>
              )}

              <div className="flex gap-2 pt-2 pb-1">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="flex-1 py-3.5 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-[2] py-3.5 bg-gradient-to-r from-vinotinto to-vinotinto-light text-white rounded-xl font-bold shadow-md hover:opacity-90 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Save size={16} />
                  {isSavingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
      </AnimatePresence>
    </div>
  );
}


