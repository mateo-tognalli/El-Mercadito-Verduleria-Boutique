const { ipcMain } = require('electron');
const crypto = require('crypto');
const { query } = require('../database');
const cluster = require('../lan-cluster');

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

function registerAuthHandlers() {
  ipcMain.handle('auth:login', async (_event, { username, password }) => {
    if (!username || !password) {
      throw new Error('Ingresá usuario y contraseña.');
    }

    const [rows] = await query(
      'SELECT id, username, password, nombre_completo, email, rol, activo FROM usuarios WHERE username = ? LIMIT 1',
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

    return {
      id: user.id,
      username: user.username,
      nombre_completo: user.nombre_completo,
      email: user.email,
      rol: user.rol,
    };
  });

  ipcMain.handle('auth:recuperar-maestro', async (_event, { claveMaestra, nuevaPassword }) => {
    if (!claveMaestra || !nuevaPassword || String(nuevaPassword).length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }

    const [[cfg]] = await query(
      "SELECT valor FROM configuracion WHERE clave = 'clave_maestra_recuperacion' LIMIT 1"
    );
    const maestraReal = String(cfg?.valor || '').trim();
    const maestraIngresada = String(claveMaestra).trim();

    if (!maestraReal || maestraIngresada !== maestraReal) {
      throw new Error('Clave maestra inválida o no configurada en este comercio.');
    }

    const hashed = hashPassword(nuevaPassword);
    const [result] = await query(
      "UPDATE usuarios SET password = ?, activo = 1 WHERE username = 'admin' OR rol = 'admin' ORDER BY id ASC LIMIT 1",
      [hashed]
    );

    if (result.affectedRows === 0) {
      throw new Error('No se encontró una cuenta de Administrador para restablecer.');
    }

    cluster.notifyDataMutated('usuarios');
    return { success: true };
  });
}

module.exports = { registerAuthHandlers, hashPassword };