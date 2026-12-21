import React, { useState } from 'react';
import { X, Crosshair } from 'lucide-react';
import { JENJANG_OPTIONS, type JenjangPAUD, type School } from '../types';
import { captureCurrentGPS } from '../lib/geo';

interface SchoolModalProps {
  initial?: School | null;
  onSave: (school: School) => void;
  onClose: () => void;
}

export const SchoolModal: React.FC<SchoolModalProps> = ({ initial, onSave, onClose }) => {
  const [npsn, setNpsn] = useState(initial?.npsn ?? '');
  const [nama, setNama] = useState(initial?.nama ?? '');
  const [bentukPendidikan, setBentukPendidikan] = useState<JenjangPAUD>(
    JENJANG_OPTIONS.includes(initial?.bentukPendidikan as JenjangPAUD)
      ? (initial!.bentukPendidikan as JenjangPAUD)
      : 'TK'
  );
  const [statusSekolah, setStatusSekolah] = useState(initial?.statusSekolah ?? 'Swasta');
  const [alamat, setAlamat] = useState(initial?.alamat ?? '');
  const [desaKelurahan, setDesaKelurahan] = useState(initial?.desaKelurahan ?? '');
  const [kecamatan, setKecamatan] = useState(initial?.kecamatan ?? '');
  const [kabupatenKota, setKabupatenKota] = useState(initial?.kabupatenKota ?? '');
  const [provinsi, setProvinsi] = useState(initial?.provinsi ?? '');
  const [kepalaSekolah, setKepalaSekolah] = useState(initial?.kepalaSekolah ?? '');
  const [nipKepalaSekolah, setNipKepalaSekolah] = useState(initial?.nipKepalaSekolah ?? '');
  const [akreditasi, setAkreditasi] = useState(initial?.akreditasi ?? '');
  const [lintang, setLintang] = useState(initial?.lintang?.toString() ?? '');
  const [bujur, setBujur] = useState(initial?.bujur?.toString() ?? '');
  const [telepon, setTelepon] = useState(initial?.telepon ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleUseMyGPS = async () => {
    setGpsLoading(true);
    setError('');
    try {
      const loc = await captureCurrentGPS();
      setLintang(loc.latitude.toFixed(6));
      setBujur(loc.longitude.toFixed(6));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGpsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      setError('Nama satuan pendidikan wajib diisi.');
      return;
    }
    const cleanNpsn = npsn.trim() || '-';
    const parsedLat = lintang.trim() ? Number(lintang.replace(',', '.')) : undefined;
    const parsedLon = bujur.trim() ? Number(bujur.replace(',', '.')) : undefined;

    onSave({
      id: initial?.id ?? (cleanNpsn !== '-' ? `npsn-${cleanNpsn}` : `man-${Date.now()}`),
      npsn: cleanNpsn,
      nama: nama.trim(),
      bentukPendidikan,
      statusSekolah,
      alamat: alamat.trim(),
      desaKelurahan: desaKelurahan.trim(),
      kecamatan: kecamatan.trim(),
      kabupatenKota: kabupatenKota.trim(),
      provinsi: provinsi.trim(),
      kepalaSekolah: kepalaSekolah.trim(),
      nipKepalaSekolah: nipKepalaSekolah.trim(),
      akreditasi: akreditasi.trim(),
      lintang: parsedLat !== undefined && Number.isFinite(parsedLat) ? parsedLat : undefined,
      bujur: parsedLon !== undefined && Number.isFinite(parsedLon) ? parsedLon : undefined,
      telepon: telepon.trim(),
      email: email.trim(),
      sumberData: initial?.sumberData ?? 'manual',
      updatedAt: new Date().toISOString(),
    });
  };

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#0D1613] px-3.5 text-sm text-[#12201A] dark:text-[#EBF2EE] placeholder:text-[#8A9892] focus:outline-none focus:border-[#0F5C4D] dark:focus:border-[#6EE7C8] focus:ring-2 focus:ring-[#0F5C4D]/15';
  const labelCls = 'block text-xs font-semibold text-[#52615B] dark:text-[#96ABA2] mb-1.5';

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] bg-[#F5F7F6] dark:bg-[#0E1714] rounded-t-3xl sm:rounded-2xl flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-white dark:bg-[#121D19] border-b border-[#DFE6E2] dark:border-[#1F2E28]">
          <h2 className="text-base font-bold text-[#12201A] dark:text-white">
            {initial ? 'Ubah Data Satuan Pendidikan' : 'Tambah Satuan Pendidikan'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#52615B] dark:text-[#96ABA2] hover:bg-[#F5F7F6] dark:hover:bg-[#1C2C26]"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-[#FDF2F2] dark:bg-[#2B1414] border border-[#F5CACA] dark:border-[#5C2424] px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nama Satuan Pendidikan *</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: TK Negeri Pembina 01"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className={labelCls}>NPSN</label>
              <input
                type="text"
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                placeholder="69810101"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>Jenjang / Bentuk</label>
              <select
                value={bentukPendidikan}
                onChange={(e) => setBentukPendidikan(e.target.value as JenjangPAUD)}
                className={inputCls}
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={statusSekolah}
                onChange={(e) => setStatusSekolah(e.target.value)}
                className={inputCls}
              >
                <option value="Negeri">Negeri</option>
                <option value="Swasta">Swasta</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Akreditasi</label>
              <input
                type="text"
                value={akreditasi}
                onChange={(e) => setAkreditasi(e.target.value)}
                placeholder="A / B / C"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Nama Kepala Satuan</label>
              <input
                type="text"
                value={kepalaSekolah}
                onChange={(e) => setKepalaSekolah(e.target.value)}
                placeholder="Nama lengkap & gelar"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>NIP Kepala Satuan</label>
              <input
                type="text"
                value={nipKepalaSekolah}
                onChange={(e) => setNipKepalaSekolah(e.target.value)}
                placeholder="Opsional"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Alamat Jalan</label>
            <input
              type="text"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder="Jl. Pendidikan No. 12"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Desa/Kelurahan</label>
              <input
                type="text"
                value={desaKelurahan}
                onChange={(e) => setDesaKelurahan(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kecamatan</label>
              <input
                type="text"
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kab/Kota</label>
              <input
                type="text"
                value={kabupatenKota}
                onChange={(e) => setKabupatenKota(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Provinsi</label>
              <input
                type="text"
                value={provinsi}
                onChange={(e) => setProvinsi(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#121D19] border border-[#DFE6E2] dark:border-[#1F2E28] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#12201A] dark:text-white">
                  Koordinat Titik Acuan Dapodik (Opsional)
                </p>
                <p className="text-xs text-[#52615B] dark:text-[#96ABA2]">
                  Digunakan untuk memverifikasi jarak saat kunjungan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseMyGPS}
                disabled={gpsLoading}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#E7F2EF] dark:bg-[#18332B] text-[#0F5C4D] dark:text-[#6EE7C8] text-xs font-semibold hover:bg-[#d7eae5] whitespace-nowrap shrink-0"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {gpsLoading ? 'Mencari...' : 'Pakai GPS'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#52615B] dark:text-[#96ABA2] mb-1">
                  Lintang (Latitude)
                </label>
                <input
                  type="text"
                  value={lintang}
                  onChange={(e) => setLintang(e.target.value)}
                  placeholder="-6.914744"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#52615B] dark:text-[#96ABA2] mb-1">
                  Bujur (Longitude)
                </label>
                <input
                  type="text"
                  value={bujur}
                  onChange={(e) => setBujur(e.target.value)}
                  placeholder="107.609810"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Telepon</label>
              <input
                type="text"
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-4 bg-white dark:bg-[#121D19] border-t border-[#DFE6E2] dark:border-[#1F2E28] pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#DFE6E2] dark:border-[#263831] bg-white dark:bg-[#16231E] text-sm font-medium text-[#12201A] dark:text-[#EBF2EE]"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-[#0F5C4D] dark:bg-[#15806B] text-white text-sm font-semibold hover:bg-[#0B463B] transition-colors"
          >
            Simpan Satuan
          </button>
        </div>
      </form>
    </div>
  );
};
