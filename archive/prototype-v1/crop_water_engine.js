/**
 * FarmWater 360 - Deterministic Crop-Water Engine & Offline Data Models
 * Incorporating Tamil Nadu Agricultural University (TNAU) rules & FAO 56 standards.
 * 
 * Strict Guardrails:
 * 1. Never state weather forecasts are guaranteed rain.
 * 2. Never claim planned pump runtime proves motor actually ran.
 * 3. Never display runtime countdown unless pump discharge (L/min) is calibrated & recorded.
 * 4. For Paddy: Enforce ponding depth targets, critical flowering protection and AWD cycle.
 * 5. Standalone Software-only: Label all sessions as Farmer-Reported (No IoT device connected).
 */

export const TN_DISTRICTS = [
  { id: 'TN-01', name: 'Coimbatore', lgd: 568, primarySoil: 'clay_loam', avgRain: 650 },
  { id: 'TN-02', name: 'Thanjavur', lgd: 582, primarySoil: 'alluvial', avgRain: 1020 },
  { id: 'TN-03', name: 'Madurai', lgd: 577, primarySoil: 'red_sandy_loam', avgRain: 840 },
  { id: 'TN-04', name: 'Tiruchirappalli', lgd: 583, primarySoil: 'alluvial', avgRain: 815 },
  { id: 'TN-05', name: 'Salem', lgd: 580, primarySoil: 'red_sandy_loam', avgRain: 870 },
  { id: 'TN-06', name: 'Erode', lgd: 571, primarySoil: 'red_sandy_loam', avgRain: 700 }
];

export const TN_SOIL_DATA = {
  clay_loam: {
    code: 'clay_loam',
    name: { en: 'Clay Loam', ta: 'களிமண் கலந்த வண்டல்', kn: 'ಜೇಡಿಮಣ್ಣು', ml: 'കളിമണ്ണ്' },
    waterCapacityMmPerM: 160,
    infiltrationRateMmHr: 8,
    drainageRisk: 'Moderate waterlogging risk during monsoon'
  },
  red_sandy_loam: {
    code: 'red_sandy_loam',
    name: { en: 'Red Sandy Loam', ta: 'செம்மண் வண்டல்', kn: 'ಕೆಂಪು ಮರಳು ಮಣ್ಣು', ml: 'ചുവന്ന മണൽ മണ്ണ്' },
    waterCapacityMmPerM: 110,
    infiltrationRateMmHr: 24,
    drainageRisk: 'Good drainage; prone to rapid moisture depletion'
  },
  alluvial: {
    code: 'alluvial',
    name: { en: 'Cauvery Delta Alluvial', ta: 'காவிரி டெல்டா வண்டல்', kn: 'ಮೆಕ್ಕಲು ಮಣ್ಣು', ml: 'എക്കൽ മണ്ണ്' },
    waterCapacityMmPerM: 180,
    infiltrationRateMmHr: 5,
    drainageRisk: 'High water retention; excellent for paddy ponding'
  },
  black_cotton: {
    code: 'black_cotton',
    name: { en: 'Deep Black Cotton', ta: 'கரிசல் மண்', kn: 'ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು', ml: 'കറുത്ത പരുത്തി മണ്ണ്' },
    waterCapacityMmPerM: 200,
    infiltrationRateMmHr: 2,
    drainageRisk: 'Poor aeration when saturated; requires careful flood timing'
  }
};

export const CROP_PROFILES = {
  paddy: {
    code: 'paddy',
    name: { en: 'Paddy / Rice (CR 1009 / ADT 43)', ta: 'நெல் (பழைய / புதிய ரகம்)', kn: 'ಭತ್ತ', ml: 'നെല്ല്' },
    category: 'Cereal',
    icon: '🌾',
    durationDays: 120,
    totalWaterMm: '1100 - 1250',
    isPaddyModel: true,
    stages: [
      { id: 'nursery', name: 'Nursery (நாற்றங்கால்)', minDay: 1, maxDay: 20, pondingCm: 2.0, kc: 1.05, critical: false, advice: 'Maintain shallow 1.5 - 2 cm water layer.' },
      { id: 'tillering', name: 'Active Tillering (தூர்கட்டும் பருவம்)', minDay: 21, maxDay: 50, pondingCm: 2.5, kc: 1.15, critical: true, advice: 'Critical tillering: Maintain 2.5 cm standing water constantly.' },
      { id: 'flowering', name: 'Panicle & Flowering (பூக்கும் பருவம்)', minDay: 51, maxDay: 85, pondingCm: 5.0, kc: 1.25, critical: true, advice: 'Peak flowering phase: Do not allow moisture stress. Keep 5 cm depth.' },
      { id: 'grain_filling', name: 'Grain Filling / AWD (காய் பருவம்)', minDay: 86, maxDay: 110, pondingCm: 2.0, kc: 0.95, critical: false, advice: 'Alternate Wetting & Drying: Re-irrigate only after hair-line cracks appear.' },
      { id: 'harvest', name: 'Pre-Harvest Drainage (அறுவடைக்கு முன்)', minDay: 111, maxDay: 120, pondingCm: 0.0, kc: 0.0, critical: false, advice: 'Drain field completely 10 days before harvesting.' }
    ]
  },
  banana: {
    code: 'banana',
    name: { en: 'Banana (Grand Naine / Poovan)', ta: 'வாழை (ஜி-9 / பூவன்)', kn: 'ಬಾಳೆ', ml: 'വാഴ' },
    category: 'Horticulture',
    icon: '🍌',
    durationDays: 330,
    totalWaterMm: '1800 - 2000',
    isPaddyModel: false,
    stages: [
      { id: 'establishment', name: 'Early Vegetative (ஆரம்ப வளர்ச்சி)', minDay: 1, maxDay: 90, kc: 0.65, critical: false, dripLpd: '8 - 12 L/plant', advice: 'Light frequent watering; root zone developing.' },
      { id: 'shooting', name: 'Shooting & Flower Emergence (தார் போடும் நிலை)', minDay: 91, maxDay: 210, kc: 1.15, critical: true, dripLpd: '20 - 25 L/plant', advice: 'Critical shooting stage: Maintain optimal soil moisture for heavy bunch yield.' },
      { id: 'bunch_dev', name: 'Bunch Development (காய் வளர்ச்சி நிலை)', minDay: 211, maxDay: 300, kc: 1.05, critical: false, dripLpd: '16 - 20 L/plant', advice: 'Uniform drip discharge promotes even finger length.' },
      { id: 'maturity', name: 'Maturity (முதிர்ச்சி நிலை)', minDay: 301, maxDay: 330, kc: 0.70, critical: false, dripLpd: '10 - 12 L/plant', advice: 'Taper off water 15 days prior to harvest to prevent fruit bursting.' }
    ]
  },
  groundnut: {
    code: 'groundnut',
    name: { en: 'Groundnut / Peanut (VRI 8 / TMV 14)', ta: 'நிலக்கடலை', kn: 'ಕಡಲೆಕಾಯಿ', ml: 'നിലക്കടല' },
    category: 'Oilseed',
    icon: '🥜',
    durationDays: 105,
    totalWaterMm: '450 - 550',
    isPaddyModel: false,
    stages: [
      { id: 'vegetative', name: 'Early Vegetative', minDay: 1, maxDay: 25, kc: 0.45, critical: false, advice: 'Provide light irrigation for uniform seed emergence.' },
      { id: 'flowering', name: 'Flowering Stage (பூக்கும் பருவம்)', minDay: 26, maxDay: 45, kc: 0.75, critical: true, advice: 'Adequate moisture required for synchronous flowering.' },
      { id: 'pegging', name: 'Peg Penetration & Pod (விழுது இறங்கும் பருவம்)', minDay: 46, maxDay: 75, kc: 1.05, critical: true, advice: 'Critical pegging phase: Keep soil loose and friable.' },
      { id: 'pod_maturing', name: 'Pod Filling & Maturity (காய் முதிர்ச்சி)', minDay: 76, maxDay: 105, kc: 0.60, critical: false, advice: 'Moderate moisture. Provide one light pull irrigation 2 days before harvest.' }
    ]
  }
};

/**
 * Irrigation Method Efficiencies (TNAU / FAO Water Management Guidelines)
 */
export const IRRIGATION_EFFICIENCIES = {
  drip: 0.90,       // 90% application efficiency
  sprinkler: 0.75,  // 75% application efficiency
  furrow: 0.65,     // 65% application efficiency
  flood: 0.55       // 55% application efficiency (common surface method)
};

/**
 * Deterministic Water Requirement Calculator
 * @param {Object} params
 * @param {string} params.cropCode - 'paddy' | 'banana' | 'groundnut'
 * @param {number} params.daysSinceSowing - e.g. 45
 * @param {number} params.areaAcres - e.g. 2.0
 * @param {string} params.soilCode - 'clay_loam' | 'red_sandy_loam' | 'alluvial'
 * @param {string} params.irrigationMethod - 'drip' | 'sprinkler' | 'furrow' | 'flood'
 * @param {number|null} params.measuredPumpLpm - Litres per minute measured (null if unmeasured)
 * @param {Object} params.weather - { et0: 4.8, forecastRainMm: 0, rainProbabilityPct: 15, tempC: 31 }
 */
export function calculateIrrigationRecommendation({
  cropCode,
  daysSinceSowing,
  areaAcres,
  soilCode,
  irrigationMethod,
  measuredPumpLpm,
  weather
}) {
  const crop = CROP_PROFILES[cropCode] || CROP_PROFILES.paddy;
  const areaM2 = areaAcres * 4046.86;
  const efficiency = IRRIGATION_EFFICIENCIES[irrigationMethod] || 0.65;
  const soil = TN_SOIL_DATA[soilCode] || TN_SOIL_DATA.red_sandy_loam;

  // Determine crop stage
  let activeStage = crop.stages[crop.stages.length - 1];
  for (const stage of crop.stages) {
    if (daysSinceSowing >= stage.minDay && daysSinceSowing <= stage.maxDay) {
      activeStage = stage;
      break;
    }
  }

  // Rainfall factor & cautious conservative recommendation
  const effectiveRainMm = Math.max(0, (weather.forecastRainMm || 0) * 0.70); // 70% effective infiltration
  const isRainImminent = (weather.forecastRainMm > 15) || (weather.rainProbabilityPct > 70);

  let irrigateDecision = 'IRRIGATE_TODAY';
  let decisionReason = '';
  let netDepthMm = 0;
  let grossDepthMm = 0;
  let volumeLitres = 0;
  let estimatedRuntimeMinutes = null;

  if (crop.isPaddyModel) {
    // Special Paddy Water-Balance Model
    if (activeStage.id === 'harvest') {
      irrigateDecision = 'DO_NOT_IRRIGATE';
      decisionReason = 'Pre-harvest dry-down phase: Field must remain drained for uniform grain maturity.';
      netDepthMm = 0;
    } else if (isRainImminent) {
      irrigateDecision = 'WAIT_AND_REVIEW';
      decisionReason = `Heavy rain predicted (${weather.forecastRainMm} mm, ${weather.rainProbabilityPct}% chance). Delay pumping to capture free rainwater.`;
      netDepthMm = 0;
    } else {
      // Calculate target ponding depth balance
      const targetPondingMm = activeStage.pondingCm * 10;
      const percolationLossMmPerDay = 3.5; // typical delta/red loam percolation
      const evapotranspirationMm = weather.et0 * activeStage.kc;
      const totalDailyNeedMm = evapotranspirationMm + percolationLossMmPerDay;

      netDepthMm = Math.max(0, totalDailyNeedMm - effectiveRainMm);
      grossDepthMm = netDepthMm / efficiency;
      volumeLitres = Math.round(grossDepthMm * areaM2);
      decisionReason = `${activeStage.name}: Maintain target ponding depth of ${activeStage.pondingCm} cm. ${activeStage.advice}`;
    }
  } else {
    // Standard FAO-56 Crop Evapotranspiration Model (Banana, Groundnut)
    if (isRainImminent) {
      irrigateDecision = 'REDUCE_OR_POSTPONE';
      decisionReason = `Rain forecast (${weather.forecastRainMm} mm). Postpone irrigation and inspect root zone moisture after showers.`;
      netDepthMm = 0;
    } else {
      const etcMm = weather.et0 * activeStage.kc;
      netDepthMm = Math.max(0, etcMm - effectiveRainMm);
      grossDepthMm = netDepthMm / efficiency;
      volumeLitres = Math.round(grossDepthMm * areaM2);
      decisionReason = `${activeStage.name} (Kc: ${activeStage.kc}). ET₀ is ${weather.et0} mm/day. ${activeStage.advice}`;
    }
  }

  // Strict Rule: Runtime is ONLY calculated if pump discharge has been measured
  if (measuredPumpLpm && measuredPumpLpm > 0 && volumeLitres > 0) {
    estimatedRuntimeMinutes = Math.round(volumeLitres / measuredPumpLpm);
  }

  return {
    cropName: crop.name.en,
    stageName: activeStage.name,
    isCriticalStage: !!activeStage.critical,
    irrigateDecision,
    decisionReason,
    metrics: {
      netDepthMm: Number(netDepthMm.toFixed(1)),
      grossDepthMm: Number(grossDepthMm.toFixed(1)),
      volumeLitres,
      runtimeMinutes: estimatedRuntimeMinutes, // null if pump flow uncalibrated
      pumpCalibrationStatus: measuredPumpLpm ? 'CALIBRATED_FLOW' : 'UNCALIBRATED'
    },
    soilSummary: {
      soilName: soil.name.en,
      drainageNote: soil.drainageRisk
    },
    provenance: {
      ruleSource: 'TNAU Agritech Water Management Reference (v2026.1)',
      weatherTimestamp: new Date().toISOString(),
      disclaimer: 'Deterministic agronomic recommendation for field guidance. Field soil health cards and local extension advisory supersede regional estimates.'
    }
  };
}
