import PDFDocument from 'pdfkit';

export function renderTablePdf(title: string, rows: Record<string, unknown>[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ layout: 'landscape', margin: 30, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(14).font('Helvetica-Bold').text(title, { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(9).font('Helvetica').fillColor('#666666').text(`Generated ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC — ${rows.length} row(s)`);
    doc.moveDown(0.8);

    if (rows.length === 0) {
      doc.fontSize(10).fillColor('#000000').text('No data for the selected filters.');
      doc.end();
      return;
    }

    const columns = Object.keys(rows[0]);
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const colWidth = pageWidth / columns.length;
    const rowHeight = 16;
    const bottomLimit = doc.page.height - doc.page.margins.bottom;

    function drawHeader() {
      const y = doc.y;
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#000000');
      columns.forEach((col, i) => {
        doc.text(col, doc.page.margins.left + i * colWidth, y, { width: colWidth - 4, ellipsis: true });
      });
      doc.moveDown(1);
      doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.margins.left + pageWidth, doc.y).strokeColor('#cccccc').stroke();
      doc.moveDown(0.3);
    }

    drawHeader();
    doc.font('Helvetica').fontSize(8).fillColor('#111111');

    for (const row of rows) {
      if (doc.y + rowHeight > bottomLimit) {
        doc.addPage();
        drawHeader();
        doc.font('Helvetica').fontSize(8).fillColor('#111111');
      }
      const y = doc.y;
      columns.forEach((col, i) => {
        const raw = row[col];
        const value = raw === null || raw === undefined ? '' : raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw);
        doc.text(value, doc.page.margins.left + i * colWidth, y, { width: colWidth - 4, ellipsis: true });
      });
      doc.moveDown(1);
    }

    doc.end();
  });
}
