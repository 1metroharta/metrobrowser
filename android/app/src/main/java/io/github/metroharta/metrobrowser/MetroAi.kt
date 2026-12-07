package io.github.metroharta.metrobrowser

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/* Metro AI на Android — настоящая нейросеть, а не добавление смайликов.
   Используется тот же бесплатный публичный шлюз, что и в веб-версии:
   ключ не нужен. У шлюза несколько моделей с разными пулами мощностей и
   ограничение частоты для анонимных запросов, поэтому запрос идёт по кругу
   (openai → openai-fast → gpt-oss → простой GET), с паузой и повтором,
   если сервис ответил «слишком часто» (HTTP 429). Текст уходит по HTTPS,
   ответ — готовый текст. */
object MetroAi {

    private const val ENDPOINT = "https://text.pollinations.ai/openai"

    /* Рабочие модели шлюза: у каждой свой пул, поэтому перегрузка одной
       не означает, что не ответит другая. */
    private val MODELS = listOf("openai", "openai-fast", "gpt-oss")

    data class Reply(val ok: Boolean, val text: String = "", val error: String = "")

    private class HttpFailure(val code: Int, message: String) : IOException(message)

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
        var lastError = ""
        var busy = false

        /* Два круга по всем адресам: телефонная сеть часто моргает на
           долю секунды, а шлюз отвечает 429 при частых запросах. */
        for (pass in 0..1) {
            for (model in MODELS) {
                val payload = JSONObject().apply {
                    put("model", model)
                    put("messages", messages)
                    put("temperature", 0.7)
                    put("referrer", "metrobrowser")
                }
                try {
                    val result = tidy(extract(postJson(ENDPOINT, payload)))
                    if (result.isNotBlank()) return Reply(true, result)
                } catch (error: HttpFailure) {
                    lastError = "HTTP ${error.code}"
                    /* 429 — «слишком часто», 503 — «сервис на пределе,
                       повторите через 10 секунд». В обоих случаях ждём. */
                    if (error.code == 429 || error.code == 503) {
                        busy = true
                        pause(if (error.code == 503) 6000L else (if (pass == 0) 4000L else 6000L))
                    }
                } catch (error: Exception) {
                    lastError = error.message ?: "ошибка сети"
                }
            }

            if (pass == 0) pause(1500L)
        }

        return if (busy) {
            Reply(false, error = "Нейросеть перегружена — подождите минуту и повторите")
        } else {
            Reply(false, error = "Нет связи с нейросетью — проверьте интернет ($lastError)")
        }
    }

    private fun extract(raw: String): String {
        val content = try {
            JSONObject(raw)
                .optJSONArray("choices")
                ?.optJSONObject(0)
                ?.optJSONObject("message")
                ?.optString("content")
                .orEmpty()
        } catch (error: Exception) {
            ""
        }
        /* Шлюз иногда отвечает просто текстом. */
        return content.ifBlank { raw }
    }

    private fun pause(ms: Long) {
        try {
            Thread.sleep(ms)
        } catch (ignored: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }

    private fun postJson(url: String, payload: JSONObject): String {
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12000
                readTimeout = 40000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cache-Control", "no-cache")
            }
            conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            return read(conn)
        } finally {
            try {
                conn?.disconnect()
            } catch (ignored: Exception) {
                /* соединение уже закрыто */
            }
        }
    }

    private fun read(conn: HttpURLConnection): String {
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        if (code !in 200..299) throw HttpFailure(code, "HTTP $code")
        return text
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
