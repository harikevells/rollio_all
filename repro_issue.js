// repro_issue.js
const isPointInPolygon = (point, polygon) => {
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

const boundary = [
    { latitude: 9.935124, longitude: 78.131412 }, // NE
    { latitude: 9.935067, longitude: 78.131392 }, // SE
    { latitude: 9.935142, longitude: 78.131257 }, // NW  <-- This order produces a crossover
    { latitude: 9.935069, longitude: 78.131268 }  // SW
];

// Calculate centroid (approx center of site)
const center = {
    latitude: (9.935124 + 9.935067 + 9.935142 + 9.935069) / 4,
    longitude: (78.131412 + 78.131392 + 78.131257 + 78.131268) / 4
};

console.log('Center:', center);
console.log('Is Center Inside (Original Order)?', isPointInPolygon(center, boundary));

// If we sort them by angle around center:
const sortedBoundary = [...boundary].sort((a, b) => {
    const angA = Math.atan2(a.latitude - center.latitude, a.longitude - center.longitude);
    const angB = Math.atan2(b.latitude - center.latitude, b.longitude - center.longitude);
    return angA - angB;
});

console.log('Is Center Inside (Sorted Order)?', isPointInPolygon(center, sortedBoundary));
