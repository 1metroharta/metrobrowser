package io.github.metroharta.metrobrowser

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/* Вход в аккаунт на Android без google-services.json.
   Используется тот же проект Firebase, что и в веб-версии, но через
   публичный REST API Identity Toolkit. Ключ ниже — публичный веб-ключ,
   он не является секретом и не даёт доступа к базе напрямую. */
object FirebaseAccount {

    private const val API_KEY = "AIzaSyCkngMNbPff7sUunIVfasgdod0RO0deH0Q"
    private const val BASE = "https://identitytoolkit.googleapis.com/v1/accounts:"
    private const val TOKEN_URL = "https://securetoken.googleapis.com/v1/token?key="
    private const val DB_URL = "https://metroididid20142901-default-rtdb.firebaseio.com"

    data class Result(val ok: Boolean, val body: JSONObject?, val error: String = "")

    private fun request(url: String, payload: JSONObject): Result = call(url, payload, "POST")

    private fun call(url: String, payload: JSONObject?, method: String): Result {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 15000
                readTimeout = 20000
                if (payload != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }
            if (payload != null) {
                conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = try {
                JSONObject(text.ifBlank { "{}" })
            } catch (error: Exception) {
                JSONObject()
            }
            if (code in 200..299) Result(true, json) else Result(false, json, friendly(json))
        } catch (error: Exception) {
            Result(false, null, "Нет связи с сервером аккаунтов")
        } finally {
            try {
                conn?.disconnect()
            } catch (ignored: Exception) {
                /* соединение уже закрыто */
            }
        }
    }

    private fun friendly(json: JSONObject): String {
        val raw = try {
            json.getJSONObject("error").optString("message")
        } catch (error: Exception) {
            ""
        }
        return when {
            raw.contains("EMAIL_EXISTS") -> "Этот e-mail уже зарегистрирован"
            raw.contains("EMAIL_NOT_FOUND") -> "Аккаунт с таким e-mail не найден"
            raw.contains("INVALID_PASSWORD") -> "Неверный пароль"
            raw.contains("INVALID_EMAIL") -> "Некорректный e-mail"
            raw.contains("WEAK_PASSWORD") -> "Пароль слишком короткий (минимум 6 символов)"
            raw.contains("TOO_MANY_ATTEMPTS") -> "Слишком много попыток. Попробуйте позже"
            raw.contains("USER_DISABLED") -> "Аккаунт заблокирован"
            raw.contains("OPERATION_NOT_ALLOWED") -> "Вход по e-mail отключён в проекте"
            raw.contains("TOKEN_EXPIRED") || raw.contains("INVALID_ID_TOKEN") -> "Сессия истекла, войдите снова"
            raw.isBlank() -> "Не удалось выполнить запрос"
            else -> raw
        }
    }

    fun signIn(email: String, password: String): Result =
        request(
            "${BASE}signInWithPassword?key=$API_KEY",
            JSONObject().apply {
                put("email", email)
                put("password", password)
                put("returnSecureToken", true)
            },
        )

    fun signUp(email: String, password: String): Result =
        request(
            "${BASE}signUp?key=$API_KEY",
            JSONObject().apply {
                put("email", email)
                put("password", password)
                put("returnSecureToken", true)
            },
        )

    fun sendVerification(idToken: String): Result =
        request(
            "${BASE}sendOobCode?key=$API_KEY",
            JSONObject().apply {
                put("requestType", "VERIFY_EMAIL")
                put("idToken", idToken)
            },
        )

    fun sendReset(email: String): Result =
        request(
            "${BASE}sendOobCode?key=$API_KEY",
            JSONObject().apply {
                put("requestType", "PASSWORD_RESET")
                put("email", email)
            },
        )

    fun lookup(idToken: String): Result =
        request(
            "${BASE}lookup?key=$API_KEY",
            JSONObject().apply { put("idToken", idToken) },
        )

    fun changePassword(idToken: String, password: String): Result =
        request(
            "${BASE}update?key=$API_KEY",
            JSONObject().apply {
                put("idToken", idToken)
                put("password", password)
                put("returnSecureToken", true)
            },
        )

    fun deleteAccount(idToken: String): Result =
        request(
            "${BASE}delete?key=$API_KEY",
            JSONObject().apply { put("idToken", idToken) },
        )

    /* Профиль (имя и аватар) — в Realtime Database того же проекта.
       Правила базы пускают только владельца: users/$uid. */
    fun saveProfile(idToken: String, uid: String, email: String, name: String, avatar: String): Result {
        if (idToken.isBlank() || uid.isBlank()) return Result(false, null, "Нужен вход в аккаунт")
        val url = "$DB_URL/users/$uid.json?auth=" + URLEncoder.encode(idToken, "UTF-8")
        val payload = JSONObject().apply {
            put("name", name)
            put("email", email)
            put("avatar", avatar)
            put("updatedAt", System.currentTimeMillis())
        }
        return call(url, payload, "PATCH")
    }

    /* Фото профиля отдельным полем: правила базы разрешают до 260 000
       символов, сжатый аватар 180×180 занимает в разы меньше. */
    fun saveProfilePhoto(idToken: String, uid: String, photo: String): Result {
        if (idToken.isBlank() || uid.isBlank()) return Result(false, null, "Нужен вход в аккаунт")
        val url = "$DB_URL/users/$uid.json?auth=" + URLEncoder.encode(idToken, "UTF-8")
        val payload = JSONObject().apply {
            put("photo", photo)
            put("updatedAt", System.currentTimeMillis())
        }
        return call(url, payload, "PATCH")
    }

    fun loadProfile(idToken: String, uid: String): Result {
        if (idToken.isBlank() || uid.isBlank()) return Result(false, null, "Нужен вход в аккаунт")
        val url = "$DB_URL/users/$uid.json?auth=" + URLEncoder.encode(idToken, "UTF-8")
        return call(url, null, "GET")
    }

    /* Обновление idToken по refreshToken: сессия живёт без повторного ввода пароля. */
    fun refresh(refreshToken: String): Result =
        request(
            "${TOKEN_URL}$API_KEY",
            JSONObject().apply {
                put("grant_type", "refresh_token")
                put("refresh_token", refreshToken)
            },
        )
}
