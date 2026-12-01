package com.farmwater360.app.data

import androidx.room.Entity
import androidx.room.PrimaryKey

/**
 * Step 1 & 2: Farm and Field Entity with Acreage, Polygon, and Soil properties.
 */
@Entity(tableName = "fields")
data class FieldEntity(
    @PrimaryKey val id: String,
    val farmName: String,
    val fieldName: String,
    val district: String,
    val block: String,
    val village: String,
    val areaAcres: Double,
    val polygonGeoJson: String,
    val soilType: String,
    val soilHealthCardPh: Double?,
    val soilHealthCardOc: Double?,
    val farmerPhone: String,
    val familyManagerPhone: String?
)

/**
 * Step 3: Crop Cycle and Planting information
 */
@Entity(tableName = "crop_cycles")
data class CropCycleEntity(
    @PrimaryKey val id: String,
    val fieldId: String,
    val cropCode: String,      // "paddy", "banana", "groundnut"
    val variety: String,       // "CR 1009", "Grand Naine", "VRI 8"
    val sowingDateEpochMs: Long,
    val growthStage: String,
    val irrigationMethod: String, // "flood", "drip", "sprinkler"
    val measuredPumpLpm: Double?  // Litres per minute measured flow
)

/**
 * Step 4 & 5: Smart Water Recommendation Snapshot
 */
@Entity(tableName = "water_recommendations")
data class RecommendationEntity(
    @PrimaryKey val id: String,
    val fieldId: String,
    val dateEpochMs: Long,
    val decision: String,          // "IRRIGATE_TODAY", "WAIT_AND_REVIEW", "REDUCE_OR_POSTPONE", "DRAIN_FIELD"
    val netDepthMm: Double,
    val grossDepthMm: Double,
    val waterVolumeLitres: Long,
    val motorDurationMinutes: Int?, // NULL if pump flow is uncalibrated!
    val rainForecastMm: Double,
    val reason: String,
    val ruleSource: String
)

/**
 * Step 6 & 7: Irrigation Session & IVR Logs
 */
@Entity(tableName = "irrigation_sessions")
data class IrrigationSessionEntity(
    @PrimaryKey val sessionId: String,
    val fieldId: String,
    val scheduledStartEpochMs: Long,
    val actualStartEpochMs: Long?,
    val plannedDurationMinutes: Int,
    val motorState: String,         // "PLANNED", "FARMER_STARTED", "FARMER_CONFIRMED_OFF", "MISSED"
    val ivrCallStatus: String,      // "NOT_CALLED", "RINGING", "COMPLETED", "FAILED"
    val ivrDtmfResponse: String?,   // "1"=Motor Off, "2"=+10m, "3"=Repeat
    val familyNotified: Boolean
)
