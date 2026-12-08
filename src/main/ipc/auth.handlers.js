const { ipcMain } = require('electron');
const crypto = require('crypto');
const { query } = require('../database');
const cluster = require('../lan-cluster');
const { decryptSecret } = require('../utils/secrets');

let activeSessionUser = null;

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(plain, stored) {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, key] = stored.split(':');
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
    const keyBuf = Buffer.from(key, 'hex');
    const derivedBuf = Buffer.from(derived, 'hex');
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  }
  return String(plain) === String(stored);
}

function getActiveUser() {
  return activeSessionUser;
}

function requireAdmin() {
  if (!activeSessionUser || activeSessionUser.rol !== 'admin') {
    throw new Error('Acceso denegado: esta acción requiere permisos de Administrador.');
  }
}

function normalizeRol(rol) {
  const r = String(rol || '').trim().toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'empleado' || r === 'cajero') return 'empleado';
  throw new Error('Rol de usuario inválido.');
}

function registerAuthHandlers() {
  ipcMain.handle('auth:login', async (_event, { username, password }) => {
    if (!username || !password) {
      throw new Error('Ingresá usuario y contraseña.');
    }

    const [rows] = await query(
      'SELECT id, username, password, nombre_completo, email, rol, activo FROM usuarios WHERE username = ? AND deleted_at IS NULL LIMIT 1',
      [String(username).trim()]
    );

    const user = rows[0];
    if (!user || !user.activo) {
      throw new Error('Usuario o contraseña incorrectos.');
    }

    if (!verifyPassword(password, user.password)) {
      throw new Error('Usuario o contraseña incorrectos.');
    }

    // Migración transparente de contraseñas antiguas en texto plano a scrypt
    if (!user.password.startsWith('scrypt:')) {
      await query('UPDATE usuarios SET password = ? WHERE id = ?', [
        hashPassword(password),
        user.id,
      ]);
      cluster.notifyDataMutated('usuarios');
    }

    const sessionPayload = {
      id: user.id,
      username: user.username,
      nombre_completo: user.nombre_completo,
      email: user.email,
      rol: user.rol === 'admin' ? 'admin' : 'empleado',
    };

    activeSessionUser = sessionPayload;
    return sessionPayload;
  });

  ipcMain.handle('auth:sync-session', async (_event, userId) => {
    if (!userId) {
      activeSessionUser = null;
      return null;
    }

    const [rows] = await query(
      'SELECT id, username, nombre_completo, email, rol, activo FROM usuarios WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [Number(userId)]
    );

    const user = rows[0];
    if (!user || !user.activo) {
      activeSessionUser = null;
      return null;
    }

    activeSessionUser = {
      id: user.id,
      username: user.username,
      nombre_completo: user.nombre_completo,
      email: user.email,
      rol: user.rol === 'admin' ? 'admin' : 'empleado',
    };
    return activeSessionUser;
  });

  ipcMain.handle('auth:logout', async () => {
    activeSessionUser = null;
    return { success: true };
  });

  ipcMain.handle('auth:recuperar-maestro', async (_event, { claveMaestra, nuevaPassword }) => {
    if (!claveMaestra || !nuevaPassword || String(nuevaPassword).length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }

    const [[cfg]] = await query(
      "SELECT valor FROM configuracion WHERE clave = 'clave_maestra_recuperacion' LIMIT 1"
    );
    const maestraReal = decryptSecret(cfg?.valor || '').trim();
    const maestraIngresada = String(claveMaestra).trim();

    if (!maestraReal || maestraIngresada !== maestraReal) {
      throw new Error('Clave maestra inválida o no configurada en este comercio.');
    }

    const hashed = hashPassword(nuevaPassword);
    const [result] = await query(
      "UPDATE usuarios SET password = ?, activo = 1 WHERE deleted_at IS NULL AND (username = 'admin' OR rol = 'admin') ORDER BY id ASC LIMIT 1",
      [hashed]
    );

    if (result.affectedRows === 0) {
      throw new Error('No se encontró una cuenta de Administrador para restablecer.');
    }

    cluster.notifyDataMutated('usuarios');
    return { success: true };
  });

  // ── GESTIÓN DE USUARIOS Y ROLES (SOLO ADMINISTRADOR) ──────────────────────

  ipcMain.handle('usuarios:listar', async () => {
    requireAdmin();
    const [rows] = await query(
      'SELECT id, username, nombre_completo, email, rol, activo, created_at FROM usuarios WHERE deleted_at IS NULL ORDER BY id ASC'
    );
    return rows.map((u) => ({
      ...u,
      rol: u.rol === 'admin' ? 'admin' : 'empleado',
    }));
  });

  ipcMain.handle('usuarios:crear', async (_event, data) => {
    requireAdmin();

    const username = String(data?.username || '').trim().toLowerCase();
    const nombreCompleto = String(data?.nombre_completo || '').trim();
    const password = String(data?.password || '');
    const rol = normalizeRol(data?.rol || 'empleado');
    const activo = data?.activo === undefined ? 1 : (data.activo ? 1 : 0);

    if (!nombreCompleto) throw new Error('El nombre completo es obligatorio.');
    if (!username || username.length < 3) throw new Error('El usuario debe tener al menos 3 caracteres.');
    if (!/^[a-z0-9._-]+$/.test(username)) {
      throw new Error('El usuario solo puede contener letras minúsculas, números, puntos, guiones o guión bajo.');
    }
    if (!password || password.length < 4) {
      throw new Error('La contraseña debe tener al menos 4 caracteres.');
    }

    const [dup] = await query('SELECT id FROM usuarios WHERE username = ? AND deleted_at IS NULL LIMIT 1', [username]);
    if (dup.length > 0) {
      throw new Error(`El usuario "${username}" ya existe.`);
    }

    const [result] = await query(
      `INSERT INTO usuarios (username, password, nombre_completo, rol, activo)
       VALUES (?, ?, ?, ?, ?)`,
      [username, hashPassword(password), nombreCompleto, rol, activo]
    );

    cluster.notifyDataMutated('usuarios');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('usuarios:actualizar', async (_event, data) => {
    requireAdmin();

    const id = Number(data?.id);
    if (!id) throw new Error('ID de usuario inválido.');

    const username = String(data?.username || '').trim().toLowerCase();
    const nombreCompleto = String(data?.nombre_completo || '').trim();
    const password = String(data?.password || '').trim();
    const rol = normalizeRol(data?.rol || 'empleado');
    const activo = data?.activo ? 1 : 0;

    if (!nombreCompleto) throw new Error('El nombre completo es obligatorio.');
    if (!username || username.length < 3) throw new Error('El usuario debe tener al menos 3 caracteres.');
    if (!/^[a-z0-9._-]+$/.test(username)) {
      throw new Error('El usuario solo puede contener letras minúsculas, números, puntos, guiones o guión bajo.');
    }

    const [existingRows] = await query(
      'SELECT id, rol, activo FROM usuarios WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [id]
    );
    const target = existingRows[0];
    if (!target) throw new Error('Usuario no encontrado.');

    // Evitar dejar el sistema sin ningún administrador activo
    if (target.rol === 'admin' && (rol !== 'admin' || !activo)) {
      const [[{ adminsActivos }]] = await query(
        "SELECT COUNT(*) AS adminsActivos FROM usuarios WHERE rol = 'admin' AND activo = 1 AND deleted_at IS NULL AND id != ?",
        [id]
      );
      if (Number(adminsActivos) === 0) {
        throw new Error('Debe quedar al menos un Administrador activo en el sistema.');
      }
    }

    const [dup] = await query(
      'SELECT id FROM usuarios WHERE username = ? AND id != ? AND deleted_at IS NULL LIMIT 1',
      [username, id]
    );
    if (dup.length > 0) {
      throw new Error(`El usuario "${username}" ya está en uso.`);
    }

    if (password) {
      if (password.length < 4) {
        throw new Error('La nueva contraseña debe tener al menos 4 caracteres.');
      }
      await query(
        'UPDATE usuarios SET username = ?, nombre_completo = ?, password = ?, rol = ?, activo = ? WHERE id = ? AND deleted_at IS NULL',
        [username, nombreCompleto, hashPassword(password), rol, activo, id]
      );
    } else {
      await query(
        'UPDATE usuarios SET username = ?, nombre_completo = ?, rol = ?, activo = ? WHERE id = ? AND deleted_at IS NULL',
        [username, nombreCompleto, rol, activo, id]
      );
    }

    cluster.notifyDataMutated('usuarios');
    return { success: true };
  });

  ipcMain.handle('usuarios:eliminar', async (_event, id) => {
    requireAdmin();

    const userId = Number(id);
    if (!userId) throw new Error('ID de usuario inválido.');
    if (activeSessionUser && activeSessionUser.id === userId) {
      throw new Error('No podés eliminar tu propio usuario mientras tenés la sesión iniciada.');
    }

    const [rows] = await query(
      'SELECT id, rol FROM usuarios WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [userId]
    );
    if (rows.length === 0) throw new Error('Usuario no encontrado.');

    if (rows[0].rol === 'admin') {
      const [[{ adminsActivos }]] = await query(
        "SELECT COUNT(*) AS adminsActivos FROM usuarios WHERE rol = 'admin' AND activo = 1 AND deleted_at IS NULL AND id != ?",
        [userId]
      );
      if (Number(adminsActivos) === 0) {
        throw new Error('No se puede eliminar el único Administrador del sistema.');
      }
    }

    // Soft-delete para replicar la baja a todos los nodos del clúster LAN y liberar el username
    await query(
      "UPDATE usuarios SET activo = 0, deleted_at = NOW(), username = CONCAT(LEFT(username, 30), '_del_', id) WHERE id = ? AND deleted_at IS NULL",
      [userId]
    );
    cluster.notifyDataMutated('usuarios');
    return { success: true };
  });
}

module.exports = { registerAuthHandlers, hashPassword, getActiveUser, requireAdmin };