import * as Location from 'expo-location';

const OLA_MAPS_KEY =
  process.env.EXPO_PUBLIC_OLA_MAPS_API_KEY ||
  'KMVffNGXECWx56DmBdiRQDENVw27ZiMMHw9oniBH';

export interface ReverseGeocodeResult {
  address: string;
  lat: number;
  lng: number;
  city?: string;
  area?: string;
  pincode?: string;
}

const INDIAN_STATES_SET = new Set([
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chhattisgarh',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jharkhand',
  'karnataka',
  'kerala',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'orissa',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'uttaranchal',
  'west bengal',
  'chandigarh',
  'delhi',
  'nct of delhi',
  'new delhi',
  'jammu and kashmir',
  'ladakh',
  'puducherry',
  'pondicherry',
]);

/**
 * Extracts a clean city/area label from a formatted Indian address string.
 */
export function extractCityFromAddress(address?: string | null): string | undefined {
  if (!address || /^near location\s*\(/i.test(address.trim())) return undefined;
  const parts = address
    .split(',')
    .map((p) => p.replace(/\b\d{6}\b/g, '').trim())
    .filter((p) => p.length >= 2 && /[a-zA-Z]/.test(p) && !/^(india|in)$/i.test(p));

  if (parts.length === 0) return undefined;
  const last = parts[parts.length - 1];
  if (INDIAN_STATES_SET.has(last.toLowerCase())) {
    if (parts.length >= 2) return parts[parts.length - 2];
    if (/^(delhi|nct of delhi)$/i.test(last)) return 'Delhi';
    if (/^new delhi$/i.test(last)) return 'New Delhi';
    if (/^(chandigarh|puducherry|pondicherry|goa)$/i.test(last)) return last;
  }
  return parts[parts.length - 1];
}

function findOlaComponent(components: any[] | undefined, types: string[]): string | undefined {
  if (!Array.isArray(components)) return undefined;
  for (const type of types) {
    const found = components.find((c: any) => Array.isArray(c?.types) && c.types.includes(type));
    const val = String(found?.long_name || found?.short_name || '').trim();
    if (val && !/^(india|in)$/i.test(val)) return val;
  }
  return undefined;
}

/**
 * Reverse geocodes coordinates to a human-readable Indian street address.
 * Uses Ola Maps API as primary; expo-location reverse geocoding as fallback.
 */
export async function reverseGeocodeWithOla(
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult> {
  // 1. Try Ola Maps Reverse Geocode
  if (OLA_MAPS_KEY) {
    try {
      const url = `https://api.olamaps.io/places/v1/reverse-geocode?latlng=${lat},${lng}&api_key=${OLA_MAPS_KEY}`;
      const res = await fetch(url, { headers: { 'X-Request-Id': `dusmint-${Date.now()}` } });
      const data = await res.json();

      if (data.status === 'ok' && data.results && data.results.length > 0) {
        const top = data.results[0];
        const formatted = top.formatted_address || top.name;
        if (formatted) {
          const components = top.address_components;
          const city =
            findOlaComponent(components, [
              'locality',
              'administrative_area_level_3',
              'administrative_area_level_2',
            ]) || extractCityFromAddress(formatted);
          const area = findOlaComponent(components, [
            'sublocality_level_1',
            'sublocality',
            'neighborhood',
          ]);
          return {
            address: formatted,
            lat,
            lng,
            city,
            area: area && area.toLowerCase() !== city?.toLowerCase() ? area : undefined,
            pincode: findOlaComponent(components, ['postal_code']),
          };
        }
      }
    } catch (err) {
      console.warn('Ola Maps reverse geocode network blip:', err);
    }
  }

  // 2. Fallback to device / expo-location reverse geocoding
  try {
    const geo = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (geo && geo.length > 0) {
      const item = geo[0];
      const parts = [
        item.name,
        item.street,
        item.subregion,
        item.district,
        item.city,
        item.region,
        item.postalCode,
      ].filter(Boolean);

      const combinedAddress = Array.from(new Set(parts)).join(', ');
      const resolvedCity =
        item.city || item.district || item.subregion || extractCityFromAddress(combinedAddress);
      const resolvedArea = item.subregion || item.district || undefined;
      return {
        address: combinedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lat,
        lng,
        city: resolvedCity || undefined,
        area:
          resolvedArea && resolvedArea.toLowerCase() !== resolvedCity?.toLowerCase()
            ? resolvedArea
            : undefined,
        pincode: item.postalCode || undefined,
      };
    }
  } catch (err) {
    console.warn('Expo-location reverse geocode error:', err);
  }

  return {
    address: `Near Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    lat,
    lng,
  };
}
