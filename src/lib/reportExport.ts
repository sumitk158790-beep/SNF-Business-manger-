import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { getInvoiceTotalAmount, type CompleteReportSnapshot } from './financeMath';

function money(val: number): string {
  return `INR ${val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function buildPdfDocument(report: CompleteReportSnapshot): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { pnl } = report;

  // Branded Navy header banner
  doc.setFillColor(11, 27, 54);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setFillColor(216, 180, 91);
  doc.rect(0, 30, 210, 1.5, 'F');

  doc.setTextColor(234, 208, 139);
  doc.setFontSize(9);
  doc.text('SUGA NATIONAL FISH (SNF)', 14, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('SNF Business & P&L Report', 14, 19);
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`Period: ${pnl.period.toUpperCase()} (${pnl.periodLabel})  |  Generated: ${report.generatedAt}`, 14, 26);

  // 1. Profit & Loss Summary
  autoTable(doc, {
    startY: 38,
    head: [['Profit & Loss Metric', 'Amount', 'Accounting Note']],
    body: [
      ['Billed Sales Revenue', money(pnl.billedSalesRevenue), `${pnl.invoiceCount} invoice(s) raised (includes credit)`],
      ['Actual Cash Received', money(pnl.cashReceived), `${pnl.paymentReceiptCount} receipt(s) collected (excludes unpaid)`],
      ['Unpaid Sales (Period)', money(pnl.unpaidSalesInPeriod), 'Customer credit balance — NOT counted as cash'],
      ['Purchase Costs', money(pnl.purchaseCosts), `${pnl.purchaseCount} supplier purchase(s)`],
      ['Business Expenses', money(pnl.businessExpenses), `${pnl.expenseCount} logged expense(s)`],
      ['Gross Margin (Sales - Purchases)', money(pnl.grossProfit), 'Before operating expenses'],
      ['Net Profit / (Loss) — Accrual', money(pnl.netAccrualProfit), 'Billed Sales - Purchases - Expenses'],
      ['Net Cash Flow — Received Basis', money(pnl.netCashFlow), 'Cash Received - Purchases - Expenses'],
    ],
    headStyles: { fillColor: [11, 27, 54], textColor: [234, 208, 139] },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  // 2. Daily Sales Summary
  let nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;
  doc.setFontSize(11);
  doc.setTextColor(11, 27, 54);
  doc.text('Daily Sales Summary', 14, nextY + 9);
  autoTable(doc, {
    startY: nextY + 12,
    head: [['Date', 'Bills', 'Billed Sales', 'Paid', 'Pending']],
    body:
      report.dailySales.length === 0
        ? [['No recorded sales yet', '0', money(0), money(0), money(0)]]
        : report.dailySales.slice(0, 15).map((r) => [
            r.label,
            String(r.invoiceCount),
            money(r.billedTotal),
            money(r.paidTotal),
            money(r.pendingTotal),
          ]),
    headStyles: { fillColor: [21, 64, 144] },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  // 3. Available Fish Stock (KG & BOX only)
  nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  doc.text('Available Fish Stock (KG & BOX Only)', 14, nextY + 9);
  autoTable(doc, {
    startY: nextY + 12,
    head: [['Species', 'Available', 'Purchased', 'Sold', 'KG/BOX', 'Rate', 'Est. Value']],
    body:
      report.stockRows.length === 0
        ? [['No stock records', '-', '-', '-', '-', '-', money(0)]]
        : report.stockRows.map((s) => [
            s.species,
            `${s.availableQty} ${s.unit}`,
            `${s.purchasedQty} ${s.unit}`,
            `${s.soldQty} ${s.unit}`,
            String(s.kgPerBox),
            money(s.ratePerUnit),
            money(s.estimatedValue),
          ]),
    headStyles: { fillColor: [11, 27, 54], textColor: [234, 208, 139] },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  // Page 2: Expenses, Customer/Supplier Pending, Employee Activity
  doc.addPage();
  doc.setFontSize(12);
  doc.setTextColor(11, 27, 54);
  doc.text('Expenses by Category', 14, 16);
  autoTable(doc, {
    startY: 19,
    head: [['Category', 'Entries', 'Total Amount', 'Share']],
    body: report.expenseByCategory.map((e) => [
      e.category,
      String(e.count),
      money(e.amount),
      `${e.sharePct}%`,
    ]),
    headStyles: { fillColor: [21, 64, 144] },
    styles: { fontSize: 8.5, cellPadding: 2.2 },
  });

  nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 70;
  doc.text(`Customer Pending Balances (Total: ${money(report.totalCustomerPending)})`, 14, nextY + 9);
  autoTable(doc, {
    startY: nextY + 12,
    head: [['Customer', 'Phone', 'Purchased', 'Paid', 'Pending']],
    body:
      report.customerPending.length === 0
        ? [['No customers yet', '-', money(0), money(0), money(0)]]
        : report.customerPending.slice(0, 20).map((c) => [
            c.shopName ? `${c.name} (${c.shopName})` : c.name,
            c.phone,
            money(c.totalPurchase),
            money(c.totalPaid),
            money(c.pendingBalance),
          ]),
    headStyles: { fillColor: [11, 27, 54], textColor: [234, 208, 139] },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  doc.text(`Supplier Pending Balances (Total: ${money(report.totalSupplierPending)})`, 14, nextY + 9);
  autoTable(doc, {
    startY: nextY + 12,
    head: [['Supplier', 'Harbor', 'Total Purchases', 'Payable Balance']],
    body:
      report.supplierPending.length === 0
        ? [['No suppliers yet', '-', money(0), money(0)]]
        : report.supplierPending.slice(0, 15).map((s) => [
            s.name,
            s.harbor,
            money(s.totalPurchased),
            money(s.payableBalance),
          ]),
    headStyles: { fillColor: [21, 64, 144] },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 200;
  doc.text('Employee Activity Report', 14, nextY + 9);
  autoTable(doc, {
    startY: nextY + 12,
    head: [['Staff Member', 'Bills Created', 'Billed Value', 'Receipts', 'Cash Collected']],
    body:
      report.employeeActivity.length === 0
        ? [['No activity in period', '0', money(0), '0', money(0)]]
        : report.employeeActivity.map((a) => [
            a.staffName,
            String(a.billsCreated),
            money(a.billedValue),
            String(a.paymentsRecorded),
            money(a.amountCollected),
          ]),
    headStyles: { fillColor: [11, 27, 54], textColor: [234, 208, 139] },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  return doc;
}

export function buildExcelWorkbook(report: CompleteReportSnapshot): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const { pnl } = report;

  const pnlSheet = XLSX.utils.json_to_sheet([
    { Metric: 'Report Period', Value: `${pnl.period.toUpperCase()} (${pnl.periodLabel})`, Note: `Generated ${report.generatedAt}` },
    { Metric: 'Billed Sales Revenue (INR)', Value: pnl.billedSalesRevenue, Note: 'Includes unpaid credit invoices' },
    { Metric: 'Actual Cash Received (INR)', Value: pnl.cashReceived, Note: 'Customer receipts only; excludes unpaid balances' },
    { Metric: 'Unpaid Sales in Period (INR)', Value: pnl.unpaidSalesInPeriod, Note: 'Receivables — not counted as received cash' },
    { Metric: 'Purchase Costs (INR)', Value: pnl.purchaseCosts, Note: `${pnl.purchaseCount} purchase record(s)` },
    { Metric: 'Business Expenses (INR)', Value: pnl.businessExpenses, Note: `${pnl.expenseCount} expense entry(ies)` },
    { Metric: 'Gross Margin (INR)', Value: pnl.grossProfit, Note: 'Billed Sales - Purchase Costs' },
    { Metric: 'Net Profit / (Loss) Accrual (INR)', Value: pnl.netAccrualProfit, Note: 'Billed Sales - Purchases - Expenses' },
    { Metric: 'Net Cash Flow Received Basis (INR)', Value: pnl.netCashFlow, Note: 'Cash Received - Purchases - Expenses' },
  ]);
  XLSX.utils.book_append_sheet(wb, pnlSheet, 'Profit & Loss');

  const salesSheet = XLSX.utils.json_to_sheet(
    report.filteredInvoices.map((inv) => {
      const total = getInvoiceTotalAmount(inv);
      return {
        InvoiceNo: inv.invoiceNo,
        Date: inv.date,
        Customer: inv.customerName,
        Mode: inv.paymentMode,
        Status: inv.paymentStatus,
        TotalINR: total,
        PaidINR: inv.paidAmount,
        PendingINR: Math.max(0, total - inv.paidAmount),
        CreatedBy: inv.createdBy,
      };
    })
  );
  XLSX.utils.book_append_sheet(wb, salesSheet, 'Sales');

  const purchaseSheet = XLSX.utils.json_to_sheet(
    report.filteredPurchases.map((p) => ({
      PurchaseRef: p.purchaseRef,
      ArrivalDate: p.arrivalDate,
      Supplier: p.supplierName,
      FishType: p.species || '',
      Quantity: p.quantity || 0,
      Unit: p.unit || 'KG',
      RateINR: p.ratePerUnit || 0,
      TotalINR: p.totalAmount,
    }))
  );
  XLSX.utils.book_append_sheet(wb, purchaseSheet, 'Purchases');

  const expenseSheet = XLSX.utils.json_to_sheet(
    report.filteredExpenses.map((e) => ({
      Date: e.expenseDate || e.date,
      Category: e.category,
      Title: e.title,
      Description: e.description || '',
      PaidTo: e.paidTo,
      PaymentMode: e.mode,
      AmountINR: e.amount,
    }))
  );
  XLSX.utils.book_append_sheet(wb, expenseSheet, 'Expenses');

  const stockSheet = XLSX.utils.json_to_sheet(
    report.stockRows.map((s) => ({
      Species: s.species,
      Unit: s.unit,
      AvailableQty: s.availableQty,
      PurchasedQty: s.purchasedQty,
      SoldQty: s.soldQty,
      KgPerBox: s.kgPerBox,
      RatePerUnitINR: s.ratePerUnit,
      EstimatedValueINR: s.estimatedValue,
    }))
  );
  XLSX.utils.book_append_sheet(wb, stockSheet, 'Fish Stock');

  const custSheet = XLSX.utils.json_to_sheet(
    report.customerPending.map((c) => ({
      Customer: c.name,
      ShopName: c.shopName,
      Phone: c.phone,
      Area: c.marketArea,
      TotalPurchaseINR: c.totalPurchase,
      TotalPaidINR: c.totalPaid,
      PendingBalanceINR: c.pendingBalance,
      Status: c.status,
    }))
  );
  XLSX.utils.book_append_sheet(wb, custSheet, 'Customers');

  const supSheet = XLSX.utils.json_to_sheet(
    report.supplierPending.map((s) => ({
      Supplier: s.name,
      Harbor: s.harbor,
      Phone: s.phone,
      PreferredUnit: s.preferredUnit,
      TotalPurchasesINR: s.totalPurchased,
      PayableBalanceINR: s.payableBalance,
    }))
  );
  XLSX.utils.book_append_sheet(wb, supSheet, 'Suppliers');

  const staffSheet = XLSX.utils.json_to_sheet(
    report.employeeActivity.map((a) => ({
      StaffName: a.staffName,
      BillsCreated: a.billsCreated,
      BilledValueINR: a.billedValue,
      PaymentsRecorded: a.paymentsRecorded,
      CashCollectedINR: a.amountCollected,
    }))
  );
  XLSX.utils.book_append_sheet(wb, staffSheet, 'Employee Activity');

  const auditSheet = XLSX.utils.json_to_sheet(
    report.auditLogs.map((l) => ({
      Date: l.date,
      Action: l.action,
      Entity: l.entityType,
      EntityID: l.entityId,
      Summary: l.summary,
      Previous: l.previousValue || '',
      New: l.newValue || '',
      Actor: l.actorName,
      Role: l.actorRole,
    }))
  );
  XLSX.utils.book_append_sheet(wb, auditSheet, 'Audit History');

  return wb;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportReportPdf(
  report: CompleteReportSnapshot,
  mode: 'download' | 'share'
): Promise<'downloaded' | 'shared'> {
  const doc = buildPdfDocument(report);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `SNF-Report-${report.pnl.period}-${stamp}.pdf`;
  const blob = doc.output('blob');

  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `SNF Business Report (${report.pnl.periodLabel})`,
        text: `Suga National Fish — ${report.pnl.period.toUpperCase()} Financial & Stock Report`,
        files: [file],
      });
      return 'shared';
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}

export async function exportReportExcel(
  report: CompleteReportSnapshot,
  mode: 'download' | 'share'
): Promise<'downloaded' | 'shared'> {
  const wb = buildExcelWorkbook(report);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `SNF-Report-${report.pnl.period}-${stamp}.xlsx`;
  const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([arrayBuf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], filename, { type: blob.type });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `SNF Excel Report (${report.pnl.periodLabel})`,
        text: `Suga National Fish — ${report.pnl.period.toUpperCase()} Multi-Sheet Workbook`,
        files: [file],
      });
      return 'shared';
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
