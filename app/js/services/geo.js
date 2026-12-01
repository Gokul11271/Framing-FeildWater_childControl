/* Live location, geodesic area, district lookup and place search. */
(function () {
  const R = 6378137, D2R = Math.PI / 180, SQM_PER_ACRE = 4046.86;

  function errCode(e) {
    if (!e) return "unavailable";
    if (e.code === 1) return "denied";
    if (e.code === 3) return "timeout";
    return "unavailable";
  }

  function current(opts) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject({ code: "unsupported" });
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        (e) => reject({ code: errCode(e) }),
        Object.assign({ enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }, opts || {})
      );
    });
  }

  /** Live position updates; returns a stop() function. */
  function watch(onPos, onErr) {
    if (!navigator.geolocation) { onErr && onErr({ code: "unsupported" }); return () => {}; }
    const id = navigator.geolocation.watchPosition(
      (p) => onPos({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => onErr && onErr({ code: errCode(e) }),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }

  /** Geodesic polygon area (same spherical formula Leaflet.draw uses). points: [{lat,lng}] */
  function areaSqm(points) {
    if (!points || points.length < 3) return 0;
    let a = 0;
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i], p2 = points[(i + 1) % points.length];
      a += (p2.lng - p1.lng) * D2R * (2 + Math.sin(p1.lat * D2R) + Math.sin(p2.lat * D2R));
    }
    return Math.abs((a * R * R) / 2);
  }
  const areaAcres = (points) => areaSqm(points) / SQM_PER_ACRE;

  function centroid(points) {
    const n = points.length;
    return { lat: points.reduce((s, p) => s + p.lat, 0) / n, lng: points.reduce((s, p) => s + p.lng, 0) / n };
  }

  function distanceKm(a, b) {
    const dLat = (b.lat - a.lat) * D2R, dLng = (b.lng - a.lng) * D2R;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }

  function nearestDistrict(lat, lng) {
    let best = null, bestD = Infinity;
    for (const d of FW.AGRONOMY.districts) {
      const km = distanceKm({ lat, lng }, d);
      if (km < bestD) { bestD = km; best = d; }
    }
    return best && bestD < 120 ? best : null;
  }

  const findDistrict = (name) => FW.AGRONOMY.districts.find((d) => d.name.toLowerCase() === String(name || "").toLowerCase()) || null;

  async function fetchJson(url, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms || 7000);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  /** Village / district names for a coordinate (OpenStreetMap Nominatim). */
  async function reverse(lat, lng) {
    const near = nearestDistrict(lat, lng);
    const out = { district: near ? near.name : "", village: "" };
    if (!navigator.onLine) return out;
    try {
      const j = await fetchJson("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=en&lat=" + lat + "&lon=" + lng);
      const a = j.address || {};
      out.village = a.village || a.hamlet || a.suburb || a.town || a.city || "";
      const dist = (a.state_district || a.county || "").replace(/ district$/i, "");
      if (!out.district && dist) out.district = dist;
    } catch (e) { /* offline or rate-limited: district from local table is enough */ }
    return out;
  }

  /** Search districts locally first, then villages/places online. */
  async function search(q) {
    q = (q || "").trim();
    if (q.length < 2) return [];
    const local = FW.AGRONOMY.districts
      .filter((d) => d.name.toLowerCase().includes(q.toLowerCase()))
      .map((d) => ({ name: d.name, sub: FW.t("district"), lat: d.lat, lng: d.lng, zoom: 11 }));
    if (!navigator.onLine) return local;
    try {
      const j = await fetchJson("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&accept-language=en&q=" + encodeURIComponent(q));
      const remote = j.map((r) => ({ name: r.name || r.display_name.split(",")[0], sub: r.display_name.split(",").slice(1, 3).join(",").trim(),
        lat: +r.lat, lng: +r.lon, zoom: 15 }));
      return local.concat(remote).slice(0, 8);
    } catch (e) { return local; }
  }

  function errorText(code) {
    return FW.t({ denied: "loc_denied", timeout: "loc_timeout", unsupported: "loc_unsupported" }[code] || "loc_unavailable");
  }

  FW.geo = { current, watch, areaSqm, areaAcres, centroid, nearestDistrict, findDistrict, reverse, search, distanceKm, errorText, SQM_PER_ACRE };
})();
