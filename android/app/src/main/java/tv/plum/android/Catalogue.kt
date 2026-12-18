package tv.plum.android

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class PlumTitle(
    val id: String,
    val title: String,
    val description: String,
    val category: String,
    val posterUrl: String?,
    val videoUrl: String?,
    val year: Int?,
    val featured: Boolean
)

object PlumCatalogue {
    private const val BASE_URL = "https://c--f2a1394e-3c00-41e5-99bf-64e814a384ce-prod.lovable.cloud"
    private const val PUBLIC_KEY = "sb_publishable_IlFaY0JUB0wVKLJXRztNlA_ePlx1Lov"

    fun loadTitles(): List<PlumTitle> {
        val connection = (URL("$BASE_URL/rest/v1/titles?select=id,title,description,category,poster_url,video_url,release_year,is_featured&is_published=eq.true&order=created_at.desc&limit=200").openConnection() as HttpURLConnection)
        try {
            connection.requestMethod = "GET"
            connection.connectTimeout = 15000
            connection.readTimeout = 20000
            connection.setRequestProperty("apikey", PUBLIC_KEY)
            connection.setRequestProperty("Accept", "application/json")
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream.bufferedReader().use { it.readText() }
            if (code !in 200..299) error("Catalogue request failed ($code): $body")
            val rows = JSONArray(body)
            return (0 until rows.length()).map { index ->
                val row = rows.getJSONObject(index)
                PlumTitle(
                    id = row.optString("id"),
                    title = row.optString("title", "Untitled"),
                    description = row.optString("description", ""),
                    category = row.optString("category", ""),
                    posterUrl = row.optString("poster_url").takeIf { it.isNotBlank() && it != "null" },
                    videoUrl = row.optString("video_url").takeIf { it.isNotBlank() && it != "null" },
                    year = if (row.isNull("release_year")) null else row.optInt("release_year"),
                    featured = row.optBoolean("is_featured")
                )
            }
        } finally {
            connection.disconnect()
        }
    }
}