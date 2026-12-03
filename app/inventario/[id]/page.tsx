'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ArrowLeft, MapPin, Bed, Bath, Maximize, User, ChevronLeft, ChevronRight,
  Share2, Trash2, ShieldAlert, Download, CheckCircle, Phone, MessageCircle,
  CircleDollarSign, CreditCard, Edit3, X, Save, AlertTriangle, Camera,
  UploadCloud, Loader2, Star, ImagePlus, ExternalLink, Map, Award, BookmarkCheck, KeyRound, Calendar, ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useData, RENTAL_TERMS, type OperationType, type RentalTerm } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const ExportModal = dynamic(() => import('../../components/ExportModal'), { ssr: false });
import { containerVariants, itemVariants } from '../../lib/motion';
import { normalize } from '../../lib/searchEngine';
import { uploadToCloudinary } from '../../lib/cloudinary';
import BrandLogo from '../../components/BrandLogo';
import { formatPrice } from '../../lib/currency';

const SALE_STATUS_OPTIONS = ['Activa', 'Reservada', 'Suspendida', 'Vendida'];
const RENTAL_STATUS_OPTIONS = ['Activa', 'Alquilada'];

const STATUS_STYLE: Record<string, string> = {
  'Activa':     'bg-green-100 text-green-700 border-green-200',
  'Reservada':  'bg-blue-100 text-blue-700 border-blue-200',
  'Alquilada':  'bg-purple-100 text-purple-800 border-purple-200',
  'Vendida':    'bg-gray-100 text-gray-600 border-gray-200',
  'Suspendida': 'bg-amber-100 text-amber-700 border-amber-200',
};

export default function InmuebleDetalle({ params }: { params: { id: string } }) {
  const { id } = params;
  const router = useRouter();
  const { properties, deleteProperty, updatePropertyStatus, updateProperty, crmLogs, updateCrmLog } = useData();
  const { showToast, confirm } = useToast();
  const { user, isAdmin, getAdvisorPhone, getAllUsers } = useAuth();
  const allUsers = getAllUsers();

  const property = properties.find(p => p.id === id);
  const captadorPhone = property?.captador ? getAdvisorPhone(property.captador) : undefined;
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [imgError, setImgError] = useState<Record<number, boolean>>({});
  const [statusChanged, setStatusChanged] = useState(false);
  const [selectedVendedor, setSelectedVendedor] = useState<string>('');
  const [selectedReservador, setSelectedReservador] = useState<string>('');
  const [selectedAlquilador, setSelectedAlquilador] = useState<string>('');
  const [isRentalTermAlertOpen, setIsRentalTermAlertOpen] = useState(false);

  // Control de permisos: Admin puede editar todo; usuario normal solo si es el captador
  const myNombre = normalize(user?.nombre ?? '');
  const isCaptador = property?.captador ? normalize(property.captador) === myNombre : false;
  const canManageProperty = isAdmin || isCaptador;

  // Estado del Modal de Edición de Inmueble
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  
  // Fotos en edición
  const [editImages, setEditImages] = useState<string[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editFormData, setEditFormData] = useState({
    operacion: 'Venta' as OperationType,
    codigo: '',
    title: '',
    price: '',
    location: '',
    mapsUrl: '',
    beds: '',
    baths: '',
    sqm: '',
    description: '',
    propietarioNombre: '',
    propietarioTelefono: '',
    formasNegociacion: '',
    metodosPago: '',
  });

  if (!property) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-8 text-center bg-gray-50">
        <p className="text-3xl mb-3">🏠</p>
        <h2 className="text-xl font-bold text-gray-800 mb-2">Inmueble no encontrado</h2>
        <p className="text-sm text-gray-500 mb-6">Este inmueble no existe o fue eliminado.</p>
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 px-4 py-2.5 bg-vinotinto text-white rounded-xl font-bold"
        >
          <ArrowLeft size={16} /> Volver al Inventario
        </button>
      </div>
    );
  }

  const allImages = [property.image, ...(property.images ?? [])].filter(
    (img, i, arr) => img && arr.indexOf(img) === i
  );

  const prevImage = () => setActiveImageIndex(i => (i - 1 + allImages.length) % allImages.length);
  const nextImage = () => setActiveImageIndex(i => (i + 1) % allImages.length);

  const handleDelete = async () => {
    const ok = await confirm({
      title: `¿Eliminar "${property.title}"?`,
      message: 'Esta acción no se puede deshacer.',
      confirmText: 'Eliminar Inmueble'
    });
    if (ok) {
      deleteProperty(property.id);
      showToast(`Inmueble "${property.title}" eliminado.`);
      router.replace('/inventario');
    }
  };

  const isRental = property.operacion === 'Alquiler' || property.status === 'Alquilada';
  const activeStatusOptions = isRental ? RENTAL_STATUS_OPTIONS : SALE_STATUS_OPTIONS;

  const handleStatusChange = (newStatus: string) => {
    if (newStatus === 'Alquilada') {
      // Abrir alerta obligatoria para escoger el plazo de alquiler (3 meses, 6 meses o 1 año)
      setIsRentalTermAlertOpen(true);
      return;
    }

    const defaultAdvisor = user?.nombre || property.captador || allUsers[0]?.nombre || 'Asesor RIV';
    const nextVendidoPor = newStatus === 'Vendida'
      ? (selectedVendedor || property.vendidoPor || defaultAdvisor)
      : property.vendidoPor;
    const nextReservadoPor = newStatus === 'Reservada'
      ? (selectedReservador || property.reservadoPor || defaultAdvisor)
      : property.reservadoPor;

    if (newStatus === 'Vendida' && !selectedVendedor) setSelectedVendedor(nextVendidoPor || defaultAdvisor);
    if (newStatus === 'Reservada' && !selectedReservador) setSelectedReservador(nextReservadoPor || defaultAdvisor);

    updatePropertyStatus(property.id, newStatus, {
      operacion: property.operacion || (isRental ? 'Alquiler' : 'Venta'),
      vendidoPor: newStatus === 'Vendida' ? nextVendidoPor : newStatus === 'Activa' ? undefined : property.vendidoPor,
      reservadoPor: newStatus === 'Reservada' ? nextReservadoPor : newStatus === 'Activa' ? undefined : property.reservadoPor,
      alquiladoPor: newStatus === 'Activa' ? undefined : property.alquiladoPor,
      plazoAlquiler: newStatus === 'Activa' ? undefined : property.plazoAlquiler,
      fechaVenta: (newStatus === 'Vendida' || newStatus === 'Reservada') ? new Date().toISOString() : property.fechaVenta,
    });
    setStatusChanged(true);
    setTimeout(() => setStatusChanged(false), 2000);
  };

  const handleConfirmRentalTerm = (term: RentalTerm) => {
    const defaultAdvisor = user?.nombre || property.captador || allUsers[0]?.nombre || 'Asesor RIV';
    const nextAlquiladoPor = selectedAlquilador || property.alquiladoPor || defaultAdvisor;
    if (!selectedAlquilador) setSelectedAlquilador(nextAlquiladoPor);

    updatePropertyStatus(property.id, 'Alquilada', {
      operacion: 'Alquiler',
      alquiladoPor: nextAlquiladoPor,
      plazoAlquiler: term,
      fechaVenta: new Date().toISOString(),
    });
    setIsRentalTermAlertOpen(false);
    setStatusChanged(true);
    showToast(`Propiedad marcada como Alquilado por un plazo de ${term}.`);
    setTimeout(() => setStatusChanged(false), 2000);
  };

  const handleAssignTxAdvisor = (role: 'vendidoPor' | 'reservadoPor' | 'alquiladoPor', advisorName: string) => {
    if (role === 'vendidoPor') {
      setSelectedVendedor(advisorName);
      updateProperty(property.id, { vendidoPor: advisorName, fechaVenta: property.fechaVenta || new Date().toISOString() });
      showToast(`Venta asignada a ${advisorName}.`);
    } else if (role === 'reservadoPor') {
      setSelectedReservador(advisorName);
      updateProperty(property.id, { reservadoPor: advisorName, fechaVenta: property.fechaVenta || new Date().toISOString() });
      showToast(`Reserva asignada a ${advisorName}.`);
    } else {
      setSelectedAlquilador(advisorName);
      updateProperty(property.id, { alquiladoPor: advisorName, fechaVenta: property.fechaVenta || new Date().toISOString() });
      showToast(`Alquiler asignado a ${advisorName}.`);
    }
  };

  const handleOpenEditModal = () => {
    setEditFormData({
      operacion: property.operacion || (isRental ? 'Alquiler' : 'Venta'),
      codigo: property.codigo || '',
      title: property.title,
      price: String(property.price),
      location: property.location,
      mapsUrl: property.mapsUrl || '',
      beds: String(property.beds),
      baths: String(property.baths),
      sqm: String(property.sqm),
      description: property.description,
      propietarioNombre: property.propietarioNombre || '',
      propietarioTelefono: property.propietarioTelefono || '',
      formasNegociacion: property.formasNegociacion || '',
      metodosPago: property.metodosPago || '',
    });

    const initialImages = [property.image, ...(property.images ?? [])].filter(
      (img, i, arr) => Boolean(img) && arr.indexOf(img) === i
    ) as string[];
    setEditImages(initialImages);
    setUploadError(null);
    setEditError('');
    setIsEditModalOpen(true);
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setEditImages(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSetCoverPhoto = (indexToCover: number) => {
    setEditImages(prev => {
      const target = prev[indexToCover];
      const remaining = prev.filter((_, idx) => idx !== indexToCover);
      return [target, ...remaining];
    });
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadError(null);
    setIsUploadingImages(true);

    const validFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      setUploadError('Por favor selecciona archivos de imagen válidos (PNG, JPG, WEBP).');
      setIsUploadingImages(false);
      return;
    }

    try {
      const uploadPromises = validFiles.map(file => uploadToCloudinary(file));
      const newUrls = await Promise.all(uploadPromises);
      setEditImages(prev => [...prev, ...newUrls.filter(Boolean)]);
    } catch (err: any) {
      console.error('Error al subir imágenes:', err);
      setUploadError(err?.message || 'Error al subir una o más imágenes a Cloudinary.');
    } finally {
      setIsUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFormData.title.trim() || !editFormData.location.trim() || !editFormData.price) {
      setEditError('Título, precio y ubicación son requeridos.');
      return;
    }

    const numPrice = Number(editFormData.price.replace(/\D/g, ''));
    if (isNaN(numPrice) || numPrice <= 0) {
      setEditError('El precio debe ser un número mayor a 0.');
      return;
    }

    const numBeds = Number(editFormData.beds);
    if (!isNaN(numBeds) && numBeds < 0) {
      setEditError('Las habitaciones no pueden ser un valor negativo.');
      return;
    }

    const numBaths = Number(editFormData.baths);
    if (!isNaN(numBaths) && numBaths < 0) {
      setEditError('Los baños no pueden ser un valor negativo.');
      return;
    }

    const numSqm = Number(editFormData.sqm);
    if (!isNaN(numSqm) && numSqm < 0) {
      setEditError('El área (m²) no puede ser un valor negativo.');
      return;
    }

    if (editImages.length === 0) {
      setEditError('El inmueble debe tener al menos una fotografía.');
      return;
    }

    setIsSavingEdit(true);
    setEditError('');
    try {
      const newTitle = editFormData.title.trim();
      const oldTitle = property.title;

      await updateProperty(property.id, {
        operacion: editFormData.operacion,
        status:
          editFormData.operacion === 'Alquiler' && (property.status === 'Vendida' || property.status === 'Reservada')
            ? 'Activa'
            : editFormData.operacion === 'Venta' && property.status === 'Alquilada'
            ? 'Activa'
            : property.status,
        title: newTitle,
        price: Number(editFormData.price.replace(/\D/g, '')) || property.price,
        location: editFormData.location.trim(),
        mapsUrl: editFormData.mapsUrl.trim() || undefined,
        beds: Number(editFormData.beds) || 0,
        baths: Number(editFormData.baths) || 0,
        sqm: Number(editFormData.sqm) || 0,
        description: editFormData.description.trim(),
        image: editImages[0] || '',
        images: editImages,
        propietarioNombre: editFormData.propietarioNombre.trim(),
        propietarioTelefono: editFormData.propietarioTelefono.trim(),
        formasNegociacion: editFormData.formasNegociacion.trim(),
        metodosPago: editFormData.metodosPago.trim(),
      });

      // Si el título cambió, sincronizar notas del CRM para evitar discrepancias
      if (oldTitle && newTitle && oldTitle !== newTitle && crmLogs && updateCrmLog) {
        const matchingLogs = crmLogs.filter(log =>
          normalize(log.notas).includes(normalize(oldTitle))
        );
        for (const log of matchingLogs) {
          const updatedNotes = log.notas.replace(new RegExp(oldTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), newTitle);
          try {
            await updateCrmLog(log.id, { notas: updatedNotes });
          } catch (logErr) {
            console.warn('Aviso: no se pudo actualizar log del CRM con nuevo título:', logErr);
          }
        }
      }

      setIsEditModalOpen(false);
      showToast('Tus cambios han sido guardados.');
    } catch (err: any) {
      console.error('Error al editar propiedad:', err);
      setEditError(err?.message || 'Error al guardar los cambios.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleShare = async () => {
    const codePrefix = property.codigo ? `[${property.codigo}] ` : '';
    const text = `🏠 ${codePrefix}${property.title}\n📍 ${property.location}\n💰 ${formatPrice(property.price, { suffix: ' USD' })}\n🛏 ${property.beds} hab · 🚿 ${property.baths} baños · 📐 ${property.sqm}m²`;
    try {
      if (navigator.share) {
        await navigator.share({ title: property.title, text });
      } else {
        await navigator.clipboard.writeText(text);
        showToast('¡Información copiada al portapapeles!');
      }
    } catch {
      showToast('No se pudo copiar la información al portapapeles.', 'error');
    }
  };

  const PLACEHOLDER = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'400\' height=\'300\' viewBox=\'0 0 400 300\'%3E%3Crect width=\'400\' height=\'300\' fill=\'%23f3f4f6\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' dominant-baseline=\'middle\' text-anchor=\'middle\' fill=\'%239ca3af\' font-size=\'48\'%3E🏠%3C/text%3E%3C/svg%3E';

  return (
    <div className="bg-[#F3F4F6] min-h-[100dvh] relative overflow-hidden pb-12">
      {/* Luces de fondo ambientales de lujo */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-vinotinto/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute top-1/2 left-0 w-72 h-72 bg-dorado/5 rounded-full blur-3xl pointer-events-none -ml-20" />

      {/* GALERÍA DE FOTOS */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="relative w-full h-72 sm:h-80 bg-gray-900"
      >
        <img
          src={imgError[activeImageIndex] ? PLACEHOLDER : allImages[activeImageIndex]}
          alt={`Foto ${activeImageIndex + 1} de ${property.title}`}
          className="w-full h-full object-cover"
          onError={() => setImgError(prev => ({ ...prev, [activeImageIndex]: true }))}
        />

        {/* Overlay gradiente */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30 pointer-events-none" />

        {/* Botón atrás y Logo corporativo ajustado al tamaño exacto del logo */}
        <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => router.back()}
            className="w-10 h-10 bg-black/40 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center text-white hover:bg-black/60 transition shadow-sm"
          >
            <ArrowLeft size={20} />
          </motion.button>
          <div className="h-10 px-2.5 bg-white/95 backdrop-blur-md rounded-xl border border-white/80 shadow-md inline-flex items-center justify-center">
            <BrandLogo size="custom" className="h-7 w-auto" variant="auto" />
          </div>
        </div>

        {/* Botón compartir */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleShare}
          className="absolute top-4 right-16 w-10 h-10 bg-black/40 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center text-white hover:bg-black/60 transition"
        >
          <Share2 size={18} />
        </motion.button>

        {/* Botón exportar */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsExportModalOpen(true)}
          className="absolute top-4 right-4 w-10 h-10 bg-vinotinto backdrop-blur-md border border-dorado/40 rounded-full flex items-center justify-center text-white hover:bg-vinotinto-light transition shadow-md"
        >
          <Download size={18} />
        </motion.button>

        {/* Navegación de imágenes */}
        {allImages.length > 1 && (
          <>
            <button onClick={prevImage} className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/40 backdrop-blur-md border border-white/10 rounded-full flex items-center justify-center text-white hover:bg-black/60 transition">
              <ChevronLeft size={20} />
            </button>
            <button onClick={nextImage} className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/40 backdrop-blur-md border border-white/10 rounded-full flex items-center justify-center text-white hover:bg-black/60 transition">
              <ChevronRight size={20} />
            </button>
          </>
        )}

        {/* Indicadores de foto */}
        {allImages.length > 1 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5">
            {allImages.map((_, i) => (
              <button
                key={i}
                onClick={() => setActiveImageIndex(i)}
                className={`w-2 h-2 rounded-full transition-all ${i === activeImageIndex ? 'bg-dorado w-5 shadow-xs' : 'bg-white/60'}`}
              />
            ))}
          </div>
        )}

        {/* Contador de fotos */}
        <div className="absolute bottom-4 right-4 bg-black/50 backdrop-blur-md text-white text-xs font-bold px-3 py-1 rounded-full border border-white/10">
          {activeImageIndex + 1}/{allImages.length}
        </div>
      </motion.div>

      {/* THUMBNAILS */}
      {allImages.length > 1 && (
        <div className="flex gap-2 px-4 py-3 overflow-x-auto scrollbar-hide bg-white/60 backdrop-blur-sm border-b border-gray-200/60 relative z-10">
          {allImages.map((img, i) => (
            <button
              key={i}
              onClick={() => setActiveImageIndex(i)}
              className={`relative shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                i === activeImageIndex ? 'border-vinotinto shadow-md scale-105' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={imgError[i] ? PLACEHOLDER : img}
                alt=""
                className="w-full h-full object-cover"
                onError={() => setImgError(prev => ({ ...prev, [i]: true }))}
              />
            </button>
          ))}
        </div>
      )}

      {/* CONTENIDO */}
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="px-4 sm:px-6 pt-5 pb-28 space-y-4 relative z-10"
      >

        {/* Tarjeta de Título, Estado, Precio y Código (Simetría en 4 esquinas) */}
        <motion.div variants={itemVariants} className="bg-white/90 backdrop-blur-md rounded-2xl p-5 border border-gray-100 shadow-xs hover:border-dorado/30 transition-all">
          <div className="flex justify-between items-start gap-3 mb-2.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                  isRental
                    ? 'bg-purple-50 text-purple-800 border-purple-200'
                    : 'bg-vinotinto/10 text-vinotinto border-vinotinto/20'
                }`}>
                  {isRental ? '🔑 Alquiler Fijo' : '🏷 En Venta'}
                </span>
                {property.status === 'Alquilada' && property.plazoAlquiler && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-700 text-white shadow-xs">
                    Plazo: {property.plazoAlquiler}
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-tight tracking-tight">
                {property.title}
              </h1>
            </div>
            <span className={`text-xs font-bold px-3 py-1 rounded-full shrink-0 border shadow-xs ${STATUS_STYLE[property.status] ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
              {property.status === 'Alquilada'
                ? `Alquilado${property.plazoAlquiler ? ` · ${property.plazoAlquiler}` : ''}`
                : property.status}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-3xl font-black text-vinotinto tracking-tight leading-none">
              {formatPrice(property.price)} <span className="text-base font-bold text-gray-400">{isRental ? 'USD/mes' : 'USD'}</span>
            </p>
            {property.codigo && (
              <span className="inline-flex items-center px-2.5 py-1 text-[11px] font-bold tracking-wider text-vinotinto bg-vinotinto/10 border border-vinotinto/20 rounded-lg shrink-0">
                {property.codigo}
              </span>
            )}
          </div>
        </motion.div>

        {/* Ubicación */}
        <motion.div variants={itemVariants} className="bg-white/90 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-gray-100 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-gray-600">
            <MapPin size={17} className="text-vinotinto shrink-0" />
            <p className="text-sm font-medium">{property.location}</p>
          </div>
          <a
            href={
              property.mapsUrl?.trim()
                ? property.mapsUrl.trim()
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(property.location + ', Venezuela')}`
            }
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2.5 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 text-blue-600 rounded-xl font-bold text-sm transition-all active:scale-95 group"
          >
            <Map size={16} className="group-hover:scale-110 transition-transform" />
            {property.mapsUrl?.trim() ? 'Ver ubicación exacta en Google Maps' : 'Ver en Google Maps'}
            <ExternalLink size={13} className="opacity-60" />
          </a>
        </motion.div>

        {/* Características */}
        <motion.div variants={itemVariants} className="grid grid-cols-3 gap-3">
          {[
            { icon: <Bed size={20} className="text-vinotinto" />, value: property.beds, label: 'Habitaciones' },
            { icon: <Bath size={20} className="text-vinotinto" />, value: property.baths, label: 'Baños' },
            { icon: <Maximize size={20} className="text-vinotinto" />, value: `${property.sqm}m²`, label: 'Área Total' },
          ].map((f, i) => (
            <div key={i} className="bg-white/90 backdrop-blur-md border border-gray-100 rounded-2xl p-4 text-center shadow-xs hover:border-dorado/40 transition-all">
              <div className="flex justify-center mb-1.5">{f.icon}</div>
              <p className="text-xl font-black text-gray-900 tracking-tight">{f.value}</p>
              <p className="text-xs text-gray-500 mt-0.5 font-medium">{f.label}</p>
            </div>
          ))}
        </motion.div>

        {/* Descripción */}
        <motion.div variants={itemVariants} className="bg-white/90 backdrop-blur-md rounded-2xl p-5 border border-gray-100 shadow-xs">
          <h2 className="text-base font-extrabold text-gray-900 mb-2">Descripción del Inmueble</h2>
          <p className="text-sm text-gray-600 leading-relaxed font-normal">{property.description}</p>
        </motion.div>

        {/* Comodidades */}
        {property.amenities && property.amenities.length > 0 && (
          <motion.div variants={itemVariants}>
            <h2 className="text-base font-bold text-gray-800 mb-3">Comodidades</h2>
            <div className="flex flex-wrap gap-2">
              {property.amenities.map(amenity => (
                <span key={amenity} className="px-3 py-1 bg-vinotinto/5 text-vinotinto border border-vinotinto/10 rounded-full text-xs font-semibold">
                  {amenity}
                </span>
              ))}
            </div>
          </motion.div>
        )}

        {/* Captador + Trazabilidad de Quién Reservó / Quién Vendió */}
        <motion.div variants={itemVariants} className="space-y-2.5">
          <div className="bg-vinotinto/5 border border-vinotinto/10 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-vinotinto flex items-center justify-center shrink-0 shadow-sm">
                <User size={20} className="text-white" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">Asesor Captador</p>
                <p className="font-bold text-gray-800">{property.captador}</p>
                {captadorPhone && (
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 font-medium font-mono">
                    <Phone size={11} className="text-vinotinto" /> {captadorPhone}
                  </p>
                )}
              </div>
            </div>
            {captadorPhone && (
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`https://wa.me/${captadorPhone.replace(/\D/g, '').startsWith('0') ? '58' + captadorPhone.replace(/\D/g, '').slice(1) : captadorPhone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1 active:scale-95"
                  title="Contactar asesor por WhatsApp"
                >
                  <MessageCircle size={13} /> WhatsApp
                </a>
                <a
                  href={`tel:${captadorPhone}`}
                  className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition active:scale-95"
                  title="Llamar al asesor"
                >
                  <Phone size={14} />
                </a>
              </div>
            )}
          </div>

          {/* Tarjeta de Trazabilidad: Quién Reservó, Quién Vendió o Quién Alquiló */}
          {(property.status === 'Reservada' || property.reservadoPor || property.status === 'Vendida' || property.vendidoPor || property.status === 'Alquilada' || property.alquiladoPor) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(property.status === 'Reservada' || property.reservadoPor) && (
                <div className="bg-blue-50/90 border border-blue-200/80 rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <BookmarkCheck size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Reservado por</p>
                    <p className="text-sm font-extrabold text-gray-900 truncate">
                      {property.reservadoPor || property.captador}
                    </p>
                  </div>
                </div>
              )}

              {(property.status === 'Vendida' || property.vendidoPor) && (
                <div className="bg-gradient-to-r from-amber-50 via-yellow-50/90 to-amber-50 border border-dorado/40 rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-vinotinto to-vinotinto-light text-dorado-light flex items-center justify-center shrink-0 shadow-xs">
                    <Award size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-vinotinto">Vendido por</p>
                    <p className="text-sm font-extrabold text-gray-900 truncate">
                      {property.vendidoPor || property.captador}
                    </p>
                  </div>
                </div>
              )}

              {(property.status === 'Alquilada' || property.alquiladoPor) && (
                <div className="bg-purple-50/90 border border-purple-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-xs sm:col-span-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-purple-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <KeyRound size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                        Alquilado por · Plazo: {property.plazoAlquiler || '1 año'}
                      </p>
                      <p className="text-sm font-extrabold text-gray-900 truncate">
                        {property.alquiladoPor || property.captador}
                      </p>
                    </div>
                  </div>
                  {canManageProperty && (
                    <button
                      type="button"
                      onClick={() => setIsRentalTermAlertOpen(true)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-purple-800 text-[11px] font-bold hover:bg-purple-100 transition shrink-0 cursor-pointer"
                    >
                      Cambiar plazo
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Datos del Propietario y Negociación */}
        {(property.propietarioNombre || property.propietarioTelefono || property.formasNegociacion || property.metodosPago) && (
          <motion.div variants={itemVariants} className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                <User size={14} className="text-vinotinto" /> Información de Negociación y Propietario
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {property.propietarioNombre && (
                <div className="bg-gray-50 p-2.5 rounded-xl">
                  <span className="text-gray-400 block mb-0.5 font-medium">Propietario</span>
                  <span className="font-bold text-gray-800 text-sm">{property.propietarioNombre}</span>
                </div>
              )}

              {property.propietarioTelefono && (
                <div className="bg-gray-50 p-2.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-gray-400 block mb-0.5 font-medium">Teléfono de Contacto</span>
                    <span className="font-bold text-gray-800">{property.propietarioTelefono}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`https://wa.me/${property.propietarioTelefono.replace(/\D/g, '').startsWith('0') ? '58' + property.propietarioTelefono.replace(/\D/g, '').slice(1) : property.propietarioTelefono.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 bg-green-500 hover:bg-green-600 text-white rounded-lg shadow-sm transition"
                      title="Escribir por WhatsApp"
                    >
                      <MessageCircle size={15} />
                    </a>
                    <a
                      href={`tel:${property.propietarioTelefono}`}
                      className="p-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition"
                      title="Llamar"
                    >
                      <Phone size={15} />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {property.formasNegociacion && (
              <div className="bg-gray-50 p-2.5 rounded-xl text-xs">
                <span className="text-gray-400 font-medium flex items-center gap-1 mb-1">
                  <CircleDollarSign size={13} className="text-vinotinto" /> Formas de Negociación
                </span>
                <p className="font-semibold text-gray-800 leading-relaxed">{property.formasNegociacion}</p>
              </div>
            )}

            {property.metodosPago && (
              <div className="bg-gray-50 p-2.5 rounded-xl text-xs">
                <span className="text-gray-400 font-medium flex items-center gap-1 mb-1">
                  <CreditCard size={13} className="text-emerald-700" /> Métodos de Pago Aceptados
                </span>
                <p className="font-semibold text-gray-800 leading-relaxed">{property.metodosPago}</p>
              </div>
            )}
          </motion.div>
        )}

        {/* Panel de Gestión (Admin o Asesor Captador) */}
        {canManageProperty && (
          <motion.div variants={itemVariants} className="border-t border-gray-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert size={14} className={isAdmin ? "text-vinotinto" : "text-emerald-600"} />
                {isAdmin ? 'Panel de Gestión (Admin)' : 'Gestión de Mi Inmueble Captado'}
              </p>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isAdmin ? 'bg-vinotinto/10 text-vinotinto' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}>
                {isAdmin ? 'Control Total Admin' : 'Tu captación'}
              </span>
            </div>

            {/* CAMBIAR ESTADO */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-600">
                  Cambiar Estado ({isRental ? 'Modalidad: Alquiler Fijo' : 'Modalidad: Venta'})
                </p>
              </div>
              <div className={`grid gap-2 ${isRental ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                {activeStatusOptions.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleStatusChange(s)}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      property.status === s
                        ? STATUS_STYLE[s] + ' shadow-sm'
                        : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {s === 'Alquilada'
                      ? `🔑 Alquilado${property.status === 'Alquilada' && property.plazoAlquiler ? ` (${property.plazoAlquiler})` : ''}`
                      : s}
                  </button>
                ))}
              </div>

              {/* Selector de quién alquiló y plazo cuando el estado es Alquilada */}
              {property.status === 'Alquilada' && (
                <div className="bg-purple-50/80 border border-purple-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-900">
                      Plazo del alquiler: <strong className="text-purple-700">{property.plazoAlquiler || '1 año'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsRentalTermAlertOpen(true)}
                      className="text-[11px] font-bold text-purple-700 underline cursor-pointer"
                    >
                      Cambiar plazo
                    </button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-purple-900 mb-1">
                      ¿Qué asesor concretó el alquiler?
                    </label>
                    <select
                      value={property.alquiladoPor || selectedAlquilador || property.captador || ''}
                      onChange={e => handleAssignTxAdvisor('alquiladoPor', e.target.value)}
                      className="w-full p-2 bg-white border border-purple-200 rounded-lg text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 cursor-pointer"
                    >
                      {allUsers.map(u => (
                        <option key={u.id} value={u.nombre}>
                          {u.nombre} ({u.rol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Selector de quién reservó cuando el estado es Reservada */}
              {property.status === 'Reservada' && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-1.5">
                  <label className="block text-[11px] font-bold text-blue-800">
                    ¿Qué asesor realizó la reserva?
                  </label>
                  <select
                    value={property.reservadoPor || selectedReservador || property.captador || ''}
                    onChange={e => handleAssignTxAdvisor('reservadoPor', e.target.value)}
                    className="w-full p-2 bg-white border border-blue-200 rounded-lg text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                  >
                    {allUsers.map(u => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre} ({u.rol})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Selector de quién vendió cuando el estado es Vendida */}
              {property.status === 'Vendida' && (
                <div className="bg-amber-50/80 border border-dorado/40 rounded-xl p-3 space-y-1.5">
                  <label className="block text-[11px] font-bold text-vinotinto">
                    ¿Qué asesor concretó la venta?
                  </label>
                  <select
                    value={property.vendidoPor || selectedVendedor || property.captador || ''}
                    onChange={e => handleAssignTxAdvisor('vendidoPor', e.target.value)}
                    className="w-full p-2 bg-white border border-dorado/50 rounded-lg text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-vinotinto/30 cursor-pointer"
                  >
                    {allUsers.map(u => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre} ({u.rol})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {statusChanged && (
                <div className="flex items-center gap-1.5 mt-2 text-green-600 text-xs font-semibold">
                  <CheckCircle size={13} /> Estado actualizado correctamente
                </div>
              )}
            </div>

            {/* BOTÓN EDITAR */}
            <button
              onClick={handleOpenEditModal}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-vinotinto/30 bg-vinotinto/5 text-vinotinto font-bold hover:bg-vinotinto/10 active:scale-95 transition-all text-sm"
            >
              <Edit3 size={16} />
              Editar Datos del Inmueble
            </button>

            {/* ELIMINAR */}
            <button
              onClick={handleDelete}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-500 font-bold hover:bg-red-100 active:scale-95 transition-all text-sm"
            >
              <Trash2 size={16} />
              Eliminar Inmueble
            </button>
          </motion.div>
        )}
      </motion.div>

      {/* MODAL DE EDICIÓN DE INMUEBLE */}
      <AnimatePresence>
        {isEditModalOpen && (
          <div className="modal-overlay fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="modal-container bg-white w-full max-w-lg rounded-3xl p-5 sm:p-6 shadow-2xl overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <Edit3 size={20} className="text-vinotinto" />
                  <h2 className="text-lg font-bold text-gray-900">Editar Inmueble</h2>
                </div>
                <button
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition"
                >
                  <X size={18} />
                </button>
              </div>

              {editError && (
                <div className="p-3 mb-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0 text-red-500" />
                  <span>{editError}</span>
                </div>
              )}

              <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                {/* ── GESTIÓN DE FOTOGRAFÍAS ── */}
                <div className="bg-gray-50/80 p-3.5 rounded-2xl border border-gray-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-gray-800 text-xs flex items-center gap-1.5">
                      <Camera size={14} className="text-vinotinto" /> Fotografías ({editImages.length})
                    </label>
                    <span className="text-[10px] text-gray-400">
                      La primera foto es la portada
                    </span>
                  </div>

                  {uploadError && (
                    <div className="p-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 text-red-500" />
                      <span>{uploadError}</span>
                    </div>
                  )}

                  {/* Grid de Fotos Existentes */}
                  {editImages.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {editImages.map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative group rounded-xl overflow-hidden border border-gray-200 bg-white aspect-square shadow-sm">
                          <img
                            src={url}
                            alt={`Foto ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 ? (
                            <span className="absolute top-1 left-1 bg-vinotinto text-white text-[9px] font-black px-1.5 py-0.5 rounded shadow">
                              Portada
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetCoverPhoto(idx)}
                              title="Establecer como portada"
                              className="absolute top-1 left-1 bg-black/60 hover:bg-dorado hover:text-gray-900 text-white p-1 rounded-md opacity-0 group-hover:opacity-100 transition shadow"
                            >
                              <Star size={11} />
                            </button>
                          )}

                          {/* Botón Borrar Foto */}
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            title="Eliminar foto"
                            className="absolute top-1 right-1 bg-red-600/90 hover:bg-red-700 text-white p-1 rounded-md transition shadow"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Botón para Añadir/Subir Fotos */}
                  <div>
                    <label className={`w-full border-2 border-dashed rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition ${
                      isUploadingImages
                        ? 'border-vinotinto/40 bg-vinotinto/5 pointer-events-none'
                        : 'border-gray-200 hover:border-vinotinto hover:bg-vinotinto/5 bg-white'
                    }`}>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={handleFilesSelected}
                        disabled={isUploadingImages}
                      />
                      {isUploadingImages ? (
                        <div className="flex items-center gap-2 text-vinotinto font-bold text-xs py-1">
                          <Loader2 size={16} className="animate-spin" />
                          <span>Subiendo imágenes a la nube...</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-gray-600 font-semibold text-xs py-1">
                          <UploadCloud size={16} className="text-vinotinto" />
                          <span>Añadir o subir más fotos</span>
                          <span className="text-[10px] text-gray-400 font-normal">(PNG, JPG, WEBP)</span>
                        </div>
                      )}
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEditFormData({ ...editFormData, operacion: 'Venta' })}
                    className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      editFormData.operacion === 'Venta'
                        ? 'bg-vinotinto text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    🏷 En Venta
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditFormData({ ...editFormData, operacion: 'Alquiler' })}
                    className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      editFormData.operacion === 'Alquiler'
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    🔑 Alquiler Fijo
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <label className="block font-bold text-gray-700 mb-1">Código Único (Fijo)</label>
                    <div
                      className="w-full p-2.5 bg-vinotinto/5 border border-vinotinto/25 rounded-xl text-sm font-black text-vinotinto flex items-center justify-between select-none cursor-not-allowed"
                      title="El código único del inmueble no puede ser modificado"
                    >
                      <span>{property.codigo || 'N/A'}</span>
                      <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-vinotinto text-white">
                        Fijo
                      </span>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-gray-700 mb-1">Título del Inmueble *</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={editFormData.title}
                      onChange={e => setEditFormData({ ...editFormData, title: e.target.value })}
                      required
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                    />
                    <p className="text-[10px] text-gray-400 text-right mt-0.5">{editFormData.title.length}/100</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Precio (USD) *</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={editFormData.price}
                      onChange={e => setEditFormData({ ...editFormData, price: e.target.value })}
                      required
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-black text-vinotinto"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Área (m²)</label>
                    <input
                      type="number"
                      min="0"
                      value={editFormData.sqm}
                      onChange={e => setEditFormData({ ...editFormData, sqm: e.target.value })}
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-gray-700">Ubicación *</label>
                    <span className="text-[10px] text-gray-400">{editFormData.location.length}/120</span>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={editFormData.location}
                    onChange={e => setEditFormData({ ...editFormData, location: e.target.value })}
                    required
                    className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                  />
                </div>

                {/* URL de Google Maps */}
                <div>
                  <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1.5">
                    <Map size={13} className="text-blue-500" />
                    Enlace de Google Maps
                    <span className="text-gray-400 font-normal text-[10px] ml-1">(opcional)</span>
                  </label>
                  <input
                    type="url"
                    value={editFormData.mapsUrl}
                    onChange={e => setEditFormData({ ...editFormData, mapsUrl: e.target.value })}
                    placeholder="https://maps.app.goo.gl/..."
                    className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-400/40 focus:border-blue-400 outline-none text-sm font-mono"
                  />
                  {editFormData.mapsUrl.trim() && (
                    <div className="mt-1.5 flex items-center justify-between">
                      <p className="text-[10px] text-green-600 font-semibold flex items-center gap-1">
                        ✓ Enlace personalizado guardado
                      </p>
                      <a
                        href={editFormData.mapsUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-blue-500 font-bold underline underline-offset-2 hover:text-blue-700"
                      >
                        Verificar enlace →
                      </a>
                    </div>
                  )}
                  {!editFormData.mapsUrl.trim() && (
                    <p className="text-[10px] text-gray-400 mt-1">
                      Si no se ingresa, se usará la búsqueda automática por nombre de zona.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Habitaciones</label>
                    <input
                      type="number"
                      min="0"
                      value={editFormData.beds}
                      onChange={e => setEditFormData({ ...editFormData, beds: e.target.value })}
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Baños</label>
                    <input
                      type="number"
                      min="0"
                      value={editFormData.baths}
                      onChange={e => setEditFormData({ ...editFormData, baths: e.target.value })}
                      className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-gray-700">Descripción</label>
                    <span className="text-[10px] text-gray-400">{editFormData.description.length}/1200</span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={editFormData.description}
                    onChange={e => setEditFormData({ ...editFormData, description: e.target.value })}
                    className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm leading-relaxed"
                  />
                </div>

                {/* Datos Propietario y Negociación */}
                <div className="border-t border-gray-100 pt-3 space-y-3">
                  <p className="font-bold text-gray-500 uppercase tracking-wider text-[11px]">
                    Datos del Propietario y Negociación
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Nombre Propietario</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={editFormData.propietarioNombre}
                        onChange={e => setEditFormData({ ...editFormData, propietarioNombre: e.target.value })}
                        className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Teléfono</label>
                      <input
                        type="text"
                        maxLength={25}
                        value={editFormData.propietarioTelefono}
                        onChange={e => setEditFormData({ ...editFormData, propietarioTelefono: e.target.value })}
                        className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Formas de Negociación</label>
                    <input
                      type="text"
                      maxLength={200}
                      value={editFormData.formasNegociacion}
                      onChange={e => setEditFormData({ ...editFormData, formasNegociacion: e.target.value })}
                      placeholder="Ej: Precio negociable, acepta financiamiento..."
                      className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Métodos de Pago Aceptados</label>
                    <input
                      type="text"
                      maxLength={200}
                      value={editFormData.metodosPago}
                      onChange={e => setEditFormData({ ...editFormData, metodosPago: e.target.value })}
                      placeholder="Ej: Efectivo USD, Zelle, Transferencia..."
                      className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="flex-[2] py-2.5 bg-vinotinto text-white rounded-xl font-bold hover:bg-[#a60029] flex items-center justify-center gap-1.5 shadow-md disabled:opacity-60 transition"
                  >
                    <Save size={15} />
                    {isSavingEdit ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ALERTA / MODAL PARA SELECCIONAR PLAZO DE ALQUILER (3 MESES, 6 MESES O 1 AÑO) */}
      <AnimatePresence>
        {isRentalTermAlertOpen && (
          <div className="modal-overlay fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-100 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                    <KeyRound size={11} /> Contrato de Alquiler Fijo
                  </span>
                  <h3 className="text-lg font-extrabold text-gray-900 mt-1">
                    ¿En qué plazo se alquiló la propiedad?
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Selecciona la duración del contrato para registrar el alquiler:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRentalTermAlertOpen(false)}
                  className="p-1.5 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {RENTAL_TERMS.map(term => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleConfirmRentalTerm(term)}
                    className={`w-full py-3.5 px-4 rounded-2xl border text-sm font-extrabold flex items-center justify-between transition cursor-pointer ${
                      property.plazoAlquiler === term && property.status === 'Alquilada'
                        ? 'bg-purple-700 text-white border-purple-700 shadow-md shadow-purple-700/20'
                        : 'bg-purple-50/70 hover:bg-purple-100 text-purple-900 border-purple-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Calendar size={16} />
                      Plazo de {term}
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isExportModalOpen && (
        <ExportModal
          property={property}
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
        />
      )}
    </div>
  );
}
