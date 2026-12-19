package tv.plum.cloudzet

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

internal object CloudzetSync {
    private const val BASE_URL = "https://fraetryjwrsdvmxupxve.supabase.co"
    private const val API_KEY = "sb_publishable_jfJJbbYC2RK3iD5dMIooSA_0DGtf0oJ"
    private const val FUNCTION = "$BASE_URL/functions/v1/cloudzet-sync"

    @Synchronized
    fun connect(db: CloudzetDb, email: String, password: String) {
        val body = JSONObject().put("email", email).put("password", password)
        val result = request("$BASE_URL/auth/v1/token?grant_type=password", body, null)
        val access = result.optString("access_token")
        if (access.isBlank()) throw IOException("PLUM TV did not return a valid sign-in session.")
        // The relay verifies the administrator role before CloudZet saves any sync token.
        request(FUNCTION, JSONObject().put("action", "snapshot"), access)
        saveTokens(db, result)
    }

    @Synchronized
    fun sync(db: CloudzetDb): String {
        var credentials = db.syncCredentials() ?: throw IOException("Connect your PLUM TV administrator account first.")
        if (credentials.third <= System.currentTimeMillis() / 1000 + 60) {
            val refreshed = request("$BASE_URL/auth/v1/token?grant_type=refresh_token",
                JSONObject().put("refresh_token", credentials.second), null)
            saveTokens(db, refreshed)
            credentials = db.syncCredentials() ?: throw IOException("Could not refresh the sync session.")
        }
        val access = credentials.first
        val pending = db.pendingSyncEvents(100)
        var pushed = 0
        if (pending.isNotEmpty()) {
            val events = JSONArray()
            pending.forEach { e ->
                events.put(JSONObject()
                    .put("eventId", e.eventId)
                    .put("collection", e.kind)
                    .put("recordId", e.recordId)
                    .put("operation", e.operation)
                    .put("payload", e.payload))
            }
            try {
                val result = request(FUNCTION, JSONObject()
                    .put("action", "push")
                    .put("deviceId", db.deviceId())
                    .put("events", events), access)
                val accepted = result.optJSONArray("accepted") ?: JSONArray()
                val ids = mutableListOf<String>()
                for (i in 0 until accepted.length()) ids.add(accepted.getString(i))
                db.markSyncEventsSent(ids)
                pushed = ids.size
            } catch (e: Exception) {
                db.markSyncFailure(pending.map { it.eventId }, e.message ?: "Sync upload failed")
                throw e
            }
        }
        val cursor = try { JSONObject(db.syncCursor()) } catch (_: Exception) {
            JSONObject().put("createdAt", db.syncCursor()).put("eventId", "00000000-0000-0000-0000-000000000000")
        }
        val pull = request(FUNCTION, JSONObject()
            .put("action", "pull")
            .put("cursor", cursor)
            .put("limit", 200), access)
        val events = pull.optJSONArray("events") ?: JSONArray()
        val received = db.applyRemoteEvents(events)
        val nextCursor = pull.optJSONObject("nextCursor")
        if (nextCursor != null) db.saveSyncCursor(nextCursor.toString())
        var snapshotMessage = "PLUM TV live records not refreshed."
        try {
            val snapshot = request(FUNCTION, JSONObject().put("action", "snapshot"), access)
            val refreshedAt = snapshot.optString("generatedAt")
            val groups = listOf(
                Triple("content", snapshot.optJSONArray("content") ?: JSONArray(), "title"),
                Triple("accounts", snapshot.optJSONArray("accounts") ?: JSONArray(), "email"),
                Triple("subscriptions", snapshot.optJSONArray("subscriptions") ?: JSONArray(), "user_email")
            )
            var snapshotCount = 0
            groups.forEach { group ->
                val (kind, items, titleKey) = group
                for (i in 0 until items.length()) {
                    val item = items.getJSONObject(i)
                    val remoteId = item.optString("id")
                    if (remoteId.isBlank()) continue
                    val title = item.optString(titleKey).ifBlank {
                        if (kind == "subscriptions") item.optString("plan_name") else remoteId
                    }
                    val displayTitle = if (kind == "subscriptions") {
                        title + " · " + item.optString("plan_name")
                    } else title
                    db.savePlumSnapshot(kind, remoteId, displayTitle, item.toString(),
                        item.optString("updated_at").ifBlank { refreshedAt })
                    snapshotCount++
                }
            }
            db.saveSnapshotRefreshedAt(refreshedAt)
            snapshotMessage = "Refreshed $snapshotCount PLUM TV live record(s)."
        } catch (e: Exception) {
            snapshotMessage = "Live-data refresh unavailable; local and queued data are safe."
        }
        return "Sync complete. Sent $pushed change(s); received $received change(s). $snapshotMessage"
    }

    private fun saveTokens(db: CloudzetDb, result: JSONObject) {
        val access = result.optString("access_token")
        val refresh = result.optString("refresh_token")
        val expires = result.optLong("expires_in", 3600)
        if (access.isBlank() || refresh.isBlank()) throw IOException("PLUM TV did not return a valid sync session.")
        db.saveSyncCredentials(access, refresh, System.currentTimeMillis() / 1000 + expires)
    }

    private fun request(endpoint: String, body: JSONObject, bearer: String?): JSONObject {
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 20000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("apikey", API_KEY)
            if (!bearer.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $bearer")
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = try { JSONObject(response).optString("msg").ifBlank { JSONObject(response).optString("error") } } catch (_: Exception) { "" }
                throw IOException(message.ifBlank { "Sync service returned HTTP $code." })
            }
            return JSONObject(response)
        } finally {
            connection.disconnect()
        }
    }
}
