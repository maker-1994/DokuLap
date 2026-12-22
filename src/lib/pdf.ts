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

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  return 'JPEG';
}

export async function generateVisitPDF(
  visit: VisitRecord,
  settings: InspectorSettings
): Promise<{ blob: Blob; filename: string }> {
  const fmt = { ...DEFAULT_PDF_FORMAT, ...(settings.pdfFormat || {}) };
  const accent = hexToRgb(fmt.warnaAksen);
  const paperFormat: [number, number] | 'a4' =
    fmt.ukuranKertas === 'f4' ? [215, 330] : 'a4';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: paperFormat }) as LastAutoTableDoc;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 13;

  // Top accent bar
  doc.setFillColor(accent[0], accent[1], accent[2]);
  doc.rect(0, 0, pageWidth, 3.5, 'F');

  // Kop Surat with optional Logo Perangkat Daerah
  const hasLogo = Boolean(fmt.logoDataUrl);
  const logoMaxW = Math.min(30, Math.max(14, fmt.logoWidthMm || 18));
  const logoMaxH = 24;
  let kopTextStartX = margin;
  let kopTextWidth = contentWidth;
  let kopCenterX = pageWidth / 2;

  if (hasLogo && fmt.logoDataUrl) {
    try {
      const dims = await getImageDimensions(fmt.logoDataUrl);
      const ratio = Math.min(logoMaxW / dims.width, logoMaxH / dims.height);
      const drawW = dims.width * ratio;
      const drawH = dims.height * ratio;
      doc.addImage(
        fmt.logoDataUrl,
        detectImageFormat(fmt.logoDataUrl),
        margin,
        y + 1,
        drawW,
        drawH,
        undefined,
        'FAST'
      );
      if (fmt.perataanKop === 'left') {
        kopTextStartX = margin + drawW + 5;
        kopTextWidth = contentWidth - drawW - 5;
      } else {
        kopCenterX = margin + drawW + (contentWidth - drawW) / 2;
        kopTextWidth = contentWidth - drawW - 4;
      }
    } catch {
      // Ignore logo render error if invalid
    }
  }

  const align = fmt.perataanKop === 'left' ? 'left' : 'center';
  const anchorX = fmt.perataanKop === 'left' ? kopTextStartX : kopCenterX;
  let lineY = y + 4.5;

  doc.setTextColor(19, 33, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text((settings.instansiInduk || 'PEMERINTAH DAERAH').toUpperCase(), anchorX, lineY, { align });
  lineY += 5.5;

  doc.setFontSize(13.5);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text((settings.namaInstansi || 'DINAS PENDIDIKAN').toUpperCase(), anchorX, lineY, { align });
  lineY += 4.5;

  if (fmt.subJudulInstansi?.trim()) {
    doc.setFontSize(9);
    doc.setTextColor(19, 33, 27);
    doc.text(fmt.subJudulInstansi.trim().toUpperCase(), anchorX, lineY, { align });
    lineY += 4;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(65, 78, 72);
  if (settings.alamatInstansi?.trim()) {
    const addrLines = doc.splitTextToSize(settings.alamatInstansi.trim(), kopTextWidth).slice(0, 2);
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
    doc.text(webEmailParts.join('  ·  '), anchorX, lineY, { align });
    lineY += 3.7;
  } else if (settings.kontakInstansi?.trim() && !settings.telpInstansi?.trim()) {
    doc.text(settings.kontakInstansi.trim(), anchorX, lineY, { align });
    lineY += 3.7;
  }

  y = Math.max(lineY + 2, hasLogo ? y + logoMaxH + 3 : lineY + 2);

  // Single thick official Kop separator line
  doc.setDrawColor(accent[0], accent[1], accent[2]);
  doc.setLineWidth(1.0);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Document Title
  const jenisLabel =
    visit.jenisKunjungan === 'Lainnya' && visit.jenisKunjunganLainnya
      ? visit.jenisKunjunganLainnya
      : visit.jenisKunjungan;

  doc.setTextColor(19, 33, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text((fmt.judulLaporan || 'LAPORAN DOKUMENTASI KUNJUNGAN LAPANGAN').toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(82, 96, 90);
  const subTitleText =
    fmt.tampilkanNomorSurat !== false && visit.nomorLaporan
      ? `Nomor: ${visit.nomorLaporan}  ·  ${jenisLabel}`
      : jenisLabel;
  doc.text(subTitleText, pageWidth / 2, y, {
    align: 'center',
  });
  y += 7;

  let sectionNum = 0;
  const letterFor = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const ch = letters[sectionNum] || '';
    sectionNum += 1;
    return ch;
  };

  const drawSectionHeading = (title: string) => {
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(accent[0], accent[1], accent[2]);
    doc.text(title, margin, y);
    y += 1.6;
    doc.setDrawColor(210, 222, 217);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 3.2;
  };

  // Poin Pertama: Dasar Kegiatan / Kunjungan
  drawSectionHeading(`${letterFor()}. DASAR KEGIATAN / KUNJUNGAN`);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.4,
      cellPadding: 2.5,
      textColor: [19, 33, 27],
      lineColor: [224, 230, 227],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold', fillColor: [246, 248, 247] },
      1: { cellWidth: contentWidth - 40 },
    },
    body: [
      ['Sub Kegiatan', visit.subKegiatan?.trim() || settings.defaultSubKegiatan?.trim() || '-'],
      ['Surat Tugas Nomor', visit.nomorSuratTugas?.trim() || settings.defaultNomorSuratTugas?.trim() || '-'],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5.5;

  // Identitas Satuan Pendidikan (NO guru/siswa/rombel!)
  drawSectionHeading(`${letterFor()}. IDENTITAS SATUAN PENDIDIKAN`);

  const s = visit.schoolSnapshot;
  const fullAddress = [s.alamat, s.desaKelurahan, s.kecamatan, s.kabupatenKota, s.provinsi]
    .filter(Boolean)
    .join(', ');

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.4,
      cellPadding: 2.3,
      textColor: [19, 33, 27],
      lineColor: [224, 230, 227],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold', fillColor: [246, 248, 247] },
      1: { cellWidth: contentWidth / 2 - 40 },
      2: { cellWidth: 34, fontStyle: 'bold', fillColor: [246, 248, 247] },
      3: { cellWidth: contentWidth / 2 - 34 },
    },
    body: [
      ['Nama Satuan', s.nama || '-', 'NPSN', s.npsn || '-'],
      ['Jenjang / Status', `${s.bentukPendidikan || '-'} / ${s.statusSekolah || '-'}`, 'Akreditasi', s.akreditasi || '-'],
      ['Kepala Satuan', visit.kepalaSekolahNama || s.kepalaSekolah || '-', 'NIP Kepsek', visit.kepalaSekolahNip || s.nipKepalaSekolah || '-'],
      ['Telepon', s.telepon || '-', 'Email', s.email || '-'],
      [
        { content: 'Alamat Lengkap', styles: { fontStyle: 'bold', fillColor: [246, 248, 247] } },
        { content: fullAddress || '-', colSpan: 3 },
      ],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5.5;

  // Informasi Kunjungan (+ optional GPS)
  drawSectionHeading(
    fmt.tampilkanGPS
      ? `${letterFor()}. INFORMASI KUNJUNGAN & VERIFIKASI LOKASI (GPS)`
      : `${letterFor()}. INFORMASI KUNJUNGAN`
  );

  const gpsText = visit.lokasiGPS
    ? formatCoords(visit.lokasiGPS.latitude, visit.lokasiGPS.longitude)
    : 'Belum direkam';

  const gpsStatusText = visit.lokasiGPS
    ? visit.lokasiGPS.distanceFromSchoolMeters !== undefined
      ? `${formatDistance(visit.lokasiGPS.distanceFromSchoolMeters)} dari Dapodik (${
          visit.lokasiGPS.isWithinRadius ? 'Terverifikasi' : 'Di Luar Radius'
        })`
      : `Akurasi ±${visit.lokasiGPS.accuracy} meter`
    : 'Tidak tersedia';

  const visitBody: Array<Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>> = [
    ['Tanggal / Waktu', `${formatIndonesianDate(visit.tanggalKunjungan)} · ${visit.waktuKunjungan || '-'}`, 'Jenis Kunjungan', jenisLabel],
    ['Nama Petugas', visit.namaPetugas || '-', 'NIP Petugas', visit.nipPetugas || '-'],
    ['Jabatan', visit.jabatanPetugas || '-', 'Status Laporan', visit.status === 'selesai' ? 'Selesai' : 'Draft'],
  ];

  if (fmt.tampilkanGPS) {
    visitBody.push(['Titik GPS', gpsText, 'Verifikasi GPS', gpsStatusText]);
  }
  visitBody.push([
    { content: 'Uraian Tujuan', styles: { fontStyle: 'bold', fillColor: [246, 248, 247] } },
    { content: visit.tujuanKunjungan || '-', colSpan: 3 },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 8.4,
      cellPadding: 2.3,
      textColor: [19, 33, 27],
      lineColor: [224, 230, 227],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold', fillColor: [246, 248, 247] },
      1: { cellWidth: contentWidth / 2 - 40 },
      2: { cellWidth: 34, fontStyle: 'bold', fillColor: [246, 248, 247] },
      3: { cellWidth: contentWidth / 2 - 34 },
    },
    body: visitBody,
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5.5;

  // Hasil Evaluasi
  if (fmt.tampilkanEvaluasi) {
    drawSectionHeading(`${letterFor()}. HASIL PENGAMATAN & EVALUASI LAPANGAN`);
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
      head: [['No', 'Aspek Pengamatan', 'Kondisi', 'Catatan Lapangan']],
      headStyles: {
        fillColor: accent,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.4,
        halign: 'left',
      },
      styles: {
        fontSize: 8.1,
        cellPadding: 2.2,
        textColor: [19, 33, 27],
        lineColor: [224, 230, 227],
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 72 },
        2: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: contentWidth - 110 },
      },
      body: evalRows.length > 0 ? evalRows : [['-', 'Tidak ada butir evaluasi tercatat.', '-', '-']],
      didParseCell(data) {
        if (data.section === 'body' && data.column.index === 2) {
          const val = String(data.cell.raw);
          if (val === 'Baik') data.cell.styles.textColor = [30, 64, 175];
          else if (val === 'Perlu Perbaikan') data.cell.styles.textColor = [180, 83, 9];
          else if (val === 'Kritis') data.cell.styles.textColor = [185, 28, 28];
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 5.5;
  }

  // Temuan, Rekomendasi & Tindak Lanjut
  if (fmt.tampilkanTindakLanjut) {
    drawSectionHeading(`${letterFor()}. TEMUAN UTAMA, REKOMENDASI & TINDAK LANJUT`);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        fontSize: 8.4,
        cellPadding: 2.6,
        textColor: [19, 33, 27],
        lineColor: [224, 230, 227],
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: 'bold', fillColor: [246, 248, 247] },
        1: { cellWidth: contentWidth - 40 },
      },
      body: [
        ['Temuan Utama', visit.temuanUtama || '-'],
        ['Rekomendasi', visit.rekomendasi || '-'],
        ['Rencana Tindak Lanjut', visit.rencanaTindakLanjut || '-'],
        ['Target Penyelesaian', visit.targetTindakLanjut ? formatIndonesianDate(visit.targetTindakLanjut) : '-'],
      ],
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  }

  // Signature block
  const needHeight = fmt.tampilkanTembusan ? 76 : 58;
  if (y > pageHeight - needHeight) {
    doc.addPage();
    y = 20;
  }

  const placeDate = `${s.kabupatenKota || 'Lokasi Kunjungan'}, ${formatIndonesianDate(visit.tanggalKunjungan)}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(19, 33, 27);
  doc.text(placeDate, pageWidth - margin, y, { align: 'right' });
  y += 6;

  const colW = contentWidth / 2;
  const leftCenterX = margin + colW / 2;
  const rightCenterX = margin + colW + colW / 2;

  doc.text(fmt.labelTtdKiriAtas || 'Mengetahui,', leftCenterX, y, { align: 'center' });
  doc.text(fmt.labelTtdKananAtas || 'Petugas yang Melaksanakan,', rightCenterX, y, { align: 'center' });
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text(fmt.labelTtdKiriJabatan || 'Kepala Satuan Pendidikan', leftCenterX, y, { align: 'center' });
  doc.text(visit.jabatanPetugas || 'Petugas Kunjungan', rightCenterX, y, { align: 'center' });
  y += 2.5;

  const sigHeight = 23;
  const sigWidth = 52;

  if (visit.tandaTanganKepsek) {
    try {
      doc.addImage(visit.tandaTanganKepsek, 'PNG', leftCenterX - sigWidth / 2, y, sigWidth, sigHeight, undefined, 'FAST');
    } catch {
      // ignore
    }
  }
  if (visit.tandaTanganPetugas) {
    try {
      doc.addImage(visit.tandaTanganPetugas, 'PNG', rightCenterX - sigWidth / 2, y, sigWidth, sigHeight, undefined, 'FAST');
    } catch {
      // ignore
    }
  }

  y += sigHeight + 2;
  doc.setDrawColor(160, 174, 168);
  doc.setLineWidth(0.25);
  doc.line(leftCenterX - 30, y, leftCenterX + 30, y);
  doc.line(rightCenterX - 30, y, rightCenterX + 30, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(visit.kepalaSekolahNama || '( .............................. )', leftCenterX, y, { align: 'center' });
  doc.text(visit.namaPetugas || '( .............................. )', rightCenterX, y, { align: 'center' });
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(82, 96, 90);
  doc.text(`NIP. ${visit.kepalaSekolahNip || '-'}`, leftCenterX, y, { align: 'center' });
  doc.text(`NIP. ${visit.nipPetugas || '-'}`, rightCenterX, y, { align: 'center' });

  // Optional Tembusan
  if (fmt.tampilkanTembusan && fmt.isiTembusan.trim()) {
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(19, 33, 27);
    doc.text('Tembusan:', margin, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 96, 90);
    const lines = doc.splitTextToSize(fmt.isiTembusan.trim(), contentWidth);
    doc.text(lines, margin, y);
  }

  // Photo Appendix
  if (fmt.tampilkanFoto && visit.photos.length > 0) {
    doc.addPage();
    y = 18;
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(0, 0, pageWidth, 3, 'F');

    drawSectionHeading(`${letterFor()}. LAMPIRAN DOKUMENTASI FOTO (${visit.photos.length} FOTO)`);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(82, 96, 90);
    doc.text(`${s.nama} (NPSN: ${s.npsn})  ·  ${formatIndonesianDate(visit.tanggalKunjungan)}`, margin, y);
    y += 5.5;

    const cols = fmt.kolomFoto === 3 ? 3 : 2;
    const gap = cols === 3 ? 4 : 6;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const maxImgH = cols === 3 ? 42 : 56;
    const cardPad = 2.2;
    const captionAreaH = 14;
    const cardH = maxImgH + cardPad * 2 + captionAreaH;

    for (let i = 0; i < visit.photos.length; i++) {
      const photo = visit.photos[i];
      const col = i % cols;
      if (col === 0 && i > 0) {
        y += cardH + 5;
      }
      if (y + cardH > pageHeight - 16) {
        doc.addPage();
        y = 18;
        drawSectionHeading('LAMPIRAN DOKUMENTASI FOTO (LANJUTAN)');
        y += 2;
      }

      const x = margin + col * (cardW + gap);
      doc.setDrawColor(224, 230, 227);
      doc.setFillColor(250, 251, 250);
      doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

      try {
        const dims = await getImageDimensions(photo.dataUrl);
        const boxW = cardW - cardPad * 2;
        const boxH = maxImgH;
        const ratio = Math.min(boxW / dims.width, boxH / dims.height);
        const drawW = dims.width * ratio;
        const drawH = dims.height * ratio;
        const drawX = x + cardPad + (boxW - drawW) / 2;
        const drawY = y + cardPad + (boxH - drawH) / 2;
        doc.addImage(photo.dataUrl, 'JPEG', drawX, drawY, drawW, drawH, undefined, 'FAST');
      } catch {
        doc.setFontSize(7.5);
        doc.text('Gagal memuat gambar', x + cardW / 2, y + maxImgH / 2, { align: 'center' });
      }

      const textY = y + cardPad + maxImgH + 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(cols === 3 ? 7 : 7.8);
      doc.setTextColor(19, 33, 27);
      const captionStr = `${i + 1}. ${photo.kategori}${photo.caption ? ` — ${photo.caption}` : ''}`;
      const wrapped = doc.splitTextToSize(captionStr, cardW - cardPad * 2).slice(0, 2);
      doc.text(wrapped, x + cardPad, textY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(cols === 3 ? 6.2 : 6.9);
      doc.setTextColor(100, 114, 108);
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
      doc.text(metaParts.join(' · '), x + cardPad, y + cardH - 2.4);
    }
  }

  // Page footer numbering
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(125, 138, 132);
    const leftFooter =
      fmt.tampilkanNomorSurat !== false && visit.nomorLaporan
        ? `${fmt.catatanKaki || 'DiLap-TiSu'} · ${visit.nomorLaporan}`
        : `${fmt.catatanKaki || 'DiLap-TiSu'}`;
    doc.text(leftFooter, margin, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const blob = doc.output('blob');
  const filename = `DiLap-TiSu_${safeFilePart(s.nama)}_${visit.tanggalKunjungan}.pdf`;
  return { blob, filename };
}

export function createSampleVisitForPreview(settings: InspectorSettings): VisitRecord {
  const prefix = settings.pdfFormat?.prefixNomorSurat || 'DKL';
  return {
    id: 'preview-sample',
    nomorLaporan: `${prefix}/20261221/0101-001`,
    subKegiatan:
      settings.defaultSubKegiatan?.trim() ||
      'Pembinaan Kelembagaan dan Manajemen Satuan Pendidikan PAUD & Nonformal',
    nomorSuratTugas:
      settings.defaultNomorSuratTugas?.trim() ||
      '094/125/BID.PAUD-PNF/2026',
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
      updatedAt: new Date().toISOString(),
    },
    jenisKunjungan: 'Monitoring Pembelajaran',
    tanggalKunjungan: new Date().toISOString().slice(0, 10),
    waktuKunjungan: '09:30',
    namaPetugas: settings.namaPetugas || 'Nama Petugas Contoh',
    nipPetugas: settings.nipPetugas || '198001012010011001',
    jabatanPetugas: settings.jabatanPetugas || 'Penilik / Pengawas PAUD & PNF',
    tujuanKunjungan: 'Pratinjau tata letak laporan resmi sesuai format dinas beserta logo perangkat daerah.',
    lokasiGPS: {
      latitude: -6.914744,
      longitude: 107.60981,
      accuracy: 8,
      capturedAt: new Date().toISOString(),
      distanceFromSchoolMeters: 24,
      isWithinRadius: true,
    },
    evaluasiItems: [
      { id: '1', aspek: 'Ketersediaan dokumen perencanaan pembelajaran (KOSP / Modul Ajar)', status: 'Baik', catatan: 'Lengkap dan terdokumentasi rapi.' },
      { id: '2', aspek: 'Pemanfaatan Alat Permainan Edukatif (APE) sesuai usia', status: 'Perlu Perbaikan', catatan: 'Perlu penambahan APE luar ruang.' },
    ],
    temuanUtama: 'Kegiatan bermain-belajar berlangsung aktif dan ramah anak.',
    rekomendasi: 'Melengkapi inventaris APE luar ruang pada pengadaan berikutnya.',
    rencanaTindakLanjut: 'Penyusunan usulan pengadaan pada perubahan RKAS.',
    targetTindakLanjut: new Date().toISOString().slice(0, 10),
    photos: [],
    kepalaSekolahNama: 'Siti Rahmawati, S.Pd.AUD',
    kepalaSekolahNip: '197804122005012008',
    tandaTanganPetugas: settings.tandaTanganPetugasDefault,
    status: 'selesai',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function sharePDFFile(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title,
        text: `Laporan dokumentasi lapangan: ${title}`,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return 'shared';
      }
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
