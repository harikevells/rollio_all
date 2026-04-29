// verify_fix_logic.js
// This script simulates the logic now present in utils/geofence.js

const normalizeBoundary = (boundary) => {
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

    // 2. Sort by angle from centroid
    poly.sort((a, b) => {
        const angA = Math.atan2(a.latitude - centerLat, a.longitude - centerLng);
        const angB = Math.atan2(b.latitude - centerLat, b.longitude - centerLng);
        return angA - angB;
    });

    return poly;
};

const isPointInPolygon = (point, polygon) => {
    // Standard ray-casting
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

// The problematic "bowtie" boundary from user data
const boundary = [
    { latitude: 9.935124, longitude: 78.131412 }, // NE
    { latitude: 9.935067, longitude: 78.131392 }, // SE
    { latitude: 9.935142, longitude: 78.131257 }, // NW  <-- Out of order
    { latitude: 9.935069, longitude: 78.131268 }  // SW
];

// Calculated centroid
const center = {
    latitude: (9.935124 + 9.935067 + 9.935142 + 9.935069) / 4,
    longitude: (78.131412 + 78.131392 + 78.131257 + 78.131268) / 4
};

console.log('Testing with Original (Unsorted) - for reference:');
console.log('Is Inside:', isPointInPolygon(center, boundary)); // Should be false (wrong)

const normalized = normalizeBoundary(boundary);
console.log('\nTesting with Normalized (Sorted):');
console.log('Is Inside:', isPointInPolygon(center, normalized)); // Should be true (fixed)
