const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  config: {
    obtener: (clave) => ipcRenderer.invoke('config:obtener', clave),
    actualizar: (clave, valor) => ipcRenderer.invoke('config:actualizar', { clave, valor }),
    obtenerTodas: () => ipcRenderer.invoke('config:obtenerTodas'),
    guardar: (entries) => ipcRenderer.invoke('config:guardar', entries),
    guardarTerminal: (data) => ipcRenderer.invoke('config:guardar-terminal', data),
    seleccionarCarpeta: () => ipcRenderer.invoke('config:seleccionarCarpeta'),
    cargarCertificadoArca: (tipo) => ipcRenderer.invoke('config:cargar-certificado-arca', { tipo }),
  },

  auth: {
    login: (credentials) => ipcRenderer.invoke('auth:login', credentials),
    syncSession: (userId) => ipcRenderer.invoke('auth:sync-session', userId),
    logout: () => ipcRenderer.invoke('auth:logout'),
    recuperarMaestro: (data) => ipcRenderer.invoke('auth:recuperar-maestro', data),
  },

  usuarios: {
    listar: () => ipcRenderer.invoke('usuarios:listar'),
    crear: (data) => ipcRenderer.invoke('usuarios:crear', data),
    actualizar: (data) => ipcRenderer.invoke('usuarios:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('usuarios:eliminar', id),
  },

  clientes: {
    listar: (filtros) => ipcRenderer.invoke('clientes:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('clientes:obtener', id),
    crear: (data) => ipcRenderer.invoke('clientes:crear', data),
    actualizar: (data) => ipcRenderer.invoke('clientes:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('clientes:eliminar', id),
  },

  proveedores: {
    listar: (filtros) => ipcRenderer.invoke('proveedores:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('proveedores:obtener', id),
    crear: (data) => ipcRenderer.invoke('proveedores:crear', data),
    actualizar: (data) => ipcRenderer.invoke('proveedores:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('proveedores:eliminar', id),
  },

  productos: {
    listar: (filtros) => ipcRenderer.invoke('productos:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('productos:obtener', id),
    crear: (data) => ipcRenderer.invoke('productos:crear', data),
    actualizar: (data) => ipcRenderer.invoke('productos:actualizar', data),
    eliminar: (id) => ipcRenderer.invoke('productos:eliminar', id),
    importarArchivo: (opciones) => ipcRenderer.invoke('productos:importar-archivo', opciones),
    exportarCatalogo: () => ipcRenderer.invoke('productos:exportar-catalogo'),
  },

  compras: {
    listar: (filtros) => ipcRenderer.invoke('compras:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('compras:obtener', id),
    crear: (data) => ipcRenderer.invoke('compras:crear', data),
  },

  ventas: {
    listar: (filtros) => ipcRenderer.invoke('ventas:listar', filtros),
    obtener: (id) => ipcRenderer.invoke('ventas:obtener', id),
    crear: (data) => ipcRenderer.invoke('ventas:crear', data),
    comprobante: (id) => ipcRenderer.invoke('ventas:comprobante', id),
  },

  arca: {
    emitirFactura: (payload) => ipcRenderer.invoke('arca:emitir-factura', payload),
  },

  reportes: {
    ingresosDia: () => ipcRenderer.invoke('reportes:ingresos-dia'),
    ingresosMes: () => ipcRenderer.invoke('reportes:ingresos-mes'),
    topProductos: () => ipcRenderer.invoke('reportes:top-productos'),
    stockCritico: () => ipcRenderer.invoke('reportes:stock-critico'),
    resumen: (filtros) => ipcRenderer.invoke('reportes:resumen', filtros),
    exportarExcel: (filtros) => ipcRenderer.invoke('reportes:exportar-excel', filtros),
  },

  backup: {
    ejecutar: () => ipcRenderer.invoke('backup:ejecutar'),
  },

  impresion: {
    generarPDF: (data) => ipcRenderer.invoke('impresion:generar-pdf', data),
    imprimir: (data) => ipcRenderer.invoke('impresion:imprimir', data),
  },

  cluster: {
    estado: () => ipcRenderer.invoke('cluster:estado'),
    onCambioCluster: (cb) => {
      const handler = (_e, data) => cb(data);
      ipcRenderer.on('cluster:estado-actualizado', handler);
      return () => ipcRenderer.removeListener('cluster:estado-actualizado', handler);
    },
    onDatosActualizados: (cb) => {
      const handler = (_e, entity) => cb(entity);
      ipcRenderer.on('cluster:datos-actualizados', handler);
      return () => ipcRenderer.removeListener('cluster:datos-actualizados', handler);
    },
  },
});