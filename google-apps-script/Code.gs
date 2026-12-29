/**
 * DokuLap (Dokumentasi Lapangan)
 * Backend Google Apps Script:
 *   1. Master Data Satuan Pendidikan -> Google Sheets (tab: Master_Satuan)
 *   2. Arsip Laporan PDF & Foto Bukti -> Google Drive + log di Google Sheets (tab: Log_Arsip_Laporan)
 *
 * CARA PAKAI SINGKAT:
 *   1. Buka Google Sheet baru -> Ekstensi -> Apps Script.
 *   2. Hapus kode bawaan, tempel seluruh file Code.gs ini, lalu Simpan.
 *   3. Pilih fungsi "setupDokuLap" di toolbar atas -> klik Jalankan (Run) dan setujui izin.
 *   4. Buka Setelan Proyek (ikon roda gigi) -> Properti skrip -> pastikan ACCESS_CODE diisi PIN/kode rahasia tim.
 *   5. Klik Terapkan (Deploy) -> Deployment baru -> Aplikasi web:
 *        - Jalankan sebagai: Saya (Me)
 *        - Yang memiliki akses: Siapa saja (Anyone)
 *   6. Salin URL Web App (/exec) dan Kode Akses ke DokuLap -> menu Setelan -> Sinkronisasi Cloud.
 */

var SHEET_SCHOOLS = 'Master_Satuan';
var SHEET_ARCHIVE_LOG = 'Log_Arsip_Laporan';
var ROOT_FOLDER_NAME = 'DokuLap - Arsip Dokumentasi';

var SCHOOL_HEADERS = [
  'id',
  'npsn',
  'nama',
  'bentukPendidikan',
  'statusSekolah',
  'alamat',
  'desaKelurahan',
  'kecamatan',
  'kabupatenKota',
  'provinsi',
  'kepalaSekolah',
  'nipKepalaSekolah',
  'akreditasi',
  'lintang',
  'bujur',
  'telepon',
  'email',
  'sumberData',
  'isDeleted',
  'updatedAt',
];

var ARCHIVE_LOG_HEADERS = [
  'uploadedAt',
  'nomorLaporan',
  'tanggalKunjungan',
  'namaSekolah',
  'npsn',
  'jenjang',
  'jenisKunjungan',
  'petugas',
  'status',
  'jumlahFoto',
  'folderUrl',
  'pdfUrl',
  'gpsLat',
  'gpsLng',
];

var ALLOWED_JENJANG = { TK: true, KB: true, SPS: true, TPA: true, PKBM: true, SKB: true };

/**
 * Jalankan fungsi ini SEKALI setelah menempelkan Code.gs.
 */
function setupDokuLap() {
  return setupDiLapTiSu();
}

function setupDiLapTiSu() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet_(ss, SHEET_SCHOOLS, SCHOOL_HEADERS);
  ensureSheet_(ss, SHEET_ARCHIVE_LOG, ARCHIVE_LOG_HEADERS);

  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  var folder = null;
  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
    } catch (e) {
      folder = null;
    }
  }
  if (!folder) {
    var existing = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    folder = existing.hasNext() ? existing.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
    props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  }

  if (!props.getProperty('ACCESS_CODE')) {
    props.setProperty('ACCESS_CODE', 'GANTI-KODE-INI-2026');
  }

  Logger.log('Setup DokuLap selesai!');
  Logger.log('Spreadsheet: ' + ss.getName());
  Logger.log('Folder Google Drive: ' + folder.getName() + ' (' + folder.getUrl() + ')');
  Logger.log('ACCESS_CODE saat ini: ' + props.getProperty('ACCESS_CODE') + ' (segera ganti di Properti skrip!)');
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'DokuLap Apps Script API',
    message: 'Endpoint aktif. Gunakan POST dari aplikasi DokuLap.',
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Payload kosong.' });
    }

    var body = JSON.parse(e.postData.contents);
    var action = String(body.action || '');
    var providedCode = String(body.accessCode || '').trim();

    var props = PropertiesService.getScriptProperties();
    var expectedCode = String(props.getProperty('ACCESS_CODE') || '').trim();

    if (!expectedCode || expectedCode === 'GANTI-KODE-INI-2026') {
      if (action === 'ping' && providedCode !== expectedCode) {
        return jsonResponse_({ ok: false, error: 'Kode akses salah.' });
      }
      if (!expectedCode) {
        return jsonResponse_({
          ok: false,
          error: 'ACCESS_CODE belum diatur di Properti skrip Apps Script.',
        });
      }
    }

    if (!safeEqual_(providedCode, expectedCode)) {
      return jsonResponse_({ ok: false, error: 'Kode akses / PIN tim tidak sesuai.' });
    }

    if (action === 'ping') {
      return handlePing_();
    }
    if (action === 'pullSchools') {
      return handlePullSchools_(body);
    }
    if (action === 'pushSchools') {
      return handlePushSchools_(body);
    }
    if (action === 'deleteSchool') {
      return handleDeleteSchool_(body);
    }
    if (action === 'archiveVisit') {
      return handleArchiveVisit_(body);
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? String(err.message) : String(err),
    });
  }
}

function handlePing_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ensureSheet_(ss, SHEET_SCHOOLS, SCHOOL_HEADERS);
  var folder = getRootFolder_();
  var rows = readAllSchools_(sheet);
  var activeCount = 0;
  for (var i = 0; i < rows.length; i++) {
    if (!rows[i].isDeleted) activeCount++;
  }

  return jsonResponse_({
    ok: true,
    spreadsheetName: ss.getName(),
    driveFolderName: folder.getName(),
    driveFolderUrl: folder.getUrl(),
    totalSchools: activeCount,
    serverTime: new Date().toISOString(),
  });
}

function handlePullSchools_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ensureSheet_(ss, SHEET_SCHOOLS, SCHOOL_HEADERS);
  var since = body.since ? String(body.since) : '';
  var all = readAllSchools_(sheet);
  var result = [];

  for (var i = 0; i < all.length; i++) {
    var row = all[i];
    if (!since || (row.updatedAt && row.updatedAt > since)) {
      result.push(row);
    }
  }

  return jsonResponse_({
    ok: true,
    schools: result,
    serverTime: new Date().toISOString(),
  });
}

function handlePushSchools_(body) {
  var incoming = Array.isArray(body.schools) ? body.schools : [];
  if (incoming.length === 0) {
    return jsonResponse_({ ok: true, added: 0, updated: 0, skipped: 0, serverTime: new Date().toISOString() });
  }
  if (incoming.length > 2000) {
    return jsonResponse_({ ok: false, error: 'Maksimal 2000 baris satuan per sekali sinkronisasi.' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ensureSheet_(ss, SHEET_SCHOOLS, SCHOOL_HEADERS);
    var lastRow = sheet.getLastRow();
    var existingValues = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, SCHOOL_HEADERS.length).getValues() : [];

    var indexByNpsn = {};
    var indexById = {};
    for (var i = 0; i < existingValues.length; i++) {
      var idVal = String(existingValues[i][0] || '').trim();
      var npsnVal = String(existingValues[i][1] || '').trim();
      if (idVal) indexById[idVal] = i;
      if (npsnVal) indexByNpsn[npsnVal] = i;
    }

    var added = 0;
    var updated = 0;
    var skipped = 0;
    var toAppend = [];

    for (var j = 0; j < incoming.length; j++) {
      var s = incoming[j];
      if (!s || typeof s !== 'object') {
        skipped++;
        continue;
      }

      var clean = sanitizeSchool_(s);
      if (!clean.nama) {
        skipped++;
        continue;
      }

      var matchIdx = -1;
      if (clean.npsn && indexByNpsn[clean.npsn] !== undefined) {
        matchIdx = indexByNpsn[clean.npsn];
      } else if (clean.id && indexById[clean.id] !== undefined) {
        matchIdx = indexById[clean.id];
      }

      if (matchIdx >= 0) {
        var currentUpdated = String(existingValues[matchIdx][19] || '');
        if (!currentUpdated || clean.updatedAt >= currentUpdated) {
          clean.id = String(existingValues[matchIdx][0] || clean.id);
          existingValues[matchIdx] = schoolToRow_(clean);
          updated++;
        } else {
          skipped++;
        }
      } else {
        toAppend.push(schoolToRow_(clean));
        if (clean.npsn) indexByNpsn[clean.npsn] = -999; // prevent duplicates within same batch
        added++;
      }
    }

    if (existingValues.length > 0 && updated > 0) {
      sheet.getRange(2, 1, existingValues.length, SCHOOL_HEADERS.length).setValues(existingValues);
    }
    if (toAppend.length > 0) {
      sheet
        .getRange(existingValues.length + 2, 1, toAppend.length, SCHOOL_HEADERS.length)
        .setValues(toAppend);
    }

    return jsonResponse_({
      ok: true,
      added: added,
      updated: updated,
      skipped: skipped,
      serverTime: new Date().toISOString(),
    });
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteSchool_(body) {
  var targetId = String(body.id || '').trim();
  var targetNpsn = String(body.npsn || '').trim();
  if (!targetId && !targetNpsn) {
    return jsonResponse_({ ok: false, error: 'ID atau NPSN satuan harus diisi.' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ensureSheet_(ss, SHEET_SCHOOLS, SCHOOL_HEADERS);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return jsonResponse_({ ok: true, deleted: false, serverTime: new Date().toISOString() });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, SCHOOL_HEADERS.length).getValues();
    var nowIso = new Date().toISOString();
    var changed = false;

    for (var i = 0; i < values.length; i++) {
      var idVal = String(values[i][0] || '').trim();
      var npsnVal = String(values[i][1] || '').trim();
      if ((targetId && idVal === targetId) || (targetNpsn && npsnVal === targetNpsn)) {
        values[i][18] = true; // isDeleted
        values[i][19] = nowIso; // updatedAt
        changed = true;
      }
    }

    if (changed) {
      sheet.getRange(2, 1, values.length, SCHOOL_HEADERS.length).setValues(values);
    }

    return jsonResponse_({
      ok: true,
      deleted: changed,
      serverTime: nowIso,
    });
  } finally {
    lock.releaseLock();
  }
}

function handleArchiveVisit_(body) {
  var visit = body.visit;
  if (!visit || typeof visit !== 'object') {
    return jsonResponse_({ ok: false, error: 'Metadata kunjungan tidak lengkap.' });
  }

  var rootFolder = getRootFolder_();
  var tanggal = sanitizeFileName_(String(visit.tanggalKunjungan || new Date().toISOString().slice(0, 10)));
  var monthKey = /^\d{4}-\d{2}/.test(tanggal) ? tanggal.slice(0, 7) : 'Lainnya';
  var namaSekolah = sanitizeFileName_(String(visit.namaSekolah || 'Satuan_Pendidikan'));
  var npsn = sanitizeFileName_(String(visit.npsn || ''));

  var monthFolder = getOrCreateSubFolder_(rootFolder, monthKey);
  var folderName = tanggal + '_' + namaSekolah + (npsn ? '_' + npsn : '');
  var visitFolder = getOrCreateSubFolder_(monthFolder, folderName);

  // 1. Upload laporan PDF (replace jika nama file sama agar tidak menumpuk duplikat)
  var pdfUrl = '';
  if (body.pdf && body.pdf.base64) {
    var pdfName = sanitizeFileName_(String(body.pdf.filename || 'Laporan_' + folderName + '.pdf'));
    if (!/\.pdf$/i.test(pdfName)) pdfName += '.pdf';
    var pdfBytes = Utilities.base64Decode(stripDataUrlPrefix_(String(body.pdf.base64)));
    removeExistingByName_(visitFolder, pdfName);
    var pdfBlob = Utilities.newBlob(pdfBytes, 'application/pdf', pdfName);
    var pdfFile = visitFolder.createFile(pdfBlob);
    pdfUrl = pdfFile.getUrl();
  }

  // 2. Upload foto dokumentasi (maks. 25 foto per kunjungan)
  var photos = Array.isArray(body.photos) ? body.photos.slice(0, 25) : [];
  var uploadedPhotos = 0;
  for (var i = 0; i < photos.length; i++) {
    var p = photos[i];
    if (!p || !p.base64) continue;
    var mime = validateImageMime_(String(p.mimeType || 'image/jpeg'));
    var ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    var idxStr = (i + 1 < 10 ? '0' : '') + (i + 1);
    var kat = sanitizeFileName_(String(p.kategori || 'Foto'));
    var photoName = idxStr + '_' + kat + ext;
    var imgBytes = Utilities.base64Decode(stripDataUrlPrefix_(String(p.base64)));
    removeExistingByName_(visitFolder, photoName);
    var imgBlob = Utilities.newBlob(imgBytes, mime, photoName);
    visitFolder.createFile(imgBlob);
    uploadedPhotos++;
  }

  // 3. Catat log arsip ke tab Log_Arsip_Laporan
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  var nowIso = new Date().toISOString();
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var logSheet = ensureSheet_(ss, SHEET_ARCHIVE_LOG, ARCHIVE_LOG_HEADERS);
    logSheet.appendRow([
      nowIso,
      safeCell_(visit.nomorLaporan || ''),
      safeCell_(visit.tanggalKunjungan || ''),
      safeCell_(visit.namaSekolah || ''),
      safeCell_(visit.npsn || ''),
      safeCell_(visit.jenjang || ''),
      safeCell_(visit.jenisKunjungan || ''),
      safeCell_(visit.petugas || ''),
      safeCell_(visit.status || ''),
      uploadedPhotos,
      visitFolder.getUrl(),
      pdfUrl,
      visit.gpsLat !== undefined && visit.gpsLat !== null ? Number(visit.gpsLat) : '',
      visit.gpsLng !== undefined && visit.gpsLng !== null ? Number(visit.gpsLng) : '',
    ]);
  } finally {
    lock.releaseLock();
  }

  return jsonResponse_({
    ok: true,
    folderUrl: visitFolder.getUrl(),
    pdfUrl: pdfUrl,
    uploadedPhotos: uploadedPhotos,
    uploadedAt: nowIso,
  });
}

/* ==================== HELPER FUNCTIONS ==================== */

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function getRootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_ID');
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      // recreate below
    }
  }
  var iter = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  var folder = iter.hasNext() ? iter.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  return folder;
}

function getOrCreateSubFolder_(parent, name) {
  var iter = parent.getFoldersByName(name);
  return iter.hasNext() ? iter.next() : parent.createFolder(name);
}

function removeExistingByName_(folder, filename) {
  var files = folder.getFilesByName(filename);
  while (files.hasNext()) {
    files.next().setTrashed(true);
  }
}

function readAllSchools_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, SCHOOL_HEADERS.length).getValues();
  var out = [];

  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var nama = String(r[2] || '').trim();
    if (!nama) continue;
    var rawJenjang = String(r[3] || 'TK').toUpperCase().trim();
    var jenjang = ALLOWED_JENJANG[rawJenjang] ? rawJenjang : 'TK';
    var lintang = r[13] !== '' && r[13] !== null && !isNaN(Number(r[13])) ? Number(r[13]) : undefined;
    var bujur = r[14] !== '' && r[14] !== null && !isNaN(Number(r[14])) ? Number(r[14]) : undefined;

    out.push({
      id: String(r[0] || ('sch-' + (i + 1))),
      npsn: String(r[1] || '').trim(),
      nama: nama,
      bentukPendidikan: jenjang,
      statusSekolah: String(r[4] || 'Swasta'),
      alamat: String(r[5] || ''),
      desaKelurahan: String(r[6] || ''),
      kecamatan: String(r[7] || ''),
      kabupatenKota: String(r[8] || ''),
      provinsi: String(r[9] || ''),
      kepalaSekolah: String(r[10] || ''),
      nipKepalaSekolah: String(r[11] || ''),
      akreditasi: String(r[12] || ''),
      lintang: lintang,
      bujur: bujur,
      telepon: String(r[15] || ''),
      email: String(r[16] || ''),
      sumberData: String(r[17] || 'dapodik') === 'manual' ? 'manual' : 'dapodik',
      isDeleted: r[18] === true || String(r[18]).toLowerCase() === 'true',
      updatedAt: r[19] instanceof Date ? r[19].toISOString() : String(r[19] || ''),
    });
  }

  return out;
}

function sanitizeSchool_(s) {
  var rawJenjang = String(s.bentukPendidikan || 'TK').toUpperCase().trim();
  var jenjang = ALLOWED_JENJANG[rawJenjang] ? rawJenjang : 'TK';
  var nowIso = new Date().toISOString();
  return {
    id: String(s.id || ('sch-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1000))).slice(0, 100),
    npsn: String(s.npsn || '').replace(/[^\w\-]/g, '').slice(0, 32),
    nama: String(s.nama || '').trim().slice(0, 200),
    bentukPendidikan: jenjang,
    statusSekolah: String(s.statusSekolah || 'Swasta').slice(0, 30),
    alamat: String(s.alamat || '').slice(0, 300),
    desaKelurahan: String(s.desaKelurahan || '').slice(0, 120),
    kecamatan: String(s.kecamatan || '').slice(0, 120),
    kabupatenKota: String(s.kabupatenKota || '').slice(0, 120),
    provinsi: String(s.provinsi || '').slice(0, 120),
    kepalaSekolah: String(s.kepalaSekolah || '').slice(0, 150),
    nipKepalaSekolah: String(s.nipKepalaSekolah || '').slice(0, 50),
    akreditasi: String(s.akreditasi || '').slice(0, 20),
    lintang: s.lintang !== undefined && s.lintang !== null && s.lintang !== '' && !isNaN(Number(s.lintang)) ? Number(s.lintang) : '',
    bujur: s.bujur !== undefined && s.bujur !== null && s.bujur !== '' && !isNaN(Number(s.bujur)) ? Number(s.bujur) : '',
    telepon: String(s.telepon || '').slice(0, 40),
    email: String(s.email || '').slice(0, 150),
    sumberData: String(s.sumberData || 'dapodik') === 'manual' ? 'manual' : 'dapodik',
    isDeleted: s.isDeleted === true,
    updatedAt: s.updatedAt ? String(s.updatedAt) : nowIso,
  };
}

function schoolToRow_(s) {
  return [
    safeCell_(s.id),
    safeCell_(s.npsn),
    safeCell_(s.nama),
    safeCell_(s.bentukPendidikan),
    safeCell_(s.statusSekolah),
    safeCell_(s.alamat),
    safeCell_(s.desaKelurahan),
    safeCell_(s.kecamatan),
    safeCell_(s.kabupatenKota),
    safeCell_(s.provinsi),
    safeCell_(s.kepalaSekolah),
    safeCell_(s.nipKepalaSekolah),
    safeCell_(s.akreditasi),
    s.lintang === '' ? '' : Number(s.lintang),
    s.bujur === '' ? '' : Number(s.bujur),
    safeCell_(s.telepon),
    safeCell_(s.email),
    safeCell_(s.sumberData),
    s.isDeleted === true,
    s.updatedAt || new Date().toISOString(),
  ];
}

// Neutralize Google Sheets formula injection (=, +, -, @)
function safeCell_(val) {
  var str = String(val === null || val === undefined ? '' : val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function sanitizeFileName_(name) {
  return String(name || 'file')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

function validateImageMime_(mime) {
  if (mime === 'image/png' || mime === 'image/webp' || mime === 'image/jpeg') {
    return mime;
  }
  return 'image/jpeg';
}

function stripDataUrlPrefix_(input) {
  var idx = input.indexOf(',');
  return idx >= 0 ? input.slice(idx + 1) : input;
}

function safeEqual_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}
