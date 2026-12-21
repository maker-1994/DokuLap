export interface CompressOptions {
  maxWidth?: number;
  quality?: number;
  watermarkText?: string[];
}

export async function processAndCompressPhoto(
  file: File,
  options: CompressOptions = {}
): Promise<string> {
  const maxWidth = options.maxWidth ?? 1280;
  const quality = options.quality ?? 0.78;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    image.src = dataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width);
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.drawImage(img, 0, 0, width, height);

  if (options.watermarkText && options.watermarkText.length > 0) {
    const lines = options.watermarkText.filter(Boolean);
    const fontSize = Math.max(14, Math.round(width * 0.02));
    const lineHeight = Math.round(fontSize * 1.38);
    const padding = Math.round(fontSize * 0.8);
    const boxHeight = lines.length * lineHeight + padding * 2;

    ctx.fillStyle = 'rgba(15, 30, 24, 0.72)';
    ctx.fillRect(0, height - boxHeight, width, boxHeight);

    ctx.font = `500 ${fontSize}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';

    lines.forEach((line, index) => {
      ctx.fillText(line, padding, height - boxHeight + padding + index * lineHeight);
    });
  }

  return canvas.toDataURL('image/jpeg', quality);
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate;
  return `${day} ${months[monthIdx]} ${year}`;
}

export function formatIndonesianDateShort(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${Number(parts[2])} ${months[monthIdx]} ${parts[0]}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentTimeHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}
