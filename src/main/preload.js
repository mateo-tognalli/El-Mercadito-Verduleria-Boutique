// ============================================================
// src/main/preload.js
// Puente seguro entre el proceso Main y el Renderer.
// Expone una API controlada vía contextBridge.
// NUNCA exponer ipcRenderer directamente.
// ============================================================

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {

  // ── CONFIGURACIÓN ──────────────────────────────────────────
  config: {
    obtener: (clave) => ipcRenderer.invoke('config:obtener', clave),
    actualizar: (clave, valor) => ipcRenderer.invoke('config:actualizar', { clave, valor }),
  },

  // ── AUTENTICACIÓN ──────────────────────────────────────────
  auth: {
    login: (credentials) => ipcRenderer.invoke('auth:login', credentials),
    enviarCodigo: (email) => ipcRenderer.invoke('auth:enviar-codigo', email),
    validarCodigo: (data) => ipcRenderer.invoke('auth:validar-codigo', data),
    cambiarPassword: (data) => ipcRenderer.invoke('auth:cambiar-password', data),
  },

  // ── CLIENTES ───────────────────────────────────────────────
  clientes: {
    listar: (filtros) => ipcRenderer.invoke('clientes:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('clientes:obtener', id),
    crear: (data) => ipcRenderer.invoke('clientes:crear', data),
    actualizar: (data) => ipcRenderer.invoke('clientes:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('clientes:eliminar', id),
  },

  // ── PROVEEDORES ────────────────────────────────────────────
  proveedores: {
    listar: (filtros) => ipcRenderer.invoke('proveedores:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('proveedores:obtener', id),
    crear: (data) => ipcRenderer.invoke('proveedores:crear', data),
    actualizar: (data) => ipcRenderer.invoke('proveedores:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('proveedores:eliminar', id),
  },

  // ── PRODUCTOS ──────────────────────────────────────────────
  productos: {
    listar: (filtros) => ipcRenderer.invoke('productos:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('productos:obtener', id),
    buscarCodigo: (codigo) => ipcRenderer.invoke('productos:buscar-codigo', codigo),
    crear: (data) => ipcRenderer.invoke('productos:crear', data),
    actualizar: (data) => ipcRenderer.invoke('productos:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('productos:eliminar', id),
  },

  // ── COMPRAS ────────────────────────────────────────────────
  compras: {
    listar: (filtros) => ipcRenderer.invoke('compras:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('compras:obtener', id),
    crear: (data) => ipcRenderer.invoke('compras:crear', data),
  },

  // ── VENTAS ─────────────────────────────────────────────────
  ventas: {
    listar: (filtros) => ipcRenderer.invoke('ventas:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('ventas:obtener', id),
    crear: (data) => ipcRenderer.invoke('ventas:crear', data),
    comprobante: (id) => ipcRenderer.invoke('ventas:comprobante', id),
  },

  // ── REPORTES ───────────────────────────────────────────────
  reportes: {
    ingresosDia: () => ipcRenderer.invoke('reportes:ingresos-dia'),
    ingresosMes: () => ipcRenderer.invoke('reportes:ingresos-mes'),
    topProductos: () => ipcRenderer.invoke('reportes:top-productos'),
    stockCritico: () => ipcRenderer.invoke('reportes:stock-critico'),
  },

  // ── BACKUP ─────────────────────────────────────────────────
  backup: {
    ejecutar: () => ipcRenderer.invoke('backup:ejecutar'),
  },

  // ── IMPRESIÓN ──────────────────────────────────────────────
  impresion: {
    generarPDF: (data) => ipcRenderer.invoke('impresion:generar-pdf', data),
    imprimir: (data) => ipcRenderer.invoke('impresion:imprimir', data),
  },

});
