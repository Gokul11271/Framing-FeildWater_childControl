package com.farmwater360.app.domain

import kotlin.math.max
import kotlin.math.roundToInt

data class WeatherInput(
    val et0MmDay: Double,
    val forecastRainMm: Double,
    val rainProbabilityPct: Int,
    val tempC: Double
)

data class RecommendationOutput(
    val decision: String,
    val decisionReason: String,
    val grossDepthMm: Double,
    val totalVolumeLitres: Long,
    val motorRuntimeMinutes: Int?, // NULL if pump discharge uncalibrated
    val waterloggingRiskAlert: Boolean,
    val ruleProvenance: String
)

object TNAUWaterCalculator {

    private const val M2_PER_ACRE = 4046.86

    // Irrigation Method Efficiencies based on TNAU irrigation manual
    private val METHOD_EFFICIENCIES = mapOf(
        "drip" to 0.90,
        "sprinkler" to 0.75,
        "furrow" to 0.65,
        "flood" to 0.55
    )

    fun calculate(
        cropCode: String,
        variety: String,
        daysSinceSowing: Int,
        areaAcres: Double,
        soilType: String,
        irrigationMethod: String,
        measuredPumpLpm: Double?,
        weather: WeatherInput
    ): RecommendationOutput {
        val areaM2 = areaAcres * M2_PER_ACRE
        val efficiency = METHOD_EFFICIENCIES[irrigationMethod.lowercase()] ?: 0.60
        val effectiveRainMm = max(0.0, weather.forecastRainMm * 0.70)
        val rainImminent = (weather.forecastRainMm > 15.0) || (weather.rainProbabilityPct > 70)

        // Step 4 & 5: Special Water Balance per Crop
        if (cropCode.equals("paddy", ignoreCase = true)) {
            // TNAU Rice Water Management rules
            when {
                daysSinceSowing > 110 -> {
                    // Pre-harvest drainage rule
                    return RecommendationOutput(
                        decision = "DRAIN_FIELD",
                        decisionReason = "Pre-harvest dry-down: TNAU advises draining field completely 10 days before harvest for uniform grain maturity.",
                        grossDepthMm = 0.0,
                        totalVolumeLitres = 0L,
                        motorRuntimeMinutes = null,
                        waterloggingRiskAlert = false,
                        ruleProvenance = "TNAU Crop Production Guide (Rice AWD Guidelines)"
                    )
                }
                rainImminent -> {
                    return RecommendationOutput(
                        decision = "WAIT_AND_REVIEW",
                        decisionReason = "Substantial rainfall forecast (${weather.forecastRainMm} mm, ${weather.rainProbabilityPct}% chance). Delay pumping to capture rainwater in the field.",
                        grossDepthMm = 0.0,
                        totalVolumeLitres = 0L,
                        motorRuntimeMinutes = null,
                        waterloggingRiskAlert = true,
                        ruleProvenance = "TNAU Agrometeorological Advisory Standard"
                    )
                }
                else -> {
                    // Panicle/Tillering stages ponding target
                    val targetPondingMm = if (daysSinceSowing in 51..85) 50.0 else 25.0
                    val kc = if (daysSinceSowing in 51..85) 1.25 else 1.10
                    val dailyNeedMm = (weather.et0MmDay * kc) + 3.5 // ETc + percolation
                    val netDepthMm = max(0.0, dailyNeedMm - effectiveRainMm)
                    val grossDepthMm = netDepthMm / efficiency
                    val totalLitres = (grossDepthMm * areaM2).toLong()

                    val runtimeMin = if (measuredPumpLpm != null && measuredPumpLpm > 0) {
                        (totalLitres / measuredPumpLpm).roundToInt()
                    } else null

                    return RecommendationOutput(
                        decision = "IRRIGATE_TODAY",
                        decisionReason = "Paddy stage (Day $daysSinceSowing). Maintain ${(targetPondingMm/10)} cm ponding depth. Do not allow moisture stress.",
                        grossDepthMm = (grossDepthMm * 10).roundToInt() / 10.0,
                        totalVolumeLitres = totalLitres,
                        motorRuntimeMinutes = runtimeMin,
                        waterloggingRiskAlert = false,
                        ruleProvenance = "TNAU Agritech Water Requirements of Agricultural Crops"
                    )
                }
            }
        } else {
            // Non-Paddy (Banana, Groundnut) FAO-56 Crop ETc calculation
            if (rainImminent) {
                return RecommendationOutput(
                    decision = "REDUCE_OR_POSTPONE",
                    decisionReason = "Rainfall predicted (${weather.forecastRainMm} mm). Postpone irrigation and inspect root zone moisture after rain.",
                    grossDepthMm = 0.0,
                    totalVolumeLitres = 0L,
                    motorRuntimeMinutes = null,
                    waterloggingRiskAlert = false,
                    ruleProvenance = "TNAU Horticultural Crop Guidelines"
                )
            } else {
                val kc = if (cropCode.equals("banana", ignoreCase = true)) 1.15 else 0.85
                val etcMm = weather.et0MmDay * kc
                val netDepthMm = max(0.0, etcMm - effectiveRainMm)
                val grossDepthMm = netDepthMm / efficiency
                val totalLitres = (grossDepthMm * areaM2).toLong()

                val runtimeMin = if (measuredPumpLpm != null && measuredPumpLpm > 0) {
                    (totalLitres / measuredPumpLpm).roundToInt()
                } else null

                return RecommendationOutput(
                    decision = "IRRIGATE_TODAY",
                    decisionReason = "$cropCode (Day $daysSinceSowing, Kc $kc). Optimal soil water replenishment.",
                    grossDepthMm = (grossDepthMm * 10).roundToInt() / 10.0,
                    totalVolumeLitres = totalLitres,
                    motorRuntimeMinutes = runtimeMin,
                    waterloggingRiskAlert = false,
                    ruleProvenance = "FAO-56 & TNAU Precision Irrigation Manual"
                )
            }
        }
    }
}
