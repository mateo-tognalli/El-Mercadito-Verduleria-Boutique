// ============================================================
// src/main/ipc/impresion.handlers.js
// Handlers IPC para impresión de comprobantes: generación de
// PDF y envío a impresora del sistema (incluye controladoras
// fiscales instaladas como impresora de Windows).
// ============================================================

const { ipcMain, BrowserWindow, dialog, shell } = require('electron');
const fs = require('fs');

/**
 * Crea una ventana oculta, carga el HTML dado y espera a que termine de cargar.
 */
function crearVentanaHTML(html) {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
  return win.loadURL(dataUrl).then(() => win);
}

function registerImpresionHandlers() {

  // ── Generar PDF a partir de HTML y guardarlo donde el usuario elija ──
  ipcMain.handle('impresion:generar-pdf', async (event, { html, filename }) => {
    let pdfWindow = null;
    try {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      pdfWindow = await crearVentanaHTML(html);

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
      shell.openPath(filePath);

      return { success: true, filePath };
    } catch (error) {
      console.error('[impresion:generar-pdf]', error.message);
      throw new Error(error.message);
    } finally {
      if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.close();
    }
  });

  // ── Enviar HTML a la impresora del sistema (permite elegir impresora,
  //    incluida cualquier controladora fiscal instalada como impresora) ──
  ipcMain.handle('impresion:imprimir', async (_event, { html }) => {
    let printWindow = null;
    try {
      printWindow = await crearVentanaHTML(html);

      const resultado = await new Promise((resolve) => {
        printWindow.webContents.print({ silent: false, printBackground: true }, (success, errorType) => {
          resolve({ success, error: success ? null : errorType });
        });
      });

      return resultado;
    } catch (error) {
      console.error('[impresion:imprimir]', error.message);
      throw new Error(error.message);
    } finally {
      if (printWindow && !printWindow.isDestroyed()) printWindow.close();
    }
  });

}

module.exports = { registerImpresionHandlers };
