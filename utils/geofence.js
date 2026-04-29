// utils/geofence.js

// Haversine distance (meters)
export const getDistanceMeters = (a, b) => {
    if (!a || !b) return Infinity;
    const toRad = (x) => (x * Math.PI) / 180;
    const R = 6371000;

    const lat1 = toRad(Number(a.latitude));
    const lat2 = toRad(Number(b.latitude));
    const dLat = toRad(Number(b.latitude) - Number(a.latitude));
    const dLon = toRad(Number(b.longitude) - Number(a.longitude));

    const sinDLat = Math.sin(dLat / 2);
    const sinDLon = Math.sin(dLon / 2);

    const h =
        sinDLat * sinDLat +
        Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;

    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

// Ray casting point-in-polygon
// IMPORTANT: x = longitude, y = latitude
export const isPointInPolygon = (point, polygon) => {
    if (!point || !Array.isArray(polygon) || polygon.length < 3) return false;

    const x = Number(point.longitude);
    const y = Number(point.latitude);

    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = Number(polygon[i].longitude);
        const yi = Number(polygon[i].latitude);
        const xj = Number(polygon[j].longitude);
        const yj = Number(polygon[j].latitude);

        const intersect =
            (yi > y) !== (yj > y) &&
            x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0) + xi;

        if (intersect) inside = !inside;
    }
    return inside;
};
// Helper: Distance from point P to segment AB
// point = { latitude, longitude }
export const distToSegment = (p, a, b) => {
    const x = Number(p.longitude), y = Number(p.latitude);
    const x1 = Number(a.longitude), y1 = Number(a.latitude);
    const x2 = Number(b.longitude), y2 = Number(b.latitude);

    const A = x - x1;
    const B = y - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const len_sq = C * C + D * D;
    let param = -1;
    if (len_sq !== 0) param = dot / len_sq;

    let xx, yy;

    if (param < 0) {
        xx = x1; yy = y1;
    } else if (param > 1) {
        xx = x2; yy = y2;
    } else {
        xx = x1 + param * C;
        yy = y1 + param * D;
    }

    return getDistanceMeters(p, { latitude: yy, longitude: xx });
};

// Minimum distance from point P to any edge of a polygon
export const getMinDistToPolygon = (p, poly) => {
    let minDist = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const d = distToSegment(p, poly[j], poly[i]);
        if (d < minDist) minDist = d;
    }
    return minDist;
};

// Fix: Sort vertices angularly around centroid to prevent "bowtie" shapes
export const normalizeBoundary = (boundary) => {
    if (!Array.isArray(boundary)) return null;

    const poly = boundary
        .map((p) => ({
            latitude: Number(p.latitude),
            longitude: Number(p.longitude),
        }))
        .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));

    if (poly.length < 3) return null;

    // 1. Calculate centroid
    let centerLat = 0;
    let centerLng = 0;
    for (const p of poly) {
        centerLat += p.latitude;
        centerLng += p.longitude;
    }
    centerLat /= poly.length;
    centerLng /= poly.length;

    // 2. Sort by angle from centroid (atan2(y, x))
    // Note: Latitude is Y, Longitude is X
    poly.sort((a, b) => {
        const angA = Math.atan2(a.latitude - centerLat, a.longitude - centerLng);
        const angB = Math.atan2(b.latitude - centerLat, b.longitude - centerLng);
        return angA - angB;
    });

    return poly;
};

// boundary first, fallback to radius
export const computeGeofenceStatus = ({
    coords,              // { latitude, longitude }
    center,              // { latitude, longitude }
    radiusMeters = 20,
    boundary,
}) => {
    if (!coords || !center) {
        return { isInside: false, distance: Infinity, method: 'none' };
    }

    const boundaryNorm = normalizeBoundary(boundary);

    if (boundaryNorm) {
        const isInside = isPointInPolygon(coords, boundaryNorm);
        const distance = getDistanceMeters(coords, center); // optional debug/UI
        return { isInside, distance, method: 'polygon' };
    }

    const distance = getDistanceMeters(coords, center);
    const isInside = distance <= Number(radiusMeters || 20);
    return { isInside, distance, method: 'radius' };
};
