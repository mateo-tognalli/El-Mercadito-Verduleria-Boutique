// ============================================================
// src/renderer/js/components/comprobante.js
// Modal compartido de comprobante de venta, impresión, PDF y ARCA.
// ============================================================

const Comprobante = {
    obtenerNombreComprobanteArca(cbteTipo) {
        const tipo = Number(cbteTipo);
        if (tipo === 1) return 'FACTURA A';
        if (tipo === 6) return 'FACTURA B';
        if (tipo === 11) return 'FACTURA C';
        if (tipo === 3) return 'NOTA DE CRÉDITO A';
        if (tipo === 8) return 'NOTA DE CRÉDITO B';
        if (tipo === 13) return 'NOTA DE CRÉDITO C';
        return 'FACTURA ELECTRÓNICA';
    },

    async mostrar(ventaId, options = {}) {
        const { onClose } = options;
        try {
            const data = await window.api.ventas.comprobante(ventaId);
            const { venta, items, nombreNegocio, negocioCuit, negocioCondicionIva, fechaStr, totales, facturaArca } = data;

            const itemsHTML = items
                .map(
                    (item, i) => `
          <tr>
            <td style="padding:4px 0;border-bottom:1px dashed #cbd5e1;">${i + 1}</td>
            <td style="padding:4px 8px;border-bottom:1px dashed #cbd5e1;">${App.escapeHtml(item.producto_nombre)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #cbd5e1;">${App.formatQty(item.cantidad)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #cbd5e1;">${App.formatCurrency(item.precio_unitario)}</td>
            <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #cbd5e1;font-weight:600;">${App.formatCurrency(item.subtotal)}</td>
          </tr>
        `
                )
                .join('');

            let totalesHTML = `
        <div class="comprobante-totales">
          <div class="comprobante-totales-row">
            <span>SubTotal</span>
            <span>${App.formatCurrency(totales.subtotal)}</span>
          </div>`;

            if (totales.interesPct > 0) {
                totalesHTML += `
          <div class="comprobante-totales-row">
            <span>Interés (${totales.interesPct}%)</span>
            <span>${App.formatCurrency(totales.interesAmount)}</span>
          </div>`;
            }

            if (totales.descuentoPct > 0) {
                totalesHTML += `
          <div class="comprobante-totales-row">
            <span>Descuento (${totales.descuentoPct}%)</span>
            <span>- ${App.formatCurrency(totales.descuentoAmount)}</span>
          </div>`;
            }

            totalesHTML += `
          <div class="comprobante-totales-row comprobante-total-final">
            <span>TOTAL</span>
            <span>${App.formatCurrency(totales.totalFinal)}</span>
          </div>
        </div>`;

            const nombreComprobanteArca = facturaArca
                ? this.obtenerNombreComprobanteArca(facturaArca.cbte_tipo)
                : '';

            const arcaHTML = facturaArca
                ? `
          <div style="margin-top:14px; padding-top:12px; border-top:1px solid #94a3b8; display:flex; align-items:center; justify-content:space-between; gap:12px;">
            <div style="font-size:11px; line-height:1.5;">
              <div><strong>${nombreComprobanteArca} ARCA (Cód. ${String(facturaArca.cbte_tipo).padStart(3, '0')})</strong></div>
              <div>PV ${String(facturaArca.pto_vta).padStart(4, '0')} - N° ${String(facturaArca.cbte_nro).padStart(8, '0')}</div>
              <div><strong>CAE:</strong> ${App.escapeHtml(facturaArca.cae)}</div>
              <div><strong>Vto. CAE:</strong> ${App.escapeHtml(facturaArca.cae_vto)}</div>
            </div>
            <img src="${facturaArca.qr_url}" alt="QR ARCA" style="width:92px; height:92px;" />
          </div>
        `
                : '';

            const emisorFiscalHTML = negocioCuit
                ? `<div style="font-size:11px; color:#64748b; margin-bottom:4px;">CUIT: ${App.escapeHtml(negocioCuit)} · ${App.escapeHtml(negocioCondicionIva || '')}</div>`
                : '';

            const docReceptor = String(venta.cliente_doc_nro || '').replace(/\D/g, '');
            const docReceptorHTML = docReceptor && docReceptor !== '0'
                ? ` (${docReceptor.length === 11 ? 'CUIT' : 'DNI'}: ${App.escapeHtml(docReceptor)})`
                : '';

            const metodoPagoLabel = venta.metodo_pago === 'Efectivo' ? '💵 Efectivo' : '📱 Transferencia';

            const comprobanteInnerHTML = `
        <div class="comprobante">
          <div class="comprobante-header">
            <div class="comprobante-negocio">${App.escapeHtml(nombreNegocio)}</div>
            ${emisorFiscalHTML}
            <div class="comprobante-info">
              <span>Comprobante N° <strong>${venta.id}</strong> (${App.escapeHtml(venta.terminal_id || 'CAJA')})</span>
              <span>${fechaStr}</span>
            </div>
          </div>

          <div class="comprobante-meta">
            <span>Cliente: <strong>${App.escapeHtml(venta.cliente_nombre || 'Consumidor Final')}${docReceptorHTML}</strong></span>
            <span>Pago: <strong>${metodoPagoLabel}</strong></span>
          </div>

          <table class="comprobante-table">
            <thead>
              <tr>
                <th style="width:30px;">#</th>
                <th>Producto</th>
                <th style="text-align:right;">Cant.</th>
                <th style="text-align:right;">Precio</th>
                <th style="text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>${itemsHTML}</tbody>
          </table>

          ${totalesHTML}
          ${arcaHTML}

          <div class="comprobante-footer">
            ¡Gracias por su compra!
          </div>
        </div>
      `;

            Modal.open({
                title: `Comprobante de Venta #${venta.id}`,
                size: 'lg',
                body: `
          <div id="comprobante-print-area">${comprobanteInnerHTML}</div>

          <div class="comprobante-print-actions" style="display:flex; gap:8px; margin-top:20px; flex-wrap:wrap; justify-content:center;">
            <button class="btn btn-primary" id="btn-print-pdf">📄 Generar PDF</button>
            <button class="btn btn-secondary" id="btn-print-impresora">🖨️ Imprimir Ticket</button>
            ${!facturaArca ? '<button class="btn btn-success" id="btn-emitir-arca-modal">🧾 Facturar en ARCA</button>' : ''}
          </div>
        `,
                onOpen: () => {
                    const htmlImpresion = this._buildImpresionDocumento(venta.id, comprobanteInnerHTML);
                    const htmlPDF = this._buildPDFDocumento(venta, comprobanteInnerHTML);

                    document.getElementById('btn-print-pdf')?.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        btn.disabled = true;
                        try {
                            const resultado = await window.api.impresion.generarPDF({
                                html: htmlPDF,
                                filename: `Comprobante-${venta.id}.pdf`,
                            });
                            if (resultado.success) Toast.success('PDF generado correctamente.');
                        } catch (error) {
                            Toast.error('Error al generar el PDF: ' + error.message);
                        } finally {
                            btn.disabled = false;
                        }
                    });

                    document.getElementById('btn-print-impresora')?.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        btn.disabled = true;
                        try {
                            const resultado = await window.api.impresion.imprimir({ html: htmlImpresion });
                            if (!resultado.success && !resultado.canceled && resultado.error) {
                                Toast.error('No se pudo imprimir: ' + resultado.error);
                            }
                        } catch (error) {
                            Toast.error('Error al imprimir: ' + error.message);
                        } finally {
                            btn.disabled = false;
                        }
                    });

                    document.getElementById('btn-emitir-arca-modal')?.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        btn.disabled = true;
                        btn.textContent = 'Conectando con ARCA...';
                        try {
                            const res = await window.api.arca.emitirFactura({ ventaId: venta.id });
                            if (res.ok) {
                                Toast.success(`Factura ARCA autorizada (CAE: ${res.factura.cae})`);
                                if (document.getElementById('historial-tbody') && window.Pages.historial?.loadData) {
                                    window.Pages.historial.loadData(false);
                                }
                                await this.mostrar(venta.id, options);
                            } else {
                                Toast.error(res.error);
                                btn.disabled = false;
                                btn.textContent = '🧾 Facturar en ARCA';
                            }
                        } catch (err) {
                            Toast.error(err.message);
                            btn.disabled = false;
                            btn.textContent = '🧾 Facturar en ARCA';
                        }
                    });
                },
                onClose: () => {
                    if (typeof onClose === 'function') onClose();
                },
            });
        } catch (error) {
            Toast.error('Error al cargar comprobante: ' + error.message);
        }
    },

    _buildImpresionDocumento(ventaId, innerHTML) {
        return `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Comprobante #${ventaId}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size:12px; padding:16px; max-width:380px; margin:0 auto; }
            .comprobante-header { text-align:center; margin-bottom:12px; padding-bottom:10px; border-bottom:2px solid #333; }
            .comprobante-negocio { font-size:18px; font-weight:800; margin-bottom:4px; }
            .comprobante-info { display:flex; justify-content:space-between; font-size:11px; color:#666; }
            .comprobante-meta { display:flex; justify-content:space-between; font-size:11px; margin-bottom:10px; padding:6px 0; border-bottom:1px dashed #ccc; }
            table { width:100%; border-collapse:collapse; margin-bottom:10px; }
            thead th { text-align:left; font-size:10px; text-transform:uppercase; padding:4px 0; border-bottom:1px solid #333; color:#666; }
            tbody td { padding:4px 0; border-bottom:1px dashed #ddd; font-size:11px; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:3px 0; font-size:12px; }
            .comprobante-total-final { border-top:2px solid #333; padding-top:6px; margin-top:4px; font-size:16px; font-weight:800; }
            .comprobante-footer { text-align:center; margin-top:16px; padding-top:10px; border-top:1px dashed #ccc; font-size:11px; color:#666; }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
    },

    _buildPDFDocumento(venta, innerHTML) {
        return `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Comprobante #${venta.id}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            @page { size: A4; margin: 0; }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size:14px; color:#222; padding:22mm 20mm; }
            .comprobante { border:1px solid #e0e0e0; border-radius:14px; padding:40px 44px; }
            .comprobante-header { text-align:center; margin-bottom:28px; padding-bottom:22px; border-bottom:3px solid #1A6B3C; }
            .comprobante-negocio { font-size:30px; font-weight:800; color:#1A6B3C; margin-bottom:8px; }
            .comprobante-info { display:flex; justify-content:space-between; font-size:13px; color:#666; margin-top:8px; }
            .comprobante-meta { display:flex; justify-content:space-between; font-size:13px; margin-bottom:24px; padding:14px 18px; background:#f6f9f7; border-radius:10px; }
            table { width:100%; border-collapse:collapse; margin-bottom:24px; }
            thead th { text-align:left; font-size:12px; text-transform:uppercase; padding:12px 10px; background:#1A6B3C; color:#fff; }
            tbody td { padding:12px 10px; border-bottom:1px solid #eee; font-size:13px; }
            .comprobante-totales { max-width:320px; margin-left:auto; }
            .comprobante-totales-row { display:flex; justify-content:space-between; padding:7px 0; font-size:14px; }
            .comprobante-total-final { border-top:2px solid #1A6B3C; padding-top:14px; margin-top:8px; font-size:22px; font-weight:800; color:#1A6B3C; }
            .comprobante-footer { text-align:center; margin-top:40px; padding-top:22px; border-top:1px dashed #ccc; font-size:13px; color:#888; }
          </style>
        </head>
        <body>${innerHTML}</body>
      </html>
    `;
    },
};