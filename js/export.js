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
    /* ---------- Gabarit de documents PDF : en-tête à 3 logos (ENSET · club · ADE), titre, pied de page ---------- */
    /** Charge une image (URL ou id de fichier N7SL) et la renvoie en JPEG/PNG data-URL. fit: {w,h} = recadrage « cover » (photos). */
    async image(src, fit) {
      if (!src) return null;
      try {
        const url = /^(\.|\/|data:|blob:|https?:)/.test(src) ? src : await N.files.url(src);
        if (!url) return null;
        const blob = await (await fetch(url, { credentials: 'same-origin' })).blob();
        if (!/^image\//.test(blob.type)) return null;
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement('canvas');
        const ctx = cv.getContext('2d');
        if (fit) {
          const sc = Math.max(fit.w / bmp.width, fit.h / bmp.height);
          cv.width = fit.w; cv.height = fit.h;
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, fit.w, fit.h);
          ctx.drawImage(bmp, (fit.w - bmp.width * sc) / 2, (fit.h - bmp.height * sc) / 2, bmp.width * sc, bmp.height * sc);
          return { data: cv.toDataURL('image/jpeg', 0.85), w: fit.w, h: fit.h, fmt: 'JPEG' };
        }
        const k = Math.min(1, 600 / bmp.width);
        cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
        ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
        return { data: cv.toDataURL('image/png'), w: cv.width, h: cv.height, fmt: 'PNG' };
      } catch (e) { return null; }
    },
    /** Logos de l'en-tête. club: {short, logo} (facultatif) ou clubs: [club, ...]. */
    async logos(cfg) {
      const ade = N.ade && N.ade.profile ? N.ade.profile() : null;
      const clubs = cfg.clubs || (cfg.club ? [cfg.club] : []);
      const [enset, adeImg, ...cl] = await Promise.all([exp.image('./assets/img/logo-enset.png'),
        exp.image(ade && ade.logo ? ade.logo : './assets/img/logo-ade.png').then((x) => x || exp.image('./assets/img/logo-ade.png')),
        ...clubs.slice(0, 3).map((c) => exp.image(c.logo))]);
      return { enset, ade: adeImg, clubs: clubs.slice(0, 3).map((c, i) => ({ short: c.short || c.name || '', img: cl[i] })) };
    },
    _BLUE: [15, 61, 117], _GOLD: [245, 184, 0],
    _fit(im, maxW, maxH) { const k = Math.min(maxW / im.w, maxH / im.h); return [im.w * k, im.h * k]; },
    /** Dessine l'en-tête. full=true : 3 logos + institution + bandeau de titre ; sinon bandeau compact. Renvoie l'ordonnée de départ du contenu. */
    _header(doc, cfg, lg, full) {
      const W = doc.internal.pageSize.getWidth(), M = 40, B = exp._BLUE, G = exp._GOLD;
      const place = (im, x, y, maxW, maxH, align) => { if (!im) return; const [w, h] = exp._fit(im, maxW, maxH); doc.addImage(im.data, im.fmt, align === 'r' ? x - w : align === 'c' ? x - w / 2 : x, y + (maxH - h) / 2, w, h); };
      const logoH = full ? 52 : 30, top = full ? 28 : 18;
      place(lg.enset, M, top, full ? 150 : 90, logoH, 'l');
      place(lg.ade, W - M, top, full ? 110 : 66, logoH, 'r');
      const n = lg.clubs.length;
      lg.clubs.forEach((c, i) => {
        const cx = W / 2 + (i - (n - 1) / 2) * (full ? 76 : 48);
        if (c.img) place(c.img, cx, top, full ? 70 : 44, logoH, 'c');
        else { doc.setDrawColor(...B); doc.setLineWidth(full ? 1.6 : 1.2); const r = logoH / 2 - 1; doc.circle(cx, top + logoH / 2, r); doc.setFont('helvetica', 'bold'); doc.setFontSize(full ? 11 : 8); doc.setTextColor(...B); doc.text(String(c.short).slice(0, 6), cx, top + logoH / 2 + (full ? 4 : 3), { align: 'center' }); }
      });
      let y = top + logoH + 8;
      if (full) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(91, 100, 114); doc.text('UNIVERSITÉ HASSAN II  ·  ENSET MOHAMMEDIA  ·  VIE ÉTUDIANTE', W / 2, y + 4, { align: 'center', charSpace: 0.6 }); y += 12; }
      doc.setFillColor(...B); doc.rect(M, y, (W - 2 * M) * 0.82, 3, 'F'); doc.setFillColor(...G); doc.rect(M + (W - 2 * M) * 0.82, y, (W - 2 * M) * 0.18, 3, 'F');
      y += 12;
      if (full) {
        doc.setFillColor(...B); doc.roundedRect(M, y, W - 2 * M, 34, 2, 2, 'F');
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
        doc.text(String(cfg.title || 'N7SL ENSET').toUpperCase(), M + 12, y + 21, { maxWidth: W - 2 * M - 150 });
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
        doc.text(`Émis le ${N.dates.short(stamp())}`, W - M - 12, cfg.ref ? y + 14 : y + 21, { align: 'right' });
        if (cfg.ref) doc.text(`Réf. ${cfg.ref}`, W - M - 12, y + 26, { align: 'right' });
        y += 46;
        if (cfg.subtitle) { doc.setTextColor(60, 66, 78); doc.setFontSize(10.5); doc.text(String(cfg.subtitle), M, y + 4); y += 16; }
      }
      doc.setTextColor(0, 0, 0);
      return y + 4;
    },
    _footer(doc, cfg) {
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, n = doc.internal.getNumberOfPages();
      for (let i = 1; i <= n; i++) {
        doc.setPage(i); doc.setDrawColor(195, 202, 214); doc.setLineWidth(0.5); doc.line(M, H - 34, W - M, H - 34);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(91, 100, 114);
        doc.text(cfg.footer || 'ENSET Mohammedia · Vie Étudiante · plateforme N7SL', M, H - 22);
        doc.text(`Page ${i} / ${n}`, W - M, H - 22, { align: 'right' });
      }
    },
    async _doc(cfg) {
      await loadScript('./js/vendor/jspdf.umd.min.js');
      await loadScript('./js/vendor/jspdf.plugin.autotable.min.js');
      const { jsPDF } = window.jspdf;
      return { doc: new jsPDF({ orientation: cfg.landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' }), lg: await exp.logos(cfg) };
    },
    /**
     * pdf({title, subtitle, ref, club|clubs, columns:[...], rows:[[...]], filename, landscape, footer, sections:[{heading, columns, rows}]})
     * Document A4 au gabarit de l'établissement. Returns a Promise; shows a toast on failure.
     */
    async pdf(cfg) {
      try {
        const { doc, lg } = await exp._doc(cfg);
        const W = doc.internal.pageSize.getWidth();
        const drawn = new Set();
        const hdr = (full) => { drawn.add(doc.internal.getNumberOfPages()); return exp._header(doc, cfg, lg, full); };
        let y = hdr(true);
        const sections = cfg.sections || [{ columns: cfg.columns, rows: cfg.rows }];
        sections.forEach((sec, idx) => {
          if (sec.heading) {
            if (y > doc.internal.pageSize.getHeight() - 110) { doc.addPage(); y = hdr(false); }
            doc.setFillColor(...exp._GOLD); doc.circle(48, y + 5, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(28, 36, 48); doc.text(String(idx + 1), 48, y + 8, { align: 'center' });
            doc.setFontSize(11.5); doc.setTextColor(...exp._BLUE); doc.text(String(sec.heading).toUpperCase(), 62, y + 9); y += 20;
          }
          doc.autoTable({
            startY: y, head: [sec.columns], body: sec.rows.map((r) => r.map((c) => (c == null ? '' : String(c)))),
            styles: { fontSize: 8.5, cellPadding: 5, textColor: [28, 36, 48], lineColor: [195, 202, 214], lineWidth: 0.4 },
            headStyles: { fillColor: exp._BLUE, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [246, 248, 251] },
            columnStyles: sec.columns.length === 2 && sec.heading ? { 0: { fontStyle: 'bold', textColor: exp._BLUE, cellWidth: 140 } } : {},
            margin: { left: 40, right: 40, top: 84, bottom: 46 },
            didDrawPage: (d) => { if (!drawn.has(d.pageNumber)) hdr(false); },
          });
          y = doc.lastAutoTable.finalY + 22;
        });
        exp._footer(doc, cfg);
        doc.save(`${slug(cfg.filename || cfg.title)}-${stamp()}.pdf`);
        return true;
      } catch (e) { console.error(e); if (N.toast) N.toast('Export PDF impossible : ' + e.message, 'error'); return false; }
    },
    /**
     * trombinoscope({title, subtitle, club|clubs, leadersLabel, leaders:[p], membersLabel, members:[p], filename})
     * p = {name, role, line2, email, photo}.  Ligne des responsables (parrains) centrée, puis les membres 3 par ligne.
     */
    async trombinoscope(cfg) {
      try {
        const { doc, lg } = await exp._doc(cfg);
        const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, B = exp._BLUE;
        const all = (cfg.leaders || []).concat(cfg.members || []);
        const photos = await Promise.all(all.map((p) => exp.image(p.photo, { w: 360, h: 450 })));
        const pic = new Map(all.map((p, i) => [p, photos[i]]));
        let y = exp._header(doc, cfg, lg, true);
        /* carte : fond clair, photo pleine largeur en haut, nom, pastille de fonction, coordonnées */
        const card = (p, x, top, cw, ch, big) => {
          const ph = Math.round(cw * 1.2);
          doc.setFillColor(246, 248, 251); doc.setDrawColor(195, 202, 214); doc.setLineWidth(0.8); doc.roundedRect(x, top, cw, ch, 5, 5, 'FD');
          const im = pic.get(p), ix = x + 6, iw = cw - 12;
          if (im) { doc.addImage(im.data, 'JPEG', ix, top + 6, iw, ph - 6); }
          else {
            doc.setFillColor(...B); doc.rect(ix, top + 6, iw, ph - 6, 'F');
            const ini = String(p.name || '?').split(/\s+/).slice(0, 2).map((t) => t[0]).join('').toUpperCase();
            doc.setFont('helvetica', 'bold'); doc.setFontSize(big ? 34 : 26); doc.setTextColor(255, 255, 255); doc.text(ini, x + cw / 2, top + 6 + (ph - 6) / 2 + (big ? 12 : 9), { align: 'center' });
          }
          doc.setDrawColor(...exp._GOLD); doc.setLineWidth(2.2); doc.line(ix, top + ph, ix + iw, top + ph);
          const cx = x + cw / 2; let ty = top + ph + 15;
          doc.setFont('helvetica', 'bold'); doc.setFontSize(big ? 10.5 : 9); doc.setTextColor(28, 36, 48);
          doc.splitTextToSize(String(p.name || ''), cw - 12).slice(0, 2).forEach((l) => { doc.text(l, cx, ty, { align: 'center' }); ty += big ? 12 : 10.5; });
          if (p.role) {
            doc.setFontSize(7.8); const t = String(p.role), tw = Math.min(doc.getTextWidth(t) + 12, cw - 10);
            doc.setFillColor(...B); doc.roundedRect(cx - tw / 2, ty - 7.5, tw, 12, 6, 6, 'F');
            doc.setTextColor(255, 255, 255); doc.text(doc.splitTextToSize(t, tw - 8)[0], cx, ty + 0.8, { align: 'center' }); ty += 15;
          }
          doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(91, 100, 114);
          [p.line2, p.email].filter(Boolean).forEach((l) => { doc.text(doc.splitTextToSize(String(l), cw - 10)[0], cx, ty, { align: 'center' }); ty += 8.8; });
        };
        const label = (t) => {
          doc.setFillColor(...exp._GOLD); doc.rect(M, y, 4, 14, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...B); doc.text(t.toUpperCase(), M + 11, y + 11);
          doc.setDrawColor(195, 202, 214); doc.setLineWidth(0.5); doc.line(M + 11 + doc.getTextWidth(t.toUpperCase()) + 8, y + 8, W - M, y + 8); y += 26;
        };
        const block = (items, per, big) => {
          const gap = 14, cw = big ? 150 : Math.floor((W - 2 * M - (per - 1) * gap) / per), ch = Math.round(cw * 1.2) + (big ? 62 : 58);
          for (let i = 0; i < items.length; i += per) {
            if (y + ch > H - 46) { doc.addPage(); y = exp._header(doc, cfg, lg, false); }
            const row = items.slice(i, i + per), total = row.length * cw + (row.length - 1) * gap, x0 = (W - total) / 2;
            row.forEach((p, k) => card(p, x0 + k * (cw + gap), y, cw, ch, big)); y += ch + 12;
          }
        };
        if ((cfg.leaders || []).length) { label(cfg.leadersLabel || 'Marraine / Parrain'); block(cfg.leaders, 3, true); y += 4; }
        if ((cfg.members || []).length) { if (y + 26 + 150 > H - 46) { doc.addPage(); y = exp._header(doc, cfg, lg, false); } label(cfg.membersLabel || 'Bureau'); block(cfg.members, 4, false); }
        exp._footer(doc, cfg);
        doc.save(`${slug(cfg.filename || cfg.title)}-${stamp()}.pdf`);
        return true;
      } catch (e) { console.error(e); if (N.toast) N.toast('Export PDF impossible : ' + e.message, 'error'); return false; }
    },
    /**
     * trombinoscope({title, subtitle, club|clubs, leadersLabel, leaders:[p], membersLabel, members:[p], filename})
     * p = {name, role, line2, email, photo}.  Ligne des responsables (parrains) centrée, puis les membres 3 par ligne.
     */
    async trombinoscope(cfg) {
      try {
        const { doc, lg } = await exp._doc(cfg);
        const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, B = exp._BLUE;
        const CW = 150, CH = 178, GAP = 22, PW = 86, PH = 108;
        const all = (cfg.leaders || []).concat(cfg.members || []);
        const photos = await Promise.all(all.map((p) => exp.image(p.photo, { w: 288, h: 360 })));
        const pic = new Map(all.map((p, i) => [p, photos[i]]));
        let y = exp._header(doc, cfg, lg, true);
        const card = (p, cx, top) => {
          const x = cx - PW / 2, im = pic.get(p);
          doc.setDrawColor(...B); doc.setLineWidth(1.2);
          if (im) { doc.addImage(im.data, 'JPEG', x, top, PW, PH); doc.rect(x, top, PW, PH); }
          else {
            doc.setFillColor(232, 238, 247); doc.rect(x, top, PW, PH, 'FD');
            const ini = String(p.name || '?').split(/\s+/).slice(0, 2).map((t) => t[0]).join('').toUpperCase();
            doc.setFont('helvetica', 'bold'); doc.setFontSize(26); doc.setTextColor(...B); doc.text(ini, cx, top + PH / 2 + 9, { align: 'center' });
          }
          let ty = top + PH + 13;
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(28, 36, 48);
          doc.splitTextToSize(String(p.name || ''), CW).slice(0, 2).forEach((l) => { doc.text(l, cx, ty, { align: 'center' }); ty += 11; });
          doc.setFontSize(8.5); doc.setTextColor(...B); doc.text(String(p.role || ''), cx, ty, { align: 'center', maxWidth: CW }); ty += 11;
          doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(91, 100, 114);
          [p.line2, p.email].filter(Boolean).forEach((l) => { doc.text(doc.splitTextToSize(String(l), CW)[0], cx, ty, { align: 'center' }); ty += 9.5; });
        };
        const label = (t) => {
          doc.setFillColor(...exp._GOLD); doc.rect(M, y, 4, 14, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...B); doc.text(t.toUpperCase(), M + 11, y + 11);
          doc.setDrawColor(195, 202, 214); doc.setLineWidth(0.5); doc.line(M + 11 + doc.getTextWidth(t.toUpperCase()) + 8, y + 8, W - M, y + 8); y += 26;
        };
        const row = (list) => {
          if (y + CH > H - 46) { doc.addPage(); y = exp._header(doc, cfg, lg, false); }
          const total = list.length * CW + (list.length - 1) * GAP, x0 = (W - total) / 2 + CW / 2;
          list.forEach((p, i) => card(p, x0 + i * (CW + GAP), y)); y += CH + 10;
        };
        const grid = (items) => { for (let i = 0; i < items.length; i += 3) row(items.slice(i, i + 3)); };
        if ((cfg.leaders || []).length) { label(cfg.leadersLabel || 'Marraine / Parrain'); grid(cfg.leaders); y += 4; }
        if ((cfg.members || []).length) { if (y + 26 + CH > H - 46) { doc.addPage(); y = exp._header(doc, cfg, lg, false); } label(cfg.membersLabel || 'Bureau'); grid(cfg.members); }
        exp._footer(doc, cfg);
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
