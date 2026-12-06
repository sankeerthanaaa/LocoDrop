/**
 * Converts a coordinate value to a finite number.
 * Rejects null, undefined, booleans, and blank strings (Number(null) === 0).
 * @param {unknown} value
 * @returns {number|null}
 */
export function toFiniteCoordinate(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Latitude must be a finite number in [-90, 90]. */
export function isValidLatitude(value) {
  const lat = toFiniteCoordinate(value);
  return lat !== null && lat >= -90 && lat <= 90;
}

/** Longitude must be a finite number in [-180, 180]. */
export function isValidLongitude(value) {
  const lng = toFiniteCoordinate(value);
  return lng !== null && lng >= -180 && lng <= 180;
}

/**
 * Returns {lat, lng} only when both coordinates exist and are in range.
 * Accepts {lat, lng} or a GeoJSON Point {coordinates: [lng, lat]}.
 * Does not invent a location when the input is missing or invalid.
 * @param {unknown} location
 * @returns {{lat: number, lng: number}|null}
 */
export function normalizeCoords(location) {
  if (location == null || typeof location !== 'object') return null;

  const lat = toFiniteCoordinate(location.lat);
  const lng = toFiniteCoordinate(location.lng);
  if (isValidLatitude(lat) && isValidLongitude(lng)) {
    return { lat, lng };
  }

  const coordinates = location.coordinates;
  if (Array.isArray(coordinates) && coordinates.length >= 2) {
    const geoLng = toFiniteCoordinate(coordinates[0]);
    const geoLat = toFiniteCoordinate(coordinates[1]);
    if (isValidLatitude(geoLat) && isValidLongitude(geoLng)) {
      return { lat: geoLat, lng: geoLng };
    }
  }

  return null;
}

/**
 * Prefer a valid {lat, lng} from the flat coordinate object, then a GeoJSON point.
 * If neither is valid, return the original value so the map can tell a location
 * was supplied but its coordinates are missing.
 */
export function resolveMapCoords(primary, alternate) {
  return normalizeCoords(primary) || normalizeCoords(alternate) || primary || alternate || null;
}

/**
 * Calculates the great-circle distance between two points on the Earth's surface
 * using the Haversine formula.
 * 
 * @param {{lat: number, lng: number}} point1
 * @param {{lat: number, lng: number}} point2
 * @returns {number} Distance in kilometers, rounded to 1 decimal place.
 */
export function calculateDistance(point1, point2) {
  const start = normalizeCoords(point1);
  const end = normalizeCoords(point2);
  if (!start || !end) {
    return 0;
  }

  const R = 6371; // Earth's radius in kilometers
  const dLat = ((end.lat - start.lat) * Math.PI) / 180;
  const dLng = ((end.lng - start.lng) * Math.PI) / 180;
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((start.lat * Math.PI) / 180) *
      Math.cos((end.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
      
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;
  
  return parseFloat(distance.toFixed(1));
}
