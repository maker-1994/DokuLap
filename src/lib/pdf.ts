import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { InspectorSettings, VisitRecord } from '../types';
import { DEFAULT_PDF_FORMAT } from './db';
import { formatCoords, formatDistance } from './geo';
import { formatIndonesianDate } from './image';

interface LastAutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 4, height: img.naturalHeight || 3 });
    img.onerror = () => resolve({ width: 4, height: 3 });
    img.src = dataUrl;
  });
}

function safeFilePart(str: string): string {
  return (str || 'laporan')
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 40);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#1E40AF').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [30, 64, 175];
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

export async function generateVisitPDF(
  visit: VisitRecord,
  settings: InspectorSettings
): Promise<{ blob: Blob; filename: string }> {
  const fmt = { ...DEFAULT_PDF_FORMAT, ...(settings.pdfFormat || {}) };
  const accent = hexToRgb(fmt.warnaAksen);
  const ink: [number, number, number] = [15, 23, 42]; // Slate 900
  const muted: [number, number, number] = [71, 85, 105]; // Slate 600
  const border: [number, number, number] = [203, 213, 225]; // Slate 300
  const labelBg: [number, number, number] = [241, 245, 249]; // Slate 100
  const zebraBg: [number, number, number] = [248, 250, 252]; // Slate 50

  const paperFormat: [number, number] | 'a4' =
    fmt.ukuranKertas === 'f4' ? [215, 330] : 'a4';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: paperFormat }) as LastAutoTableDoc;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // ==================== KOP SURAT RESMI ====================
  const hasLogo = Boolean(fmt.logoDataUrl);
  const logoMaxW = Math.min(28, Math.max(14, fmt.logoWidthMm || 19));
  const logoMaxH = 24;
  let drawLogoW = 0;
  let drawLogoH = 0;
  let logoReady = false;

  if (hasLogo && fmt.logoDataUrl) {
    try {
      const dims = await getImageDimensions(fmt.logoDataUrl);
      const ratio = Math.min(logoMaxW / dims.width, logoMaxH / dims.height);
      drawLogoW = dims.width * ratio;
      drawLogoH = dims.height * ratio;
      logoReady = true;
    } catch {
      logoReady = false;
    }
  }

  const align = fmt.perataanKop === 'left' ? 'left' : 'center';
  const kopTextStartX = logoReady && align === 'left' ? margin + drawLogoW + 5 : margin;
  const kopTextWidth =
    logoReady
      ? align === 'left'
        ? contentWidth - drawLogoW - 5
        : contentWidth - drawLogoW * 2 - 6
      : contentWidth;
  // Symmetric centering when centered kop has room on both sides
  const anchorX =
    align === 'left'
      ? kopTextStartX
      : logoReady && kopTextWidth < 90
        ? margin + drawLogoW + (contentWidth - drawLogoW) / 2
        : pageWidth / 2;
  const finalTextMaxW =
    align === 'center' && logoReady && kopTextWidth < 90
      ? contentWidth - drawLogoW - 5
      : kopTextWidth;

  let lineY = y + 4;
  doc.setTextColor(ink[0], ink[1], ink[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text((settings.instansiInduk || 'PEMERINTAH DAERAH').toUpperCase(), anchorX, lineY, { align });
  lineY += 5.6;

  doc.setFontSize(14);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  const namaInstansiLines = doc.splitTextToSize(
    (settings.namaInstansi || 'DINAS PENDIDIKAN').toUpperCase(),
    finalTextMaxW
  ).slice(0, 2);
  doc.text(namaInstansiLines, anchorX, lineY, { align });
  lineY += namaInstansiLines.length * 5.2;

  if (fmt.subJudulInstansi?.trim()) {
    doc.setFontSize(9.2);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    const subLines = doc.splitTextToSize(fmt.subJudulInstansi.trim().toUpperCase(), finalTextMaxW).slice(0, 2);
    doc.text(subLines, anchorX, lineY, { align });
    lineY += subLines.length * 4.2;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(muted[0], muted[1], muted[2]);

  if (settings.alamatInstansi?.trim()) {
    const addrLines = doc.splitTextToSize(settings.alamatInstansi.trim(), finalTextMaxW).slice(0, 2);
    doc.text(addrLines, anchorX, lineY, { align });
    lineY += addrLines.length * 3.7;
  }
  if (settings.telpInstansi?.trim()) {
    doc.text(`Telp. ${settings.telpInstansi.trim()}`, anchorX, lineY, { align });
    lineY += 3.7;
  }
  const webEmailParts: string[] = [];
  if (settings.lamanInstansi?.trim()) {
    webEmailParts.push(`Laman: ${settings.lamanInstansi.trim()}`);
  }
  if (settings.emailInstansi?.trim()) {
    webEmailParts.push(`Email: ${settings.emailInstansi.trim()}`);
  }
  if (webEmailParts.length > 0) {
    doc.text(webEmailParts.join('   |   '), anchorX, lineY, { align });
    lineY += 3.7;
  } else if (settings.kontakInstansi?.trim() && !settings.telpInstansi?.trim()) {
    doc.text(settings.kontakInstansi.trim(), anchorX, lineY, { align });
    lineY += 3.7;
  }

  const kopBottomY = Math.max(lineY + 1.5, logoReady ? y + drawLogoH + 2.5 : lineY + 1.5);

  if (logoReady && fmt.logoDataUrl) {
    try {
      const logoY = y + Math.max(0, (kopBottomY - y - 2 - drawLogoH) / 2);
      const fmtImg = detectImageFormat(fmt.logoDataUrl);
      doc.addImage(fmt.logoDataUrl, fmtImg === 'WEBP' ? 'JPEG' : fmtImg, margin, logoY, drawLogoW, drawLogoH, undefined, 'FAST');
    } catch {
      // Ignore logo render error if invalid
    }
  }

  y = kopBottomY + 0.5;

  // Single thick official Kop separator line (per user requirement)
  doc.setDrawColor(accent[0], accent[1], accent[2]);
  doc.setLineWidth(1.05);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8.5;

  // ==================== JUDUL DOKUMEN FORMAL ====================
  const jenisLabel =
    visit.jenisKunjungan === 'Lainnya' && visit.jenisKunjunganLainnya
      ? visit.jenisKunjunganLainnya
      : visit.jenisKunjungan;

  const judulText = (fmt.judulLaporan || 'LAPORAN DOKUMENTASI KUNJUNGAN LAPANGAN').toUpperCase();
  doc.setTextColor(ink[0], ink[1], ink[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.8);
  const titleLines = doc.splitTextToSize(judulText, contentWidth - 10);
  doc.text(titleLines, pageWidth / 2, y, { align: 'center' });
  y += (titleLines.length - 1) * 5 + 2;

  // Subtle formal underline beneath main title
  const maxTitleW = Math.min(
    contentWidth - 20,
    Math.max(...titleLines.map((l: string) => doc.getTextWidth(l))) + 6
  );
  doc.setDrawColor(ink[0], ink[1], ink[2]);
  doc.setLineWidth(0.35);
  doc.line(pageWidth / 2 - maxTitleW / 2, y, pageWidth / 2 + maxTitleW / 2, y);
  y += 4.5;

  if (fmt.tampilkanNomorSurat !== false && visit.nomorLaporan) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.text(`Nomor : ${visit.nomorLaporan}`, pageWidth / 2, y, { align: 'center' });
    y += 4.2;
  }

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.6);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  doc.text(`Jenis Kegiatan: ${jenisLabel}`, pageWidth / 2, y, { align: 'center' });
  y += 7.5;

  // ==================== HELPERS ====================
  let sectionNum = 0;
  const letterFor = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const ch = letters[sectionNum] || '';
    sectionNum += 1;
    return ch;
  };

  const drawSectionHeading = (title: string) => {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 18;
    }
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(margin, y - 3.3, 1.3, 4.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.text(title, margin + 3.2, y);
    y += 2;
    doc.setDrawColor(border[0], border[1], border[2]);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 3.2;
  };

  const s = visit.schoolSnapshot;

  // ==================== A. DASAR KEGIATAN / KUNJUNGAN ====================
  drawSectionHeading(`${letterFor()}. DASAR KEGIATAN / KUNJUNGAN`);
  const tglSuratRaw = visit.tanggalSuratTugas?.trim() || settings.defaultTanggalSuratTugas?.trim() || '';
  const tglSuratDisplay = tglSuratRaw ? formatIndonesianDate(tglSuratRaw) : '-';
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: ink,
      fillColor: [255, 255, 255],
      lineColor: border,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center', fontStyle: 'bold', textColor: accent, fillColor: labelBg },
      1: { cellWidth: 28, fontStyle: 'bold', fillColor: labelBg },
      2: { cellWidth: contentWidth - 100 },
      3: { cellWidth: 27, fontStyle: 'bold', fillColor: labelBg },
      4: { cellWidth: 36 },
    },
    body: [
      [
        '1.',
        'Sub Kegiatan',
        {
          content: visit.subKegiatan?.trim() || settings.defaultSubKegiatan?.trim() || '-',
          colSpan: 3,
          styles: { fillColor: [255, 255, 255] },
        },
      ],
      [
        '2.',
        'Surat Tugas',
        {
          content: visit.nomorSuratTugas?.trim() || settings.defaultNomorSuratTugas?.trim() || '-',
          styles: { fillColor: [255, 255, 255] },
        },
        {
          content: 'Tanggal Surat',
          styles: { fontStyle: 'bold', fillColor: labelBg },
        },
        {
          content: tglSuratDisplay,
          styles: { fillColor: [255, 255, 255] },
        },
      ],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // ==================== B. IDENTITAS SATUAN PENDIDIKAN ====================
  drawSectionHeading(`${letterFor()}. IDENTITAS SATUAN PENDIDIKAN`);
  const fullAddress = [s.alamat, s.desaKelurahan, s.kecamatan, s.kabupatenKota, s.provinsi]
    .filter(Boolean)
    .join(', ');

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: ink,
      lineColor: border,
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 35, fontStyle: 'bold', fillColor: labelBg },
      1: { cellWidth: contentWidth / 2 - 35 },
      2: { cellWidth: 31, fontStyle: 'bold', fillColor: labelBg },
      3: { cellWidth: contentWidth / 2 - 31 },
    },
    body: [
      ['Nama Satuan', s.nama || '-', 'NPSN', s.npsn || '-'],
      ['Jenjang / Status', `${s.bentukPendidikan || '-'} / ${s.statusSekolah || '-'}`, 'Akreditasi', s.akreditasi || '-'],
      ['Kepala Satuan', visit.kepalaSekolahNama || s.kepalaSekolah || '-', 'NIP Kepala', visit.kepalaSekolahNip || s.nipKepalaSekolah || '-'],
      ['Telepon', s.telepon || '-', 'Email', s.email || '-'],
      [
        { content: 'Alamat Lengkap', styles: { fontStyle: 'bold', fillColor: labelBg } },
        { content: fullAddress || '-', colSpan: 3 },
      ],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // ==================== C. INFORMASI KUNJUNGAN & GPS ====================
  drawSectionHeading(
    fmt.tampilkanGPS
      ? `${letterFor()}. PELAKSANAAN KUNJUNGAN & VERIFIKASI LOKASI (GPS)`
      : `${letterFor()}. PELAKSANAAN KUNJUNGAN`
  );

  const gpsText = visit.lokasiGPS
    ? formatCoords(visit.lokasiGPS.latitude, visit.lokasiGPS.longitude)
    : 'Belum direkam';

  const gpsStatusText = visit.lokasiGPS
    ? visit.lokasiGPS.distanceFromSchoolMeters !== undefined
      ? `${formatDistance(visit.lokasiGPS.distanceFromSchoolMeters)} dari titik Dapodik (${
          visit.lokasiGPS.isWithinRadius ? 'Terverifikasi' : 'Di Luar Radius'
        })`
      : visit.lokasiGPS.accuracy === 0
        ? 'Input manual koordinat'
        : `Akurasi ±${visit.lokasiGPS.accuracy} meter`
    : 'Tidak tersedia';

  const visitBody: Array<Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>> = [
    ['Hari / Tanggal', `${formatIndonesianDate(visit.tanggalKunjungan)}${visit.waktuKunjungan ? ` · Pukul ${visit.waktuKunjungan}` : ''}`, 'Jenis Kegiatan', jenisLabel],
    ['Nama Petugas', visit.namaPetugas || '-', 'NIP Petugas', visit.nipPetugas || '-'],
    ['Jabatan', visit.jabatanPetugas || '-', 'Status Dokumen', visit.status === 'selesai' ? 'Selesai / Final' : 'Draft'],
  ];

  if (fmt.tampilkanGPS) {
    const gpsColor = visit.lokasiGPS?.isWithinRadius === true
      ? [30, 64, 175]
      : visit.lokasiGPS?.isWithinRadius === false
        ? [194, 65, 12]
        : muted;
    visitBody.push([
      'Koordinat GPS',
      gpsText,
      'Verifikasi Lokasi',
      { content: gpsStatusText, styles: { textColor: gpsColor, fontStyle: 'bold' } },
    ]);
  }
  visitBody.push([
    { content: 'Tujuan Kunjungan', styles: { fontStyle: 'bold', fillColor: labelBg } },
    { content: visit.tujuanKunjungan || '-', colSpan: 3 },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: ink,
      lineColor: border,
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 35, fontStyle: 'bold', fillColor: labelBg },
      1: { cellWidth: contentWidth / 2 - 35 },
      2: { cellWidth: 31, fontStyle: 'bold', fillColor: labelBg },
      3: { cellWidth: contentWidth / 2 - 31 },
    },
    body: visitBody,
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // ==================== D. HASIL PENGAMATAN & EVALUASI ====================
  if (fmt.tampilkanEvaluasi) {
    drawSectionHeading(`${letterFor()}. HASIL PENGAMATAN & EVALUASI LAPANGAN`);

    const countBaik = visit.evaluasiItems.filter((i) => i.status === 'Baik').length;
    const countPerbaikan = visit.evaluasiItems.filter((i) => i.status === 'Perlu Perbaikan').length;
    const countKritis = visit.evaluasiItems.filter((i) => i.status === 'Kritis').length;

    if (visit.evaluasiItems.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        theme: 'grid',
        styles: {
          fontSize: 7.8,
          cellPadding: 2,
          halign: 'center',
          lineColor: border,
          lineWidth: 0.2,
          fontStyle: 'bold',
        },
        body: [[
          { content: `Total Aspek : ${visit.evaluasiItems.length}`, styles: { fillColor: labelBg, textColor: ink } },
          { content: `Baik : ${countBaik}`, styles: { fillColor: [238, 243, 255], textColor: [30, 64, 175] } },
          { content: `Perlu Perbaikan : ${countPerbaikan}`, styles: { fillColor: [255, 243, 235], textColor: [194, 65, 12] } },
          { content: `Kritis : ${countKritis}`, styles: { fillColor: [254, 242, 242], textColor: [185, 28, 28] } },
        ]],
      });
      y = (doc.lastAutoTable?.finalY ?? y) + 2;
    }

    const evalRows = visit.evaluasiItems.map((item, idx) => [
      String(idx + 1),
      item.aspek,
      item.status === 'N/A' ? '-' : item.status,
      item.catatan || '-',
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      head: [['No.', 'Aspek Pengamatan', 'Kondisi', 'Catatan Lapangan']],
      headStyles: {
        fillColor: accent,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.2,
        halign: 'center',
        cellPadding: 2.6,
      },
      alternateRowStyles: {
        fillColor: zebraBg,
      },
      styles: {
        fontSize: 8.1,
        cellPadding: 2.5,
        textColor: ink,
        lineColor: border,
        lineWidth: 0.2,
        overflow: 'linebreak',
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 11, halign: 'center' },
        1: { cellWidth: 68 },
        2: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: contentWidth - 107 },
      },
      body: evalRows.length > 0 ? evalRows : [['-', 'Tidak ada butir evaluasi tercatat.', '-', '-']],
      didParseCell(data) {
        if (data.section === 'body' && data.column.index === 2) {
          const val = String(data.cell.raw);
          if (val === 'Baik') data.cell.styles.textColor = [30, 64, 175];
          else if (val === 'Perlu Perbaikan') data.cell.styles.textColor = [194, 65, 12];
          else if (val === 'Kritis') data.cell.styles.textColor = [185, 28, 28];
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // ==================== E. TEMUAN, REKOMENDASI & TINDAK LANJUT ====================
  if (fmt.tampilkanTindakLanjut) {
    drawSectionHeading(`${letterFor()}. TEMUAN UTAMA, REKOMENDASI & TINDAK LANJUT`);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        fontSize: 8.3,
        cellPadding: 3,
        textColor: ink,
        lineColor: border,
        lineWidth: 0.2,
        overflow: 'linebreak',
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 42, fontStyle: 'bold', fillColor: labelBg },
        1: { cellWidth: contentWidth - 42 },
      },
      body: [
        ['Temuan Utama', visit.temuanUtama || '-'],
        ['Rekomendasi / Saran', visit.rekomendasi || '-'],
        ['Rencana Tindak Lanjut', visit.rencanaTindakLanjut || '-'],
        ['Target Penyelesaian', visit.targetTindakLanjut ? formatIndonesianDate(visit.targetTindakLanjut) : '-'],
      ],
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 8;
  }

  // ==================== BLOK PENGESAHAN RESMI ====================
  const includeKepsekSig = visit.gunakanTtdKepsek ?? (fmt.tampilkanTtdKepsek !== false);
  const rawPetugasScale = visit.tandaTanganPetugasScale ?? settings.tandaTanganPetugasScale ?? 100;
  const petugasSigScale = Math.min(1.6, Math.max(0.5, (Number.isFinite(rawPetugasScale) ? rawPetugasScale : 100) / 100));
  const baseSigHeight = 23;
  const baseSigWidth = 52;
  const petugasSigHeight = baseSigHeight * petugasSigScale;
  const extraSigHeight = Math.max(0, petugasSigHeight - baseSigHeight);
  const needHeight = (fmt.tampilkanTembusan ? 82 : 62) + extraSigHeight;
  if (y > pageHeight - needHeight) {
    doc.addPage();
    y = 22;
  }

  const colW = contentWidth / 2;
  const leftCenterX = margin + colW / 2;
  const rightCenterX = margin + colW + colW / 2;

  // Tata Naskah Dinas: tempat & tanggal sejajar kolom tanda tangan kanan
  const placeDate = `${s.kabupatenKota || 'Lokasi Kunjungan'}, ${formatIndonesianDate(visit.tanggalKunjungan)}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(ink[0], ink[1], ink[2]);
  doc.text(placeDate, rightCenterX, y, { align: 'center' });
  y += 6.2;

  if (includeKepsekSig) {
    doc.text(fmt.labelTtdKiriAtas || 'Mengetahui,', leftCenterX, y, { align: 'center' });
  }
  doc.text(fmt.labelTtdKananAtas || 'Petugas yang Melaksanakan,', rightCenterX, y, { align: 'center' });
  y += 4.6;

  doc.setFont('helvetica', 'bold');
  const leftJabText =
    visit.kepalaSekolahJabatan?.trim() || fmt.labelTtdKiriJabatan || 'Kepala Satuan Pendidikan';
  const leftJabLines = includeKepsekSig ? doc.splitTextToSize(leftJabText, colW - 8) : [];
  const rightJabLines = doc.splitTextToSize(visit.jabatanPetugas || 'Petugas Kunjungan', colW - 8);
  if (includeKepsekSig) {
    doc.text(leftJabLines, leftCenterX, y, { align: 'center' });
  }
  doc.text(rightJabLines, rightCenterX, y, { align: 'center' });
  y += (Math.max(leftJabLines.length, rightJabLines.length) - 1) * 3.5 + 1.2;

  const maxSigWidth = colW - 4;
  const petugasDrawScale = Math.min(petugasSigScale, maxSigWidth / baseSigWidth);
  const petugasDrawW = baseSigWidth * petugasDrawScale;
  const petugasDrawH = baseSigHeight * petugasDrawScale;
  const rowSigHeight = Math.max(baseSigHeight, petugasDrawH);

  if (includeKepsekSig && visit.tandaTanganKepsek) {
    try {
      const kepsekY = y + (rowSigHeight - baseSigHeight) / 2;
      doc.addImage(visit.tandaTanganKepsek, 'PNG', leftCenterX - baseSigWidth / 2, kepsekY, baseSigWidth, baseSigHeight, undefined, 'FAST');
    } catch {
      // ignore invalid signature
    }
  }
  if (visit.tandaTanganPetugas) {
    try {
      const petugasY = y + (rowSigHeight - petugasDrawH) / 2;
      doc.addImage(visit.tandaTanganPetugas, 'PNG', rightCenterX - petugasDrawW / 2, petugasY, petugasDrawW, petugasDrawH, undefined, 'FAST');
    } catch {
      // ignore invalid signature
    }
  }

  y += rowSigHeight + 1.2;

  // Nama penanda tangan dengan garis bawah presisi sesuai panjang nama
  const leftName = visit.kepalaSekolahNama || '( .................................... )';
  const rightName = visit.namaPetugas || '( .................................... )';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.7);
  doc.setTextColor(ink[0], ink[1], ink[2]);
  if (includeKepsekSig) {
    doc.text(leftName, leftCenterX, y, { align: 'center' });
  }
  doc.text(rightName, rightCenterX, y, { align: 'center' });

  doc.setDrawColor(ink[0], ink[1], ink[2]);
  doc.setLineWidth(0.3);
  if (includeKepsekSig && visit.kepalaSekolahNama) {
    const wL = doc.getTextWidth(leftName);
    doc.line(leftCenterX - wL / 2, y + 0.8, leftCenterX + wL / 2, y + 0.8);
  }
  if (visit.namaPetugas) {
    const wR = doc.getTextWidth(rightName);
    doc.line(rightCenterX - wR / 2, y + 0.8, rightCenterX + wR / 2, y + 0.8);
  }

  y += 4.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  if (includeKepsekSig) {
    doc.text(`NIP. ${visit.kepalaSekolahNip || '-'}`, leftCenterX, y, { align: 'center' });
  }
  doc.text(`NIP. ${visit.nipPetugas || '-'}`, rightCenterX, y, { align: 'center' });

  // ==================== TEMBUSAN ====================
  if (fmt.tampilkanTembusan && fmt.isiTembusan.trim()) {
    y += 11;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.text('Tembusan:', margin, y);
    const tWidth = doc.getTextWidth('Tembusan:');
    doc.setLineWidth(0.25);
    doc.line(margin, y + 0.7, margin + tWidth, y + 0.7);
    y += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    const lines = doc.splitTextToSize(fmt.isiTembusan.trim(), contentWidth);
    doc.text(lines, margin, y);
  }

  // ==================== LAMPIRAN DOKUMENTASI FOTO ====================
  if (fmt.tampilkanFoto && visit.photos.length > 0) {
    doc.addPage();
    y = 15;

    const cols = fmt.kolomFoto === 3 ? 3 : 2;
    const lampMargin = cols === 2 ? 12 : margin;
    const lampWidth = pageWidth - lampMargin * 2;
    const itemsPerPage = cols === 2 ? 4 : 9;

    const drawLampiranHeading = (title: string) => {
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(lampMargin, y - 3.3, 1.3, 4.4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(ink[0], ink[1], ink[2]);
      doc.text(title, lampMargin + 3.2, y);
      y += 2;
      doc.setDrawColor(border[0], border[1], border[2]);
      doc.setLineWidth(0.3);
      doc.line(lampMargin, y, pageWidth - lampMargin, y);
      y += 3;
    };

    // Formal Lampiran Header Block
    const metaX = pageWidth - lampMargin - 78;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.text('LAMPIRAN LAPORAN KUNJUNGAN', metaX, y);
    y += 3.6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    if (fmt.tampilkanNomorSurat !== false && visit.nomorLaporan) {
      doc.text(`Nomor   : ${visit.nomorLaporan}`, metaX, y);
      y += 3.3;
    }
    doc.text(`Tanggal : ${formatIndonesianDate(visit.tanggalKunjungan)}`, metaX, y);
    y += 3.3;
    const satuanLines = doc.splitTextToSize(`Satuan  : ${s.nama} (${s.npsn || '-'})`, 78).slice(0, 2);
    doc.text(satuanLines, metaX, y);
    y += satuanLines.length * 3.3 + 3.5;

    drawLampiranHeading(`${letterFor()}. DOKUMENTASI FOTO LAPANGAN (${visit.photos.length} FOTO)`);
    y += 1.2;

    const colGap = cols === 2 ? 4.5 : 4;
    const rowGap = cols === 2 ? 4.5 : 4.5;
    const cardW = (lampWidth - colGap * (cols - 1)) / cols;
    const cardPad = cols === 2 ? 1.5 : 2;
    const captionAreaH = cols === 2 ? 14 : 13.5;
    const availFirstPageH = pageHeight - 16 - y;
    const cardH =
      cols === 2
        ? Math.min(128, Math.max(96, Math.floor((availFirstPageH - rowGap) / 2)))
        : Math.min(78, Math.max(60, Math.floor((availFirstPageH - rowGap * 2) / 3)));
    const maxImgH = cardH - cardPad * 2 - captionAreaH;

    for (let i = 0; i < visit.photos.length; i++) {
      const photo = visit.photos[i];
      const indexOnPage = i % itemsPerPage;
      const col = indexOnPage % cols;

      if (i > 0 && indexOnPage === 0) {
        doc.addPage();
        y = 17;
        drawLampiranHeading('DOKUMENTASI FOTO LAPANGAN (LANJUTAN)');
        y += 1.5;
      } else if (col === 0 && indexOnPage > 0) {
        y += cardH + rowGap;
      }

      const x = lampMargin + col * (cardW + colGap);
      doc.setDrawColor(border[0], border[1], border[2]);
      doc.setLineWidth(0.22);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, y, cardW, cardH, 1.2, 1.2, 'FD');

      // Subtle shaded caption band at bottom of photo card
      const captionBandTopY = y + cardPad * 2 + maxImgH - 0.3;
      doc.setFillColor(labelBg[0], labelBg[1], labelBg[2]);
      doc.rect(x + 0.15, captionBandTopY, cardW - 0.3, captionAreaH + 0.15, 'F');
      doc.setDrawColor(border[0], border[1], border[2]);
      doc.line(x, captionBandTopY, x + cardW, captionBandTopY);

      try {
        const dims = await getImageDimensions(photo.dataUrl);
        const boxW = cardW - cardPad * 2;
        const boxH = maxImgH;
        const ratio = Math.min(boxW / dims.width, boxH / dims.height);
        const drawW = dims.width * ratio;
        const drawH = dims.height * ratio;
        const drawX = x + cardPad + (boxW - drawW) / 2;
        const drawY = y + cardPad + (boxH - drawH) / 2;
        const pFmt = detectImageFormat(photo.dataUrl);
        doc.addImage(photo.dataUrl, pFmt === 'WEBP' ? 'JPEG' : pFmt, drawX, drawY, drawW, drawH, undefined, 'FAST');
      } catch {
        doc.setFontSize(7.5);
        doc.setTextColor(muted[0], muted[1], muted[2]);
        doc.text('Gagal memuat gambar', x + cardW / 2, y + maxImgH / 2, { align: 'center' });
      }

      const textY = captionBandTopY + 3.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(cols === 3 ? 6.7 : 7.5);
      doc.setTextColor(ink[0], ink[1], ink[2]);
      const captionBody = photo.caption?.trim() || 'Dokumentasi lapangan';
      const captionStr = `Gambar ${i + 1}. ${captionBody}`;
      const wrapped = doc.splitTextToSize(captionStr, cardW - cardPad * 2.4).slice(0, 2);
      doc.text(wrapped, x + cardPad + 0.5, textY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(cols === 3 ? 5.9 : 6.4);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      const metaParts = [
        new Date(photo.takenAt).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      ];
      if (cols === 2 && photo.latitude !== undefined && photo.longitude !== undefined) {
        metaParts.push(`${photo.latitude.toFixed(5)}, ${photo.longitude.toFixed(5)}`);
      }
      doc.text(metaParts.join('  ·  '), x + cardPad + 0.5, y + cardH - 2.1);
    }
  }

  // ==================== HEADER HALAMAN LANJUTAN & FOOTER RESMI ====================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Subtle hairline accent on continuation pages
    if (p > 1) {
      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.5);
      doc.line(margin, 10, pageWidth - margin, 10);
    }

    // Hairline rule above footer
    doc.setDrawColor(border[0], border[1], border[2]);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 12.5, pageWidth - margin, pageHeight - 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    const leftFooter =
      fmt.tampilkanNomorSurat !== false && visit.nomorLaporan
        ? `${fmt.catatanKaki || 'DokuLap'}  ·  ${visit.nomorLaporan}`
        : `${fmt.catatanKaki || 'DokuLap'}`;
    doc.text(leftFooter, margin, pageHeight - 8);
    doc.setFont('helvetica', 'bold');
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const blob = doc.output('blob');
  const filename = `DokuLap_${safeFilePart(s.nama)}_${visit.tanggalKunjungan}.pdf`;
  return { blob, filename };
}

function createSamplePhotoDataUrl(
  title: string,
  subtitle: string,
  palette: { skyTop: string; skyBot: string; accent: string; ground: string },
  variant: 'facade' | 'classroom'
): string {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // Background sky / wall gradient
    const bg = ctx.createLinearGradient(0, 0, 0, 310);
    bg.addColorStop(0, palette.skyTop);
    bg.addColorStop(1, palette.skyBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 420);

    if (variant === 'facade') {
      // Ground & courtyard
      ctx.fillStyle = palette.ground;
      ctx.fillRect(0, 305, 640, 115);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, 305, 640, 6);

      // Sun
      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.arc(540, 72, 34, 0, Math.PI * 2);
      ctx.fill();

      // Main school building
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(105, 165, 430, 145);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.strokeRect(105, 165, 430, 145);

      // Roof
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(80, 170);
      ctx.lineTo(320, 88);
      ctx.lineTo(560, 170);
      ctx.closePath();
      ctx.fill();

      // Windows
      ctx.fillStyle = '#DBEAFE';
      for (const wx of [140, 210, 375, 445]) {
        ctx.fillRect(wx, 200, 46, 54);
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(wx, 200, 46, 54);
      }

      // Door
      ctx.fillStyle = '#1E40AF';
      ctx.fillRect(288, 224, 64, 86);
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(338, 268, 4, 0, Math.PI * 2);
      ctx.fill();

      // Nameplate sign
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(190, 144, 260, 34);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TK NEGERI PEMBINA CONTOH', 320, 166);

      // Trees
      for (const tx of [56, 586]) {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(tx - 6, 250, 12, 60);
        ctx.fillStyle = '#16A34A';
        ctx.beginPath();
        ctx.arc(tx, 232, 30, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Floor
      ctx.fillStyle = palette.ground;
      ctx.fillRect(0, 300, 640, 120);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, 300, 640, 4);

      // Whiteboard
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(150, 60, 340, 155);
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(150, 60, 340, 155);

      ctx.fillStyle = '#1E40AF';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RUANG BERMAIN & BELAJAR', 320, 118);
      ctx.fillStyle = '#475569';
      ctx.font = '14px sans-serif';
      ctx.fillText('Sentra Balok · Literasi · Seni & Kreativitas', 320, 152);

      // Colorful learning desks
      const deskColors = ['#3B82F6', '#F97316', '#10B981'];
      deskColors.forEach((color, idx) => {
        const dx = 95 + idx * 170;
        ctx.fillStyle = color;
        ctx.fillRect(dx, 265, 110, 18);
        ctx.fillStyle = '#475569';
        ctx.fillRect(dx + 12, 283, 8, 52);
        ctx.fillRect(dx + 90, 283, 8, 52);
        // Play blocks
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(dx + 32, 249, 18, 16);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(dx + 56, 253, 18, 12);
      });
    }

    // Subtle dark watermark bar mimicking field camera output
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 356, 640, 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 20, 382);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '12px monospace';
    ctx.fillText(subtitle, 20, 403);
    ctx.fillStyle = '#FB923C';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('FOTO CONTOH', 620, 392);

    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return '';
  }
}

function createSampleSignatureDataUrl(seed: 'kepsek' | 'petugas'): string {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 260;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (seed === 'kepsek') {
      ctx.moveTo(35, 68);
      ctx.bezierCurveTo(60, 12, 85, 86, 110, 44);
      ctx.bezierCurveTo(126, 18, 134, 72, 160, 50);
      ctx.bezierCurveTo(176, 36, 198, 62, 224, 48);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(52, 76);
      ctx.quadraticCurveTo(132, 66, 208, 72);
      ctx.stroke();
    } else {
      ctx.moveTo(42, 62);
      ctx.bezierCurveTo(54, 18, 86, 24, 76, 66);
      ctx.bezierCurveTo(70, 84, 116, 26, 134, 52);
      ctx.bezierCurveTo(148, 72, 178, 30, 212, 56);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(64, 76);
      ctx.quadraticCurveTo(136, 70, 218, 62);
      ctx.stroke();
    }
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function createSampleVisitForPreview(settings: InspectorSettings): VisitRecord {
  const prefix = settings.pdfFormat?.prefixNomorSurat || 'DKL';
  const todayIso = new Date().toISOString();
  const todayDate = todayIso.slice(0, 10);
  const sampleDateLabel = formatIndonesianDate(todayDate);

  const photo1 = createSamplePhotoDataUrl(
    'Tampak Depan & Papan Nama Satuan Pendidikan',
    `${sampleDateLabel} · 09:18 · -6.91474, 107.60981`,
    { skyTop: '#DBEAFE', skyBot: '#EFF6FF', accent: '#EA580C', ground: '#DCFCE7' },
    'facade'
  );
  const photo2 = createSamplePhotoDataUrl(
    'Ruang Bermain & Penataan Alat Permainan Edukatif',
    `${sampleDateLabel} · 09:34 · -6.91471, 107.60985`,
    { skyTop: '#F1F5F9', skyBot: '#E2E8F0', accent: '#1E40AF', ground: '#FEF3C7' },
    'classroom'
  );
  const photo3 = createSamplePhotoDataUrl(
    'Halaman Bermain Luar Ruang & Sarana Sanitasi',
    `${sampleDateLabel} · 09:48 · -6.91479, 107.60978`,
    { skyTop: '#E0F2FE', skyBot: '#F0F9FF', accent: '#0284C7', ground: '#DCFCE7' },
    'facade'
  );
  const photo4 = createSamplePhotoDataUrl(
    'Sudut Literasi & Kelengkapan Administrasi Kelas',
    `${sampleDateLabel} · 10:02 · -6.91470, 107.60983`,
    { skyTop: '#FFF7ED', skyBot: '#FFEDD5', accent: '#EA580C', ground: '#E2E8F0' },
    'classroom'
  );

  const samplePhotos = [
    photo1
      ? {
          id: 'sample-photo-1',
          caption: 'Tampak depan gedung utama dan papan nama satuan terpasang rapi.',
          dataUrl: photo1,
          takenAt: todayIso,
          latitude: -6.914744,
          longitude: 107.60981,
        }
      : null,
    photo2
      ? {
          id: 'sample-photo-2',
          caption: 'Penataan sudut baca dan media belajar anak usia dini di ruang kelas.',
          dataUrl: photo2,
          takenAt: todayIso,
          latitude: -6.914712,
          longitude: 107.609848,
        }
      : null,
    photo3
      ? {
          id: 'sample-photo-3',
          caption: 'Kondisi halaman bermain luar ruang bersih dan aman untuk peserta didik.',
          dataUrl: photo3,
          takenAt: todayIso,
          latitude: -6.91479,
          longitude: 107.60978,
        }
      : null,
    photo4
      ? {
          id: 'sample-photo-4',
          caption: 'Kelengkapan administrasi pembelajaran dan pojok literasi satuan.',
          dataUrl: photo4,
          takenAt: todayIso,
          latitude: -6.914701,
          longitude: 107.609832,
        }
      : null,
  ].filter((p): p is NonNullable<typeof p> => p !== null);

  return {
    id: 'preview-sample',
    nomorLaporan: `${prefix}/20261222/0101-001`,
    subKegiatan:
      settings.defaultSubKegiatan?.trim() ||
      'Pembinaan Kelembagaan dan Manajemen Satuan Pendidikan PAUD & Nonformal',
    nomorSuratTugas:
      settings.defaultNomorSuratTugas?.trim() ||
      '094/125/BID.PAUD-PNF/2026',
    tanggalSuratTugas:
      settings.defaultTanggalSuratTugas?.trim() || todayDate,
    schoolId: 'preview-school',
    schoolSnapshot: {
      id: 'preview-school',
      npsn: '69810101',
      nama: 'TK Negeri Pembina Contoh',
      bentukPendidikan: 'TK',
      statusSekolah: 'Negeri',
      alamat: 'Jl. Pendidikan No. 10',
      desaKelurahan: 'Kelurahan Harapan',
      kecamatan: 'Kec. Contoh',
      kabupatenKota: 'Kab. Contoh',
      provinsi: 'Jawa Barat',
      kepalaSekolah: 'Siti Rahmawati, S.Pd.AUD',
      nipKepalaSekolah: '197804122005012008',
      akreditasi: 'A',
      telepon: '022-1234567',
      email: 'tkpembina@paud.id',
      sumberData: 'manual',
      updatedAt: todayIso,
    },
    jenisKunjungan: 'Monitoring Pembelajaran',
    tanggalKunjungan: todayDate,
    waktuKunjungan: '09:30',
    namaPetugas: settings.namaPetugas || 'Drs. Budi Santoso, M.Pd.',
    nipPetugas: settings.nipPetugas || '198001012010011001',
    jabatanPetugas: settings.jabatanPetugas || 'Penilik / Pengawas PAUD & PNF',
    tujuanKunjungan: 'Monitoring pelaksanaan pembelajaran ramah anak, kelengkapan administrasi satuan, serta kondisi sarana prasarana.',
    lokasiGPS: {
      latitude: -6.914744,
      longitude: 107.60981,
      accuracy: 8,
      capturedAt: todayIso,
      distanceFromSchoolMeters: 24,
      isWithinRadius: true,
    },
    evaluasiItems: [
      { id: '1', aspek: 'Ketersediaan dokumen perencanaan pembelajaran (KOSP / Modul Ajar)', status: 'Baik', catatan: 'Dokumen lengkap, disahkan, dan tersimpan rapi.' },
      { id: '2', aspek: 'Kebersihan lingkungan sekolah, ventilasi, dan pencahayaan ruang', status: 'Baik', catatan: 'Sirkulasi udara baik dan lingkungan bersih.' },
      { id: '3', aspek: 'Pemanfaatan Alat Permainan Edukatif (APE) luar ruang sesuai usia', status: 'Perlu Perbaikan', catatan: 'Sebagian cat perosotan pudar, perlu perawatan berkala.' },
      { id: '4', aspek: 'Kelengkapan kotak P3K dan jalur evakuasi keselamatan anak', status: 'Kritis', catatan: 'Stok obat P3K kedaluwarsa dan rambu jalur belum terpasang.' },
    ],
    temuanUtama: 'Kegiatan bermain-belajar berlangsung aktif, kondusif, dan ramah anak. Namun ditemukan stok kotak P3K yang perlu segera diperbarui serta pengecatan ulang APE luar ruang.',
    rekomendasi: 'Segera melengkapi obat P3K aktif, memasang rambu jalur evakuasi sederhana, serta menganggarkan perawatan APE luar ruang.',
    rencanaTindakLanjut: 'Koordinasi pengadaan perlengkapan P3K melalui dana BOP PAUD dan pelaporan ulang dalam 14 hari kerja.',
    targetTindakLanjut: todayDate,
    photos: samplePhotos,
    kepalaSekolahNama: 'Siti Rahmawati, S.Pd.AUD',
    kepalaSekolahNip: '197804122005012008',
    tandaTanganKepsek: createSampleSignatureDataUrl('kepsek'),
    tandaTanganPetugas: settings.tandaTanganPetugasDefault || createSampleSignatureDataUrl('petugas'),
    tandaTanganPetugasScale: settings.tandaTanganPetugasScale ?? 100,
    status: 'selesai',
    createdAt: todayIso,
    updatedAt: todayIso,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function sharePDFFile(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  try {
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        text: `Laporan dokumentasi lapangan: ${title}`,
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return 'shared';
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
