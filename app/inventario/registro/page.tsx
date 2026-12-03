'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import {
  MapPin, Check, ArrowRight, ArrowLeft, UserCheck, CheckCircle,
  Home, Building2, Store, Maximize2, TreePine, Briefcase, Layers,
  Phone, User, CircleDollarSign, CreditCard, AlertTriangle, Info,
  Search, ChevronDown, ChevronUp, Plus, Users, X, CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import ImageUploader from '../../components/ImageUploader';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { normalize } from '../../lib/searchEngine';
import {
  MARGARITA_LOCATIONS,
  PROPERTY_TYPES,
  RENTAL_TERMS,
  generateNextCodigo,
  type PropertyType,
  type OperationType,
  type RentalTerm,
} from '../../context/DataContext';
import BrandLogo from '../../components/BrandLogo';
import { fmt, formatPrice } from '../../lib/currency';

// ─── Icono por tipo ───────────────────────────────────────────────────────────
const TYPE_ICONS: Record<PropertyType, React.ReactNode> = {
  'Apartamento': <Building2 size={18} />,
  'Casa / Quinta': <Home size={18} />,
  'Townhouse': <Layers size={18} />,
  'Penthouse': <Maximize2 size={18} />,
  'Local Comercial': <Store size={18} />,
  'Oficina': <Briefcase size={18} />,
  'Terreno': <TreePine size={18} />,
};

// ─── Config de campos por tipo ────────────────────────────────────────────────
interface TypeConfig {
  label: string;
  showBeds: boolean;
  showBaths: boolean;
  showSqm: boolean;
  bedsLabel: string;
  sqmLabel: string;
  priceLabel: string;
  pricePlaceholder: string;
  sqmPlaceholder: string;
  amenities: string[];
  descriptionHint: string;
}

const TYPE_CONFIG: Record<PropertyType, TypeConfig> = {
  'Apartamento': {
    label: 'Apartamento',
    showBeds: true, showBaths: true, showSqm: true,
    bedsLabel: 'Habitaciones',
    sqmLabel: 'm²',
    priceLabel: 'Precio de venta (USD)',
    pricePlaceholder: 'Ej: 55000',
    sqmPlaceholder: '85',
    amenities: [
      'Piscina', 'Planta Eléctrica', 'Pozo de Agua', 'Vigilancia 24/7',
      'Amoblado', 'Vista al Mar', 'Gimnasio', 'Ascensor', 'Estacionamiento Techado',
      'Área de BBQ', 'Jacuzzi', 'Baño de Visitas',
    ],
    descriptionHint: 'Describe piso, acabados, vista, áreas comunes...',
  },
  'Casa / Quinta': {
    label: 'Casa / Quinta',
    showBeds: true, showBaths: true, showSqm: true,
    bedsLabel: 'Habitaciones',
    sqmLabel: 'm² construidos',
    priceLabel: 'Precio de venta (USD)',
    pricePlaceholder: 'Ej: 95000',
    sqmPlaceholder: '180',
    amenities: [
      'Piscina', 'Planta Eléctrica', 'Pozo de Agua', 'Vigilancia 24/7',
      'Amoblado', 'Vista al Mar', 'Estacionamiento Techado', 'Área de BBQ',
      'Jardín', 'Cuarto de Servicio', 'Depósito', 'Rancho / Palapa',
    ],
    descriptionHint: 'Describe el terreno, niveles, jardín, acabados, garaje...',
  },
  'Townhouse': {
    label: 'Townhouse',
    showBeds: true, showBaths: true, showSqm: true,
    bedsLabel: 'Habitaciones',
    sqmLabel: 'm²',
    priceLabel: 'Precio de venta (USD)',
    pricePlaceholder: 'Ej: 75000',
    sqmPlaceholder: '140',
    amenities: [
      'Piscina', 'Planta Eléctrica', 'Vigilancia 24/7', 'Amoblado',
      'Vista al Mar', 'Área de BBQ', 'Estacionamiento Techado',
      'Terraza Privada', 'Depósito',
    ],
    descriptionHint: 'Indica niveles, distribución, áreas del conjunto...',
  },
  'Penthouse': {
    label: 'Penthouse',
    showBeds: true, showBaths: true, showSqm: true,
    bedsLabel: 'Habitaciones',
    sqmLabel: 'm² (incluye terraza)',
    priceLabel: 'Precio de venta (USD)',
    pricePlaceholder: 'Ej: 180000',
    sqmPlaceholder: '280',
    amenities: [
      'Terraza Privada', 'Jacuzzi', 'Vista al Mar', 'Ascensor Privado',
      'Piscina', 'Planta Eléctrica', 'Vigilancia 24/7', 'Amoblado',
      'Estacionamiento Techado', 'Gimnasio',
    ],
    descriptionHint: 'Describe vista panorámica, terraza, jacuzzi, acceso...',
  },
  'Local Comercial': {
    label: 'Local Comercial',
    showBeds: false, showBaths: true, showSqm: true,
    bedsLabel: '',
    sqmLabel: 'm²',
    priceLabel: 'Precio de venta / Alquiler (USD)',
    pricePlaceholder: 'Ej: 35000',
    sqmPlaceholder: '60',
    amenities: [
      'Aire Acondicionado', 'Vitrinas', 'A pie de calle',
      'Almacén / Depósito', 'Estacionamiento', 'Planta Eléctrica',
      'Baño de Visitas', 'Área de Oficinas',
    ],
    descriptionHint: 'Describe el uso actual, tráfico de la zona, acceso vehicular...',
  },
  'Oficina': {
    label: 'Oficina',
    showBeds: false, showBaths: true, showSqm: true,
    bedsLabel: '',
    sqmLabel: 'm²',
    priceLabel: 'Precio de venta / Alquiler (USD)',
    pricePlaceholder: 'Ej: 28000',
    sqmPlaceholder: '45',
    amenities: [
      'Aire Acondicionado', 'Ascensor', 'Estacionamiento', 'Vigilancia 24/7',
      'Planta Eléctrica', 'Sala de Reuniones', 'Área de Recepción',
    ],
    descriptionHint: 'Número de cubículos, sala de reuniones, piso del edificio...',
  },
  'Terreno': {
    label: 'Terreno',
    showBeds: false, showBaths: false, showSqm: true,
    bedsLabel: '',
    sqmLabel: 'm² del terreno',
    priceLabel: 'Precio de venta (USD)',
    pricePlaceholder: 'Ej: 25000',
    sqmPlaceholder: '500',
    amenities: [
      'Frente de Carretera', 'Escritura Limpia', 'Servicios Públicos',
      'Vista al Mar', 'Agua Propia', 'Urbanizado',
    ],
    descriptionHint: 'Describe la topografía, uso de suelo, frente, fondo, linderos...',
  },
};

// ─── Opciones de Negociación y Pago ──────────────────────────────────────────
const FORMAS_NEGOCIACION_PRESETS = [
  'Precio negociable',
  'Precio fijo (no negociable)',
  'Acepta financiamiento corto plazo',
  'Acepta permuta / vehículo',
  'Acepta inmueble menor valor',
  'Escucha ofertas razonables',
];

const METODOS_PAGO_PRESETS = [
  'Efectivo USD (Cash)',
  'Transferencia Zelle',
  'Cripto / USDT (Binance)',
  'Transferencia Internacional (USA/Panamá/Europa)',
  'Transferencia Nacional Bolívares (Tasa BCV)',
  'Depósito en Cuenta Custodia USD',
];

// ─── Formateo de precio ───────────────────────────────────────────────────────
function formatPriceDisplay(val: string): string {
  const num = parseInt(val.replace(/\D/g, ''));
  if (isNaN(num)) return '';
  return fmt(num);
}

// ─── Helpers de Propietarios Registrados ─────────────────────────────────────────
export interface RegisteredOwner {
  nombre: string;
  telefono: string;
  formasNegociacionTags: string[];
  formasNegociacionExtra: string;
  metodosPagoTags: string[];
  metodosPagoExtra: string;
  totalProperties: number;
  propertyTitles: string[];
}

function parseNegociacion(raw: string): { tags: string[]; extra: string } {
  if (!raw) return { tags: [], extra: '' };
  const tags: string[] = [];
  FORMAS_NEGOCIACION_PRESETS.forEach(preset => {
    if (raw.toLowerCase().includes(preset.toLowerCase())) {
      tags.push(preset);
    }
  });
  let extra = raw;
  FORMAS_NEGOCIACION_PRESETS.forEach(preset => {
    const reg = new RegExp(preset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    extra = extra.replace(reg, '');
  });
  extra = extra.replace(/^[.\s,;-]+|[.\s,;-]+$/g, '').trim();
  return { tags, extra };
}

function parseMetodosPago(raw: string): { tags: string[]; extra: string } {
  if (!raw) return { tags: [], extra: '' };
  const tags: string[] = [];
  METODOS_PAGO_PRESETS.forEach(preset => {
    if (raw.toLowerCase().includes(preset.toLowerCase())) {
      tags.push(preset);
    }
  });
  let extra = raw;
  METODOS_PAGO_PRESETS.forEach(preset => {
    const reg = new RegExp(preset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    extra = extra.replace(reg, '');
  });
  extra = extra.replace(/^[.\s,;-]+|[.\s,;-]+$/g, '').trim();
  return { tags, extra };
}

function extractPhoneFromText(text: string): string {
  if (!text) return '';
  const match = text.match(/(?:Teléfono(?:\s*Propietario)?:\s*)([+0-9\s\-]{7,20})/i) ||
    text.match(/(\+?58\s*4\d{2}[\s\-]?\d{7}|04\d{2}[\s\-]?\d{7})/);
  if (!match) return '';
  return match[1].trim();
}

export default function RegistroPropiedad() {
  const router = useRouter();
  const { properties, crmLogs, addProperty, addCrmLog } = useData();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const totalSteps = 5;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Propietarios Registrados y Selector
  const [ownerMode, setOwnerMode] = useState<'existing' | 'new'>('existing');
  const [selectedOwner, setSelectedOwner] = useState<RegisteredOwner | null>(null);
  const [ownerSearchQuery, setOwnerSearchQuery] = useState('');
  const [ownerDropdownOpen, setOwnerDropdownOpen] = useState(false);
  const [showCustomizeTerms, setShowCustomizeTerms] = useState(false);
  const ownerDropdownRef = useRef<HTMLDivElement>(null);

  // Tipo seleccionado
  const [selectedType, setSelectedType] = useState<PropertyType>('Apartamento');
  const config = useMemo(() => TYPE_CONFIG[selectedType], [selectedType]);

  const suggestedCodigo = useMemo(() => generateNextCodigo(properties), [properties]);

  const [formData, setFormData] = useState({
    // Inmueble
    operacion: 'Venta' as OperationType,
    plazoAlquiler: '1 año' as RentalTerm,
    codigo: '',
    titulo: '',
    precio: '',
    habitaciones: '',
    banos: '',
    area: '',
    descripcion: '',
    ubicacion: '',
    imagenes: [] as string[],
    status: 'Activa',
    amenities: [] as string[],

    // Propietario y Negociación
    propietarioNombre: '',
    propietarioTelefono: '',
    formasNegociacionTags: [] as string[],
    formasNegociacionExtra: '',
    metodosPagoTags: [] as string[],
    metodosPagoExtra: '',
  });
  const [isRentalTermAlertOpen, setIsRentalTermAlertOpen] = useState(false);

  // Directorio unificado de propietarios a partir de properties y crmLogs
  const registeredOwners = useMemo<RegisteredOwner[]>(() => {
    const map = new Map<string, RegisteredOwner>();

    properties.forEach(p => {
      const name = (p.propietarioNombre || '').trim();
      if (!name || name.length < 3) return;
      const key = normalize(name);

      const parsedNeg = parseNegociacion(p.formasNegociacion || '');
      const parsedPago = parseMetodosPago(p.metodosPago || '');

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          nombre: name,
          telefono: p.propietarioTelefono || '',
          formasNegociacionTags: parsedNeg.tags,
          formasNegociacionExtra: parsedNeg.extra,
          metodosPagoTags: parsedPago.tags,
          metodosPagoExtra: parsedPago.extra,
          totalProperties: 1,
          propertyTitles: p.title ? [p.title] : [],
        });
      } else {
        existing.totalProperties += 1;
        if (p.title && !existing.propertyTitles.includes(p.title)) {
          existing.propertyTitles.push(p.title);
        }
        if (!existing.telefono && p.propietarioTelefono) {
          existing.telefono = p.propietarioTelefono;
        }
        if (existing.formasNegociacionTags.length === 0 && parsedNeg.tags.length > 0) {
          existing.formasNegociacionTags = parsedNeg.tags;
          existing.formasNegociacionExtra = parsedNeg.extra;
        }
        if (existing.metodosPagoTags.length === 0 && parsedPago.tags.length > 0) {
          existing.metodosPagoTags = parsedPago.tags;
          existing.metodosPagoExtra = parsedPago.extra;
        }
      }
    });

    (crmLogs || []).forEach(log => {
      const name = (log.cliente || '').trim();
      if (!name || name.length < 3) return;
      const key = normalize(name);

      const note = log.notas || '';
      const phone = extractPhoneFromText(note);
      const negMatch = note.match(/Formas de Negociación:\s*([^\n]+)/i);
      const pagoMatch = note.match(/Métodos de Pago(?: Aceptados)?:\s*([^\n]+)/i);
      const parsedNeg = parseNegociacion(negMatch ? negMatch[1].trim() : '');
      const parsedPago = parseMetodosPago(pagoMatch ? pagoMatch[1].trim() : '');

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          nombre: name,
          telefono: phone,
          formasNegociacionTags: parsedNeg.tags,
          formasNegociacionExtra: parsedNeg.extra,
          metodosPagoTags: parsedPago.tags,
          metodosPagoExtra: parsedPago.extra,
          totalProperties: 0,
          propertyTitles: [],
        });
      } else {
        if (!existing.telefono && phone) existing.telefono = phone;
        if (existing.formasNegociacionTags.length === 0 && parsedNeg.tags.length > 0) {
          existing.formasNegociacionTags = parsedNeg.tags;
          existing.formasNegociacionExtra = parsedNeg.extra;
        }
        if (existing.metodosPagoTags.length === 0 && parsedPago.tags.length > 0) {
          existing.metodosPagoTags = parsedPago.tags;
          existing.metodosPagoExtra = parsedPago.extra;
        }
      }
    });

    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [properties, crmLogs]);

  // Si no hay propietarios registrados, el modo inicial es 'new'
  useEffect(() => {
    if (registeredOwners.length === 0) {
      setOwnerMode('new');
    }
  }, [registeredOwners.length]);

  // Cerrar dropdown de propietarios al hacer click fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ownerDropdownRef.current && !ownerDropdownRef.current.contains(e.target as Node)) {
        setOwnerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Propietarios filtrados por búsqueda
  const filteredOwners = useMemo(() => {
    const q = normalize(ownerSearchQuery.trim());
    if (!q) return registeredOwners;
    return registeredOwners.filter(o => {
      const normName = normalize(o.nombre);
      const rawPhone = o.telefono.replace(/\D/g, '');
      const qDigits = q.replace(/\D/g, '');
      const matchesName = normName.includes(q);
      const matchesPhone = qDigits.length > 0 && rawPhone.includes(qDigits);
      return matchesName || matchesPhone;
    });
  }, [registeredOwners, ownerSearchQuery]);

  // Manejadores de selección de propietario
  const handleSelectExistingOwner = (owner: RegisteredOwner) => {
    setSelectedOwner(owner);
    setOwnerDropdownOpen(false);
    setOwnerSearchQuery('');

    // Asegurar tags de negociación y pago por defecto si estaban vacíos
    const negTags = owner.formasNegociacionTags.length > 0
      ? owner.formasNegociacionTags
      : (owner.formasNegociacionExtra ? [] : ['Precio negociable']);

    const pagoTags = owner.metodosPagoTags.length > 0
      ? owner.metodosPagoTags
      : (owner.metodosPagoExtra ? [] : ['Efectivo USD (Cash)']);

    setFormData(prev => ({
      ...prev,
      propietarioNombre: owner.nombre,
      propietarioTelefono: owner.telefono || prev.propietarioTelefono,
      formasNegociacionTags: negTags,
      formasNegociacionExtra: owner.formasNegociacionExtra || '',
      metodosPagoTags: pagoTags,
      metodosPagoExtra: owner.metodosPagoExtra || '',
    }));
  };

  const handleDeselectOwner = () => {
    setSelectedOwner(null);
    setOwnerSearchQuery('');
    setShowCustomizeTerms(false);
    setFormData(prev => ({
      ...prev,
      propietarioNombre: '',
      propietarioTelefono: '',
      formasNegociacionTags: [],
      formasNegociacionExtra: '',
      metodosPagoTags: [],
      metodosPagoExtra: '',
    }));
  };

  const handleSwitchToNew = () => {
    setOwnerMode('new');
    setSelectedOwner(null);
    setShowCustomizeTerms(false);
    setFormData(prev => ({
      ...prev,
      propietarioNombre: '',
      propietarioTelefono: '',
      formasNegociacionTags: [],
      formasNegociacionExtra: '',
      metodosPagoTags: [],
      metodosPagoExtra: '',
    }));
  };

  const handleSwitchToExisting = () => {
    setOwnerMode('existing');
    setShowCustomizeTerms(false);
  };

  // Ubicación custom dropdown
  const [locQuery, setLocQuery] = useState('');
  const [locOpen, setLocOpen] = useState(false);
  const locRef = useRef<HTMLDivElement>(null);

  // Filtrar ubicaciones según lo que escribe
  const filteredLocs = useMemo(() => {
    const q = locQuery.toLowerCase().trim();
    if (!q) return MARGARITA_LOCATIONS.slice(0, 8);
    return MARGARITA_LOCATIONS.filter(l => l.toLowerCase().includes(q)).slice(0, 8);
  }, [locQuery]);

  // Cerrar al hacer click fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (locRef.current && !locRef.current.contains(e.target as Node)) {
        setLocOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ─── Detección de duplicados ────────────────────────────────────────────────
  const duplicateProperty = useMemo(() => {
    if (!formData.titulo.trim() || !formData.ubicacion.trim()) return null;
    const normTitle = normalize(formData.titulo);
    const normLoc = normalize(formData.ubicacion);
    const rawPhone = formData.propietarioTelefono.replace(/\D/g, '');
    const normPhone = rawPhone.length >= 7 ? rawPhone.slice(-10) : '';

    return properties.find(p => {
      const pTitle = normalize(p.title);
      const pLoc = normalize(p.location);
      const pRawPhone = (p.propietarioTelefono ?? '').replace(/\D/g, '');
      const pPhone = pRawPhone.length >= 7 ? pRawPhone.slice(-10) : '';

      // Criterio 1: Mismo título y misma ubicación
      const sameTitleAndLoc = pTitle === normTitle && pLoc === normLoc;
      // Criterio 2: Mismo teléfono de propietario y misma ubicación o título
      const samePhoneAndLoc = normPhone.length >= 7 && pPhone === normPhone && (pLoc === normLoc || pTitle === normTitle);

      return sameTitleAndLoc || samePhoneAndLoc;
    });
  }, [formData.titulo, formData.ubicacion, formData.propietarioTelefono, properties]);

  const selectLocation = (loc: string) => {
    setFormData(prev => ({ ...prev, ubicacion: loc }));
    setLocQuery(loc);
    setLocOpen(false);
  };

  const handleTypeChange = (t: PropertyType) => {
    setSelectedType(t);
    setFormData(prev => ({
      ...prev,
      amenities: prev.amenities.filter(a => TYPE_CONFIG[t].amenities.includes(a)),
      habitaciones: TYPE_CONFIG[t].showBeds ? prev.habitaciones : '',
      banos: TYPE_CONFIG[t].showBaths ? prev.banos : '',
    }));
  };

  const handleAmenityToggle = (amenity: string) => {
    setFormData(prev => {
      const isSelected = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: isSelected
          ? prev.amenities.filter(a => a !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  };

  const handleNegociacionToggle = (tag: string) => {
    setFormData(prev => {
      const isSelected = prev.formasNegociacionTags.includes(tag);
      return {
        ...prev,
        formasNegociacionTags: isSelected
          ? prev.formasNegociacionTags.filter(t => t !== tag)
          : [...prev.formasNegociacionTags, tag],
      };
    });
  };

  const handleMetodoPagoToggle = (tag: string) => {
    setFormData(prev => {
      const isSelected = prev.metodosPagoTags.includes(tag);
      return {
        ...prev,
        metodosPagoTags: isSelected
          ? prev.metodosPagoTags.filter(t => t !== tag)
          : [...prev.metodosPagoTags, tag],
      };
    });
  };

  const handleUploadComplete = (urls: string[]) => {
    setFormData(prev => ({ ...prev, imagenes: urls }));
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    if (['area', 'habitaciones', 'banos'].includes(name)) {
      if (value.startsWith('-')) return;
      const num = Number(value);
      if (!isNaN(num) && num < 0) return;
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // ─── Validación estricta ("a juro llenar toda la info") ─────────────────────
  const stepValidation = useMemo(() => {
    // Paso 1: Datos del Inmueble
    const step1Valid = Boolean(
      formData.titulo.trim().length >= 4 &&
      formData.ubicacion.trim().length >= 3 &&
      parseInt(formData.precio.replace(/\D/g, '')) > 0 &&
      parseInt(formData.area) > 0 &&
      (!config.showBeds || (formData.habitaciones !== '' && parseInt(formData.habitaciones) >= 0)) &&
      (!config.showBaths || (formData.banos !== '' && parseInt(formData.banos) >= 0))
    );

    // Paso 2: Detalles y Comodidades
    const step2Valid = Boolean(
      formData.descripcion.trim().length >= 15 &&
      formData.amenities.length >= 1
    );

    // Paso 3: Propietario y Negociación
    const phoneDigits = formData.propietarioTelefono.replace(/\D/g, '');
    const hasNegociacion = formData.formasNegociacionTags.length > 0 || formData.formasNegociacionExtra.trim().length > 0;
    const hasMetodoPago = formData.metodosPagoTags.length > 0 || formData.metodosPagoExtra.trim().length > 0;
    const step3Valid = selectedOwner
      ? Boolean(formData.propietarioNombre.trim().length >= 3 && phoneDigits.length >= 7)
      : Boolean(
        formData.propietarioNombre.trim().length >= 3 &&
        phoneDigits.length >= 7 &&
        hasNegociacion &&
        hasMetodoPago
      );

    // Paso 4: Fotos
    const step4Valid = formData.imagenes.length > 0;

    return {
      step1: step1Valid,
      step2: step2Valid,
      step3: step3Valid,
      step4: step4Valid,
      allValid: step1Valid && step2Valid && step3Valid && step4Valid && !duplicateProperty,
    };
  }, [formData, config, duplicateProperty, selectedOwner]);

  const canProceed = () => {
    if (step === 1) return stepValidation.step1;
    if (step === 2) return stepValidation.step2;
    if (step === 3) return stepValidation.step3;
    if (step === 4) return stepValidation.step4;
    return stepValidation.allValid;
  };

  const handleSubmit = async () => {
    // 1. Verificación de duplicados
    if (duplicateProperty) {
      setSubmitError(`No es posible registrar: Ya existe un inmueble duplicado ("${duplicateProperty.title}" en ${duplicateProperty.location}).`);
      return;
    }

    // 2. Verificación estricta de campos obligatorios
    if (!stepValidation.allValid) {
      setSubmitError('Debes completar toda la información requerida en cada uno de los pasos antes de publicar.');
      return;
    }

    setSubmitError('');
    setIsSubmitting(true);

    try {
      const formasNegociacionFinal = [
        ...formData.formasNegociacionTags,
        formData.formasNegociacionExtra.trim(),
      ].filter(Boolean).join('. ');

      const metodosPagoFinal = [
        ...formData.metodosPagoTags,
        formData.metodosPagoExtra.trim(),
      ].filter(Boolean).join('. ');

      // Guardar propiedad en inventario (el código único se asigna automáticamente sin modificaciones)
      const newId = await addProperty({
        codigo: suggestedCodigo,
        title: formData.titulo.trim(),
        price: Number(formData.precio.replace(/\D/g, '')),
        location: formData.ubicacion.trim(),
        beds: Number(formData.habitaciones) || 0,
        baths: Number(formData.banos) || 0,
        sqm: Number(formData.area) || 0,
        description: formData.descripcion.trim(),
        image: formData.imagenes[0],
        images: formData.imagenes,
        status: formData.status,
        captador: user?.nombre ?? 'Asesor',
        amenities: formData.amenities,
        propertyType: selectedType,
        operacion: formData.operacion,
        plazoAlquiler: formData.operacion === 'Alquiler' && formData.status === 'Alquilada' ? formData.plazoAlquiler : undefined,
        alquiladoPor: formData.operacion === 'Alquiler' && formData.status === 'Alquilada' ? (user?.nombre ?? 'Asesor') : undefined,
        propietarioNombre: formData.propietarioNombre.trim(),
        propietarioTelefono: formData.propietarioTelefono.trim(),
        formasNegociacion: formasNegociacionFinal,
        metodosPago: metodosPagoFinal,
      });

      // Entrada automática al CRM
      try {
        await addCrmLog({
          cliente: formData.propietarioNombre.trim(),
          asesor: user?.nombre ?? 'Asesor',
          tipo_interaccion: 'Captación de Inmueble',
          notas: `Captación de Inmueble (${formData.operacion === 'Alquiler' ? 'Alquiler Fijo' : 'Venta'}): ${formData.titulo.trim()} (${selectedType}) en ${formData.ubicacion.trim()}`,
        });
      } catch (crmErr) {
        console.warn('Aviso: no se pudo sincronizar de inmediato el log de CRM:', crmErr);
      }

      setIsSubmitting(false);
      setSubmitted(true);
      showToast('Inmueble publicado con éxito. ¡Tus cambios han sido guardados!', 'success');
      setTimeout(() => router.push(`/inventario/${newId}`), 1500);
    } catch (err: any) {
      console.error('Error al registrar inmueble:', err);
      setIsSubmitting(false);
      const errMsg = err?.message || 'Error al guardar el inmueble. Revisa tu conexión.';
      setSubmitError(errMsg);
      showToast(errMsg, 'error');
    }
  };

  // ─── Pantalla de éxito ────────────────────────────────────────────────────
  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="min-h-[100dvh] flex flex-col items-center justify-center p-8 text-center bg-gray-50"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", damping: 12, delay: 0.1 }}
          className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-4"
        >
          <CheckCircle size={40} className="text-green-500" />
        </motion.div>
        <h2 className="text-2xl font-extrabold text-gray-800 mb-2">¡Inmueble Publicado con Éxito!</h2>
        <p className="text-sm text-gray-500 mb-2">
          Ya está disponible en el inventario y registrado automáticamente en el <strong>CRM</strong>.
        </p>
        <p className="text-xs text-gray-400 mt-2">Redirigiendo a la ficha técnica...</p>
      </motion.div>
    );
  }

  return (
    <div className="pb-28 min-h-screen bg-[#F3F4F6] relative overflow-hidden">
      {/* Luces de fondo ambientales de lujo */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-vinotinto/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute top-1/2 left-0 w-72 h-72 bg-dorado/5 rounded-full blur-3xl pointer-events-none -ml-20" />

      {/* HEADER CON GLASSMORPHISM */}
      <header className="flex items-center justify-between px-4 pt-safe pt-5 pb-3 mb-4 bg-white/85 backdrop-blur-md border-b border-gray-100 sticky top-0 z-30 transition-all shadow-xs">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => step > 1 ? setStep(step - 1) : router.back()}
          className="p-2 -ml-1 text-gray-500 hover:text-vinotinto rounded-xl hover:bg-gray-100/60 transition-colors"
        >
          <ArrowLeft size={22} />
        </motion.button>
        <div className="text-center">
          <h1 className="text-lg sm:text-xl font-extrabold text-gray-900 tracking-tight">Registrar Inmueble</h1>
          <p className="text-[11px] text-gray-400 font-semibold">Paso {step} de {totalSteps}</p>
        </div>
        <BrandLogo size="xs" className="shrink-0 drop-shadow-xs" />
      </header>

      {/* TABS DE TIPO */}
      <div className="mb-4 relative z-10">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-4 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-vinotinto" /> Tipo de propiedad *
        </p>
        <div className="relative">
          <div className="absolute right-0 top-0 h-full w-10 bg-gradient-to-l from-[#F3F4F6] to-transparent pointer-events-none z-10" />
          <div
            className="flex gap-2 overflow-x-auto px-4 pb-2"
            style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {PROPERTY_TYPES.map((type) => {
              const active = selectedType === type;
              return (
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  key={type}
                  onClick={() => handleTypeChange(type)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all whitespace-nowrap ${active
                      ? 'bg-gradient-to-r from-vinotinto to-vinotinto-light text-white border-vinotinto shadow-md shadow-vinotinto/20'
                      : 'bg-white/80 backdrop-blur-sm text-gray-600 border-gray-200/80 hover:border-dorado/40 shadow-xs'
                    }`}
                >
                  {TYPE_ICONS[type]}
                  <span>{type}</span>
                </motion.button>
              );
            })}
            <div className="flex-shrink-0 w-8" />
          </div>
        </div>
      </div>

      <div className="px-4">

        {/* STEPPER (5 PASOS) */}
        <div className="flex justify-between items-center mb-5 relative">
          <div className="absolute left-0 top-1/2 w-full h-1 bg-gray-200 -z-10 rounded-full overflow-hidden">
            <div
              className="h-full bg-vinotinto transition-all duration-500"
              style={{ width: `${((step - 1) / (totalSteps - 1)) * 100}%` }}
            />
          </div>
          {[1, 2, 3, 4, 5].map((i) => {
            const stepNames = ['Inmueble', 'Detalles', 'Propietario', 'Fotos', 'Revisión'];
            return (
              <div key={i} className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => {
                    // Permitir ir a pasos anteriores libremente
                    if (i < step) setStep(i);
                  }}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-sm ${step > i
                      ? 'bg-vinotinto text-white scale-90'
                      : step === i
                        ? 'bg-vinotinto text-white ring-4 ring-vinotinto/20'
                        : 'bg-white text-gray-400 border border-gray-200'
                    }`}
                >
                  {step > i ? <Check size={14} /> : i}
                </button>
                <span className={`text-[9px] mt-1 font-semibold ${step === i ? 'text-vinotinto' : 'text-gray-400'}`}>
                  {stepNames[i - 1]}
                </span>
              </div>
            );
          })}
        </div>

        {/* ALERTA DE DUPLICADOS */}
        {duplicateProperty && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-amber-900 shadow-sm"
          >
            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-extrabold text-amber-800">Posible Inmueble Duplicado</p>
              <p className="mt-0.5">
                Ya existe registrado el inmueble <strong>&ldquo;{duplicateProperty.title}&rdquo;</strong> en {duplicateProperty.location} (Captador: {duplicateProperty.captador}). Modifica el título o ubicación para evitar duplicar el inventario.
              </p>
            </div>
          </motion.div>
        )}

        {/* FORMULARIO */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 mb-6">

          {/* ASESOR CAPTADOR */}
          <div className="flex items-center gap-2 p-3 bg-gray-50 border border-gray-100 rounded-xl mb-5">
            <UserCheck className="text-vinotinto shrink-0" size={18} />
            <div>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Asesor Captador</p>
              <p className="text-sm font-bold text-gray-800">{user?.nombre ?? 'Asesor'}</p>
            </div>
          </div>

          {/* ── CONTENIDO DEL FORMULARIO ANIMADO ───────────────────────────── */}
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 15 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -15 }}
              transition={{ duration: 0.2 }}
            >

              {/* ── PASO 1: DATOS BÁSICOS DEL INMUEBLE ────────────────────────── */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2">
                    <h2 className="text-base font-bold text-vinotinto flex items-center gap-1.5">
                      <Home size={18} /> 1. Datos del Inmueble
                    </h2>
                    <p className="text-xs text-gray-400">
                      Tipo actual: <span className="font-bold text-gray-700">{selectedType}</span> · Modalidad: <span className="font-bold text-vinotinto">{formData.operacion === 'Alquiler' ? 'Alquiler Fijo' : 'Venta'}</span>
                    </p>
                  </div>

                  {/* SELECTOR DE MODALIDAD: VENTA vs ALQUILER FIJO */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                      Modalidad de Operación *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5 bg-gray-100/90 p-1.5 rounded-2xl border border-gray-200/80">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData(prev => ({
                            ...prev,
                            operacion: 'Venta',
                            status: prev.status === 'Alquilada' ? 'Activa' : prev.status,
                          }))
                        }
                        className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${formData.operacion === 'Venta'
                            ? 'bg-gradient-to-r from-vinotinto to-vinotinto-light text-white shadow-md shadow-vinotinto/20'
                            : 'bg-white/60 text-gray-600 hover:text-gray-900'
                          }`}
                      >
                        <CircleDollarSign size={15} />
                        <span>En Venta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFormData(prev => ({
                            ...prev,
                            operacion: 'Alquiler',
                            status: prev.status === 'Vendida' || prev.status === 'Reservada' ? 'Activa' : prev.status,
                          }))
                        }
                        className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${formData.operacion === 'Alquiler'
                            ? 'bg-gradient-to-r from-purple-700 to-indigo-700 text-white shadow-md shadow-purple-700/20'
                            : 'bg-white/60 text-gray-600 hover:text-gray-900'
                          }`}
                      >
                        <Home size={15} />
                        <span>Alquiler Fijo</span>
                      </button>
                    </div>
                  </div>

                  {/* Código Automático Bloqueado y Título */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Código Único (Automático)
                      </label>
                      <div
                        className="w-full p-3 bg-vinotinto/5 border border-vinotinto/25 rounded-xl text-sm font-black text-vinotinto flex items-center justify-between select-none cursor-not-allowed"
                        title="El código del inmueble es único y asignado automáticamente por el sistema"
                      >
                        <span>{suggestedCodigo}</span>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-vinotinto text-white">
                          Fijo
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-1">Asignado por el sistema (no editable)</p>
                    </div>
                    <div className="sm:col-span-3">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-gray-700">
                          Título del Inmueble *
                        </label>
                        <span className={`text-[10px] font-semibold ${formData.titulo.length >= 90 ? 'text-amber-600' : 'text-gray-400'}`}>
                          {formData.titulo.length}/100
                        </span>
                      </div>
                      <input
                        type="text" name="titulo" value={formData.titulo}
                        onChange={handleInputChange}
                        maxLength={100}
                        className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                        placeholder={`Ej: ${selectedType} en Pampatar con vista al mar`}
                      />
                      {formData.titulo.trim().length > 0 && formData.titulo.trim().length < 4 && (
                        <p className="text-[10px] text-red-500 mt-1">El título debe tener al menos 4 caracteres.</p>
                      )}
                    </div>
                  </div>

                  {/* Ubicación — dropdown custom */}
                  <div ref={locRef} className="relative">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-gray-700">
                        <MapPin size={13} className="inline mr-1 text-vinotinto" />
                        Ubicación en Margarita *
                      </label>
                      <span className={`text-[10px] font-semibold ${(locQuery || formData.ubicacion).length >= 105 ? 'text-amber-600' : 'text-gray-400'}`}>
                        {(locQuery || formData.ubicacion).length}/120
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        maxLength={120}
                        value={locQuery || formData.ubicacion}
                        onChange={e => {
                          const v = e.target.value.slice(0, 120);
                          setLocQuery(v);
                          setFormData(prev => ({ ...prev, ubicacion: v }));
                          setLocOpen(true);
                        }}
                        onFocus={() => setLocOpen(true)}
                        className="w-full p-3 pr-10 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                        placeholder="Escribe o selecciona sector / urbanización..."
                        autoComplete="off"
                      />
                      <MapPin size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-vinotinto/40 pointer-events-none" />
                    </div>

                    {/* Dropdown de sugerencias */}
                    {locOpen && filteredLocs.length > 0 && (
                      <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                        <div className="max-h-48 overflow-y-auto">
                          {filteredLocs.map(loc => (
                            <button
                              key={loc}
                              type="button"
                              onMouseDown={() => selectLocation(loc)}
                              className={`w-full text-left px-4 py-2.5 text-sm hover:bg-vinotinto/5 transition-colors flex items-center gap-2 border-b border-gray-50 last:border-0 ${formData.ubicacion === loc ? 'text-vinotinto font-semibold bg-vinotinto/5' : 'text-gray-700'
                                }`}
                            >
                              <MapPin size={12} className="text-vinotinto/40 shrink-0" />
                              {loc}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Precio */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {formData.operacion === 'Alquiler' ? 'Canon de Alquiler Mensual (USD)' : config.priceLabel} *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">$</span>
                      <input
                        type="text"
                        name="precio"
                        inputMode="numeric"
                        maxLength={12}
                        value={formData.precio ? formatPriceDisplay(formData.precio) : ''}
                        onChange={e => {
                          const raw = e.target.value.replace(/\D/g, '').slice(0, 9);
                          setFormData(prev => ({ ...prev, precio: raw }));
                        }}
                        className="w-full pl-7 pr-20 p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-semibold"
                        placeholder={formData.operacion === 'Alquiler' ? 'Ej: 450' : config.pricePlaceholder}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-bold">
                        {formData.operacion === 'Alquiler' ? 'USD/mes' : 'USD'}
                      </span>
                    </div>
                  </div>

                  {/* m², Habs., Baños */}
                  <div className={`grid gap-3 ${config.showBeds && config.showBaths ? 'grid-cols-3'
                      : config.showBaths ? 'grid-cols-2'
                        : 'grid-cols-1'
                    }`}>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">{config.sqmLabel} *</label>
                      <input
                        type="number" name="area" value={formData.area}
                        onChange={handleInputChange}
                        className="w-full p-3 border border-gray-200 rounded-xl text-center focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                        placeholder={config.sqmPlaceholder}
                        min="1"
                      />
                    </div>

                    {config.showBeds && (
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          {config.bedsLabel} *
                        </label>
                        <input
                          type="number" name="habitaciones" value={formData.habitaciones}
                          onChange={handleInputChange}
                          className="w-full p-3 border border-gray-200 rounded-xl text-center focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                          placeholder="3"
                          min="0"
                        />
                      </div>
                    )}

                    {config.showBaths && (
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Baños *</label>
                        <input
                          type="number" name="banos" value={formData.banos}
                          onChange={handleInputChange}
                          className="w-full p-3 border border-gray-200 rounded-xl text-center focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                          placeholder="2"
                          min="0"
                        />
                      </div>
                    )}
                  </div>

                  {/* Estado */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Estado de Publicación *</label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={e => {
                        const val = e.target.value;
                        if (val === 'Alquilada') {
                          setIsRentalTermAlertOpen(true);
                        } else {
                          setFormData(prev => ({ ...prev, status: val }));
                        }
                      }}
                      className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none bg-white text-sm font-medium"
                    >
                      <option value="Activa">✅ Activa (Disponible)</option>
                      {formData.operacion === 'Alquiler' ? (
                        <option value="Alquilada">🔑 Alquilado{formData.status === 'Alquilada' ? ` (${formData.plazoAlquiler})` : ''}</option>
                      ) : (
                        <>
                          <option value="Reservada">🔖 Reservada</option>
                          <option value="Suspendida">⏸ Suspendida</option>
                          <option value="Vendida">✔️ Vendida</option>
                        </>
                      )}
                    </select>
                    {formData.operacion === 'Alquiler' && formData.status === 'Alquilada' && (
                      <div className="mt-2 flex items-center justify-between bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-xs text-purple-900">
                        <span>Plazo de contrato seleccionado: <strong>{formData.plazoAlquiler}</strong></span>
                        <button
                          type="button"
                          onClick={() => setIsRentalTermAlertOpen(true)}
                          className="text-purple-700 font-bold underline cursor-pointer"
                        >
                          Cambiar plazo
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── PASO 2: DESCRIPCIÓN Y COMODIDADES ─────────────────────────── */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="border-b border-gray-100 pb-2 mb-2">
                    <h2 className="text-base font-bold text-vinotinto flex items-center gap-1.5">
                      <Layers size={18} /> 2. Descripción y Comodidades
                    </h2>
                    <p className="text-xs text-gray-400">Describe el inmueble y selecciona sus atractivos principales.</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-gray-700">
                        Descripción Detallada *
                      </label>
                      <span className={`text-[10px] font-bold ${formData.descripcion.length >= 1100 ? 'text-amber-600' : 'text-gray-400'}`}>
                        {formData.descripcion.length}/1200 máx.
                      </span>
                    </div>
                    <textarea
                      name="descripcion" value={formData.descripcion}
                      onChange={handleInputChange} rows={5}
                      maxLength={1200}
                      className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none resize-none text-sm"
                      placeholder={config.descriptionHint}
                    />
                    <div className="flex justify-between items-center mt-1 text-[11px]">
                      <span className={formData.descripcion.trim().length >= 15 ? 'text-green-600 font-semibold' : 'text-gray-400'}>
                        {formData.descripcion.length} / 1200 caracteres (mínimo 15 obligatorios)
                      </span>
                      {formData.descripcion.trim().length < 15 ? (
                        <span className="text-red-500 font-medium">Falta información</span>
                      ) : formData.descripcion.length >= 1200 ? (
                        <span className="text-amber-600 font-semibold">Límite máximo alcanzado</span>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Comodidades del Inmueble * (Selecciona al menos 1)
                    </label>
                    <p className="text-[11px] text-gray-400 mb-2.5">
                      Seleccionadas: <strong className="text-vinotinto">{formData.amenities.length}</strong>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {config.amenities.map(amenity => {
                        const isSelected = formData.amenities.includes(amenity);
                        return (
                          <button
                            key={amenity}
                            type="button"
                            onClick={() => handleAmenityToggle(amenity)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${isSelected
                                ? 'bg-vinotinto text-white border-vinotinto shadow-sm shadow-vinotinto/20 scale-105'
                                : 'bg-white text-gray-600 border-gray-200 hover:border-vinotinto/50'
                              }`}
                          >
                            {isSelected ? '✓ ' : '+ '}{amenity}
                          </button>
                        );
                      })}
                    </div>
                    {formData.amenities.length === 0 && (
                      <p className="text-[10px] text-red-500 mt-2">Debes seleccionar al menos una comodidad.</p>
                    )}
                  </div>
                </div>
              )}

              {/* ── PASO 3: DATOS DEL PROPIETARIO Y NEGOCIACIÓN (DESPLEGABLE / AUTO-LLENADO) ── */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="border-b border-gray-100 pb-2 mb-2">
                    <h2 className="text-base font-bold text-vinotinto flex items-center gap-1.5">
                      <User size={18} /> 3. Propietario y Negociación
                    </h2>
                    <p className="text-xs text-gray-400">
                      Selecciona un propietario ya registrado en la agencia o registra uno nuevo.
                    </p>
                  </div>

                  {/* SELECTOR DE MODO: Propietario Existente vs Nuevo */}
                  <div className="bg-gray-100/90 p-1 rounded-xl grid grid-cols-2 gap-1.5 border border-gray-200/80">
                    <button
                      type="button"
                      onClick={handleSwitchToExisting}
                      className={`py-2.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 min-w-0 ${ownerMode === 'existing'
                          ? 'bg-white text-vinotinto shadow-sm border border-vinotinto/20'
                          : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                      <Search size={13} className="shrink-0" />
                      <span className="truncate">Registrado</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none shrink-0 ${ownerMode === 'existing' ? 'bg-vinotinto/10 text-vinotinto' : 'bg-gray-200 text-gray-600'
                        }`}>
                        {registeredOwners.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSwitchToNew}
                      className={`py-2.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 min-w-0 ${ownerMode === 'new'
                          ? 'bg-white text-vinotinto shadow-sm border border-vinotinto/20'
                          : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                      <Plus size={14} className="shrink-0" />
                      <span className="truncate">Nuevo Propietario</span>
                    </button>
                  </div>

                  {/* ── MODO 1: PROPIETARIO EXISTENTE ─────────────────────────────── */}
                  {ownerMode === 'existing' && (
                    <div className="space-y-4">
                      {/* CASO A: Aún no hay propietario seleccionado -> Desplegable de búsqueda */}
                      {!selectedOwner ? (
                        <div className="space-y-3">
                          <div className="relative" ref={ownerDropdownRef}>
                            <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center justify-between">
                              <span>Seleccionar Propietario Registrado *</span>
                              <span className="text-[11px] font-normal text-gray-400">
                                {filteredOwners.length} disponibles
                              </span>
                            </label>
                            <div className="relative">
                              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                              <input
                                type="text"
                                value={ownerSearchQuery}
                                onChange={e => {
                                  setOwnerSearchQuery(e.target.value);
                                  setOwnerDropdownOpen(true);
                                }}
                                onFocus={() => setOwnerDropdownOpen(true)}
                                placeholder="Escribe el nombre o teléfono del propietario..."
                                className="w-full pl-9 pr-8 p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => setOwnerDropdownOpen(!ownerDropdownOpen)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                              >
                                <ChevronDown size={16} className={`transition-transform ${ownerDropdownOpen ? 'rotate-180' : ''}`} />
                              </button>
                            </div>

                            {/* Menú Desplegable flotante */}
                            {ownerDropdownOpen && (
                              <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-2xl shadow-xl max-h-64 overflow-y-auto divide-y divide-gray-100">
                                {filteredOwners.length > 0 ? (
                                  filteredOwners.map(owner => (
                                    <button
                                      key={owner.nombre}
                                      type="button"
                                      onClick={() => handleSelectExistingOwner(owner)}
                                      className="w-full text-left p-3 hover:bg-vinotinto/5 transition-all flex items-center justify-between group"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-full bg-vinotinto/10 text-vinotinto font-bold text-xs flex items-center justify-center shrink-0 group-hover:bg-vinotinto group-hover:text-white transition-colors">
                                          {owner.nombre.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                          <p className="text-xs font-bold text-gray-800 group-hover:text-vinotinto transition-colors">
                                            {owner.nombre}
                                          </p>
                                          <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                                            <Phone size={10} className="text-gray-400" />
                                            {owner.telefono || 'Sin teléfono guardado'}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <span className="text-[10px] font-semibold bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                                          {owner.totalProperties} {owner.totalProperties === 1 ? 'inmueble' : 'inmuebles'}
                                        </span>
                                      </div>
                                    </button>
                                  ))
                                ) : (
                                  <div className="p-4 text-center space-y-2">
                                    <p className="text-xs text-gray-500">
                                      No encontramos ningún propietario registrado con &ldquo;{ownerSearchQuery}&rdquo;
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOwnerMode('new');
                                        setFormData(prev => ({ ...prev, propietarioNombre: ownerSearchQuery }));
                                        setOwnerDropdownOpen(false);
                                      }}
                                      className="text-xs text-vinotinto font-bold hover:underline inline-flex items-center gap-1"
                                    >
                                      <Plus size={13} /> Registrar &ldquo;{ownerSearchQuery}&rdquo; como nuevo cliente
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Listado rápido de sugerencias si no se ha abierto el dropdown */}
                          {!ownerDropdownOpen && registeredOwners.length > 0 && (
                            <div className="bg-gray-50/80 border border-gray-200/60 rounded-xl p-3">
                              <p className="text-[11px] font-bold text-gray-500 mb-2 uppercase tracking-wider flex items-center gap-1">
                                <Users size={12} className="text-vinotinto" /> Propietarios Registrados Recientemente
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {registeredOwners.slice(0, 5).map(o => (
                                  <button
                                    key={o.nombre}
                                    type="button"
                                    onClick={() => handleSelectExistingOwner(o)}
                                    className="text-xs bg-white border border-gray-200 hover:border-vinotinto text-gray-700 hover:text-vinotinto font-medium px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shadow-2xs"
                                  >
                                    <span className="w-4 h-4 rounded-full bg-vinotinto/10 text-vinotinto text-[9px] font-bold flex items-center justify-center">
                                      {o.nombre.charAt(0).toUpperCase()}
                                    </span>
                                    <span>{o.nombre}</span>
                                    {o.totalProperties > 0 && (
                                      <span className="text-[10px] text-gray-400">({o.totalProperties})</span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        /* CASO B: Propietario Seleccionado -> Ficha Confirmada con Auto-llenado */
                        <div className="bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 border-2 border-emerald-400/80 rounded-2xl p-4 space-y-3.5 shadow-sm overflow-hidden">
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-black text-base shadow-sm">
                                  {selectedOwner.nombre.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h3 className="text-sm sm:text-base font-extrabold text-gray-900 truncate">
                                    {selectedOwner.nombre}
                                  </h3>
                                  <p className="text-[11px] text-emerald-700 font-semibold">
                                    Ficha vinculada al CRM
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={handleDeselectOwner}
                                className="shrink-0 text-[11px] font-bold text-gray-600 hover:text-vinotinto bg-white px-2.5 py-1.5 rounded-xl border border-gray-200 shadow-xs hover:border-vinotinto/40 transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <X size={13} className="shrink-0" /> Cambiar
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[10px] font-black bg-emerald-600 text-white px-2.5 py-0.5 rounded-full uppercase tracking-wide whitespace-nowrap">
                                <CheckCircle2 size={11} className="shrink-0" /> Propietario Registrado
                              </span>
                              {selectedOwner.totalProperties > 0 && (
                                <span className="inline-flex items-center text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                                  {selectedOwner.totalProperties} {selectedOwner.totalProperties === 1 ? 'inmueble' : 'inmuebles'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Datos cargados automáticamente */}
                          <div className="bg-white rounded-xl p-3 border border-emerald-100 space-y-2 text-xs">
                            {/* Teléfono */}
                            <div className="flex flex-wrap items-center justify-between gap-1.5 py-1 border-b border-gray-100">
                              <span className="text-gray-500 flex items-center gap-1 font-medium">
                                <Phone size={13} className="text-emerald-600" /> Teléfono de Contacto:
                              </span>
                              {formData.propietarioTelefono.replace(/\D/g, '').length >= 7 ? (
                                <span className="font-bold text-emerald-800 font-mono">
                                  {formData.propietarioTelefono}
                                </span>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="tel"
                                    name="propietarioTelefono"
                                    maxLength={25}
                                    value={formData.propietarioTelefono}
                                    onChange={handleInputChange}
                                    placeholder="Ingresa teléfono aquí"
                                    className="p-1 border border-red-300 rounded text-xs font-mono"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Condiciones de Negociación */}
                            <div className="py-1 border-b border-gray-100">
                              <span className="text-gray-500 block text-[11px] mb-1 font-medium flex items-center gap-1">
                                <CircleDollarSign size={13} className="text-emerald-600" /> Formas de Negociación Registradas:
                              </span>
                              <div className="font-semibold text-gray-800 bg-emerald-50/50 p-2 rounded-lg border border-emerald-100/60">
                                {[...formData.formasNegociacionTags, formData.formasNegociacionExtra.trim()].filter(Boolean).join('. ') || 'Precio negociable'}
                              </div>
                            </div>

                            {/* Métodos de Pago */}
                            <div className="py-1">
                              <span className="text-gray-500 block text-[11px] mb-1 font-medium flex items-center gap-1">
                                <CreditCard size={13} className="text-emerald-600" /> Métodos de Pago Aceptados:
                              </span>
                              <div className="font-semibold text-gray-800 bg-emerald-50/50 p-2 rounded-lg border border-emerald-100/60">
                                {[...formData.metodosPagoTags, formData.metodosPagoExtra.trim()].filter(Boolean).join('. ') || 'Efectivo USD (Cash)'}
                              </div>
                            </div>
                          </div>

                          {/* Acordeón opcional para personalizar condiciones de este inmueble */}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => setShowCustomizeTerms(!showCustomizeTerms)}
                              className="text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 transition"
                            >
                              {showCustomizeTerms ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              {showCustomizeTerms ? 'Cerrar ajuste de condiciones' : 'Personalizar condiciones para este inmueble en particular (Opcional)'}
                            </button>

                            {showCustomizeTerms && (
                              <div className="mt-3 pt-3 border-t border-emerald-200/80 space-y-4">
                                {/* Formas de Negociación */}
                                <div>
                                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                                    <CircleDollarSign size={14} className="text-vinotinto" />
                                    Formas de Negociación para este inmueble
                                  </label>
                                  <div className="flex flex-wrap gap-1.5 mb-2">
                                    {FORMAS_NEGOCIACION_PRESETS.map(preset => {
                                      const active = formData.formasNegociacionTags.includes(preset);
                                      return (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => handleNegociacionToggle(preset)}
                                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${active
                                              ? 'bg-vinotinto text-white border-vinotinto shadow-xs'
                                              : 'bg-white text-gray-600 border-gray-200 hover:border-vinotinto/40'
                                            }`}
                                        >
                                          {active ? '✓ ' : '+ '}{preset}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <input
                                    type="text"
                                    name="formasNegociacionExtra"
                                    maxLength={200}
                                    value={formData.formasNegociacionExtra}
                                    onChange={handleInputChange}
                                    placeholder="Condiciones adicionales..."
                                    className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs bg-white"
                                  />
                                </div>

                                {/* Métodos de Pago */}
                                <div>
                                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                                    <CreditCard size={14} className="text-vinotinto" />
                                    Métodos de Pago para este inmueble
                                  </label>
                                  <div className="flex flex-wrap gap-1.5 mb-2">
                                    {METODOS_PAGO_PRESETS.map(preset => {
                                      const active = formData.metodosPagoTags.includes(preset);
                                      return (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => handleMetodoPagoToggle(preset)}
                                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${active
                                              ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                                              : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-500/40'
                                            }`}
                                        >
                                          {active ? '✓ ' : '+ '}{preset}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <input
                                    type="text"
                                    name="metodosPagoExtra"
                                    maxLength={200}
                                    value={formData.metodosPagoExtra}
                                    onChange={handleInputChange}
                                    placeholder="Detalles de pago adicionales..."
                                    className="w-full p-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs bg-white"
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="bg-emerald-100/70 text-emerald-900 border border-emerald-300/60 rounded-xl p-2.5 flex items-center gap-2 text-xs font-medium">
                            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                            <span>¡Todo listo! No necesitas reescribir ningún dato. Pulsa <strong>Siguiente</strong> para continuar.</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── MODO 2: NUEVO PROPIETARIO ─────────────────────────────────── */}
                  {ownerMode === 'new' && (
                    <div className="space-y-4">
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-amber-900 text-xs">
                        <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Registrando Nuevo Cliente Propietario</p>
                          <p className="text-amber-800 text-[11px] mt-0.5">
                            Llena los datos a continuación. Este cliente quedará registrado en el CRM y podrás seleccionarlo directamente en futuras captaciones.
                          </p>
                        </div>
                      </div>

                      {/* Nombre del Propietario */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-gray-700">
                            Nombre del Propietario *
                          </label>
                          <span className="text-[10px] font-semibold text-gray-400">
                            {formData.propietarioNombre.length}/80
                          </span>
                        </div>
                        <div className="relative">
                          <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            name="propietarioNombre"
                            maxLength={80}
                            value={formData.propietarioNombre}
                            onChange={handleInputChange}
                            placeholder="Ej: Carlos Mendoza Gómez"
                            className="w-full pl-9 pr-3 p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm"
                          />
                        </div>
                        {formData.propietarioNombre.trim().length > 0 && formData.propietarioNombre.trim().length < 3 && (
                          <p className="text-[10px] text-red-500 mt-1">El nombre debe tener al menos 3 caracteres.</p>
                        )}
                      </div>

                      {/* Teléfono del Propietario */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-gray-700">
                            Teléfono del Propietario *
                          </label>
                          <span className="text-[10px] font-semibold text-gray-400">
                            {formData.propietarioTelefono.length}/25
                          </span>
                        </div>
                        <div className="relative">
                          <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="tel"
                            name="propietarioTelefono"
                            maxLength={25}
                            value={formData.propietarioTelefono}
                            onChange={handleInputChange}
                            placeholder="Ej: +58 414 1234567 / 0414 9876543"
                            className="w-full pl-9 pr-3 p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-sm font-medium"
                          />
                        </div>
                        {formData.propietarioTelefono.replace(/\D/g, '').length > 0 && formData.propietarioTelefono.replace(/\D/g, '').length < 7 && (
                          <p className="text-[10px] text-red-500 mt-1">Ingresa un número de teléfono válido (mínimo 7 dígitos).</p>
                        )}
                      </div>

                      {/* Formas de Negociación */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-gray-700 flex items-center gap-1">
                            <CircleDollarSign size={14} className="text-vinotinto" />
                            Formas de Negociación * (Selecciona opciones y/o describe)
                          </label>
                          <span className="text-[10px] font-semibold text-gray-400">
                            {formData.formasNegociacionExtra.length}/200
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {FORMAS_NEGOCIACION_PRESETS.map(preset => {
                            const active = formData.formasNegociacionTags.includes(preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => handleNegociacionToggle(preset)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${active
                                    ? 'bg-vinotinto text-white border-vinotinto shadow-sm'
                                    : 'bg-white text-gray-600 border-gray-200 hover:border-vinotinto/40'
                                  }`}
                              >
                                {active ? '✓ ' : '+ '}{preset}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          name="formasNegociacionExtra"
                          maxLength={200}
                          value={formData.formasNegociacionExtra}
                          onChange={handleInputChange}
                          placeholder="Condiciones adicionales (ej: 50% inicial y 4 cuotas mensuales)..."
                          className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs"
                        />
                        {formData.formasNegociacionTags.length === 0 && !formData.formasNegociacionExtra.trim() && (
                          <p className="text-[10px] text-red-500 mt-1">Indica al menos una condición o forma de negociación.</p>
                        )}
                      </div>

                      {/* Cómo puede aceptar el dinero de la negociación / Métodos de pago */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-gray-700 flex items-center gap-1">
                            <CreditCard size={14} className="text-vinotinto" />
                            ¿Cómo acepta el dinero de la negociación? * (Métodos de Pago)
                          </label>
                          <span className="text-[10px] font-semibold text-gray-400">
                            {formData.metodosPagoExtra.length}/200
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {METODOS_PAGO_PRESETS.map(preset => {
                            const active = formData.metodosPagoTags.includes(preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => handleMetodoPagoToggle(preset)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${active
                                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                                    : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-500/40'
                                  }`}
                              >
                                {active ? '✓ ' : '+ '}{preset}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          name="metodosPagoExtra"
                          maxLength={200}
                          value={formData.metodosPagoExtra}
                          onChange={handleInputChange}
                          placeholder="Detalles de pago (ej: Cuenta Zelle a nombre de titular o transferencia en Panamá)..."
                          className="w-full p-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-vinotinto/40 focus:border-vinotinto outline-none text-xs"
                        />
                        {formData.metodosPagoTags.length === 0 && !formData.metodosPagoExtra.trim() && (
                          <p className="text-[10px] text-red-500 mt-1">Indica al menos una forma de recepción de dinero.</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-start gap-2 text-blue-900 text-xs">
                    <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
                    <p>
                      Al publicar el inmueble, estos datos se vincularán automáticamente al <strong>CRM de Clientes</strong> con el registro de captación.
                    </p>
                  </div>
                </div>
              )}

              {/* ── PASO 4: IMÁGENES ──────────────────────────────────────────── */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2">
                    <h2 className="text-base font-bold text-vinotinto flex items-center gap-1.5">
                      📸 4. Fotografías
                    </h2>
                    <p className="text-xs text-gray-400">
                      Sube al menos 1 imagen. La primera foto será la imagen de portada.
                    </p>
                  </div>

                  <ImageUploader onUploadComplete={handleUploadComplete} maxImages={10} />

                  {formData.imagenes.length > 0 ? (
                    <div className="bg-green-50 border border-green-200 p-3 rounded-xl text-green-800 text-xs flex items-center gap-2">
                      <CheckCircle size={16} className="text-green-500 shrink-0" />
                      <span><strong>{formData.imagenes.length}</strong> foto(s) lista(s) para publicar.</span>
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-amber-800 text-xs flex items-center gap-2">
                      <AlertTriangle size={16} className="text-amber-500 shrink-0" />
                      <span>Es obligatorio subir al menos una foto para continuar.</span>
                    </div>
                  )}
                </div>
              )}

              {/* ── PASO 5: REVISIÓN Y PUBLICAR ──────────────────────────────── */}
              {step === 5 && (
                <div className="space-y-4">
                  <div className="border-b border-gray-100 pb-2 mb-2">
                    <h2 className="text-base font-bold text-vinotinto flex items-center gap-1.5">
                      ✅ 5. Revisar y Confirmar Publicación
                    </h2>
                    <p className="text-xs text-gray-400">Verifica que todos los datos sean correctos antes de guardar.</p>
                  </div>

                  {/* Badge tipo y modalidad */}
                  <div className="flex items-center justify-between p-3 bg-vinotinto/5 border border-vinotinto/15 rounded-xl flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-vinotinto">{TYPE_ICONS[selectedType]}</span>
                      <span className="text-sm font-bold text-vinotinto">{selectedType}</span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${formData.operacion === 'Alquiler'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-vinotinto/10 text-vinotinto border border-vinotinto/20'
                        }`}>
                        {formData.operacion === 'Alquiler' ? 'Alquiler Fijo' : 'En Venta'}
                      </span>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-0.5 bg-green-100 text-green-800 rounded-full">
                      {formData.status === 'Alquilada' ? `Alquilado (${formData.plazoAlquiler})` : formData.status}
                    </span>
                  </div>

                  {/* Resumen Inmueble */}
                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-2">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Inmueble</p>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">Código Único Asignado:</span>
                      <span className="font-black text-vinotinto bg-vinotinto/10 px-2 py-0.5 rounded-md border border-vinotinto/20">{suggestedCodigo}</span>
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">Título:</span>
                      <span className="font-bold text-gray-800 text-right max-w-[60%]">{formData.titulo}</span>
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">Ubicación:</span>
                      <span className="font-semibold text-gray-800 text-right max-w-[60%]">{formData.ubicacion}</span>
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">{formData.operacion === 'Alquiler' ? 'Canon Mensual:' : 'Precio:'}</span>
                      <span className="font-black text-vinotinto text-sm">
                        {formatPrice(formData.precio, { suffix: formData.operacion === 'Alquiler' ? ' USD/mes' : ' USD' })}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs py-1">
                      <span className="text-gray-500">Características:</span>
                      <span className="font-semibold text-gray-800">
                        {[
                          formData.area ? `${formData.area} m²` : null,
                          config.showBeds && formData.habitaciones ? `${formData.habitaciones} hab` : null,
                          config.showBaths && formData.banos ? `${formData.banos} baños` : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </div>

                  {/* Resumen Propietario y Negociación */}
                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Propietario y Negociación</p>
                      {selectedOwner ? (
                        <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 size={10} /> Propietario Registrado
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                          Nuevo Cliente
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">Propietario:</span>
                      <span className="font-bold text-gray-800">{formData.propietarioNombre}</span>
                    </div>
                    <div className="flex justify-between text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500">Teléfono:</span>
                      <span className="font-bold text-vinotinto">{formData.propietarioTelefono}</span>
                    </div>
                    <div className="text-xs py-1 border-b border-gray-200/50">
                      <span className="text-gray-500 block mb-1">Condiciones de Negociación:</span>
                      <span className="font-medium text-gray-800 bg-white p-2 rounded-lg border border-gray-200 block">
                        {[...formData.formasNegociacionTags, formData.formasNegociacionExtra.trim()].filter(Boolean).join('. ')}
                      </span>
                    </div>
                    <div className="text-xs py-1">
                      <span className="text-gray-500 block mb-1">Métodos de Pago Aceptados:</span>
                      <span className="font-medium text-gray-800 bg-white p-2 rounded-lg border border-gray-200 block">
                        {[...formData.metodosPagoTags, formData.metodosPagoExtra.trim()].filter(Boolean).join('. ')}
                      </span>
                    </div>
                  </div>

                  {/* Resumen Fotos */}
                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 flex items-center justify-between text-xs">
                    <span className="text-gray-500">Fotografías adjuntas:</span>
                    <span className="font-bold text-green-700">{formData.imagenes.length} imagen(es)</span>
                  </div>

                  {submitError && (
                    <div className="bg-red-50 border border-red-200 p-3 rounded-xl text-red-700 text-xs flex items-start gap-2">
                      <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>

        {/* BOTONES DE NAVEGACIÓN */}
        <div className="flex gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="flex-1 py-3.5 bg-white border border-gray-200 text-gray-700 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-gray-50 transition"
            >
              <ArrowLeft size={16} /> Atrás
            </button>
          )}

          {step < totalSteps ? (
            <motion.button
              whileHover={{ scale: canProceed() ? 1.02 : 1 }}
              whileTap={{ scale: canProceed() ? 0.96 : 1 }}
              type="button"
              onClick={() => {
                if (canProceed()) {
                  setSubmitError('');
                  setStep(step + 1);
                } else {
                  setSubmitError('Por favor completa todos los campos requeridos marcados con *');
                }
              }}
              disabled={!canProceed()}
              className={`flex-[2] py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-md transition-all ${canProceed()
                  ? 'bg-gradient-to-r from-vinotinto to-vinotinto-light text-white'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
                }`}
            >
              Siguiente <ArrowRight size={18} />
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !stepValidation.allValid || Boolean(duplicateProperty)}
              className="flex-[2] py-3.5 bg-green-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-60 disabled:shadow-none transition-all"
            >
              {isSubmitting ? (
                <>Guardando...</>
              ) : (
                <>Publicar Inmueble <Check size={18} /></>
              )}
            </motion.button>
          )}
        </div>

      </div>{/* /px-4 wrapper */}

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
                    Contrato de Alquiler Fijo
                  </span>
                  <h3 className="text-lg font-extrabold text-gray-900 mt-1">
                    ¿Por qué plazo se alquiló la propiedad?
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Selecciona la duración acordada del alquiler para actualizar el estado.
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
                    onClick={() => {
                      setFormData(prev => ({
                        ...prev,
                        status: 'Alquilada',
                        plazoAlquiler: term,
                      }));
                      setIsRentalTermAlertOpen(false);
                      showToast(`Propiedad marcada como Alquilado por ${term}.`);
                    }}
                    className={`w-full py-3.5 px-4 rounded-2xl border text-sm font-extrabold flex items-center justify-between transition cursor-pointer ${formData.plazoAlquiler === term && formData.status === 'Alquilada'
                        ? 'bg-purple-700 text-white border-purple-700 shadow-md shadow-purple-700/20'
                        : 'bg-purple-50/60 hover:bg-purple-100/80 text-purple-900 border-purple-200'
                      }`}
                  >
                    <span>🔑 Plazo de {term}</span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}


