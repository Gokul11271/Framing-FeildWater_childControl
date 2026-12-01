"""
Tamil Nadu Government & ICAR/TNAU Open Agronomy Rules and Datasets for FarmWater 360.
References:
- TNAU Agritech Portal: Water Requirements of Agricultural Crops (Rice, Banana, Groundnut)
- TNAU Crop Production Guides & Expert Systems
- Government of Tamil Nadu Soil Atlas (TNAU/Agrisnet)
- Ministry of Panchayati Raj / LGD Tamil Nadu District Codes
- IMD Agro-Meteorological Advisory (AAS) Standards
"""

# Tamil Nadu Agricultural University (TNAU) Validated Baseline Datasets
TN_GOV_DISTRICTS = [
    {"code": "TN-01", "name": "Coimbatore", "lgd_code": 568, "primary_soil": "Red loamy / Black cotton", "avg_rainfall_mm": 650},
    {"code": "TN-02", "name": "Thanjavur", "lgd_code": 582, "primary_soil": "Alluvial / Coastal clay", "avg_rainfall_mm": 1020},
    {"code": "TN-03", "name": "Madurai", "lgd_code": 577, "primary_soil": "Red sandy / Clay loam", "avg_rainfall_mm": 840},
    {"code": "TN-04", "name": "Tiruchirappalli", "lgd_code": 583, "primary_soil": "Alluvial / Red loam", "avg_rainfall_mm": 815},
    {"code": "TN-05", "name": "Salem", "lgd_code": 580, "primary_soil": "Red gravelly / Sandy clay", "avg_rainfall_mm": 870},
    {"code": "TN-06", "name": "Erode", "lgd_code": 571, "primary_soil": "Red sandy loam", "avg_rainfall_mm": 700},
    {"code": "TN-07", "name": "Dindigul", "lgd_code": 570, "primary_soil": "Red loam / Calcareous", "avg_rainfall_mm": 820},
    {"code": "TN-08", "name": "Tirunelveli", "lgd_code": 585, "primary_soil": "Red sandy / Black clay", "avg_rainfall_mm": 780}
]

# TNAU Soil Atlas Classifications & Properties
TN_SOIL_CLASSES = {
    "clay_loam": {
        "name_en": "Clay Loam",
        "name_ta": "களிமண் கலந்த வண்டல் மண்",
        "name_kn": "ಜೇಡಿಮಣ್ಣಿನ ಮಣ್ಣು",
        "name_ml": "കളിമണ്ണ്",
        "water_retention_capacity": "High",
        "available_water_capacity_mm_per_m": 160,
        "infiltration_rate_mm_hr": 8,
        "drainage_risk": "Moderate waterlogging in heavy downpours"
    },
    "red_sandy_loam": {
        "name_en": "Red Sandy Loam",
        "name_ta": "செம்மண் வண்டல்",
        "name_kn": "ಕೆಂಪು ಮರಳು ಮಣ್ಣು",
        "name_ml": "ചുവന്ന മണൽ മണ്ണ്",
        "water_retention_capacity": "Medium",
        "available_water_capacity_mm_per_m": 110,
        "infiltration_rate_mm_hr": 25,
        "drainage_risk": "Low waterlogging risk; rapid drainage"
    },
    "alluvial": {
        "name_en": "Cauvery Delta Alluvial",
        "name_ta": "காவிரி டெல்டா வண்டல் மண்",
        "name_kn": "ಮೆಕ್ಕಲು ಮಣ್ಣು",
        "name_ml": "എക്കൽ മണ്ണ്",
        "water_retention_capacity": "Very High",
        "available_water_capacity_mm_per_m": 180,
        "infiltration_rate_mm_hr": 5,
        "drainage_risk": "High ponding capability; ideal for paddy"
    },
    "black_cotton": {
        "name_en": "Deep Black Clay (Regur)",
        "name_ta": "கரிசல் மண்",
        "name_kn": "ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು",
        "name_ml": "കറുത്ത പരുത്തി മണ്ണ്",
        "water_retention_capacity": "Extreme",
        "available_water_capacity_mm_per_m": 200,
        "infiltration_rate_mm_hr": 2,
        "drainage_risk": "Severe swelling and poor aeration if over-irrigated"
    }
}

# TNAU Agritech Portal Crop Water Rules
# Paddy: Special ponding, critical tillering/panicle initiation, alternate wetting & drying (AWD)
TNAU_CROP_RULES = {
    "paddy": {
        "crop_code": "paddy",
        "crop_name_en": "Rice / Paddy",
        "crop_name_ta": "நெல்",
        "crop_name_kn": "ಭತ್ತ",
        "crop_name_ml": "നെല്ല്",
        "standard_duration_days": 120,
        "total_water_requirement_mm": "1100 - 1250",
        "is_paddy_model": True,
        "stages": [
            {
                "stage": "nursery",
                "days": "1 - 20",
                "ponding_depth_cm": 2.0,
                "advisory_en": "Keep shallow water layer of 1.5 - 2 cm.",
                "advisory_ta": "நாற்றங்காலில் 1.5 - 2 செ.மீ ஆழம் மட்டும் நீர் நிறுத்துங்கள்."
            },
            {
                "stage": "vegetative_tillering",
                "days": "21 - 50",
                "ponding_depth_cm": 2.5,
                "kc": 1.10,
                "critical": True,
                "advisory_en": "Critical tillering phase. Maintain 2.5 cm depth; do not allow drying.",
                "advisory_ta": "தூர்கட்டும் பருவம். 2.5 செ.மீ நீர் தொடர்ந்து தேவை; காயவிடக் கூடாது."
            },
            {
                "stage": "panicle_initiation_flowering",
                "days": "51 - 85",
                "ponding_depth_cm": 5.0,
                "kc": 1.25,
                "critical": True,
                "advisory_en": "Peak water demand during flowering. Maintain 5 cm standing water.",
                "advisory_ta": "பூக்கும் பருவம். மிக முக்கியமான நிலை. 5 செ.மீ நீர் தேங்க வேண்டும்."
            },
            {
                "stage": "grain_filling_ripening",
                "days": "86 - 110",
                "ponding_depth_cm": 2.0,
                "kc": 0.95,
                "advisory_en": "AWD (Alternate Wetting and Drying). Irrigate after hairline cracks form.",
                "advisory_ta": "நீர் பாய்ச்சி பின் காய்ந்து சிறு வெடிப்பு தோன்றிய பின் மீண்டும் நீர் பாய்ச்சவும்."
            },
            {
                "stage": "harvest_drainage",
                "days": "111 - 120",
                "ponding_depth_cm": 0.0,
                "kc": 0.0,
                "advisory_en": "Completely drain field 10 days before harvest for uniform ripening.",
                "advisory_ta": "அறுவடைக்கு 10 நாட்களுக்கு முன் வயலை முற்றிலும் வடிகட்டவும்."
            }
        ]
    },
    "banana": {
        "crop_code": "banana",
        "crop_name_en": "Banana (Grand Naine / Poovan)",
        "crop_name_ta": "வாழை",
        "crop_name_kn": "ಬಾಳೆ",
        "crop_name_ml": "വാഴ",
        "standard_duration_days": 330,
        "total_water_requirement_mm": "1800 - 2000",
        "is_paddy_model": False,
        "stages": [
            {
                "stage": "early_vegetative",
                "days": "1 - 90",
                "kc": 0.65,
                "drip_litres_per_plant_day": "8 - 12",
                "advisory_en": "Early rooting stage. Light, frequent watering is essential.",
                "advisory_ta": "ஆரம்ப வளர்ச்சி நிலை. மிதமான அளவு தொடர்ச்சியான நீர் பாசனம் தேவை."
            },
            {
                "stage": "shooting_flower_emergence",
                "days": "91 - 210",
                "kc": 1.15,
                "critical": True,
                "drip_litres_per_plant_day": "20 - 25",
                "advisory_en": "Critical shooting phase. Avoid water deficit to ensure bunch size.",
                "advisory_ta": "தார் போடும் நிலை. நீர் பற்றாக்குறை ஏற்பட்டால் குலை எடை குறையும்."
            },
            {
                "stage": "bunch_development",
                "days": "211 - 300",
                "kc": 1.05,
                "drip_litres_per_plant_day": "16 - 20",
                "advisory_en": "Regular drip moisture ensures uniform fruit filling.",
                "advisory_ta": "காய் பருக்கும் நிலை. சீரான சொட்டுநீர் பாசனம் வழங்கவும்."
            },
            {
                "stage": "maturity",
                "days": "301 - 330",
                "kc": 0.70,
                "drip_litres_per_plant_day": "10 - 12",
                "advisory_en": "Reduce water 15 days before harvest to avoid fruit splitting.",
                "advisory_ta": "அறுவடைக்கு முன் நீர் பாசனத்தை குறைக்கவும்."
            }
        ]
    },
    "groundnut": {
        "crop_code": "groundnut",
        "crop_name_en": "Groundnut (Peanut)",
        "crop_name_ta": "நிலக்கடலை",
        "crop_name_kn": "ಕಡಲೆಕಾಯಿ",
        "crop_name_ml": "നിലക്കടല",
        "standard_duration_days": 105,
        "total_water_requirement_mm": "450 - 550",
        "is_paddy_model": False,
        "stages": [
            {
                "stage": "flowering",
                "days": "20 - 40",
                "kc": 0.75,
                "critical": True,
                "advisory_en": "Flowering stage: Adequate moisture required for prolific flowers.",
                "advisory_ta": "பூக்கும் பருவம்: போதுமான ஈரப்பதம் அவசியம்."
            },
            {
                "stage": "peg_penetration_pod_development",
                "days": "41 - 70",
                "kc": 1.05,
                "critical": True,
                "advisory_en": "Critical pegging phase: Soil must be friable and moist for pegs to enter.",
                "advisory_ta": "விழுது இறங்கும் மற்றும் காய் பிடிக்கும் பருவம்: மண் மென்மையாக இருக்க நீர் அவசியம்."
            },
            {
                "stage": "pod_filling",
                "days": "71 - 95",
                "kc": 0.85,
                "advisory_en": "Pod development: Maintain moderate moisture; avoid excess soaking.",
                "advisory_ta": "காய் முதிர்ச்சி நிலை: மிதமான ஈரப்பதம் போதுமானது."
            },
            {
                "stage": "harvest",
                "days": "96 - 105",
                "kc": 0.50,
                "advisory_en": "Provide one light irrigation 2 days prior to pulling to facilitate easy harvest.",
                "advisory_ta": "செடி பிடுங்குவதற்கு 2 நாட்களுக்கு முன் லேசாக பாசனம் செய்யவும்."
            }
        ]
    }
}
