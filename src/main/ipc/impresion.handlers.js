// ============================================================
// src/main/ipc/impresion.handlers.js
// Handlers IPC para impresión de comprobantes: generación de
// PDF y envío a impresora del sistema (incluye controladoras
// fiscales instaladas como impresora de Windows).
// ============================================================

const { ipcMain, BrowserWindow, dialog, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

/**
 * Escribe el HTML en un archivo temporal y lo carga en una ventana oculta.
 * Evita el límite de longitud de URLs data:text/html de Chromium en comprobantes largos o con logos.
 */
async function crearVentanaHTML(html) {
  const tempFile = path.join(os.tmpdir(), `mercadito_print_${crypto.randomUUID()}.html`);
  fs.writeFileSync(tempFile, String(html || ''), 'utf8');

  const win = new BrowserWindow({
    show: false,
    backgroundColor: '#ffffff',
    webPreferences: { sandbox: true },
  });

  try {
    await win.loadFile(tempFile);
    return { win, tempFile };
  } catch (err) {
    if (!win.isDestroyed()) win.destroy();
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch { }
    throw err;
  }
}

function limpiarRecursosImpresion(win, tempFile, parentWindow) {
  if (win && !win.isDestroyed()) {
    win.close();
  }
  if (tempFile) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch { }
  }
  if (parentWindow && !parentWindow.isDestroyed()) {
    parentWindow.focus();
  }
}

function registerImpresionHandlers() {
  // ── Generar PDF a partir de HTML y guardarlo donde el usuario elija ──
  ipcMain.handle('impresion:generar-pdf', async (event, { html, filename }) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    let pdfWindow = null;
    let tempFile = null;

    try {
      const created = await crearVentanaHTML(html);
      pdfWindow = created.win;
      tempFile = created.tempFile;

      const pdfBuffer = await pdfWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
      });

      const { canceled, filePath } = await dialog.showSaveDialog(parentWindow, {
        title: 'Guardar comprobante como PDF',
        defaultPath: filename || 'comprobante.pdf',
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });

      if (canceled || !filePath) {
        return { success: false, canceled: true };
      }

      fs.writeFileSync(filePath, pdfBuffer);
      shell.openPath(filePath).catch(() => { });

      return { success: true, filePath };
    } catch (error) {
      console.error('[impresion:generar-pdf]', error.message);
      throw new Error(error.message);
    } finally {
      limpiarRecursosImpresion(pdfWindow, tempFile, parentWindow);
    }
  });

  // ── Enviar HTML a la impresora del sistema ──
  ipcMain.handle('impresion:imprimir', async (event, { html }) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    let printWindow = null;
    let tempFile = null;

    try {
      const created = await crearVentanaHTML(html);
      printWindow = created.win;
      tempFile = created.tempFile;

      const resultado = await new Promise((resolve) => {
        printWindow.webContents.print({ silent: false, printBackground: true }, (success, errorType) => {
          if (success) {
            resolve({ success: true, error: null });
            return;
          }
          const esCancelado = /cancel/i.test(String(errorType || ''));
          resolve({
            success: false,
            canceled: esCancelado,
            error: esCancelado ? null : (errorType || 'Error de impresión'),
          });
        });
      });

      return resultado;
    } catch (error) {
      console.error('[impresion:imprimir]', error.message);
      throw new Error(error.message);
    } finally {
      limpiarRecursosImpresion(printWindow, tempFile, parentWindow);
    }
  });
}

module.exports = { registerImpresionHandlers };