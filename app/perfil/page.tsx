'use client';

import { useState, useRef } from 'react';
import { useAuth, AuthUser, UserRole } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { useRouter } from 'next/navigation';
import {
  User, Shield, ChevronRight, LogOut, Home, Calendar, Phone,
  MessageCircle, Edit2, CheckCircle, X, Save, AlertCircle,
  Upload, RotateCcw, Sparkles, Image as ImageIcon, Users, Plus, Trash2,
  Crown, Database, Download, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { containerVariants, itemVariants } from '../lib/motion';
import BrandLogo from '../components/BrandLogo';
import { DEFAULT_BRAND_CONFIG } from '../lib/brandConfig';

export default function Perfil() {
  const { user, isSuperAdmin, isAdmin, logout, getSessionToken, updateUserPhone, updateAgencyLogo, getAllUsers, addUser, updateUser, deleteUser } = useAuth();
  const { properties, appointments, crmLogs } = useData();
  const router = useRouter();

  const { showToast, confirm } = useToast();

  // Estado para Exportar Respaldo SQL (Exclusivo SUPER_ADMIN)
  const [isExportingSql, setIsExportingSql] = useState(false);

  const handleExportSqlBackup = async () => {
    if (!isSuperAdmin) {
      showToast('Solo el rol SUPER ADMIN puede exportar el respaldo SQL.', 'error');
      return;
    }
    const token = getSessionToken();
    if (!token) {
      showToast('Sesión expirada. Vuelve a iniciar sesión para exportar el archivo SQL.', 'error');
      return;
    }

    setIsExportingSql(true);
    try {
      const res = await fetch('/api/admin/export-sql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sessionToken: token }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'No se pudo generar el respaldo SQL.');
      }

      const sqlText = await res.text();
      const filename =
        res.headers.get('X-Backup-Filename') ||
        `riv_margarita_backup_${new Date().toISOString().slice(0, 10)}.sql`;

      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      showToast(`Respaldo SQL descargado: ${filename}`);
    } catch (err: any) {
      console.error('Error exportando respaldo SQL:', err);
      showToast(err?.message || 'Error al exportar el archivo SQL.', 'error');
    } finally {
      setIsExportingSql(false);
    }
  };

  const [isEditPhoneModalOpen, setIsEditPhoneModalOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneSaved, setPhoneSaved] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [isSavingPhone, setIsSavingPhone] = useState(false);

  // Estados de Branding / Logo
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoFeedback, setLogoFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Estados de Gestión de Usuarios (Admin)
  const [isUserManageModalOpen, setIsUserManageModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<AuthUser | null>(null);
  const [manageUserError, setManageUserError] = useState('');
  const [manageUserSuccess, setManageUserSuccess] = useState('');
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    nombre: '',
    email: '',
    password: '',
    rol: 'ASESOR' as UserRole,
    is_active: true,
  });

  const handleOpenManageUser = (existingUser?: AuthUser) => {
    setManageUserError('');
    setManageUserSuccess('');
    if (existingUser) {
      setUserToEdit(existingUser);
      setUserForm({
        username: existingUser.username,
        nombre: existingUser.nombre,
        email: existingUser.email,
        password: '', // Leave blank, only update if typed
        rol: existingUser.rol,
        is_active: existingUser.is_active !== false,
      });
    } else {
      setUserToEdit(null);
      setUserForm({
        username: '',
        nombre: '',
        email: '',
        password: '',
        rol: 'ASESOR',
        is_active: true,
      });
    }
    setIsUserManageModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageUserError('');
    setIsSavingUser(true);
    try {
      if (userToEdit) {
        // Edit
        const dataToUpdate: Partial<AuthUser> & { password?: string } = {
          username: userForm.username,
          nombre: userForm.nombre,
          email: userForm.email,
          rol: userForm.rol,
          is_active: userForm.is_active,
        };
        if (userForm.password) {
          dataToUpdate.password = userForm.password;
        }
        await updateUser(userToEdit.id, dataToUpdate);
        setManageUserSuccess('Usuario actualizado con éxito.');
        showToast('Tus cambios han sido guardados.');
      } else {
        // Add
        if (!userForm.password) {
          throw new Error('La contraseña es obligatoria para un usuario nuevo.');
        }
        await addUser(userForm);
        setManageUserSuccess('Usuario creado con éxito.');
        showToast('Usuario creado correctamente.');
      }
      setTimeout(() => {
        setIsUserManageModalOpen(false);
        setManageUserSuccess('');
      }, 1500);
    } catch (err: any) {
      setManageUserError(err?.message || 'Error al guardar el usuario.');
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (id === user?.id) {
      showToast('No puedes eliminar tu propio usuario.', 'error');
      return;
    }
    const ok = await confirm({
      title: `¿Eliminar al usuario ${name}?`,
      message: 'Esta acción no se puede deshacer.',
      confirmText: 'Eliminar'
    });
    if (!ok) return;

    try {
      await deleteUser(id);
      showToast('Usuario eliminado correctamente.');
    } catch (err: any) {
      showToast(err?.message || 'Error eliminando el usuario.', 'error');
    }
  };

  const misCaptaciones = properties.filter(p => p.captador === user?.nombre);
  const misVentas = misCaptaciones.filter(p => p.status === 'Vendida').length;
  const misCitasPendientes = appointments.filter(
    a => a.asesores.includes(user?.nombre ?? '') && a.estado === 'Pendiente'
  );

  const handleOpenEditPhone = () => {
    setPhoneInput(user?.telefono || '');
    setPhoneError('');
    setIsEditPhoneModalOpen(true);
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phoneInput.trim();
    if (clean.replace(/\D/g, '').length < 7) {
      setPhoneError('Por favor ingresa un número de teléfono válido (mínimo 7 dígitos).');
      return;
    }
    setIsSavingPhone(true);
    setPhoneError('');
    try {
      await updateUserPhone(clean);
      setIsEditPhoneModalOpen(false);
      setPhoneSaved(true);
      setTimeout(() => setPhoneSaved(false), 3000);
    } catch (err: any) {
      setPhoneError(err?.message || 'Error al guardar el teléfono.');
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleLogoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) {
      setLogoFeedback({
        type: 'error',
        message: 'Acceso denegado: Solo administradores pueden modificar el logotipo oficial de la franquicia.'
      });
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    // Validar tipo de archivo (SVG o PNG transparente)
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');

    if (!isSvg && !isPng) {
      setLogoFeedback({
        type: 'error',
        message: 'Formato no compatible. Por favor sube un archivo SVG o PNG con fondo transparente.'
      });
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setLogoFeedback({
        type: 'error',
        message: 'El archivo excede el tamaño máximo permitido (3 MB).'
      });
      return;
    }

    setIsUploadingLogo(true);
    setLogoFeedback(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const result = event.target?.result as string;
        if (result) {
          await updateAgencyLogo(result);
          setLogoFeedback({
            type: 'success',
            message: '¡Logo corporativo / agencia actualizado con éxito en todo el sistema!'
          });
          setTimeout(() => setLogoFeedback(null), 4500);
        }
      } catch (err: any) {
        setLogoFeedback({
          type: 'error',
          message: err?.message || 'Error al guardar el logo.'
        });
      } finally {
        setIsUploadingLogo(false);
        if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setIsUploadingLogo(false);
      setLogoFeedback({
        type: 'error',
        message: 'Error al leer el archivo de logo seleccionado.'
      });
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    if (!isAdmin) {
      setLogoFeedback({
        type: 'error',
        message: 'Acceso denegado: Solo administradores pueden modificar el logotipo oficial de la franquicia.'
      });
      return;
    }
    setIsUploadingLogo(true);
    try {
      await updateAgencyLogo('');
      setLogoFeedback({
        type: 'success',
        message: 'Se ha restablecido el logo oficial predeterminado (LOGO RIV MARGARITA PREMIER.svg).'
      });
      setTimeout(() => setLogoFeedback(null), 4000);
    } catch (err: any) {
      setLogoFeedback({
        type: 'error',
        message: 'Error al restablecer el logo.'
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const menuItems = [
    {
      icon: <Home size={18} className="text-vinotinto" />,
      label: 'Mis Captaciones',
      sub: `${misCaptaciones.length} propiedad${misCaptaciones.length !== 1 ? 'es' : ''} registrada${misCaptaciones.length !== 1 ? 's' : ''}`,
      action: () => router.push('/inventario'),
    },
    {
      icon: <Calendar size={18} className="text-blue-500" />,
      label: 'Mis Citas',
      sub: `${misCitasPendientes.length} cita${misCitasPendientes.length !== 1 ? 's' : ''} pendiente${misCitasPendientes.length !== 1 ? 's' : ''}`,
      action: () => router.push('/citas'),
    },
  ];

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="bg-[#F3F4F6] min-h-[100dvh] page-content relative overflow-hidden"
    >
      {/* Luces de fondo ambientales de lujo */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-vinotinto/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute top-1/2 left-0 w-72 h-72 bg-dorado/5 rounded-full blur-3xl pointer-events-none -ml-20" />

      {/* HEADER CON GLASSMORPHISM */}
      <motion.header
        variants={itemVariants}
        className="bg-white/85 backdrop-blur-md px-5 pt-8 pb-6 border-b border-gray-100 shadow-xs relative z-10 transition-all"
      >
        <div className="flex justify-between items-center mb-5">
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Mi Perfil</h1>
          <BrandLogo size="xs" className="shrink-0 drop-shadow-xs" />
        </div>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-vinotinto-dark via-vinotinto to-vinotinto-light flex items-center justify-center shrink-0 shadow-lg shadow-vinotinto/25 border border-white/20">
            <User size={30} className="text-white drop-shadow-xs" />
          </div>
          <div>
            <p className="font-extrabold text-xl text-gray-900 leading-tight">{user?.nombre}</p>
            <p className="text-xs sm:text-sm text-gray-500 font-medium">{user?.email}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border shadow-xs ${
                isSuperAdmin
                  ? 'bg-gradient-to-r from-[#590016] to-vinotinto text-[#FCE8A6] border-dorado/60 shadow-sm'
                  : isAdmin
                  ? 'bg-dorado/15 text-dorado-dark border-dorado/30'
                  : 'bg-vinotinto/10 text-vinotinto border-vinotinto/20'
              }`}>
                {isSuperAdmin ? (
                  <>
                    <Crown size={12} className="text-dorado" /> SUPER ADMIN
                  </>
                ) : isAdmin ? (
                  <>
                    <Sparkles size={11} className="text-dorado" /> {user?.rol}
                  </>
                ) : (
                  <>
                    <Shield size={11} /> {user?.rol}
                  </>
                )}
              </span>
              {user?.telefono && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Phone size={10} /> {user.telefono}
                </span>
              )}
            </div>
          </div>
        </div>
      </motion.header>

      <div className="p-4 space-y-4 relative z-10">
        {/* STATS CON GLASSMORPHISM */}
        <motion.div variants={itemVariants} className="grid grid-cols-3 gap-3">
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-gray-100 shadow-xs p-4 text-center hover:shadow-md hover:border-vinotinto/30 transition-all">
            <p className="text-3xl font-black text-vinotinto tracking-tight">{misCaptaciones.length}</p>
            <p className="text-[11px] text-gray-500 font-bold mt-1 leading-tight">Captaciones</p>
          </div>
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-gray-100 shadow-xs p-4 text-center hover:shadow-md hover:border-blue-200 transition-all">
            <p className="text-3xl font-black text-blue-600 tracking-tight">{misCitasPendientes.length}</p>
            <p className="text-[11px] text-gray-500 font-bold mt-1 leading-tight">Citas Pend.</p>
          </div>
          <div className="bg-white/90 backdrop-blur-md rounded-2xl border border-gray-100 shadow-xs p-4 text-center hover:shadow-md hover:border-dorado/40 transition-all">
            <p className="text-3xl font-black text-dorado-dark tracking-tight">{misVentas}</p>
            <p className="text-[11px] text-gray-500 font-bold mt-1 leading-tight">Ventas</p>
          </div>
        </motion.div>

        {/* TELÉFONO DE CONTACTO DEL ASESOR */}
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Phone size={18} className="text-vinotinto" />
              <h3 className="text-sm font-bold text-gray-800">Teléfono Oficial de Contacto</h3>
            </div>
            <button
              onClick={handleOpenEditPhone}
              className="text-xs font-bold text-vinotinto hover:bg-vinotinto/5 px-2.5 py-1 rounded-lg flex items-center gap-1 transition"
            >
              <Edit2 size={13} /> {user?.telefono ? 'Modificar' : 'Agregar Teléfono'}
            </button>
          </div>

          {phoneSaved && (
            <div className="p-2.5 bg-green-50 border border-green-200 text-green-800 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle size={14} className="text-green-600 shrink-0" />
              <span>Teléfono guardado correctamente en tu perfil.</span>
            </div>
          )}

          {user?.telefono ? (
            <div className="bg-gray-50 p-3.5 rounded-xl flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs text-gray-400 font-medium">Línea directa para clientes e inmuebles captados</p>
                <p className="text-base font-black text-gray-900 font-mono tracking-wide mt-0.5">{user.telefono}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`https://wa.me/${user.telefono.replace(/\D/g, '').startsWith('0') ? '58' + user.telefono.replace(/\D/g, '').slice(1) : user.telefono.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1 transition active:scale-95"
                  title="Abrir chat en WhatsApp"
                >
                  <MessageCircle size={13} /> WhatsApp
                </a>
                <a
                  href={`tel:${user.telefono}`}
                  className="px-2.5 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs font-bold rounded-xl flex items-center gap-1 transition active:scale-95"
                  title="Realizar llamada de prueba"
                >
                  <Phone size={13} /> Llamar
                </a>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-amber-900 text-xs flex items-center justify-between gap-2">
              <div>
                <p className="font-bold">Aún no tienes registrado tu número de teléfono.</p>
                <p className="text-amber-700 mt-0.5">Es necesario para que tus clientes y colegas puedan contactarte directamente por WhatsApp en tus captaciones.</p>
              </div>
              <button
                onClick={handleOpenEditPhone}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shrink-0 transition shadow-sm"
              >
                Registrar
              </button>
            </div>
          )}
        </motion.div>

        {/* BRANDING Y GESTIÓN DE LOGO CORPORATIVO (SOLO visible para ADMIN) */}
        {isAdmin && (
          <motion.div
            variants={itemVariants}
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-vinotinto/10 flex items-center justify-center text-vinotinto">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-800">Identidad Corporativa & Logo</h3>
                  <p className="text-[11px] text-gray-400">Branding global para fichas, catálogo, PDFs y redes</p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                user?.agencyLogo 
                  ? 'bg-purple-50 text-purple-700 border-purple-200' 
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                {user?.agencyLogo ? 'Logo Franquicia' : 'Logo Oficial RIV'}
              </span>
            </div>

            {/* PREVIEW DEL LOGO ACTUAL */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-gray-900 to-gray-800 flex items-center justify-center min-h-[95px] shadow-inner relative overflow-hidden group">
              <div className="absolute top-2 left-3 text-[9px] font-mono uppercase tracking-widest text-white/40">
                Vista previa activa
              </div>
              <BrandLogo size="md" className="z-10 transition-transform duration-300 group-hover:scale-105" />
            </div>

            {logoFeedback && (
              <div className={`p-2.5 text-xs rounded-xl flex items-center gap-2 ${
                logoFeedback.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}>
                {logoFeedback.type === 'success' ? (
                  <CheckCircle size={14} className="text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle size={14} className="text-red-600 shrink-0" />
                )}
                <span>{logoFeedback.message}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <input
                ref={logoFileInputRef}
                type="file"
                accept=".svg,.png,image/svg+xml,image/png"
                className="hidden"
                onChange={handleLogoFileSelect}
              />
              <button
                onClick={() => logoFileInputRef.current?.click()}
                disabled={isUploadingLogo}
                className="flex-1 py-2.5 px-3 bg-vinotinto text-white rounded-xl text-xs font-bold hover:bg-[#a60029] active:scale-95 transition flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                <Upload size={13} />
                {isUploadingLogo ? 'Guardando...' : 'Cargar Logo Propio (PNG / SVG)'}
              </button>

              {user?.agencyLogo && (
                <button
                  onClick={handleResetLogo}
                  disabled={isUploadingLogo}
                  className="py-2.5 px-3 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 disabled:opacity-60 cursor-pointer"
                  title="Volver al logo oficial de RIV Margarita Premier"
                >
                  <RotateCcw size={13} />
                  Restablecer RIV
                </button>
              )}
            </div>
            <p className="text-[10px] text-gray-400 leading-normal">
              Acepta SVG vectorial oficial o PNG transparente (máx. 3MB). Este logo se reflejará automáticamente en la barra superior, fichas técnicas PDF, plantillas de Instagram Stories / Feed y marcas de agua de videos.
            </p>
          </motion.div>
        )}

        {/* PANEL EXCLUSIVO SUPER ADMIN: EXPORTAR RESPALDO DE BASE DE DATOS (.SQL) */}
        {isSuperAdmin && (
          <motion.div
            variants={itemVariants}
            className="bg-gradient-to-br from-[#4A0012] via-[#800020] to-[#590016] rounded-2xl border border-dorado/40 shadow-lg shadow-vinotinto/20 p-4 sm:p-5 text-white space-y-3.5 relative overflow-hidden"
          >
            <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-dorado/15 blur-2xl pointer-events-none" />
            <div className="flex items-start justify-between gap-3 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-black/25 border border-dorado/40 flex items-center justify-center text-dorado shrink-0 shadow-sm">
                  <Database size={20} />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dorado/20 border border-dorado/40 text-[9px] font-black uppercase tracking-widest text-[#FCE8A6] mb-1">
                    <Crown size={10} className="text-dorado" /> Exclusivo Super Admin
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                    Respaldo de Base de Datos (.SQL)
                  </h3>
                </div>
              </div>
            </div>

            <p className="text-xs text-white/80 leading-relaxed relative z-10">
              Exporta un archivo <code className="bg-black/25 px-1.5 py-0.5 rounded text-[#FCE8A6] font-mono text-[11px]">.sql</code> completo de PostgreSQL con la estructura de tablas, vectores de IA (1536d) y todos los registros actuales de Supabase listos para restaurar.
            </p>

            <div className="grid grid-cols-4 gap-1.5 text-center relative z-10">
              <div className="bg-black/20 border border-white/10 rounded-xl py-1.5 px-1">
                <p className="text-sm font-black text-[#FCE8A6]">{getAllUsers().length}</p>
                <p className="text-[9px] text-white/70 font-semibold uppercase">Users</p>
              </div>
              <div className="bg-black/20 border border-white/10 rounded-xl py-1.5 px-1">
                <p className="text-sm font-black text-[#FCE8A6]">{properties.length}</p>
                <p className="text-[9px] text-white/70 font-semibold uppercase">Inmuebles</p>
              </div>
              <div className="bg-black/20 border border-white/10 rounded-xl py-1.5 px-1">
                <p className="text-sm font-black text-[#FCE8A6]">{appointments.length}</p>
                <p className="text-[9px] text-white/70 font-semibold uppercase">Citas</p>
              </div>
              <div className="bg-black/20 border border-white/10 rounded-xl py-1.5 px-1">
                <p className="text-sm font-black text-[#FCE8A6]">{crmLogs.length}</p>
                <p className="text-[9px] text-white/70 font-semibold uppercase">CRM</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportSqlBackup}
              disabled={isExportingSql}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#E5C158] to-[#C89F2B] text-[#3B0010] font-extrabold text-xs sm:text-sm shadow-md hover:brightness-105 active:scale-[0.98] disabled:opacity-70 transition-all flex items-center justify-center gap-2 cursor-pointer relative z-10"
            >
              {isExportingSql ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Generando archivo .SQL...</span>
                </>
              ) : (
                <>
                  <Download size={16} />
                  <span>Exportar Base de Datos (.SQL)</span>
                </>
              )}
            </button>
          </motion.div>
        )}

        {/* GESTIÓN DE USUARIOS (SOLO ADMIN / SUPER ADMIN) */}
        {isAdmin && (
          <motion.div
            variants={itemVariants}
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                  <Users size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-800">Gestión de Equipo</h3>
                  <p className="text-[11px] text-gray-400">{getAllUsers().length} usuarios registrados</p>
                </div>
              </div>
              <button
                onClick={() => handleOpenManageUser()}
                className="text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 px-3 py-1.5 rounded-lg flex items-center gap-1 transition shadow-sm"
              >
                <Plus size={14} /> Agregar
              </button>
            </div>

            <div className="mt-3 divide-y divide-gray-50 border border-gray-50 rounded-xl overflow-hidden">
              {getAllUsers().map(u => {
                const targetIsSuperAdmin = u.rol === 'SUPER_ADMIN';
                const canEditTarget = isSuperAdmin || !targetIsSuperAdmin;
                return (
                <div key={u.id} className="p-3 flex items-center justify-between hover:bg-gray-50 transition">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                        {u.nombre}
                        {u.rol === 'SUPER_ADMIN' && (
                          <span title="Super Administrador">
                            <Crown size={13} className="text-dorado-dark" />
                          </span>
                        )}
                        {u.rol === 'ADMIN' && <Shield size={12} className="text-vinotinto" />}
                      </p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        u.is_active !== false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {u.is_active !== false ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{u.username} • {u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canEditTarget && (
                      <button
                        onClick={() => handleOpenManageUser(u)}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                        title="Editar usuario"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                    {canEditTarget && u.id !== user?.id && (
                      <button
                        onClick={() => handleDeleteUser(u.id, u.nombre)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Eliminar usuario"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* OPCIONES */}
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-50"
        >
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={item.action}
              className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-800">{item.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{item.sub}</p>
              </div>
              <ChevronRight size={18} className="text-gray-400" />
            </button>
          ))}
        </motion.div>

        {/* CERRAR SESIÓN */}
        <motion.button
          variants={itemVariants}
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl border border-red-200 text-red-500 font-bold bg-red-50 hover:bg-red-100 active:scale-95 transition-all"
        >
          <LogOut size={18} />
          Cerrar Sesión
        </motion.button>

        <motion.p variants={itemVariants} className="text-center text-xs text-gray-400 pt-1">
          RIV Margarita Premier · v1.0
          <br />
          Sistema de uso exclusivo interno
        </motion.p>
      </div>

      {/* MODAL EDITAR TELÉFONO */}
      <AnimatePresence>
        {isEditPhoneModalOpen && (
          <div className="modal-overlay fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="modal-container bg-white w-full max-w-sm rounded-3xl p-5 sm:p-6 shadow-2xl overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <Phone size={18} className="text-vinotinto" />
                  <h3 className="text-base font-bold text-gray-900">Teléfono del Asesor</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditPhoneModalOpen(false)}
                  className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition"
                >
                  <X size={18} />
                </button>
              </div>

              {phoneError && (
                <div className="p-2.5 mb-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-1.5">
                  <AlertCircle size={14} className="shrink-0 text-red-500" />
                  <span>{phoneError}</span>
                </div>
              )}

              <form onSubmit={handleSavePhone} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Número de Teléfono (WhatsApp / Llamadas)
                  </label>
                  <input
                    type="text"
                    value={phoneInput}
                    onChange={e => setPhoneInput(e.target.value)}
                    placeholder="Ej: 0414-1234567 o +58 414 1234567"
                    required
                    className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-mono font-bold"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Este número aparecerá en tus inmuebles captados para que clientes y asesores te contacten directamente.
                  </p>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditPhoneModalOpen(false)}
                    className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition text-xs"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPhone}
                    className="flex-[2] py-2.5 bg-vinotinto text-white rounded-xl font-bold hover:bg-[#a60029] flex items-center justify-center gap-1.5 shadow-md disabled:opacity-60 transition text-xs"
                  >
                    <Save size={14} />
                    {isSavingPhone ? 'Guardando...' : 'Guardar Teléfono'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
        {/* MODAL GESTION DE USUARIO */}
      <AnimatePresence>
        {isUserManageModalOpen && (
          <div className="modal-overlay fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="modal-container bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-blue-600" />
                  <h3 className="text-base font-bold text-gray-900">
                    {userToEdit ? 'Editar Usuario' : 'Agregar Nuevo Usuario'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUserManageModalOpen(false)}
                  className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition"
                >
                  <X size={18} />
                </button>
              </div>

              {manageUserError && (
                <div className="p-2.5 mb-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-1.5">
                  <AlertCircle size={14} className="shrink-0 text-red-500" />
                  <span>{manageUserError}</span>
                </div>
              )}
              {manageUserSuccess && (
                <div className="p-2.5 mb-3 bg-green-50 border border-green-200 text-green-700 text-xs rounded-xl flex items-center gap-1.5">
                  <CheckCircle size={14} className="shrink-0 text-green-500" />
                  <span>{manageUserSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSaveUser} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Nombre Completo</label>
                    <input
                      type="text"
                      value={userForm.nombre}
                      onChange={e => setUserForm({ ...userForm, nombre: e.target.value })}
                      required
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-1 focus:ring-blue-500 outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Username (Login)</label>
                    <input
                      type="text"
                      value={userForm.username}
                      onChange={e => setUserForm({ ...userForm, username: e.target.value })}
                      required
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-1 focus:ring-blue-500 outline-none text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Correo Electrónico</label>
                  <input
                    type="email"
                    value={userForm.email}
                    onChange={e => setUserForm({ ...userForm, email: e.target.value })}
                    required
                    className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-1 focus:ring-blue-500 outline-none text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Rol</label>
                    <select
                      value={userForm.rol}
                      onChange={e => setUserForm({ ...userForm, rol: e.target.value as UserRole })}
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-1 focus:ring-blue-500 outline-none text-sm bg-white"
                    >
                      <option value="ASESOR">ASESOR</option>
                      <option value="ADMIN">ADMIN (Acceso Total)</option>
                      {isSuperAdmin && (
                        <option value="SUPER_ADMIN">SUPER ADMIN (+ Exportar SQL)</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Contraseña {userToEdit && '(Opcional)'}</label>
                    <input
                      type="text"
                      value={userForm.password}
                      onChange={e => setUserForm({ ...userForm, password: e.target.value })}
                      required={!userToEdit}
                      placeholder={userToEdit ? 'Dejar en blanco para no cambiar' : 'Requerida'}
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-1 focus:ring-blue-500 outline-none text-sm"
                    />
                  </div>
                </div>

                {/* Switch / Selector de Estado Activo / Inactivo (Requerimiento 6) */}
                <div className="bg-gray-50 p-3 rounded-xl border border-gray-200/80">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-gray-800">Estado del Asesor</label>
                      <p className="text-[11px] text-gray-500">
                        {userForm.is_active
                          ? 'Cuenta activa con acceso regular al sistema.'
                          : 'Cuenta suspendida (ej. vacaciones). Se impedirá el inicio de sesión.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-0.5 shadow-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => setUserForm({ ...userForm, is_active: true })}
                        className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                          userForm.is_active
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        Activo
                      </button>
                      <button
                        type="button"
                        onClick={() => setUserForm({ ...userForm, is_active: false })}
                        className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                          !userForm.is_active
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        Inactivo
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsUserManageModalOpen(false)}
                    className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition text-xs"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingUser}
                    className="flex-[2] py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 flex items-center justify-center gap-1.5 shadow-md disabled:opacity-60 transition text-xs"
                  >
                    <Save size={14} />
                    {isSavingUser ? 'Guardando...' : 'Guardar Usuario'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

