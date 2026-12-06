package io.github.metroharta.metrobrowser

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/* Metro AI на Android — настоящая нейросеть, а не добавление смайликов.
   Используется тот же бесплатный публичный шлюз, что и в веб-версии:
   ключ не нужен. Текст уходит на сервис по HTTPS, ответ — готовый текст. */
object MetroAi {

    private const val ENDPOINT = "https://text.pollinations.ai/openai"
    private const val FALLBACK = "https://text.pollinations.ai/"
    private const val MODEL = "openai"

    data class Reply(val ok: Boolean, val text: String = "", val error: String = "")

    private const val SYSTEM =
        "Ты — Metro AI, встроенный редактор текста в браузере Metrobrowser. " +
            "Возвращай только готовый текст: без пояснений, без кавычек вокруг ответа, " +
            "без списка изменений. Никогда не добавляй смайлики и эмодзи, если об этом " +
            "не попросили. Пиши на языке исходного текста и сохраняй его смысл."

    fun hint(task: String): String = when (task) {
        "fix" -> "Исправь орфографию, пунктуацию и согласование. Не меняй смысл, верни только исправленный текст."
        "shorten" -> "Сократи текст примерно на 40 процентов, оставив главную мысль и факты. Верни только сокращённый текст."
        "official" -> "Перепиши текст в спокойном официально-деловом стиле, без разговорных оборотов и смайликов. Смысл сохрани."
        "friendly" -> "Перепиши текст теплее и дружелюбнее, без смайликов и панибратства. Смысл сохрани."
        else -> "Перепиши текст так, чтобы он стал живым, грамотным и выразительным: точные слова, " +
            "ясные предложения, ровный ритм. Смысл, факты и язык сохрани. Не добавляй смайлики."
    }

    fun ask(task: String, text: String): Reply {
        val clean = text.trim()
        if (clean.isEmpty()) return Reply(false, error = "Введите текст")
        val messages = JSONArray().apply {
            put(JSONObject().put("role", "system").put("content", SYSTEM))
            put(JSONObject().put("role", "user").put("content", hint(task) + "\n\nТекст:\n" + clean))
        }
        val payload = JSONObject().apply {
            put("model", MODEL)
            put("messages", messages)
            put("temperature", 0.7)
        }
        return try {
            val raw = postJson(ENDPOINT, payload)
            val content = JSONObject(raw)
                .optJSONArray("choices")
                ?.optJSONObject(0)
                ?.optJSONObject("message")
                ?.optString("content")
                .orEmpty()
            val result = tidy(content)
            if (result.isBlank()) fallback(task, clean) else Reply(true, result)
        } catch (error: Exception) {
            fallback(task, clean)
        }
    }

    private fun fallback(task: String, text: String): Reply = try {
        val prompt = hint(task) + "\n\nТекст:\n" + text
        val result = tidy(getText(FALLBACK + URLEncoder.encode(prompt, "UTF-8")))
        if (result.isBlank()) Reply(false, error = "Пустой ответ нейросети") else Reply(true, result)
    } catch (error: Exception) {
        Reply(false, error = "Нет связи с нейросетью — проверьте интернет")
    }

    private fun postJson(url: String, payload: JSONObject): String {
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 60000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IOException("HTTP $code")
            return text
        } finally {
            try {
                conn?.disconnect()
            } catch (ignored: Exception) {
                /* соединение уже закрыто */
            }
        }
    }

    private fun getText(url: String): String {
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 60000
                setRequestProperty("Accept", "text/plain")
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IOException("HTTP $code")
            return text
        } finally {
            try {
                conn?.disconnect()
            } catch (ignored: Exception) {
                /* соединение уже закрыто */
            }
        }
    }

    private fun tidy(value: String): String {
        var text = value.trim()
        if (text.startsWith("```")) {
            text = text.removePrefix("```")
            val newline = text.indexOf('\n')
            if (newline > 0 && newline < 12) text = text.substring(newline + 1)
            text = text.removeSuffix("```").trim()
        }
        if (text.length > 2 && text.startsWith("\"") && text.endsWith("\"")) {
            text = text.substring(1, text.length - 1).trim()
        }
        return text
    }
}
