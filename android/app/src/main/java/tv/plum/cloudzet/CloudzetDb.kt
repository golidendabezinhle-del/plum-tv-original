package tv.plum.cloudzet

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import net.zetetic.database.sqlcipher.SQLiteDatabase
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * SQLCipher-backed database. The SQLCipher passphrase is random and is wrapped
 * by an AES-GCM key held in Android Keystore. Legacy plaintext data is migrated
 * to a separate encrypted file. The original SD-card database is never deleted.
 */
internal class CloudzetDb(context: Context, legacyPath: String) {
    private val appContext = context.applicationContext
    private val legacyFile = File(legacyPath)
    private val encryptedFile = File(legacyFile.parentFile, "cloudzet-secure.sqlite")
    private val db: SQLiteDatabase
    private lateinit var passphrase: String

    init {
        System.loadLibrary("sqlcipher")
        passphrase = DatabaseKeyStore(appContext).getOrCreatePassphrase(encryptedFile.exists())
        if (!encryptedFile.exists()) migrateLegacy(passphrase)
        db = SQLiteDatabase.openOrCreateDatabase(encryptedFile, passphrase, null, null, null)
        db.rawQuery("PRAGMA cipher_integrity_check", null).use { cursor ->
            if (cursor.moveToFirst() && cursor.getString(0).lowercase() != "ok") {
                db.close()
                throw IllegalStateException("Encrypted database integrity check failed. Original data was retained where possible.")
            }
        }
        // Only migrate schema after the existing encrypted file passes integrity checks.
        createSchema(db)
        db.execSQL("PRAGMA foreign_keys=ON")
    }

    private fun migrateLegacy(passphrase: String) {
        val temp = File(encryptedFile.parentFile, "cloudzet-secure.migrating")
        SQLiteDatabase.deleteDatabase(temp)
        val secure = SQLiteDatabase.openOrCreateDatabase(temp, passphrase, null, null, null)
        try {
            createSchema(secure)
            if (legacyFile.exists() && legacyFile.length() > 0L) {
                val legacy = android.database.sqlite.SQLiteDatabase.openDatabase(
                    legacyFile.absolutePath, null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY
                )
                try {
                    // Import the original Cloudzet file catalogue without importing
                    // owner credentials, sessions, login attempts, or payment references.
                    val hasCloudFiles = legacy.rawQuery(
                        "SELECT name FROM sqlite_master WHERE type='table' AND name='cloud_files'", null
                    ).use { it.moveToFirst() }
                    if (hasCloudFiles) {
                        legacy.rawQuery(
                            "SELECT id,category,original_name,stored_name,relative_path,mime_type,size_bytes,created_at FROM cloud_files",
                            null
                        ).use { cursor ->
                            while (cursor.moveToNext()) {
                                val detail = org.json.JSONObject()
                                    .put("legacy_id", cursor.getString(0))
                                    .put("category", cursor.getString(1))
                                    .put("stored_name", cursor.getString(3))
                                    .put("relative_path", cursor.getString(4))
                                    .put("mime_type", cursor.getString(5))
                                    .put("size_bytes", cursor.getLong(6))
                                    .put("source_created_at", cursor.getString(7))
                                    .put("migration_source", "PLUMTV-Cloudzet")
                                    .toString()
                                secure.execSQL(
                                    "INSERT INTO records(kind,title,details,created_at) VALUES(?,?,?,?)",
                                    arrayOf("content", cursor.getString(2), detail, cursor.getString(7))
                                )
                            }
                        }
                    }

                    val hasAudit = legacy.rawQuery(
                        "SELECT name FROM sqlite_master WHERE type='table' AND name='audit_events'", null
                    ).use { it.moveToFirst() }
                    if (hasAudit) {
                        legacy.rawQuery(
                            "SELECT event,collection,record_id,occurred_at FROM audit_events", null
                        ).use { cursor ->
                            while (cursor.moveToNext()) {
                                val detail = org.json.JSONObject()
                                    .put("collection", cursor.getString(1))
                                    .put("record_id", cursor.getString(2))
                                    .put("migration_source", "PLUMTV-Cloudzet")
                                    .toString()
                                secure.execSQL(
                                    "INSERT INTO audit_events(event,detail,created_at) VALUES(?,?,?)",
                                    arrayOf(cursor.getString(0), detail, cursor.getString(3))
                                )
                            }
                        }
                    }
                } finally {
                    legacy.close()
                }
            }
            secure.rawQuery("PRAGMA wal_checkpoint(FULL)", null).use { while (it.moveToNext()) { } }
            secure.execSQL("PRAGMA journal_mode=DELETE")
        } finally {
            secure.close()
        }

        // Verify the temporary encrypted database before promoting it.
        val verified = SQLiteDatabase.openOrCreateDatabase(temp, passphrase, null, null, null)
        try {
            verified.rawQuery("SELECT COUNT(*) FROM records", null).use {
                if (!it.moveToFirst()) throw IllegalStateException("Encrypted migration verification failed.")
            }
        } finally {
            verified.close()
        }
        // Promote without overwriting an existing file, then verify the final path.
        if (!temp.renameTo(encryptedFile)) {
            temp.copyTo(encryptedFile, overwrite = false)
        }
        try {
            verifyEncryptedFile(encryptedFile, passphrase)
        } catch (e: Exception) {
            encryptedFile.delete()
            throw IllegalStateException(
                "The encrypted database could not be verified after promotion. The original database and migration file were retained.",
                e
            )
        }
        if (temp.exists() && !temp.delete()) {
            throw IllegalStateException("Encrypted data is verified, but the temporary migration file could not be removed.")
        }

        // Preserve the original SD-card database and its sidecars as the recovery source.
        // Never delete or modify the user's existing Cloudzet data during migration.
    }

    private fun verifyEncryptedFile(file: File, key: String) {
        val check = SQLiteDatabase.openOrCreateDatabase(file, key, null, null, null)
        try {
            check.rawQuery("SELECT COUNT(*) FROM records", null).use {
                if (!it.moveToFirst()) throw IllegalStateException("Encrypted database verification returned no result.")
            }
            check.rawQuery("PRAGMA cipher_integrity_check", null).use {
                if (it.moveToFirst() && it.getString(0).lowercase() != "ok") {
                    throw IllegalStateException("Encrypted database integrity check failed.")
                }
            }
        } finally {
            check.close()
        }
    }

    private fun copyTable(
        source: android.database.sqlite.SQLiteDatabase,
        target: SQLiteDatabase,
        table: String,
        columns: Array<String>
    ) {
        val exists = source.rawQuery(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
            arrayOf(table)
        ).use { it.moveToFirst() }
        if (!exists) return
        val names = columns.joinToString(",")
        source.rawQuery("SELECT $names FROM $table", null).use { cursor ->
            while (cursor.moveToNext()) {
                val values = Array<Any?>(columns.size) { index ->
                    when (cursor.getType(index)) {
                        android.database.Cursor.FIELD_TYPE_NULL -> null
                        android.database.Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(index)
                        android.database.Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(index)
                        android.database.Cursor.FIELD_TYPE_BLOB -> cursor.getBlob(index)
                        else -> cursor.getString(index)
                    }
                }
                val placeholders = columns.joinToString(",") { "?" }
                target.execSQL("INSERT INTO $table($names) VALUES($placeholders)", values)
            }
        }
    }

    private fun createSchema(database: SQLiteDatabase) {
        database.execSQL("CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        database.execSQL("CREATE TABLE IF NOT EXISTS audit_events(id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        database.execSQL("CREATE INDEX IF NOT EXISTS records_kind_idx ON records(kind)")
        database.execSQL("CREATE TABLE IF NOT EXISTS owner_auth(id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        database.execSQL("CREATE TABLE IF NOT EXISTS sync_outbox(event_id TEXT PRIMARY KEY, record_id INTEGER NOT NULL, kind TEXT NOT NULL, operation TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT)")
        database.execSQL("CREATE INDEX IF NOT EXISTS sync_outbox_created_idx ON sync_outbox(created_at)")
        database.execSQL("CREATE TABLE IF NOT EXISTS sync_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        database.execSQL("CREATE TABLE IF NOT EXISTS sync_credentials(id INTEGER PRIMARY KEY CHECK(id=1), access_token TEXT NOT NULL, refresh_token TEXT NOT NULL, expires_at INTEGER NOT NULL)")
        database.execSQL("CREATE TABLE IF NOT EXISTS sync_received(event_id TEXT PRIMARY KEY, received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        database.execSQL("CREATE TABLE IF NOT EXISTS plum_snapshot(remote_id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL, updated_at TEXT NOT NULL, fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        database.execSQL("CREATE INDEX IF NOT EXISTS plum_snapshot_kind_idx ON plum_snapshot(kind)")
    }

    fun saveOwner(email: String, salt: String, hash: String) {
        db.execSQL("INSERT OR REPLACE INTO owner_auth(id,email,salt,password_hash) VALUES(1,?,?,?)", arrayOf(email, salt, hash))
    }

    fun owner(): Triple<String, String, String>? {
        db.rawQuery("SELECT email,salt,password_hash FROM owner_auth WHERE id=1", null).use {
            if (it.moveToFirst()) return Triple(it.getString(0), it.getString(1), it.getString(2))
        }
        return null
    }

    fun pathLabel() = encryptedFile.absolutePath

    fun counts(): IntArray {
        fun count(kind: String): Int = db.rawQuery(
            "SELECT COUNT(*) FROM records WHERE kind=?", arrayOf(kind)
        ).use { if (it.moveToFirst()) it.getInt(0) else 0 }
        return intArrayOf(count("content"), count("accounts"), count("subscriptions"))
    }

    /** Save locally first, then atomically enqueue an idempotent sync event. */
    fun insert(kind: String, title: String, details: String) {
        val eventId = java.util.UUID.randomUUID().toString()
        val payload = org.json.JSONObject().put("title", title).put("details", details).toString()
        db.execSQL("BEGIN IMMEDIATE")
        try {
            db.execSQL("INSERT INTO records(kind,title,details) VALUES(?,?,?)", arrayOf(kind, title, details))
            val recordId = db.rawQuery("SELECT last_insert_rowid()", null).use {
                if (!it.moveToFirst()) throw IllegalStateException("Could not identify saved record.")
                it.getLong(0)
            }
            db.execSQL("INSERT INTO sync_outbox(event_id,record_id,kind,operation,payload) VALUES(?,?,?,?,?)",
                arrayOf(eventId, recordId, kind, "upsert", payload))
            db.execSQL("COMMIT")
        } catch (e: Exception) {
            try { db.execSQL("ROLLBACK") } catch (_: Exception) { }
            throw e
        }
    }

    data class PendingEvent(val eventId: String, val recordId: String, val kind: String, val operation: String, val payload: org.json.JSONObject)

    fun deviceId(): String {
        db.rawQuery("SELECT value FROM sync_meta WHERE key='device_id'", null).use {
            if (it.moveToFirst()) return it.getString(0)
        }
        val id = java.util.UUID.randomUUID().toString().replace("-", "")
        db.execSQL("INSERT OR REPLACE INTO sync_meta(key,value) VALUES('device_id',?)", arrayOf(id))
        return id
    }

    fun saveSyncCredentials(access: String, refresh: String, expiresAt: Long) {
        db.execSQL("INSERT OR REPLACE INTO sync_credentials(id,access_token,refresh_token,expires_at) VALUES(1,?,?,?)",
            arrayOf(access, refresh, expiresAt))
    }

    fun syncCredentials(): Triple<String, String, Long>? {
        db.rawQuery("SELECT access_token,refresh_token,expires_at FROM sync_credentials WHERE id=1", null).use {
            if (it.moveToFirst()) return Triple(it.getString(0), it.getString(1), it.getLong(2))
        }
        return null
    }

    fun syncCursor(): String {
        db.rawQuery("SELECT value FROM sync_meta WHERE key='sync_cursor'", null).use {
            if (it.moveToFirst()) return it.getString(0)
        }
        return "1970-01-01T00:00:00.000Z"
    }

    fun saveSyncCursor(value: String) {
        db.execSQL("INSERT OR REPLACE INTO sync_meta(key,value) VALUES('sync_cursor',?)", arrayOf(value))
    }

    fun pendingSyncEvents(limit: Int = 100): List<PendingEvent> {
        val out = mutableListOf<PendingEvent>()
        val device = deviceId()
        db.rawQuery("SELECT event_id,record_id,kind,operation,payload FROM sync_outbox ORDER BY created_at,event_id LIMIT ?",
            arrayOf(limit.toString())).use {
            while (it.moveToNext()) out.add(PendingEvent(it.getString(0), "${device}_${it.getLong(1)}",
                it.getString(2), it.getString(3), org.json.JSONObject(it.getString(4))))
        }
        return out
    }

    fun markSyncEventsSent(ids: List<String>) {
        ids.forEach { db.execSQL("DELETE FROM sync_outbox WHERE event_id=?", arrayOf(it)) }
    }

    fun markSyncFailure(ids: List<String>, message: String) {
        ids.forEach { db.execSQL("UPDATE sync_outbox SET attempts=attempts+1,last_error=? WHERE event_id=?",
            arrayOf(message.take(300), it)) }
    }

    fun applyRemoteEvents(events: org.json.JSONArray): Int {
        var applied = 0
        db.execSQL("BEGIN IMMEDIATE")
        try {
            for (i in 0 until events.length()) {
                val e = events.getJSONObject(i)
                val eventId = e.getString("event_id")
                val remoteDevice = e.optString("device_id")
                if (remoteDevice == deviceId()) continue
                val exists = db.rawQuery("SELECT 1 FROM sync_received WHERE event_id=?", arrayOf(eventId)).use { it.moveToFirst() }
                if (exists) continue
                if (e.optString("operation") == "upsert") {
                    val payload = e.optJSONObject("payload") ?: org.json.JSONObject()
                    val kind = e.getString("collection")
                    val title = payload.optString("title")
                    val details = payload.optString("details")
                    if (title.isNotBlank() && kind in listOf("content","accounts","subscriptions","payment-references")) {
                        db.execSQL("INSERT INTO records(kind,title,details) VALUES(?,?,?)", arrayOf(kind,title,details))
                    }
                }
                db.execSQL("INSERT OR IGNORE INTO sync_received(event_id) VALUES(?)", arrayOf(eventId))
                applied++
            }
            db.execSQL("COMMIT")
        } catch (e: Exception) {
            try { db.execSQL("ROLLBACK") } catch (_: Exception) { }
            throw e
        }
        return applied
    }

    fun savePlumSnapshot(kind: String, remoteId: String, title: String, details: String, updatedAt: String) {
        db.execSQL("INSERT INTO plum_snapshot(remote_id,kind,title,details,updated_at,fetched_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(remote_id) DO UPDATE SET kind=excluded.kind,title=excluded.title,details=excluded.details,updated_at=excluded.updated_at,fetched_at=CURRENT_TIMESTAMP",
            arrayOf(remoteId,kind,title,details,updatedAt))
    }

    fun plumSnapshotCounts(): IntArray {
        fun count(kind: String) = db.rawQuery("SELECT COUNT(*) FROM plum_snapshot WHERE kind=?", arrayOf(kind)).use { if (it.moveToFirst()) it.getInt(0) else 0 }
        return intArrayOf(count("content"),count("episodes"),count("accounts"),count("subscriptions"))
    }

    fun plumSnapshotRecords(): List<Triple<String,String,String>> {
        val out = mutableListOf<Triple<String,String,String>>()
        db.rawQuery("SELECT kind,title,details FROM plum_snapshot ORDER BY kind,title", null).use {
            while (it.moveToNext()) out.add(Triple(it.getString(0),it.getString(1),it.getString(2)))
        }
        return out
    }

    fun saveSnapshotRefreshedAt(value: String) {
        db.execSQL("INSERT OR REPLACE INTO sync_meta(key,value) VALUES('snapshot_refreshed_at',?)", arrayOf(value))
    }

    fun snapshotRefreshedAt(): String {
        db.rawQuery("SELECT value FROM sync_meta WHERE key='snapshot_refreshed_at'", null).use {
            if (it.moveToFirst()) return it.getString(0)
        }
        return "Not yet refreshed"
    }

    fun pendingSyncCount(): Int = db.rawQuery("SELECT COUNT(*) FROM sync_outbox", null).use {
        if (it.moveToFirst()) it.getInt(0) else 0
    }

    fun records(): List<Triple<String, String, String>> {
        val out = mutableListOf<Triple<String, String, String>>()
        db.rawQuery("SELECT kind,title,details FROM records ORDER BY id DESC", null).use {
            while (it.moveToNext()) out.add(Triple(it.getString(0), it.getString(1), it.getString(2)))
        }
        return out
    }

    fun audit(event: String, detail: String) {
        db.execSQL("INSERT INTO audit_events(event,detail) VALUES(?,?)", arrayOf(event, detail))
    }

    fun checkpoint() {
        db.rawQuery("PRAGMA wal_checkpoint(FULL)", null).use { while (it.moveToNext()) { } }
    }

    /**
     * Produces a self-contained encrypted snapshot. Switches out of WAL mode
     * before copying so committed pages are not left behind in a sidecar file.
     * The copied database is reopened and checked before it is reported as ready.
     */
    fun backupTo(target: File) = synchronized(CloudzetSync) {
        checkpoint()
        db.rawQuery("PRAGMA journal_mode=DELETE", null).use { while (it.moveToNext()) { } }
        try {
            File(encryptedFile.absolutePath + "-wal").delete()
            File(encryptedFile.absolutePath + "-shm").delete()
            encryptedFile.copyTo(target, overwrite = false)
            verifyEncryptedFile(target, passphrase)
        } catch (e: Exception) {
            target.delete()
            throw e
        } finally {
            db.rawQuery("PRAGMA journal_mode=WAL", null).use { while (it.moveToNext()) { } }
        }
    }

    fun close() = synchronized(CloudzetSync) { db.close() }
}

private class DatabaseKeyStore(context: Context) {
    private val prefs = context.getSharedPreferences("cloudzet_key_v1", Context.MODE_PRIVATE)
    private val alias = "tv.plum.cloudzet.database.key.v1"

    fun getOrCreatePassphrase(encryptedDatabaseExists: Boolean): String {
        val wrappedIv = prefs.getString("iv", null)
        val wrappedData = prefs.getString("data", null)
        if (wrappedIv != null && wrappedData != null) {
            val key = loadKeyOrThrow()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, javax.crypto.spec.GCMParameterSpec(128, Base64.decode(wrappedIv, Base64.NO_WRAP)))
            return Base64.encodeToString(cipher.doFinal(Base64.decode(wrappedData, Base64.NO_WRAP)), Base64.NO_WRAP)
        }
        if (encryptedDatabaseExists) {
            throw IllegalStateException("The database encryption key is missing. Do not clear app data or uninstall Cloudzet; the encrypted database has been left untouched.")
        }
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (keyStore.containsAlias(alias)) {
            throw IllegalStateException("Cloudzet's encryption key exists but its wrapped database key is missing. Database setup stopped to protect your data.")
        }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(
            alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build())
        val key = generator.generateKey()
        val passphraseBytes = ByteArray(32).also { java.security.SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val wrapped = cipher.doFinal(passphraseBytes)
        val saved = prefs.edit()
            .putString("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .putString("data", Base64.encodeToString(wrapped, Base64.NO_WRAP))
            .commit()
        if (!saved) throw IllegalStateException("Could not securely save the database key.")
        return Base64.encodeToString(passphraseBytes, Base64.NO_WRAP)
    }

    private fun loadKeyOrThrow(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return (keyStore.getKey(alias, null) as? SecretKey)
            ?: throw IllegalStateException("Cloudzet's Android Keystore key is unavailable. Database was not modified.")
    }
}
