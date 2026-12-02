/*
 * SVG icon set (no emoji anywhere in the app).
 * Line icons: 24x24, stroke = currentColor. Geometry adapted from Lucide (ISC licence).
 * Crop icons: 48x48 coloured illustrations drawn for FarmWater 360.
 */
(function () {
  const L = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "arrow-left": '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    "chevron-right": '<path d="m9 6 6 6-6 6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    droplet: '<path d="M12 2.7s-6.5 7-6.5 11.8a6.5 6.5 0 0 0 13 0C18.5 9.7 12 2.7 12 2.7Z"/>',
    droplets: '<path d="M7 16.3c2.2 0 4-1.8 4-4 0-1.2-.6-2.3-1.8-3.3S7.3 6.6 7 5.3c-.3 1.3-1 2.6-2.2 3.6S3 11.1 3 12.3c0 2.2 1.8 4 4 4Z"/><path d="M12.6 6.6A11 11 0 0 0 14 3.5c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 0 1-11.9 5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
    "cloud-sun": '<path d="M12 2v2M4.9 4.9l1.4 1.4M20 12h2M19.1 4.9l-1.4 1.4"/><path d="M15.9 13A4 4 0 0 0 8.1 11"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
    "cloud-rain": '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6M8 14v6M12 16v6"/>',
    "cloud-drizzle": '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M8 19v1M8 14v1M16 19v1M16 14v1M12 21v1M12 16v1"/>',
    "cloud-lightning": '<path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2 8.5"/><path d="m13 12-3 5h4l-3 5"/>',
    "cloud-fog": '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 17H7M17 21H9"/>',
    thermometer: '<path d="M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    wind: '<path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    timer: '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
    play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z" fill="currentColor"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/>',
    "phone-call": '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/><path d="M14.1 2a8 8 0 0 1 7.9 7.9M14.1 6A4 4 0 0 1 18 9.9"/>',
    "phone-off": '<path d="M10.7 13.3a16 16 0 0 0 3.3 2.5l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-3.3-2.7M5.3 15.3A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8"/><path d="M22 2 2 22"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 7 0 0 1 16 0v1"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
    sprout: '<path d="M7 20h10M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8Z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2Z"/>',
    soil: '<path d="M3 14h18M3 18h18M5 22h14"/><path d="M12 14V8"/><path d="M12 10c0-3 2-5 5-5 0 3-2 5-5 5ZM12 11c0-2.4-1.6-4-4-4 0 2.4 1.6 4 4 4Z"/>',
    language: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
    "wifi-off": '<path d="M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.8M22 8.8a15 15 0 0 0-11.3-3.7M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.3-1.6M2 2l20 20"/>',
    "cloud-check": '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/><path d="m9 14 2 2 4-4"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    pencil: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    polygon: '<path d="M5 8 12 3l7 5-2.5 11h-9Z"/><circle cx="12" cy="3" r="1.6" fill="currentColor"/><circle cx="5" cy="8" r="1.6" fill="currentColor"/><circle cx="19" cy="8" r="1.6" fill="currentColor"/><circle cx="7.5" cy="19" r="1.6" fill="currentColor"/><circle cx="16.5" cy="19" r="1.6" fill="currentColor"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0Z"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9Z"/>',
    landmark: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2 20 7H4z"/>',
    sparkle: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.2Z"/>',
    keypad: '<circle cx="6" cy="5" r="1.4"/><circle cx="12" cy="5" r="1.4"/><circle cx="18" cy="5" r="1.4"/><circle cx="6" cy="11" r="1.4"/><circle cx="12" cy="11" r="1.4"/><circle cx="18" cy="11" r="1.4"/><circle cx="6" cy="17" r="1.4"/><circle cx="12" cy="17" r="1.4"/><circle cx="18" cy="17" r="1.4"/><circle cx="12" cy="22" r="1.2"/>',
    lock: '<rect x="4" y="11" width="16" height="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    waves: '<path d="M2 6c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M2 12c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M2 18c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/><path d="M8 9h8M8 13h5"/>',
    "log-in": '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    "log-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  };

  // Coloured crop illustrations (48x48)
  const CROPS = {
    paddy:
      '<path d="M24 44V14" stroke="#2e7d32" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M24 44c-2-10-8-16-15-18M24 44c2-10 8-16 15-18" stroke="#43a047" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      '<g fill="#e0a526"><ellipse cx="24" cy="8" rx="2.6" ry="4"/><ellipse cx="19" cy="13" rx="2.4" ry="3.6" transform="rotate(-30 19 13)"/><ellipse cx="29" cy="13" rx="2.4" ry="3.6" transform="rotate(30 29 13)"/><ellipse cx="18" cy="20" rx="2.4" ry="3.6" transform="rotate(-35 18 20)"/><ellipse cx="30" cy="20" rx="2.4" ry="3.6" transform="rotate(35 30 20)"/></g>',
    sugarcane:
      '<g stroke-linecap="round"><path d="M17 45V8" stroke="#7cb342" stroke-width="5"/><path d="M28 45V4" stroke="#8bc34a" stroke-width="5"/></g>' +
      '<g stroke="#558b2f" stroke-width="2"><path d="M14.5 18h5M14.5 30h5M25.5 14h5M25.5 26h5M25.5 38h5"/></g>' +
      '<path d="M28 10c5-4 10-4 14-2M17 12c-4-4-9-5-13-3" stroke="#43a047" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    banana:
      '<path d="M10 14c2 14 12 24 28 22 2 0 3-2 1-3-12-2-19-9-23-21-1-2-6-1-6 2Z" fill="#fdd835" stroke="#f9a825" stroke-width="1.6"/>' +
      '<path d="M15 12c3 12 10 19 22 21" stroke="#f9a825" stroke-width="1.4" fill="none"/>' +
      '<path d="M10 14 8 9" stroke="#6d4c41" stroke-width="2.6" stroke-linecap="round"/>',
    groundnut:
      '<path d="M17 8c6-4 14 0 13 7-1 4-3 5-2 9s5 6 3 13c-2 6-11 8-16 3s-3-10-1-14-4-7-2-12c1-3 3-5 5-6Z" fill="#d7a86e" stroke="#a1764a" stroke-width="1.6"/>' +
      '<g stroke="#a1764a" stroke-width="1.2" fill="none" opacity=".8"><path d="M16 14c3 1 7 1 10-1M15 32c4 1 9 1 12-1M18 39c3 0 6 0 8-1"/></g>',
    maize:
      '<path d="M24 6c6 0 9 9 9 19s-4 17-9 17-9-7-9-17 3-19 9-19Z" fill="#fbc02d" stroke="#f9a825" stroke-width="1.4"/>' +
      '<g fill="#f57f17" opacity=".55"><circle cx="21" cy="14" r="1.6"/><circle cx="27" cy="14" r="1.6"/><circle cx="24" cy="19" r="1.6"/><circle cx="20" cy="24" r="1.6"/><circle cx="28" cy="24" r="1.6"/><circle cx="24" cy="29" r="1.6"/><circle cx="21" cy="34" r="1.6"/><circle cx="27" cy="34" r="1.6"/></g>' +
      '<path d="M24 44c-8-2-13-10-14-20 4 6 8 9 12 10M24 44c8-2 13-10 14-20-4 6-8 9-12 10" fill="#66bb6a" stroke="#388e3c" stroke-width="1.4"/>',
    cotton:
      '<path d="M24 44V30M24 36l-7 4M24 36l7 4" stroke="#6d4c41" stroke-width="2.4" stroke-linecap="round"/>' +
      '<g fill="#fff" stroke="#b0bec5" stroke-width="1.4"><circle cx="17" cy="20" r="7"/><circle cx="31" cy="20" r="7"/><circle cx="24" cy="13" r="7.5"/><circle cx="24" cy="24" r="7"/></g>' +
      '<path d="M15 29c3-2 6-2 9 0 3-2 6-2 9 0" stroke="#8d6e63" stroke-width="2" fill="none" stroke-linecap="round"/>',
    tomato:
      '<circle cx="24" cy="27" r="16" fill="#e53935" stroke="#c62828" stroke-width="1.6"/>' +
      '<ellipse cx="18" cy="21" rx="4" ry="2.6" fill="#fff" opacity=".35" transform="rotate(-30 18 21)"/>' +
      '<path d="M24 12l3 4 5-1-3 4 4 3-5 0-1 4-3-4-3 4-1-4-5 0 4-3-3-4 5 1Z" fill="#43a047" stroke="#2e7d32" stroke-width="1" stroke-linejoin="round"/>' +
      '<path d="M24 12V6" stroke="#2e7d32" stroke-width="2.4" stroke-linecap="round"/>',
  };

  function icon(name, cls) {
    const body = L[name] || L.info;
    return '<svg class="i ' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + "</svg>";
  }

  function cropIcon(id, cls) {
    const generic = '<circle cx="24" cy="24" r="20" fill="#e3f2dd"/><path d="M24 38V22" stroke="#2e7d32" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M24 26c-7 0-11-5-11-11 7 0 11 4 11 11ZM24 22c0-7 4-11 11-11 0 7-4 11-11 11Z" fill="#43a047"/>';
    return '<svg class="crop-ic ' + (cls || "") + '" viewBox="0 0 48 48" aria-hidden="true">' + (CROPS[id] || generic) + "</svg>";
  }

  const LOGO_IMG = '<img class="logo-mark logo-img" src="assets/logo.png" alt="">';
  const LOGO_OLD =
    '<svg class="logo-mark" viewBox="0 0 64 64" aria-hidden="true">' +
        '<path d="M32 4s-17 18-17 31a17 17 0 0 0 34 0C49 22 32 4 32 4Z" fill="#29a3e8"/>' +
    '<path d="M32 55c-9-3-13-11-11-20 8 1 13 7 13 15" fill="#7cb342"/>' +
    '<path d="M33 51c1-9 6-15 14-17 1 9-4 16-14 17Z" fill="#2e7d32"/>' +
    '<path d="M25 24c2-4 5-7 7-9" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/></svg>';

  // Weather code (WMO) -> icon + label key
  function weatherIcon(code) {
    if (code == null) return "cloud";
    if (code === 0) return "sun";
    if (code <= 2) return "cloud-sun";
    if (code === 3) return "cloud";
    if (code === 45 || code === 48) return "cloud-fog";
    if (code >= 51 && code <= 57) return "cloud-drizzle";
    if (code >= 95) return "cloud-lightning";
    return "cloud-rain";
  }
  function weatherLabelKey(code) {
    if (code == null) return "wx_unknown";
    if (code === 0) return "wx_clear";
    if (code <= 2) return "wx_partly";
    if (code === 3) return "wx_cloudy";
    if (code === 45 || code === 48) return "wx_fog";
    if (code >= 51 && code <= 57) return "wx_drizzle";
    if (code >= 95) return "wx_storm";
    if (code >= 80) return "wx_showers";
    return "wx_rain";
  }

  FW.icon = icon;
  FW.cropIcon = cropIcon;
  FW.LOGO = LOGO_IMG;
  FW.weatherIcon = weatherIcon;
  FW.weatherLabelKey = weatherLabelKey;
})();
