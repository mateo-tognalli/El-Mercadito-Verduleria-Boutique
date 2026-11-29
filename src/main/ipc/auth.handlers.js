// ============================================================
// src/main/ipc/auth.handlers.js
// Handlers IPC para Autenticación y Recuperación de Contraseña.
// ============================================================

const { ipcMain } = require('electron');
const nodemailer = require('nodemailer');
const { query } = require('../database');

function registerAuthHandlers() {

  // ── Login ──────────────────────────────────────────────────
  ipcMain.handle('auth:login', async (_event, { username, password }) => {
    try {
      if (!username || !password) {
        throw new Error('Usuario y contraseña son requeridos.');
      }

      const [rows] = await query(
        'SELECT id, username, password, nombre_completo FROM usuarios WHERE username = ?',
        [username]
      );

      if (rows.length === 0) {
        throw new Error('Usuario o contraseña incorrectos.');
      }

      const user = rows[0];

      if (password !== user.password) {
        throw new Error('Usuario o contraseña incorrectos.');
      }

      // Devolver datos del usuario (sin la contraseña)
      return {
        id: user.id,
        username: user.username,
        nombre_completo: user.nombre_completo,
      };
    } catch (error) {
      console.error('[auth:login]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Enviar código de recuperación por email ────────────────
  ipcMain.handle('auth:enviar-codigo', async (_event, email) => {
    try {
      if (!email) {
        throw new Error('El email es requerido.');
      }

      // 1. Verificar que existe un usuario con ese email
      const [users] = await query(
        'SELECT id FROM usuarios WHERE email = ?',
        [email]
      );

      if (users.length === 0) {
        // Por seguridad, no revelamos si el email existe o no
        return { success: true, message: 'Si el email está registrado, recibirás un código.' };
      }

      const userId = users[0].id;

      // 2. Generar código de 6 dígitos
      const codigo = String(Math.floor(100000 + Math.random() * 900000));

      // 3. Obtener minutos de expiración desde config
      const [configRows] = await query(
        "SELECT valor FROM configuracion WHERE clave = 'codigo_recuperacion_minutos'"
      );
      const minutos = configRows.length > 0 ? parseInt(configRows[0].valor, 10) : 10;

      // 4. Invalidar códigos anteriores no usados
      await query(
        'UPDATE codigos_recuperacion SET usado = 1 WHERE usuario_id = ? AND usado = 0',
        [userId]
      );

      // 5. Guardar el nuevo código con expiración
      await query(
        `INSERT INTO codigos_recuperacion (usuario_id, codigo, expira_en)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
        [userId, codigo, minutos]
      );

      // 6. Configurar transporte de email
      const [smtpHost] = await query("SELECT valor FROM configuracion WHERE clave = 'email_smtp_host'");
      const [smtpPort] = await query("SELECT valor FROM configuracion WHERE clave = 'email_smtp_port'");
      const [smtpUser] = await query("SELECT valor FROM configuracion WHERE clave = 'email_smtp_user'");
      const [smtpPass] = await query("SELECT valor FROM configuracion WHERE clave = 'email_smtp_pass'");

      if (!smtpUser[0]?.valor || !smtpPass[0]?.valor) {
        throw new Error('La configuración SMTP no está completa. Configurá el email en Ajustes.');
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost[0]?.valor || 'smtp.gmail.com',
        port: parseInt(smtpPort[0]?.valor, 10) || 587,
        secure: false,
        auth: {
          user: smtpUser[0].valor,
          pass: smtpPass[0].valor,
        },
      });

      // 7. Enviar el email
      await transporter.sendMail({
        from: `"El Mercadito" <${smtpUser[0].valor}>`,
        to: email,
        subject: 'Código de recuperación de contraseña',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 400px; margin: 0 auto; text-align: center;">
            <h2>Recuperación de Contraseña</h2>
            <p>Tu código de verificación es:</p>
            <h1 style="letter-spacing: 8px; color: #2563eb; font-size: 36px;">${codigo}</h1>
            <p style="color: #666;">Este código expira en ${minutos} minutos.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #999;">Si no solicitaste este código, ignorá este email.</p>
          </div>
        `,
      });

      return { success: true, message: 'Si el email está registrado, recibirás un código.' };
    } catch (error) {
      console.error('[auth:enviar-codigo]', error.message);
      throw new Error(`Error al enviar código: ${error.message}`);
    }
  });

  // ── Validar código de recuperación ─────────────────────────
  ipcMain.handle('auth:validar-codigo', async (_event, { email, codigo }) => {
    try {
      if (!email || !codigo) {
        throw new Error('Email y código son requeridos.');
      }

      const [rows] = await query(
        `SELECT cr.id, cr.usuario_id
         FROM codigos_recuperacion cr
         INNER JOIN usuarios u ON cr.usuario_id = u.id
         WHERE u.email = ?
           AND cr.codigo = ?
           AND cr.usado = 0
           AND cr.expira_en > NOW()
         ORDER BY cr.created_at DESC
         LIMIT 1`,
        [email, codigo]
      );

      if (rows.length === 0) {
        throw new Error('Código inválido o expirado.');
      }

      return {
        success: true,
        usuario_id: rows[0].usuario_id,
        codigo_id: rows[0].id,
      };
    } catch (error) {
      console.error('[auth:validar-codigo]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Cambiar contraseña (tras validar el código) ────────────
  ipcMain.handle('auth:cambiar-password', async (_event, { codigo_id, usuario_id, nueva_password }) => {
    try {
      if (!codigo_id || !usuario_id || !nueva_password) {
        throw new Error('Todos los campos son requeridos.');
      }

      if (nueva_password.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
      }

      // 1. Actualizar la contraseña del usuario
      await query(
        'UPDATE usuarios SET password = ? WHERE id = ?',
        [nueva_password, usuario_id]
      );

      // 2. Marcar el código como usado
      await query(
        'UPDATE codigos_recuperacion SET usado = 1 WHERE id = ?',
        [codigo_id]
      );

      return { success: true, message: 'Contraseña actualizada exitosamente.' };
    } catch (error) {
      console.error('[auth:cambiar-password]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerAuthHandlers };

// ── Recuperación maestra offline (sin necesidad de SMTP) ───
  ipcMain.handle('auth:recuperar-maestro', async (_event, { clave_maestra, nueva_password }) => {
    try {
      if (!clave_maestra || !nueva_password) {
        throw new Error('La clave maestra y la nueva contraseña son requeridas.');
      }

      if (nueva_password.length < 6) {
        throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
      }

      const masterKey = process.env.MASTER_RECOVERY_KEY || 'MERCADITO-SOPORTE-2026';
      if (clave_maestra !== masterKey) {
        throw new Error('Clave maestra incorrecta.');
      }

      const [result] = await query(
        'UPDATE usuarios SET password = ? ORDER BY id ASC LIMIT 1',
        [nueva_password]
      );

      if (result.affectedRows === 0) {
        throw new Error('No se encontró ningún usuario administrador.');
      }

      return { success: true, message: 'Contraseña de administrador restablecida.' };
    } catch (error) {
      console.error('[auth:recuperar-maestro]', error.message);
      throw new Error(error.message);
    }
  });