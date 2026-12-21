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
  return `https://maps.google.com/?q=${lat},${lon}`;
}

export function captureCurrentGPS(
  targetLat?: number,
  targetLon?: number,
  radiusMeter = 250
): Promise<GPSLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Perangkat atau browser ini tidak mendukung layanan GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        let distanceFromSchoolMeters: number | undefined;
        let isWithinRadius: boolean | undefined;

        if (
          typeof targetLat === 'number' &&
          typeof targetLon === 'number' &&
          !Number.isNaN(targetLat) &&
          !Number.isNaN(targetLon) &&
          !(targetLat === 0 && targetLon === 0)
        ) {
          distanceFromSchoolMeters = haversineDistanceMeters(latitude, longitude, targetLat, targetLon);
          isWithinRadius = distanceFromSchoolMeters <= radiusMeter;
        }

        resolve({
          latitude,
          longitude,
          accuracy: Math.round(accuracy),
          capturedAt: new Date().toISOString(),
          distanceFromSchoolMeters,
          isWithinRadius,
        });
      },
      (err) => {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            reject(new Error('Izin akses lokasi ditolak. Aktifkan izin lokasi di pengaturan browser Anda.'));
            break;
          case err.POSITION_UNAVAILABLE:
            reject(new Error('Sinyal lokasi GPS tidak tersedia. Coba berpindah ke area terbuka.'));
            break;
          case err.TIMEOUT:
            reject(new Error('Pengambilan titik GPS melewati batas waktu. Silakan coba kembali.'));
            break;
          default:
            reject(new Error('Gagal mengambil koordinat lokasi GPS.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}
