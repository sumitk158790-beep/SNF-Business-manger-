import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CompanySettings, InvoiceRecord } from '../types/snf';

function formatMoneyPdf(amount: number): string {
  return `INR ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' | null {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,/i.exec(dataUrl.trim());
  if (!match) return null;
  const raw = match[1].toUpperCase();
  if (raw === 'JPG' || raw === 'JPEG') return 'JPEG';
  if (raw === 'WEBP') return 'WEBP';
  return 'PNG';
}

export function getInvoiceLineTotal(invoice: InvoiceRecord): number {
  return Math.round(invoice.items.reduce((sum, item) => sum + item.qty * item.rate, 0) * 100) / 100;
}

export function buildInvoicePdf(
  invoice: InvoiceRecord,
  company: CompanySettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const companyName = (company.companyName || 'SUGA NATIONAL FISH').trim();
  const brandName = (company.brandName || 'SNF').trim();
  const companyPhone = (company.phone || '').trim();
  const companyAddress = (company.address || '').trim();
  const companyEmail = (company.email || '').trim();
  const companyGst = (company.gstNumber || '').trim();
  const footerNote = (company.footerNote || 'Thank you for your business.').trim();
  const logoDataUrl = (company.logoDataUrl || '').trim();

  const totalAmount = getInvoiceLineTotal(invoice);
  const paidAmount = Math.max(0, Math.min(invoice.paidAmount, totalAmount));
  const pendingBalance = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);

  // Header Banner — Navy Blue (#0B1B36) with Royal Blue accent strip & Gold divider
  doc.setFillColor(11, 27, 54);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setFillColor(21, 64, 144);
  doc.rect(0, 42, pageWidth, 2, 'F');
  doc.setFillColor(216, 180, 91);
  doc.rect(0, 44, pageWidth, 1.5, 'F');

  // Logo frame at top left (Real uploaded logo OR clear temporary placeholder — never a fake logo)
  const logoBoxX = margin;
  const logoBoxY = 8;
  const logoBoxSize = 26;
  const imgFormat = logoDataUrl ? detectImageFormat(logoDataUrl) : null;
  let embeddedLogo = false;

  if (logoDataUrl && imgFormat) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2.5, 2.5, 'F');
      doc.setDrawColor(216, 180, 91);
      doc.setLineWidth(0.5);
      doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2.5, 2.5, 'S');
      doc.addImage(
        logoDataUrl,
        imgFormat,
        logoBoxX + 1.5,
        logoBoxY + 1.5,
        logoBoxSize - 3,
        logoBoxSize - 3,
        undefined,
        'FAST'
      );
      embeddedLogo = true;
    } catch {
      embeddedLogo = false;
    }
  }

  if (!embeddedLogo) {
    doc.setFillColor(17, 39, 75);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2.5, 2.5, 'F');
    doc.setDrawColor(216, 180, 91);
    doc.setLineWidth(0.45);
    doc.setLineDashPattern([1.6, 1.2], 0);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2.5, 2.5, 'S');
    doc.setLineDashPattern([], 0);
    doc.setTextColor(234, 208, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('NO LOGO', logoBoxX + logoBoxSize / 2, logoBoxY + 11.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(203, 213, 225);
    doc.text('TEMPORARY', logoBoxX + logoBoxSize / 2, logoBoxY + 15.8, { align: 'center' });
    doc.text('PLACEHOLDER', logoBoxX + logoBoxSize / 2, logoBoxY + 19.3, { align: 'center' });
  }

  // Company Identity (top center-left)
  const textX = logoBoxX + logoBoxSize + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(234, 208, 139);
  doc.text(`TAX / WHOLESALE INVOICE  ·  BRAND: ${brandName}`, textX, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(companyName.toUpperCase(), textX, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  const contactLine = [companyPhone, companyEmail].filter(Boolean).join('  |  ');
  if (companyAddress) {
    doc.text(doc.splitTextToSize(companyAddress, 92), textX, 27);
  }
  if (contactLine) {
    doc.text(contactLine, textX, 34);
  }
  if (companyGst) {
    doc.setTextColor(234, 208, 139);
    doc.setFontSize(7.5);
    doc.text(`GST / Reg: ${companyGst}`, textX, 38.5);
  }

  // Invoice Meta Box (top right)
  const metaX = pageWidth - margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(234, 208, 139);
  doc.text('INVOICE NO.', metaX, 13, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(invoice.invoiceNo, metaX, 19.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Date: ${invoice.date}`, metaX, 26, { align: 'right' });
  if (invoice.time) {
    doc.text(`Time: ${invoice.time}`, metaX, 30.5, { align: 'right' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(234, 208, 139);
  doc.text(`Status: ${invoice.paymentStatus.toUpperCase()}`, metaX, 36.5, { align: 'right' });

  // Customer Details & Payment Overview Strip
  const infoY = 53;
  doc.setFillColor(243, 245, 249);
  doc.roundedRect(margin, infoY, contentWidth, 26, 2.5, 2.5, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, infoY, contentWidth, 26, 2.5, 2.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(21, 64, 144);
  doc.text('BILLED TO (CUSTOMER)', margin + 4.5, infoY + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(11, 27, 54);
  doc.text(invoice.customerName, margin + 4.5, infoY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mobile: ${invoice.customerPhone || '—'}`, margin + 4.5, infoY + 18.5);
  if (invoice.customerArea) {
    doc.text(`Market / Area: ${invoice.customerArea}`, margin + 4.5, infoY + 23);
  }

  // Right side payment summary box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(21, 64, 144);
  doc.text('PAYMENT SUMMARY', pageWidth - margin - 4.5, infoY + 6.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mode: ${invoice.paymentMode}`, pageWidth - margin - 4.5, infoY + 12.5, { align: 'right' });
  doc.text(`Prepared by: ${invoice.createdBy}`, pageWidth - margin - 4.5, infoY + 17.5, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(pendingBalance > 0 ? 185 : 4, pendingBalance > 0 ? 28 : 120, pendingBalance > 0 ? 28 : 87);
  doc.text(
    pendingBalance > 0 ? `Pending: ${formatMoneyPdf(pendingBalance)}` : 'Fully Paid',
    pageWidth - margin - 4.5,
    infoY + 23,
    { align: 'right' }
  );

  // Line Items Table — Fish Name, Quantity (KG or BOX), Rate, Total
  autoTable(doc, {
    startY: infoY + 33,
    margin: { left: margin, right: margin },
    head: [['#', 'Fish Name', 'Quantity', 'Unit', 'Rate (INR)', 'Total (INR)']],
    body: invoice.items.map((item, idx) => [
      String(idx + 1),
      item.species,
      item.qty.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
      item.unit === 'BOX' ? 'BOX' : 'KG',
      item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      (item.qty * item.rate).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    ]),
    headStyles: {
      fillColor: [11, 27, 54],
      textColor: [234, 208, 139],
      fontStyle: 'bold',
      fontSize: 8.8,
      cellPadding: 3,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 68, fontStyle: 'bold' },
      2: { cellWidth: 24, halign: 'right' },
      3: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;

  // Totals Panel (Right-aligned)
  const totalsW = 80;
  const totalsX = pageWidth - margin - totalsW;
  const totalsY = lastY + 8;

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(totalsX, totalsY, totalsW, 30, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(totalsX, totalsY, totalsW, 30, 2, 2, 'S');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  doc.text('Invoice Total', totalsX + 4, totalsY + 7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 27, 54);
  doc.text(formatMoneyPdf(totalAmount), totalsX + totalsW - 4, totalsY + 7.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(`Paid Amount (${invoice.paymentMode})`, totalsX + 4, totalsY + 14.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text(formatMoneyPdf(paidAmount), totalsX + totalsW - 4, totalsY + 14.5, { align: 'right' });

  // Pending Balance Highlight Bar
  doc.setFillColor(21, 64, 144);
  doc.roundedRect(totalsX + 1.5, totalsY + 19, totalsW - 3, 9.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(255, 255, 255);
  doc.text('Pending Balance', totalsX + 4.5, totalsY + 25.2);
  doc.setTextColor(234, 208, 139);
  doc.text(formatMoneyPdf(pendingBalance), totalsX + totalsW - 4.5, totalsY + 25.2, {
    align: 'right',
  });

  // Notes on left side
  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(21, 64, 144);
    doc.text('DISPATCH NOTE', margin, totalsY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(invoice.notes, 92), margin, totalsY + 10);
  }

  // Signature block
  const sigY = Math.max(totalsY + 52, 232);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(margin, sigY, margin + 52, sigY);
  doc.line(pageWidth - margin - 52, sigY, pageWidth - margin, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Customer Signature', margin + 26, sigY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 27, 54);
  doc.text(`For ${companyName}`, pageWidth - margin - 26, sigY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Signatory', pageWidth - margin - 26, sigY + 8.5, { align: 'center' });

  // Footer band
  const footerY = 278;
  doc.setFillColor(216, 180, 91);
  doc.rect(0, footerY, pageWidth, 1, 'F');
  doc.setFillColor(11, 27, 54);
  doc.rect(0, footerY + 1, pageWidth, 18, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(234, 208, 139);
  doc.text(`${companyName} (${brandName})`, pageWidth / 2, footerY + 7.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  doc.text(footerNote, pageWidth / 2, footerY + 12.5, { align: 'center' });

  return doc;
}

export async function exportInvoicePdf(
  invoice: InvoiceRecord,
  company: CompanySettings,
  mode: 'download' | 'share'
): Promise<'downloaded' | 'shared'> {
  const doc = buildInvoicePdf(invoice, company);
  const safeNo = invoice.invoiceNo.replace(/[^a-zA-Z0-9_-]/g, '-');
  const fileName = `SNF-Invoice-${safeNo}.pdf`;

  if (mode === 'share' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const blob = doc.output('blob');
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `${company.companyName || 'SUGA NATIONAL FISH'} Invoice ${invoice.invoiceNo}`,
        text: `Invoice ${invoice.invoiceNo} for ${invoice.customerName}`,
        files: [file],
      });
      return 'shared';
    }
  }

  doc.save(fileName);
  return 'downloaded';
}
