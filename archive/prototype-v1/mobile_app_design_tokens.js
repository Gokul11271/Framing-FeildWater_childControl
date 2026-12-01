// FarmWater 360 - Design System Tokens & Style Guide
// Derived from User Reference Mockups (media_1796060219395_f0ce6933.jpg & media_1796060235052_2407da0a.jpg)

export const FarmWaterColors = {
  // Brand Backgrounds & Surfaces
  canvas: '#F4F7F2',              // Soft ivory-sage outdoor daylight background
  cardBg: '#FFFFFF',              // Pure white elevated cards
  cardAltBg: '#FAFBF8',           // Subtle tinted card background
  bannerPeach: '#FDEED9',         // Warm sun/weather banner tint (from reference screen 2)
  bannerGreen: '#E2F1E4',         // Soft pastel green chip/status background
  
  // Brand Greens & Earth
  primaryGreen: '#1E4326',        // Deep forest agricultural green
  leafGreen: '#2D6A4F',           // Accent leaf green
  fieldSage: '#40916C',           // Lush crop sage
  goldenHarvest: '#E8A546',       // Warm harvest yellow/orange
  waterBlue: '#2A7FBA',           // Restrained pure water blue
  
  // High-Contrast Daylight Text
  textPrimary: '#122017',         // Deep obsidian green-black (WCAG AAA readability)
  textSecondary: '#55655B',       // Muted earthy grey-green
  textTertiary: '#88988E',        // Hint text
  
  // Functional Status Badges
  statusGoodBg: '#E7F7ED',
  statusGoodText: '#186A3B',
  statusWarningBg: '#FEF6E9',
  statusWarningText: '#B9770E',
  statusDangerBg: '#FDEAE8',
  statusDangerText: '#C0392B',
  
  // Reference Floating UI
  mapOverlayBg: 'rgba(255, 255, 255, 0.94)',
  fabOrange: '#FF6F3C',           // Floating action button orange from map screen
  polygonStroke: '#E5A93C',       // Golden field boundary stroke from reference map
  polygonFill: 'rgba(229, 169, 60, 0.28)'
};

export const FarmWaterTypography = {
  fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  heading1: { fontSize: '24px', fontWeight: '800', lineHeight: '30px' },
  heading2: { fontSize: '19px', fontWeight: '700', lineHeight: '25px' },
  heading3: { fontSize: '16px', fontWeight: '700', lineHeight: '22px' },
  bodyLarge: { fontSize: '15px', fontWeight: '500', lineHeight: '22px' },
  bodyMedium: { fontSize: '13px', fontWeight: '500', lineHeight: '18px' },
  badge: { fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' },
  metricValue: { fontSize: '28px', fontWeight: '800', lineHeight: '32px' },
  metricUnit: { fontSize: '13px', fontWeight: '600' }
};
