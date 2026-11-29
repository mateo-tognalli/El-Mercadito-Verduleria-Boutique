const { ipcMain } = require('electron');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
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
    const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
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

  ipcMain.handle('auth:enviar-codigo', async (_event, email) => {
    if (!email || !String(email).trim()) {
      throw new Error('Ingresá un email válido.');
    }

    const [users] = await query(
      'SELECT id, nombre_completo, email FROM usuarios WHERE email = ? AND activo = 1 LIMIT 1',
      [String(email).trim()]
    );

    if (users.length === 0) {
      return { success: true };
    }

    const user = users[0];
    const codigo = String(Math.floor(100000 + Math.random() * 900000));
    const expiraEn = new Date(Date.now() + 15 * 60 * 1000);

    await query(
      'INSERT INTO codigos_recuperacion (usuario_id, codigo, expira_en, usado) VALUES (?, ?, ?, 0)',
      [user.id, codigo, expiraEn]
    );
    cluster.notifyDataMutated('codigos_recuperacion');

    const [cfgRows] = await query(
      "SELECT clave, valor FROM configuracion WHERE clave IN ('email_smtp_host','email_smtp_port','email_smtp_user','email_smtp_pass','nombre_negocio')"
    );
    const cfg = Object.fromEntries(cfgRows.map((r) => [r.clave, r.valor]));

    if (!cfg.email_smtp_host || !cfg.email_smtp_user || !cfg.email_smtp_pass) {
      throw new Error('SMTP no configurado. Usá la recuperación con clave maestra o configurá el email.');
    }

    const transporter = nodemailer.createTransport({
      host: cfg.email_smtp_host,
      port: Number(cfg.email_smtp_port) || 587,
      secure: Number(cfg.email_smtp_port) === 465,
      auth: { user: cfg.email_smtp_user, pass: cfg.email_smtp_pass },
    });

    await transporter.sendMail({
      from: `"${cfg.nombre_negocio || 'El Mercadito'}" <${cfg.email_smtp_user}>`,
      to: user.email,
      subject: 'Código de recuperación de contraseña',
      text: `Hola ${user.nombre_completo}, tu código de recuperación es: ${codigo} (válido por 15 minutos).`,
    });

    return { success: true };
  });

  ipcMain.handle('auth:validar-codigo', async (_event, { email, codigo }) => {
    const [rows] = await query(
      `SELECT cr.id AS codigo_id, cr.usuario_id, cr.expira_en, cr.usado
       FROM codigos_recuperacion cr
       INNER JOIN usuarios u ON u.id = cr.usuario_id
       WHERE u.email = ? AND cr.codigo = ?
       ORDER BY cr.id DESC LIMIT 1`,
      [String(email).trim(), String(codigo).trim()]
    );

    const rec = rows[0];
    if (!rec || rec.usado || new Date(rec.expira_en) < new Date()) {
      throw new Error('Código inválido o expirado.');
    }

    return { codigo_id: rec.codigo_id, usuario_id: rec.usuario_id };
  });

  ipcMain.handle('auth:cambiar-password', async (_event, { codigo_id, usuario_id, nueva_password }) => {
    if (!nueva_password || String(nueva_password).length < 6) {
      throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }

    const hashed = hashPassword(nueva_password);
    await query('UPDATE usuarios SET password = ? WHERE id = ?', [hashed, usuario_id]);
    await query('UPDATE codigos_recuperacion SET usado = 1 WHERE id = ?', [codigo_id]);
    cluster.notifyDataMutated('usuarios');

    return { success: true };
  });

  ipcMain.handle('auth:recuperar-maestro', async (_event, { claveMaestra, nuevaPassword }) => {
    if (!claveMaestra || !nuevaPassword || String(nuevaPassword).length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }

    const [[cfg]] = await query(
      "SELECT valor FROM configuracion WHERE clave = 'clave_maestra_recuperacion' LIMIT 1"
    );
    const maestraReal = cfg?.valor || 'MERCADITO2026';

    if (String(claveMaestra).trim() !== String(maestraReal).trim()) {
      throw new Error('Clave maestra inválida.');
    }

    const hashed = hashPassword(nuevaPassword);
    await query(
      "UPDATE usuarios SET password = ?, activo = 1 WHERE username = 'admin' OR rol = 'admin' LIMIT 1",
      [hashed]
    );
    cluster.notifyDataMutated('usuarios');
    return { success: true };
  });
}

module.exports = { registerAuthHandlers, hashPassword };