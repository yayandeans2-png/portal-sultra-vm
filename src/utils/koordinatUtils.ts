/**
 * Helper untuk membersihkan nilai koordinat tidak valid (mis. angka bulat dari kolom jumlah peralatan)
 * dan mengekstrak koordinat geografis Sulawesi Tenggara yang tercampur di dalam kolom Alamat Lengkap.
 */

function parseCoordNumber(raw: string): number {
  if (!raw) return NaN;
  const cleaned = String(raw)
    .trim()
    .replace(/\s+/g, '')
    .replace(/['’]/g, '.')
    .replace(/,/g, '.')
    .replace(/\.+$/, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function formatDecimalPair(lat: number, lng: number): string {
  const cleanNum = (n: number) => String(Number(n.toFixed(7)));
  return `${cleanNum(lat)}, ${cleanNum(lng)}`;
}

function isSultraRange(lat: number, lng: number): boolean {
  return lat >= -7.0 && lat <= -2.0 && lng >= 119.5 && lng <= 126.0;
}

function cleanResidualAlamat(raw: string): string {
  let s = raw
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s
      .replace(
        /[\s,.;:/&\-–—(]*(?:(?:dan|dengan)\s+)?(?:titik\s+)?(?:koordinat|kordinat|lintang|bujur|linta|lat|long|lng)[\s:.,;\-/=&()]*$/i,
        ''
      )
      .trim();
    s = s.replace(/[\s,.;:/&\-–—]+$/, '').trim();
    s = s.replace(/^[\s,.;:/&\-–—]+/, '').trim();
  }
  return s;
}

export function sanitizeKoordinatValue(raw: unknown, maxLen = 120): string {
  const val = String(raw ?? '').trim().slice(0, maxLen);
  if (!val || val === '-' || /^\d{1,6}$/.test(val)) return '';
  return val;
}

export interface ExtractedAlamatKoordinat {
  koordinat: string;
  alamatLengkap: string;
}

/**
 * Mendeteksi dan memisahkan koordinat geografis yang tertulis di dalam teks Alamat Lengkap.
 * Mengembalikan null apabila tidak ditemukan pasangan koordinat (Lintang, Bujur) yang valid.
 */
export function extractKoordinatFromAlamat(alamat: string): ExtractedAlamatKoordinat | null {
  const src = String(alamat || '').trim();
  if (!src) return null;

  // 1. Tautan Google Maps dengan @lat,lng
  const gmapRe =
    /(?:(?:dan|dengan)\s+)?(?:titik\s+)?(?:koordinat|kordinat)?[\s:&\-/]*https?:\/\/(?:www\.)?google\.com\/maps\/[^\s]*@(-?\d+\.\d+),(-?\d+\.\d+)[^\s]*/i;
  let m = src.match(gmapRe);
  if (m) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  // 2. Format DMS (Derajat Menit Detik), mis. 5°16’50.26’’S:121°59’37.68’’E
  const dmsRe =
    /(\d{1,2})\s*°\s*(\d{1,2})\s*['’]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:''|’’|"|”)?\s*([NS]|LS|LU)\s*[:;,/\s&-]*\s*(\d{2,3})\s*°\s*(\d{1,2})\s*['’]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:''|’’|"|”)?\s*([EW]|BT|BB)/i;
  m = src.match(dmsRe);
  if (m) {
    let lat = Number(m[1]) + Number(m[2]) / 60 + Number(m[3].replace(',', '.')) / 3600;
    if (/^(S|LS)$/i.test(m[4])) lat = -lat;
    let lng = Number(m[5]) + Number(m[6]) / 60 + Number(m[7].replace(',', '.')) / 3600;
    if (/^(W|BB)$/i.test(m[8])) lng = -lng;
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  const NUM = "(-?\\d+(?:[.,'’]\\s*\\d+)?)";

  // 3a. Kasus khusus: "Lintang : -4.7841, 123.1879 Bujur : 123.1879"
  const labDupBujur = new RegExp(
    `(?:lintang|lat\\.?)\\s*[:=]?\\s*${NUM}\\s*,\\s*${NUM}\\s*(?:bujur|long\\.?)\\s*[:=]?\\s*${NUM}`,
    'i'
  );
  m = src.match(labDupBujur);
  if (m) {
    const lat = parseCoordNumber(m[1]);
    const lng = parseCoordNumber(m[3]);
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  // 3b. Berlabel Lintang/Lat ... Bujur/Long
  const labAB = new RegExp(
    `(?:lintang|linta|lat\\.?|\\bL\\b)\\s*[:=(]?\\s*${NUM}\\s*(?:°|derajat)?\\s*(?:LS|S)?\\s*\\)?(?:[.,;:\\/\\s&\\-]+(?:dan\\s+)?)?(?:bujur|long\\.?|lng\\.?|\\bB\\b)\\s*[:=(]?\\s*${NUM}\\s*(?:°|derajat)?\\s*(?:BT|E)?\\s*\\)?(?:\\s*\\(\\s*-?\\d+[.,]\\d+\\s*,\\s*\\d+[.,]\\d+\\s*\\))?`,
    'i'
  );
  m = src.match(labAB);
  if (m) {
    let lat = parseCoordNumber(m[1]);
    const lng = parseCoordNumber(m[2]);
    // Perbaiki angka lintang tanpa koma/tanda minus, mis. "47741" -> -4.7741
    if (lat > 20000 && lat < 70000 && Number.isInteger(lat)) {
      lat = -(lat / 10000);
    } else if (lat >= 2 && lat <= 7) {
      lat = -lat;
    }
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  // 3c. Berlabel terbalik: Bujur/Long ... Lintang/Lat
  const labBA = new RegExp(
    `(?:bujur|long\\.?|lng\\.?|\\bB\\b)\\s*[:=(]?\\s*${NUM}\\s*(?:°|derajat)?\\s*(?:BT|E)?\\s*\\)?(?:[.,;:\\/\\s&\\-]+(?:dan\\s+)?)?(?:lintang|linta|lat\\.?|\\bL\\b)\\s*[:=(]?\\s*${NUM}\\s*(?:°|derajat)?\\s*(?:LS|S)?\\s*\\)?`,
    'i'
  );
  m = src.match(labBA);
  if (m) {
    const lng = parseCoordNumber(m[1]);
    let lat = parseCoordNumber(m[2]);
    if (lat >= 2 && lat <= 7) lat = -lat;
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  // 3d. Nilai sebelum label: "-4,6477 Lintang 121,98 Bujur", "4,48 LS 122,58 BT", "3.964707S; 121.716085E"
  const valLab = new RegExp(
    `${NUM}\\s*°?\\s*(?:\\(?\\s*(?:lintang|LS|S)\\s*\\)?)\\s*(?:[.,;:\\/\\s&\\-]+(?:dan\\s+)?)?${NUM}\\s*°?\\s*(?:\\(?\\s*(?:bujur|BT|E)\\s*\\)?)`,
    'i'
  );
  m = src.match(valLab);
  if (m) {
    let lat = parseCoordNumber(m[1]);
    const lng = parseCoordNumber(m[2]);
    if (lat >= 2 && lat <= 7) lat = -lat;
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  // 4. Pasangan desimal tanpa label, mis. "-4.4454, 121.5916", "-4,703285,121,777377", "-4.827860/122.541709"
  const pairRe =
    /\(?\s*(-\s*[2-6][.,]\d{2,})\s*(?:[,;:/&\s]+|\s+-\s+)\s*(12[0-5][.,]\d{2,})\s*\)?/;
  m = src.match(pairRe);
  if (m) {
    const lat = parseCoordNumber(m[1]);
    const lng = parseCoordNumber(m[2]);
    if (isSultraRange(lat, lng)) {
      return {
        koordinat: formatDecimalPair(lat, lng),
        alamatLengkap: cleanResidualAlamat(src.replace(m[0], ' ')),
      };
    }
  }

  return null;
}
