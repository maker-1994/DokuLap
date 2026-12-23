import type { GPSLocation } from '../types';

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters?: number): string {
  if (meters === undefined || Number.isNaN(meters)) return '-';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatCoords(lat?: number, lon?: number): string {
  if (lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
    return '-';
  }
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}

export function getGoogleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`;
}

function isValidTargetCoords(targetLat?: number, targetLon?: number): boolean {
  return (
    typeof targetLat === 'number' &&
    typeof targetLon === 'number' &&
    Number.isFinite(targetLat) &&
    Number.isFinite(targetLon) &&
    Math.abs(targetLat) <= 90 &&
    Math.abs(targetLon) <= 180 &&
    !(targetLat === 0 && targetLon === 0)
  );
}

export function recalculateGPSDistance(
  loc: GPSLocation,
  targetLat?: number,
  targetLon?: number,
  radiusMeter = 250
): GPSLocation {
  if (!isValidTargetCoords(targetLat, targetLon)) {
    return {
      ...loc,
      distanceFromSchoolMeters: undefined,
      isWithinRadius: undefined,
    };
  }
  const distanceFromSchoolMeters = haversineDistanceMeters(
    loc.latitude,
    loc.longitude,
    targetLat!,
    targetLon!
  );
  return {
    ...loc,
    distanceFromSchoolMeters,
    isWithinRadius: distanceFromSchoolMeters <= radiusMeter,
  };
}

export function parseCoordinatePair(raw: string): { latitude: number; longitude: number } | null {
  const cleaned = raw.trim().replace(/;/g, ',');
  const match = cleaned.match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[, ]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  if (!match) return null;
  const lat = Number(match[1].replace(',', '.'));
  const lon = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { latitude: lat, longitude: lon };
}

export function createManualGPS(
  latitude: number,
  longitude: number,
  targetLat?: number,
  targetLon?: number,
  radiusMeter = 250
): GPSLocation {
  const base: GPSLocation = {
    latitude,
    longitude,
    accuracy: 0,
    capturedAt: new Date().toISOString(),
  };
  return recalculateGPSDistance(base, targetLat, targetLon, radiusMeter);
}

function isLocalHostContext(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function getStandaloneHint(): string {
  if (typeof window === 'undefined') return '';
  const standalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean })?.standalone === true;
  if (standalone) {
    return ' Buka Pengaturan HP → Aplikasi → DiLap-TiSu / Browser → Izin → Lokasi lalu pilih Izinkan.';
  }
  return ' Ketuk ikon gembok/setelan di bilah alamat browser, lalu aktifkan izin Lokasi dan muat ulang halaman.';
}

function getCurrentPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function toGPSLocation(
  pos: GeolocationPosition,
  targetLat?: number,
  targetLon?: number,
  radiusMeter = 250
): GPSLocation {
  const { latitude, longitude, accuracy } = pos.coords;
  return recalculateGPSDistance(
    {
      latitude,
      longitude,
      accuracy: Math.max(1, Math.round(accuracy || 0)),
      capturedAt: new Date().toISOString(),
    },
    targetLat,
    targetLon,
    radiusMeter
  );
}

function mapGeolocationError(err: GeolocationPositionError): Error {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return new Error(`Izin akses lokasi ditolak.${getStandaloneHint()}`);
    case err.POSITION_UNAVAILABLE:
      return new Error(
        'Sinyal lokasi GPS tidak tersedia. Pastikan GPS/Lokasi perangkat sudah aktif, lalu coba di dekat jendela atau area terbuka.'
      );
    case err.TIMEOUT:
      return new Error(
        'Pengambilan titik GPS melewati batas waktu. Pastikan layanan Lokasi aktif atau gunakan Input Manual koordinat.'
      );
    default:
      return new Error('Gagal mengambil koordinat lokasi GPS. Silakan coba kembali.');
  }
}

export async function captureCurrentGPS(
  targetLat?: number,
  targetLon?: number,
  radiusMeter = 250
): Promise<GPSLocation> {
  if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalHostContext()) {
    throw new Error(
      'Layanan GPS hanya dapat digunakan melalui koneksi aman (HTTPS) atau localhost.'
    );
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error(
      'Perangkat atau browser ini tidak mendukung layanan GPS. Anda tetap dapat memasukkan koordinat secara manual.'
    );
  }

  // Cek awal status izin bila API Permissions didukung (tidak memblokir bila gagal)
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (status.state === 'denied') {
        throw new Error(`Izin akses lokasi masih diblokir.${getStandaloneHint()}`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Izin akses lokasi masih diblokir')) {
      throw err;
    }
  }

  // Tahap 1: Akurasi tinggi (GPS satelit) dengan maximumAge 10s agar cepat jika baru saja terkunci
  try {
    const pos = await getCurrentPositionOnce({
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 10000,
    });
    return toGPSLocation(pos, targetLat, targetLon, radiusMeter);
  } catch (firstErr) {
    const geoErr = firstErr as GeolocationPositionError;
    if (geoErr && geoErr.code === geoErr.PERMISSION_DENIED) {
      throw mapGeolocationError(geoErr);
    }

    // Tahap 2: Fallback akurasi standar (Wi-Fi/jaringan seluler) untuk dalam ruangan, laptop, & PWA terinstal
    try {
      const fallbackPos = await getCurrentPositionOnce({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 60000,
      });
      return toGPSLocation(fallbackPos, targetLat, targetLon, radiusMeter);
    } catch (secondErr) {
      throw mapGeolocationError(secondErr as GeolocationPositionError);
    }
  }
}
