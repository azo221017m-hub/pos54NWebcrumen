import React, { useState, useEffect, useRef } from 'react';
import { X, Save, Search } from 'lucide-react';
import { obtenerMesas, cambiarEstatusMesa } from '../../services/mesasService';
import { buscarClientesPorReferencia, guardarClienteServicio } from '../../services/clientesService';
import { verificarMesasOcupadas } from '../../services/ventasWebService';
import type { Mesa, TipoServicio } from '../../types/mesa.types';
import './ModalTipoServicio.css';

export interface MesaFormData {
  idmesa: number | null;
  nombremesa: string;
  telefonocontacto?: string;
  referencia?: string;
  cliente?: string;
  idcliente?: number | null;
}

export interface LlevarFormData {
  cliente: string;
  idcliente: number | null;
  fechaprogramadaventa: string;
  telefonocontacto?: string;
  referencia?: string;
}

export interface DomicilioFormData {
  cliente: string;
  idcliente: number | null;
  fechaprogramadaventa: string;
  direcciondeentrega: string;
  telefonodeentrega: string;
  contactodeentrega: string;
  observaciones: string;
  referencia?: string;
}

export interface ClientePreData {
  idcliente: number;
  nombre: string;
  telefono: string;
}

interface ClienteInfo {
  idCliente: number;
  nombre: string;
  referencia: string | null;
  cumple: Date | string | null;
  puntosfidelidad: number;
  direccion: string | null;
  telefono: string | null;
}

interface ModalTipoServicioProps {
  tipoServicio: TipoServicio;
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: MesaFormData | LlevarFormData | DomicilioFormData) => void;
  initialData?: MesaFormData | LlevarFormData | DomicilioFormData;
  clienteData?: ClientePreData;
}

const INITIAL_MESA_DATA: MesaFormData = {
  idmesa: null,
  nombremesa: '',
  telefonocontacto: '',
  referencia: ''
};

const INITIAL_LLEVAR_DATA: LlevarFormData = {
  cliente: '',
  idcliente: null,
  fechaprogramadaventa: '',
  telefonocontacto: '',
  referencia: ''
};

const INITIAL_DOMICILIO_DATA: DomicilioFormData = {
  cliente: '',
  idcliente: null,
  fechaprogramadaventa: '',
  direcciondeentrega: '',
  telefonodeentrega: '',
  contactodeentrega: '',
  observaciones: '',
  referencia: ''
};

const ModalTipoServicio: React.FC<ModalTipoServicioProps> = ({
  tipoServicio,
  isOpen,
  onClose,
  onSave,
  initialData,
  clienteData
}) => {
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [previousMesaId, setPreviousMesaId] = useState<number | null>(null);

  const [mesaFormData, setMesaFormData] = useState<MesaFormData>(INITIAL_MESA_DATA);
  const [llevarFormData, setLlevarFormData] = useState<LlevarFormData>(INITIAL_LLEVAR_DATA);
  const [domicilioFormData, setDomicilioFormData] = useState<DomicilioFormData>(INITIAL_DOMICILIO_DATA);

  // Cliente lookup states – DOMICILIO
  const [domicilioClienteInfo, setDomicilioClienteInfo] = useState<ClienteInfo | null>(null);
  const [domicilioSearching, setDomicilioSearching] = useState(false);
  const [domicilioClienteEncontrado, setDomicilioClienteEncontrado] = useState<boolean | null>(null);
  const [domicilioReferencia, setDomicilioReferencia] = useState('');
  const domicilioSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cliente lookup states – LLEVAR
  const [llevarClienteInfo, setLlevarClienteInfo] = useState<ClienteInfo | null>(null);
  const [llevarSearching, setLlevarSearching] = useState(false);
  const [llevarClienteEncontrado, setLlevarClienteEncontrado] = useState<boolean | null>(null);
  const [llevarReferencia, setLlevarReferencia] = useState('');
  const llevarSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cliente lookup states – MESA
  const [mesaClienteInfo, setMesaClienteInfo] = useState<ClienteInfo | null>(null);
  const [mesaSearching, setMesaSearching] = useState(false);
  const [mesaReferencia, setMesaReferencia] = useState('');
  const mesaSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const referenciaInputRef = useRef<HTMLInputElement>(null);
  const [guardando, setGuardando] = useState(false);

  const cargarMesas = async () => {
    try {
      const data = await obtenerMesas();
      const mesasInfo = data.map(m => ({ idmesa: m.idmesa, nombremesa: m.nombremesa }));
      const mesasOcupadasMap = await verificarMesasOcupadas(mesasInfo);
      const usuarioData = localStorage.getItem('usuario');
      if (!usuarioData) {
        console.warn('⚠️ Usuario no encontrado en localStorage. No se podrán actualizar estados de mesas.');
      }
      const usuario = usuarioData ? JSON.parse(usuarioData) : null;
      const mesasValidadas = await Promise.all(
        data.map(async (mesa) => {
          const tieneVentaOrdenada = mesasOcupadasMap.get(mesa.nombremesa) || false;
          const estatusEsperado: 'OCUPADA' | 'DISPONIBLE' = tieneVentaOrdenada ? 'OCUPADA' : 'DISPONIBLE';
          if (mesa.estatusmesa !== estatusEsperado) {
            try {
              if (usuario) {
                await cambiarEstatusMesa(mesa.idmesa, estatusEsperado, usuario.alias || usuario.nombre);
                console.log(`Mesa ${mesa.nombremesa} actualizada a ${estatusEsperado}`);
                return { ...mesa, estatusmesa: estatusEsperado };
              } else {
                console.warn(`⚠️ No se pudo actualizar el estatus de la mesa ${mesa.nombremesa} porque no hay usuario autenticado.`);
              }
            } catch (error) {
              console.error(`Error al actualizar estatus de mesa ${mesa.nombremesa}:`, error);
            }
          }
          return mesa;
        })
      );
      const mesasDisponibles = mesasValidadas.filter(m => m.estatusmesa === 'DISPONIBLE');
      setMesas(mesasDisponibles);
    } catch (error) {
      console.error('Error al cargar mesas:', error);
    }
  };

  const getCurrentDateTime = (): string => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };


  useEffect(() => {
    if (isOpen) {
      if (tipoServicio === 'Mesa') {
        cargarMesas();
        if (initialData && 'idmesa' in initialData) {
          setMesaFormData(initialData as MesaFormData);
          setPreviousMesaId(initialData.idmesa);
          setMesaReferencia((initialData.referencia || '').trim());
        } else {
          setMesaFormData(INITIAL_MESA_DATA);
          setMesaReferencia('');
        }
        setMesaClienteInfo(null);
      } else if (tipoServicio === 'Llevar') {
        if (initialData && 'fechaprogramadaventa' in initialData && !('direcciondeentrega' in initialData)) {
          setLlevarFormData(initialData as LlevarFormData);
          setLlevarReferencia((initialData.referencia || '').trim());
        } else {
          setLlevarFormData({
            cliente: clienteData?.nombre || '',
            idcliente: clienteData?.idcliente ?? null,
            fechaprogramadaventa: getCurrentDateTime(),
            telefonocontacto: '',
            referencia: ''
          });
          setLlevarReferencia('');
        }
        setLlevarClienteInfo(null);
        setLlevarClienteEncontrado(null);
      } else if (tipoServicio === 'Domicilio') {
        if (initialData && 'direcciondeentrega' in initialData) {
          setDomicilioFormData(initialData as DomicilioFormData);
          setDomicilioReferencia((initialData.referencia || '').trim());
          if ((initialData as DomicilioFormData).cliente) {
            setDomicilioClienteEncontrado(true);
          } else {
            setDomicilioClienteEncontrado(null);
          }
        } else {
          setDomicilioFormData({
            cliente: clienteData?.nombre || '',
            idcliente: clienteData?.idcliente ?? null,
            fechaprogramadaventa: getCurrentDateTime(),
            direcciondeentrega: '',
            telefonodeentrega: clienteData?.telefono || '',
            contactodeentrega: clienteData?.nombre || '',
            observaciones: '',
            referencia: ''
          });
          setDomicilioReferencia('');
          setDomicilioClienteEncontrado(clienteData?.nombre ? true : null);
        }
        setDomicilioClienteInfo(null);
      }
    }
  }, [isOpen, tipoServicio, initialData, clienteData]);

  useEffect(() => {
    if (isOpen && (tipoServicio === 'Domicilio' || tipoServicio === 'Llevar' || tipoServicio === 'Mesa')) {
      const timer = setTimeout(() => {
        referenciaInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, tipoServicio]);

  const handleDomicilioReferenciaChange = (value: string) => {
    setDomicilioReferencia(value);
    setDomicilioClienteEncontrado(null);
    setDomicilioClienteInfo(null);
    setDomicilioFormData(prev => ({
      ...prev,
      referencia: value,
      cliente: '',
      idcliente: null,
      telefonodeentrega: '',
      direcciondeentrega: ''
    }));

    if (domicilioSearchTimer.current) clearTimeout(domicilioSearchTimer.current);

    if (!value.trim()) {
      setDomicilioSearching(false);
      return;
    }

    setDomicilioSearching(true);
    domicilioSearchTimer.current = setTimeout(async () => {
      try {
        const resultados = await buscarClientesPorReferencia(value.trim());
        if (resultados.length > 0) {
          const c = resultados[0];
          setDomicilioClienteInfo({
            idCliente: c.idCliente,
            nombre: c.nombre,
            referencia: c.referencia ?? null,
            cumple: c.cumple ?? null,
            puntosfidelidad: c.puntosfidelidad ?? 0,
            direccion: c.direccion ?? null,
            telefono: c.telefono ?? null
          });
          setDomicilioFormData(prev => ({
            ...prev,
            referencia: c.referencia || value,
            telefonodeentrega: c.telefono || prev.telefonodeentrega,
            cliente: c.nombre || '',
            idcliente: c.idCliente,
            direcciondeentrega: c.direccion || '',
            contactodeentrega: c.nombre || prev.contactodeentrega
          }));
          setDomicilioClienteEncontrado(true);
        } else {
          setDomicilioClienteInfo(null);
          setDomicilioFormData(prev => ({
            ...prev,
            cliente: value,
            idcliente: null,
          }));
          setDomicilioClienteEncontrado(false);
        }
      } catch {
        setDomicilioClienteInfo(null);
        setDomicilioFormData(prev => ({
          ...prev,
          cliente: value,
          idcliente: null,
        }));
        setDomicilioClienteEncontrado(false);
      } finally {
        setDomicilioSearching(false);
      }
    }, 500);
  };

  const ejecutarBusquedaLlevar = async (referencia: string) => {
    if (!referencia.trim()) return;
    setLlevarSearching(true);
    try {
      const resultados = await buscarClientesPorReferencia(referencia.trim());
      if (resultados.length > 0) {
        const c = resultados[0];
        setLlevarClienteInfo({
          idCliente: c.idCliente,
          nombre: c.nombre,
          referencia: c.referencia ?? null,
          cumple: c.cumple ?? null,
          puntosfidelidad: c.puntosfidelidad ?? 0,
          direccion: c.direccion ?? null,
          telefono: c.telefono ?? null
        });
        setLlevarFormData(prev => ({
          ...prev,
          referencia: c.referencia || referencia,
          telefonocontacto: c.telefono || prev.telefonocontacto,
          cliente: c.nombre || 'mostrador',
          idcliente: c.idCliente
        }));
        setLlevarClienteEncontrado(true);
      } else {
        const clienteValue = referencia || 'mostrador';
        setLlevarClienteInfo(null);
        setLlevarClienteEncontrado(false);
        setLlevarFormData(prev => ({ ...prev, cliente: clienteValue, idcliente: null, telefonocontacto: '', referencia: clienteValue }));
      }
    } catch {
      const clienteValue = referencia || 'mostrador';
      setLlevarClienteInfo(null);
      setLlevarClienteEncontrado(false);
      setLlevarFormData(prev => ({ ...prev, cliente: clienteValue, idcliente: null, telefonocontacto: '', referencia: clienteValue }));
    } finally {
      setLlevarSearching(false);
    }
  };

  const handleLlevarReferenciaChange = (value: string) => {
    setLlevarReferencia(value);
    setLlevarFormData(prev => ({ ...prev, telefonocontacto: '', cliente: '', idcliente: null, referencia: value }));
    setLlevarClienteInfo(null);
    setLlevarClienteEncontrado(null);

    if (llevarSearchTimer.current) clearTimeout(llevarSearchTimer.current);

    if (!value.trim()) {
      setLlevarSearching(false);
      return;
    }

    setLlevarSearching(true);
    llevarSearchTimer.current = setTimeout(() => {
      ejecutarBusquedaLlevar(value);
    }, 500);
  };

  const handleLlevarReferenciaKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (llevarSearchTimer.current) clearTimeout(llevarSearchTimer.current);
      ejecutarBusquedaLlevar(llevarReferencia);
    }
  };

  const handleMesaReferenciaChange = (value: string) => {
    setMesaReferencia(value);
    setMesaFormData(prev => ({ ...prev, telefonocontacto: '', cliente: '', idcliente: null, referencia: value }));
    setMesaClienteInfo(null);

    if (mesaSearchTimer.current) clearTimeout(mesaSearchTimer.current);

    if (!value.trim()) {
      setMesaSearching(false);
      return;
    }

    setMesaSearching(true);
    mesaSearchTimer.current = setTimeout(async () => {
      try {
        const resultados = await buscarClientesPorReferencia(value.trim());
        if (resultados.length > 0) {
          const c = resultados[0];
          setMesaClienteInfo({
            idCliente: c.idCliente,
            nombre: c.nombre,
            referencia: c.referencia ?? null,
            cumple: c.cumple ?? null,
            puntosfidelidad: c.puntosfidelidad ?? 0,
            direccion: c.direccion ?? null,
            telefono: c.telefono ?? null
          });
          setMesaFormData(prev => ({
            ...prev,
            telefonocontacto: c.telefono ?? '',
            cliente: c.nombre || '',
            idcliente: c.idCliente,
            referencia: c.referencia || value
          }));
        } else {
          setMesaClienteInfo(null);
        }
      } catch {
        setMesaClienteInfo(null);
      } finally {
        setMesaSearching(false);
      }
    }, 500);
  };

  const handleSave = async () => {
    if (tipoServicio === 'Mesa') {
      if (!mesaFormData.idmesa) {
        alert('Por favor seleccione una mesa');
        return;
      }
      const usuarioData = localStorage.getItem('usuario');
      if (!usuarioData) {
        alert('Error: Usuario no autenticado');
        return;
      }
      const telefono = (mesaFormData.telefonocontacto || '').trim();
      const referenciaFinal = (mesaFormData.referencia || '').trim() || 'mostrador';
      let clienteNombre = (mesaFormData.cliente || '').trim();
      let idcliente: number | null = null;

      // Con teléfono: se crea o actualiza el cliente ANTES de ocupar la mesa.
      // Si falla, no se continúa con la venta y el modal permanece abierto.
      if (telefono) {
        clienteNombre = clienteNombre || mesaReferencia.trim();
        if (!clienteNombre) {
          alert('Por favor ingrese el nombre del cliente');
          return;
        }
        setGuardando(true);
        try {
          const { cliente } = await guardarClienteServicio({
            nombre: clienteNombre,
            telefono,
            referencia: mesaReferencia.trim() || undefined
          });
          clienteNombre = cliente.nombre || clienteNombre;
          idcliente = cliente.idCliente;
        } catch (error) {
          console.error('Error al guardar cliente de mesa:', error);
          alert('No se pudo guardar el cliente. Verifique los datos e intente nuevamente.');
          setGuardando(false);
          return;
        }
        setGuardando(false);
      }

      try {
        const usuario = JSON.parse(usuarioData);
        await cambiarEstatusMesa(mesaFormData.idmesa, 'OCUPADA', usuario.alias || usuario.nombre);
        onSave({
          ...mesaFormData,
          cliente: clienteNombre,
          idcliente,
          telefonocontacto: telefono,
          referencia: referenciaFinal
        });
      } catch (error) {
        console.error('Error al actualizar estatus de mesa:', error);
        alert('Error al configurar la mesa. Por favor intente nuevamente.');
      }
    } else if (tipoServicio === 'Llevar') {
      if (!llevarFormData.fechaprogramadaventa) {
        alert('Por favor seleccione la fecha y hora de entrega');
        return;
      }
      const telefono = (llevarFormData.telefonocontacto || '').trim();
      const referenciaFinal = (llevarFormData.referencia || '').trim() || 'mostrador';

      // Sin teléfono: no se registra cliente y la venta sigue como "mostrador".
      if (!telefono) {
        const clienteNombre = llevarFormData.cliente.trim() || 'mostrador';
        onSave({ ...llevarFormData, cliente: clienteNombre, idcliente: null, referencia: referenciaFinal });
        return;
      }

      // Con teléfono: si existe se actualiza, si no se crea.
      // Si falla, no se continúa con la venta y el modal permanece abierto.
      const clienteNombre = llevarFormData.cliente.trim() || llevarReferencia.trim();
      if (!clienteNombre) {
        alert('Por favor ingrese el nombre del cliente');
        return;
      }
      setGuardando(true);
      try {
        const { cliente } = await guardarClienteServicio({
          nombre: clienteNombre,
          telefono,
          referencia: llevarReferencia.trim() || undefined
        });
        onSave({
          ...llevarFormData,
          cliente: cliente.nombre || clienteNombre,
          idcliente: cliente.idCliente,
          telefonocontacto: telefono,
          referencia: (cliente.referencia || '').trim() || referenciaFinal
        });
      } catch (error) {
        console.error('Error al guardar cliente de llevar:', error);
        alert('No se pudo guardar el cliente. Verifique los datos e intente nuevamente.');
      } finally {
        setGuardando(false);
      }
    } else if (tipoServicio === 'Domicilio') {
      if (!domicilioFormData.fechaprogramadaventa) {
        alert('Por favor seleccione la fecha y hora de entrega');
        return;
      }
      if (!domicilioFormData.direcciondeentrega.trim()) {
        alert('Por favor ingrese la dirección de entrega');
        return;
      }
      if (!domicilioFormData.telefonodeentrega.trim()) {
        alert('Por favor ingrese el teléfono de entrega');
        return;
      }
      if (!domicilioFormData.contactodeentrega.trim()) {
        alert('Por favor ingrese el contacto de entrega');
        return;
      }
      const clienteNombre = domicilioFormData.cliente.trim() || domicilioReferencia.trim();
      if (!clienteNombre) {
        alert('Por favor ingrese el nombre del cliente');
        return;
      }

      // Guardar cliente: si el teléfono ya existe se actualiza, si no se crea.
      // Si falla, no se continúa con la venta y el modal permanece abierto.
      setGuardando(true);
      try {
        const { cliente } = await guardarClienteServicio({
          nombre: clienteNombre,
          telefono: domicilioFormData.telefonodeentrega.trim(),
          direccion: domicilioFormData.direcciondeentrega.trim(),
          referencia: domicilioReferencia.trim() || undefined
        });
        onSave({
          ...domicilioFormData,
          cliente: cliente.nombre || clienteNombre,
          idcliente: cliente.idCliente,
          referencia: (cliente.referencia || domicilioReferencia).trim()
        });
      } catch (error) {
        console.error('Error al guardar cliente de domicilio:', error);
        alert('No se pudo guardar el cliente. Verifique los datos e intente nuevamente.');
      } finally {
        setGuardando(false);
      }
    }
  };

  const handleCancel = async () => {
    try {
      if (tipoServicio === 'Mesa' && previousMesaId) {
        const usuarioData = localStorage.getItem('usuario');
        if (usuarioData) {
          const usuario = JSON.parse(usuarioData);
          await cambiarEstatusMesa(previousMesaId, 'DISPONIBLE', usuario.alias || usuario.nombre);
        }
      }
    } catch (error) {
      console.error('Error al actualizar estatus de mesa:', error);
    }
    setMesaFormData(INITIAL_MESA_DATA);
    setLlevarFormData(INITIAL_LLEVAR_DATA);
    setDomicilioFormData(INITIAL_DOMICILIO_DATA);
    setDomicilioClienteInfo(null);
    setDomicilioClienteEncontrado(null);
    setLlevarClienteInfo(null);
    setLlevarClienteEncontrado(null);
    setMesaClienteInfo(null);
    setDomicilioReferencia('');
    setLlevarReferencia('');
    setMesaReferencia('');
    setPreviousMesaId(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay-servicio">
      <div className="modal-content-servicio">
        <div className="modal-header-servicio">
          <h2>Configurar Servicio: {tipoServicio}</h2>
          <button className="btn-close-modal" onClick={handleCancel}>
            <X size={24} />
          </button>
        </div>

        <div className="modal-body-servicio">
          {/* ── MESA ── */}
          {tipoServicio === 'Mesa' && (
            <>
              <div className="form-group">
                <label htmlFor="referencia-mesa">Referencia Cliente</label>
                <div className="input-search-wrapper">
                  <input
                    ref={referenciaInputRef}
                    type="text"
                    id="referencia-mesa"
                    className="form-control"
                    value={mesaReferencia}
                    onChange={(e) => handleMesaReferenciaChange(e.target.value)}
                    placeholder="Buscar cliente por referencia"
                  />
                  {mesaSearching && <Search size={16} className="search-spinner-icon" />}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="mesa">Seleccionar Mesa *</label>
                <select
                  id="mesa"
                  className="form-control"
                  value={mesaFormData.idmesa || ''}
                  onChange={(e) => {
                    const selectedMesa = mesas.find(m => m.idmesa === Number(e.target.value));
                    setMesaFormData(prev => ({
                      ...prev,
                      idmesa: Number(e.target.value),
                      nombremesa: selectedMesa?.nombremesa || ''
                    }));
                  }}
                >
                  <option value="">Seleccione una mesa</option>
                  {mesas.map((mesa) => (
                    <option key={mesa.idmesa} value={mesa.idmesa}>
                      {mesa.numeromesa} {mesa.nombremesa}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="nombrecliente-mesa">Nombre Cliente</label>
                <input
                  type="text"
                  id="nombrecliente-mesa"
                  className="form-control"
                  value={mesaFormData.cliente || ''}
                  onChange={(e) => setMesaFormData(prev => ({ ...prev, cliente: e.target.value }))}
                  placeholder="Ingrese el nombre del cliente"
                />
              </div>

              <div className="form-group">
                <label htmlFor="telefono-mesa">Teléfono Cliente</label>
                <input
                  type="text"
                  id="telefono-mesa"
                  className="form-control"
                  value={mesaFormData.telefonocontacto || ''}
                  onChange={(e) => setMesaFormData(prev => ({ ...prev, telefonocontacto: e.target.value }))}
                  placeholder="Opcional: si lo captura, el cliente se registra o actualiza"
                />
              </div>

              {mesaClienteInfo && (
                <div className="cliente-lookup-info">
                  <span className="cliente-lookup-nombre">{mesaClienteInfo.nombre}</span>
                  <span className="cliente-lookup-puntos">⭐ {mesaClienteInfo.puntosfidelidad} pts</span>
                  {mesaClienteInfo.telefono && (
                    <span className="cliente-lookup-telefono">📞 {mesaClienteInfo.telefono}</span>
                  )}
                </div>
              )}
            </>
          )}

          {/* ── LLEVAR ── */}
          {tipoServicio === 'Llevar' && (
            <>
              <div className="form-group">
                <label htmlFor="referencia-llevar">Referencia Cliente</label>
                <div className="input-search-wrapper">
                  <input
                    ref={referenciaInputRef}
                    type="text"
                    id="referencia-llevar"
                    className="form-control"
                    value={llevarReferencia}
                    onChange={(e) => handleLlevarReferenciaChange(e.target.value)}
                    onKeyDown={handleLlevarReferenciaKeyDown}
                    placeholder="Buscar cliente por referencia"
                  />
                  {llevarSearching
                    ? <Search size={16} className="search-spinner-icon" />
                    : (
                      <button
                        type="button"
                        className="btn-buscar-telefono"
                        onClick={() => {
                          if (llevarSearchTimer.current) clearTimeout(llevarSearchTimer.current);
                          ejecutarBusquedaLlevar(llevarReferencia);
                        }}
                        title="Buscar cliente"
                      >
                        <Search size={16} />
                      </button>
                    )
                  }
                </div>
                {llevarClienteEncontrado === false && llevarReferencia.trim() !== '' && (
                  <span className="campo-info-msg">
                    ℹ️ Cliente no registrado. Capture teléfono y nombre para registrarlo al guardar.
                  </span>
                )}
              </div>

              {llevarClienteInfo && (
                <div className="cliente-lookup-info">
                  <span className="cliente-lookup-nombre">{llevarClienteInfo.nombre}</span>
                  <span className="cliente-lookup-puntos">⭐ {llevarClienteInfo.puntosfidelidad} pts</span>
                  {llevarClienteInfo.telefono && (
                    <span className="cliente-lookup-telefono">📞 {llevarClienteInfo.telefono}</span>
                  )}
                </div>
              )}

              <div className="form-group">
                <label htmlFor="cliente-llevar">Nombre del Cliente</label>
                <input
                  type="text"
                  id="cliente-llevar"
                  className="form-control"
                  value={llevarFormData.cliente}
                  onChange={(e) => setLlevarFormData(prev => ({ ...prev, cliente: e.target.value }))}
                  placeholder="Ingrese el nombre del cliente"
                />
              </div>

              <div className="form-group">
                <label htmlFor="telefono-llevar">Teléfono Cliente</label>
                <input
                  type="text"
                  id="telefono-llevar"
                  className="form-control"
                  value={llevarFormData.telefonocontacto || ''}
                  onChange={(e) => setLlevarFormData(prev => ({ ...prev, telefonocontacto: e.target.value }))}
                  placeholder="Opcional: si lo captura, el cliente se registra o actualiza"
                />
              </div>

              <div className="form-group">
                <label htmlFor="fechaprogramada-llevar">Fecha y Hora de Entrega *</label>
                <input
                  type="datetime-local"
                  id="fechaprogramada-llevar"
                  className="form-control"
                  value={llevarFormData.fechaprogramadaventa}
                  onChange={(e) => setLlevarFormData(prev => ({ ...prev, fechaprogramadaventa: e.target.value }))}
                />
              </div>
            </>
          )}

          {/* ── DOMICILIO ── */}
          {tipoServicio === 'Domicilio' && (
            <>
              {/* 1. Referencia del cliente – EDITABLE – PRIMER CAMPO */}
              <div className="form-group">
                <label htmlFor="referencia-domicilio">Referencia Cliente *</label>
                <div className="input-search-wrapper">
                  <input
                    ref={referenciaInputRef}
                    type="text"
                    id="referencia-domicilio"
                    className="form-control"
                    value={domicilioReferencia}
                    onChange={(e) => handleDomicilioReferenciaChange(e.target.value)}
                    placeholder="Ingrese referencia para buscar cliente"
                  />
                  {domicilioSearching && <Search size={16} className="search-spinner-icon" />}
                </div>
                {domicilioClienteEncontrado === false && domicilioReferencia.trim() !== '' && (
                  <span className="campo-info-msg">
                    ℹ️ Cliente no registrado. Complete los datos; se registrará al guardar.
                  </span>
                )}
                {domicilioClienteEncontrado === true && domicilioClienteInfo && (
                  <div className="cliente-lookup-info">
                    <span className="cliente-lookup-nombre">{domicilioClienteInfo.nombre || domicilioFormData.cliente}</span>
                    <span className="cliente-lookup-puntos">⭐ {domicilioClienteInfo.puntosfidelidad} pts</span>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="cliente-domicilio">Nombre del Cliente *</label>
                <input
                  type="text"
                  id="cliente-domicilio"
                  className="form-control"
                  value={domicilioFormData.cliente}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, cliente: e.target.value }))}
                  placeholder="Ingrese el nombre del cliente"
                />
              </div>

              <div className="form-group">
                <label htmlFor="telefono-domicilio">Teléfono de Entrega *</label>
                <input
                  type="text"
                  id="telefono-domicilio"
                  className="form-control"
                  value={domicilioFormData.telefonodeentrega}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, telefonodeentrega: e.target.value }))}
                  placeholder="Ingrese el teléfono"
                />
              </div>

              {/* 2. Fecha y hora de entrega – EDITABLE */}
              <div className="form-group">
                <label htmlFor="fechaprogramada-domicilio">Fecha y Hora de Entrega *</label>
                <input
                  type="datetime-local"
                  id="fechaprogramada-domicilio"
                  className="form-control"
                  value={domicilioFormData.fechaprogramadaventa}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, fechaprogramadaventa: e.target.value }))}
                />
              </div>

              {/* 3. Dirección de entrega */}
              <div className="form-group">
                <label htmlFor="direccion-domicilio">Dirección de Entrega *</label>
                <input
                  type="text"
                  id="direccion-domicilio"
                  className="form-control"
                  value={domicilioFormData.direcciondeentrega}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, direcciondeentrega: e.target.value }))}
                  placeholder="Ingrese la dirección de entrega"
                />
              </div>

              <div className="form-group">
                <label htmlFor="contacto-domicilio">Contacto de Entrega *</label>
                <input
                  type="text"
                  id="contacto-domicilio"
                  className="form-control"
                  value={domicilioFormData.contactodeentrega}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, contactodeentrega: e.target.value }))}
                  placeholder="Nombre de quien recibe, etc."
                />
              </div>

              <div className="form-group">
                <label htmlFor="observaciones-domicilio">Nota Adicional del Pedido</label>
                <textarea
                  id="observaciones-domicilio"
                  className="form-control"
                  value={domicilioFormData.observaciones}
                  onChange={(e) => setDomicilioFormData(prev => ({ ...prev, observaciones: e.target.value }))}
                  placeholder="Instrucciones especiales, referencias de ubicación, etc."
                  rows={3}
                />
              </div>
            </>
          )}
        </div>

        <div className="modal-footer-servicio">
          <button className="btn-cancelar-servicio" onClick={handleCancel}>
            <X size={18} />
            Cancelar
          </button>
          <button className="btn-guardar-servicio" onClick={handleSave} disabled={guardando}>
            <Save size={18} />
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModalTipoServicio;
