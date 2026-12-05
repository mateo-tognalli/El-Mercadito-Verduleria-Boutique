// ============================================================
// src/renderer/js/components/fecha.js
// Formateo estandarizado de fecha y hora argentina (UTC-3)
// ============================================================

const ZONA_HORARIA_AR = 'America/Argentina/Buenos_Aires';

/**
 * Convierte '2026-11-27', '2026-11', un timestamp o un Date a '27/11/2026' (o '11/2026').
 * Evita el desfase de -3 horas que resta 1 día en Argentina.
 */
function formatearFechaAR(valor) {
    if (!valor) return '-';

    if (typeof valor === 'string') {
        const limpio = valor.trim();
        // Formato YYYY-MM-DD (ej: input date o columna DATE de MySQL)
        if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
            const [anio, mes, dia] = limpio.split('-');
            return `${dia}/${mes}/${anio}`;
        }
        // Formato YYYY-MM (ej: agrupación mensual en gráficos anuales)
        if (/^\d{4}-\d{2}$/.test(limpio)) {
            const [anio, mes] = limpio.split('-');
            return `${mes}/${anio}`;
        }
    }

    // Si viene con hora (ej: DATETIME de MySQL o new Date())
    const fecha = valor instanceof Date ? valor : new Date(valor);
    if (isNaN(fecha.getTime())) return String(valor);

    return new Intl.DateTimeFormat('es-AR', {
        timeZone: ZONA_HORARIA_AR,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(fecha);
}

/**
 * Convierte un timestamp o Date a '27/11/2026 14:35' (formato 24 hs argentino).
 */
function formatearFechaHoraAR(valor) {
    if (!valor) return '-';
    const fecha = valor instanceof Date ? valor : new Date(valor);
    if (isNaN(fecha.getTime())) return String(valor);

    return new Intl.DateTimeFormat('es-AR', {
        timeZone: ZONA_HORARIA_AR,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    })
        .format(fecha)
        .replace(',', '');
}

/**
 * Devuelve solo la hora argentina en 24 hs: '14:35'.
 */
function formatearHoraAR(valor) {
    if (!valor) return '-';
    const fecha = valor instanceof Date ? valor : new Date(valor);
    if (isNaN(fecha.getTime())) return String(valor);

    return new Intl.DateTimeFormat('es-AR', {
        timeZone: ZONA_HORARIA_AR,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(fecha);
}

/**
 * Devuelve la fecha actual en Argentina en formato 'YYYY-MM-DD'.
 * Útil para inicializar filtros sin que cambie al día siguiente después de las 21:00 hs.
 */
function hoyFechaISO_AR(fechaBase = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: ZONA_HORARIA_AR,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(fechaBase);
}

/**
 * Convierte '2026-11-27' a '27-11-2026' (seguro para nombres de archivos PDF/Excel en Windows).
 */
function formatearFechaArchivoAR(valor) {
    if (!valor) return '';
    return formatearFechaAR(valor).replace(/\//g, '-');
}