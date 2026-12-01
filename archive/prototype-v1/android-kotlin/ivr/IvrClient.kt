package com.farmwater360.app.ivr

import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

data class TriggerCallRequest(
    val farmer_phone: String,
    val field_name: String,
    val language: String,
    val from_number: String = "6379912268"
)

data class TriggerCallResponse(
    val success: Boolean,
    val call_id: String,
    val call_sid: String?,
    val status: String,
    val message: String
)

data class CallLogItem(
    val call_id: String,
    val field_id: String,
    val farmer_phone: String,
    val status: String,
    val dtmf_response: String?,
    val created_at: String
)

interface FarmWaterIvrApi {
    @POST("/api/ivr/trigger-now")
    suspend fun triggerCall(@Body req: TriggerCallRequest): Response<TriggerCallResponse>

    @GET("/api/ivr/call-log/{fieldId}")
    suspend fun getCallLogs(@Path("fieldId") fieldId: String): Response<List<CallLogItem>>
}

object IvrClient {
    // Connects to local FastAPI IVR backend
    private const val BASE_URL = "http://10.0.2.2:8000/" // standard Android emulator localhost

    val api: FarmWaterIvrApi by lazy {
        Retrofit.Builder()
            .baseUrl(BASE_URL)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(FarmWaterIvrApi::class.java)
    }
}
