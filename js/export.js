/* N7SL export helpers: CSV, PDF (jsPDF + autotable, lazy-loaded from ./js/vendor), XLSX reader. */
(function () {
  'use strict';
  const N = window.N7SL = window.N7SL || {};
  const loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Chargement impossible : ' + src)); document.head.appendChild(s); });
    return loaded[src];
  }
  const slug = (s) => String(s || 'export').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._ -]+/g, '').trim().replace(/\s+/g, '-') || 'export';
  const stamp = () => N.dates.todayISO();
  const exp = {
    slug,
    /** rows: array of arrays (first row = header). Excel-friendly (BOM, ;). */
    csv(filename, rows) { N.csv.download(`${slug(filename)}-${stamp()}.csv`, rows); },
    /**
     * pdf({title, subtitle, columns:[...], rows:[[...]], filename, landscape, footer, sections:[{heading, columns, rows}]})
     * Returns a Promise; shows a toast on failure.
     */
    async pdf(cfg) {
      try {
        await loadScript('./js/vendor/jspdf.umd.min.js');
        await loadScript('./js/vendor/jspdf.plugin.autotable.min.js');
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: cfg.landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
        const W = doc.internal.pageSize.getWidth();
        doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(String(cfg.title || 'N7SL ENSET'), 40, 48);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
        if (cfg.subtitle) doc.text(String(cfg.subtitle), 40, 66);
        doc.text(`Généré le ${N.dates.short(stamp())}`, W - 40, 48, { align: 'right' });
        let y = 84;
        const sections = cfg.sections || [{ columns: cfg.columns, rows: cfg.rows }];
        sections.forEach((sec) => {
          if (sec.heading) { doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(String(sec.heading), 40, y + 6); y += 14; }
          doc.autoTable({ startY: y, head: [sec.columns], body: sec.rows.map((r) => r.map((c) => (c == null ? '' : String(c)))), styles: { fontSize: 8.5, cellPadding: 4 }, headStyles: { fillColor: [30, 30, 30] }, margin: { left: 40, right: 40 } });
          y = doc.lastAutoTable.finalY + 22;
        });
        const n = doc.internal.getNumberOfPages();
        for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.text(`${cfg.footer || 'N7SL — ENSET Mohammedia'}  ·  page ${i}/${n}`, 40, doc.internal.pageSize.getHeight() - 20); }
        doc.save(`${slug(cfg.filename || cfg.title)}-${stamp()}.pdf`);
        return true;
      } catch (e) { console.error(e); if (N.toast) N.toast('Export PDF impossible : ' + e.message, 'error'); return false; }
    },
    /** Reads the first sheet of an .xlsx/.csv File into an array of arrays. */
    async readSheet(file) {
      if (/\.csv$/i.test(file.name)) return N.csv.parse(await file.text());
      await loadScript('./js/vendor/xlsx.mini.min.js');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
    },
  };
  N.export = exp;
})();
