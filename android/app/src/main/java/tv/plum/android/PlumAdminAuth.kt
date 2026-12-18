package tv.plum.android

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Verifies a PLUM TV administrator against the same Supabase auth and role
 * check used by the web admin. Credentials and access tokens are not persisted.
 */
object PlumAdminAuth {
    private const val BASE_URL = "https://c--f2a1394e-3c00-41e5-99bf-64e814a384ce-prod.lovable.cloud"
    private const val PUBLIC_KEY = "sb_publishable_IlFaY0JUB0wVKLJXRztNlA_ePlx1Lov"

    fun signInAndVerify(email: String, password: String): Boolean =
        signInAndGetAccessToken(email, password).isNotBlank()

    fun signInAndGetAccessToken(email: String, password: String): String {
        require(email.isNotBlank() && password.isNotBlank()) { "Enter your administrator email and password." }
        val auth = request(
            "$BASE_URL/auth/v1/token?grant_type=password",
            JSONObject().put("email", email.trim()).put("password", password),
            null
        )
        val token = auth.optString("access_token")
        val userId = auth.optJSONObject("user")?.optString("id").orEmpty()
        if (token.isBlank() || userId.isBlank()) error("Sign-in did not return a valid session.")

        val roleResponse = request(
            "$BASE_URL/rest/v1/rpc/has_role",
            JSONObject().put("_user_id", userId).put("_role", "admin"),
            token
        )
        if (roleResponse.optString("result") != "true" && roleResponse.toString().trim() != "true") {
            error("This account does not have PLUM TV administrator access.")
        }
        return token
    }

    private fun request(url: String, payload: JSONObject, accessToken: String?): JSONObject {
        val connection = (URL(url).openConnection() as HttpURLConnection)
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15000
            connection.readTimeout = 20000
            connection.doOutput = true
            connection.setRequestProperty("apikey", PUBLIC_KEY)
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "application/json")
            if (accessToken != null) connection.setRequestProperty("Authorization", "Bearer $accessToken")
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = try {
                    JSONObject(body).optString("msg").ifBlank {
                        JSONObject(body).optString("message").ifBlank { "Authentication failed ($code)." }
                    }
                } catch (_: Exception) { "Authentication failed ($code)." }
                error(message)
            }
            return if (body.isBlank()) JSONObject() else {
                try { JSONObject(body) } catch (_: Exception) {
                    // The role RPC returns the bare JSON boolean true/false.
                    JSONObject().put("result", body.trim())
                }
            }
        } finally {
            connection.disconnect()
        }
    }
}