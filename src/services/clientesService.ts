import apiClient from './api';
import type { Cliente, ClienteCreate, ClienteUpdate } from '../types/cliente.types';
import { registrarLog } from './logService';

const API_BASE = '/clientes';

// Obtener todos los clientes de un negocio
export const obtenerClientes = async (): Promise<Cliente[]> => {
  try {
    console.log('🔵 clientesService - Solicitando clientes del negocio autenticado');
    console.log('🔵 URL completa:', API_BASE);
    const response = await apiClient.get<Cliente[]>(API_BASE);
    console.log('✅ clientesService - Respuesta recibida:', response.data);
    
    // Validación: asegurarse de devolver siempre un array
    if (Array.isArray(response.data)) {
      return response.data;
    }
    
    console.warn('⚠️ clientesService - La respuesta no es un array, devolviendo []');
    return [];
  } catch (error) {
    console.error('❌ clientesService - Error al obtener clientes:', error);
    return [];
  }
};

// Obtener un cliente por ID
export const obtenerCliente = async (idCliente: number): Promise<Cliente | null> => {
  try {
    const response = await apiClient.get<Cliente>(`${API_BASE}/${idCliente}`);
    return response.data;
  } catch (error) {
    console.error('clientesService - Error al obtener cliente:', error);
    return null;
  }
};

// Crear un nuevo cliente
export const crearCliente = async (cliente: ClienteCreate): Promise<Cliente> => {
  const response = await apiClient.post<Cliente>(API_BASE, cliente);
  registrarLog('Configuración Sistema', 'Clientes', 'CREATE', { tabla_afectada: 'tblposcrumenwebclientes', idregistro: response.data.idCliente });
  return response.data;
};

// Actualizar un cliente
export const actualizarCliente = async (idCliente: number, cliente: ClienteUpdate): Promise<Cliente> => {
  const response = await apiClient.put<Cliente>(`${API_BASE}/${idCliente}`, cliente);
  registrarLog('Configuración Sistema', 'Clientes', 'UPDATE', { tabla_afectada: 'tblposcrumenwebclientes', idregistro: idCliente });
  return response.data;
};

// Buscar clientes por teléfono (búsqueda parcial, limitado al negocio autenticado)
export const buscarClientesPorTelefono = async (telefono: string): Promise<Cliente[]> => {
  try {
    if (!telefono || telefono.trim().length === 0) return [];
    const response = await apiClient.get<Cliente[]>(`${API_BASE}/buscar-por-telefono`, {
      params: { telefono: telefono.trim() }
    });
    if (Array.isArray(response.data)) return response.data;
    return [];
  } catch (error) {
    console.error('clientesService - Error al buscar clientes por teléfono:', error);
    return [];
  }
};

// Buscar clientes por referencia (búsqueda parcial o completa)
export const buscarClientesPorReferencia = async (referencia: string): Promise<Cliente[]> => {
  try {
    if (!referencia || referencia.trim().length === 0) return [];
    const response = await apiClient.get<Cliente[]>(`${API_BASE}/buscar-por-referencia`, {
      params: { referencia: referencia.trim() }
    });
    if (Array.isArray(response.data)) return response.data;
    return [];
  } catch (error) {
    console.error('clientesService - Error al buscar clientes por referencia:', error);
    return [];
  }
};

// Eliminar un cliente
export const eliminarCliente = async (idCliente: number): Promise<number> => {
  await apiClient.delete(`${API_BASE}/${idCliente}`);
  registrarLog('Configuración Sistema', 'Clientes', 'DELETE', { tabla_afectada: 'tblposcrumenwebclientes', idregistro: idCliente });
  return idCliente;
};

// Guardar cliente desde los servicios Domicilio/Llevar: si el teléfono ya existe (idnegocio = 0) se actualiza, si no se crea.
// Dirección y referencia vacías no sobrescriben los valores guardados.
export interface GuardarClienteServicioData {
  nombre: string;
  telefono: string;
  direccion?: string;
  referencia?: string;
}

export interface GuardarClienteServicioResult {
  accion: 'CREADO' | 'ACTUALIZADO';
  cliente: Cliente;
}

export const guardarClienteServicio = async (data: GuardarClienteServicioData): Promise<GuardarClienteServicioResult> => {
  const response = await apiClient.post<GuardarClienteServicioResult>(`${API_BASE}/guardar-cliente-servicio`, data);
  registrarLog('Ventas', 'Clientes', response.data.accion === 'CREADO' ? 'CREATE' : 'UPDATE', {
    tabla_afectada: 'tblposcrumenwebclientes',
    idregistro: response.data.cliente.idCliente
  });
  return response.data;
};
