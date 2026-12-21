function getApiBase() {
  const configured = localStorage.getItem("jarvis-2-api-base-url") || "";
  if (!configured) return "/api/v1";
  try {
    const parsed = new URL(configured);
    if (!["https:", "http:"].includes(parsed.protocol)) return "/api/v1";
    return `${parsed.origin}/api/v1`;
  } catch {
    return "/api/v1";
  }
}

export class ApiError extends Error {
  constructor(message, status = 0, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request(path, options = {}) {
  const { timeoutMs = 12_000, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const token = sessionStorage.getItem("jarvis-2-api-access-token");
  let response;

  try {
    response = await fetch(`${getApiBase()}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      },
      credentials: "same-origin"
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const code = payload?.error?.code || "HTTP_ERROR";
      const message = payload?.error?.message || (
        response.status === 404
          ? "Серверный модуль ещё не установлен."
          : response.status === 429
            ? "Слишком много запросов. Подождите немного и повторите."
            : "Сервер не смог обработать запрос."
      );
      throw new ApiError(message, response.status, code);
    }
    if (payload === null) {
      throw new ApiError("Сервер вернул некорректный ответ. Попробуйте позже.", response.status, "INVALID_RESPONSE");
    }
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === "AbortError") {
      throw new ApiError(
        "Сервер JARVIS 2 не ответил за отведённое время. Проверьте соединение и повторите запрос.",
        0,
        "API_TIMEOUT"
      );
    }
    throw new ApiError(
      "Сервер JARVIS 2 пока недоступен. Локальные списки продолжают работать на этом устройстве.",
      0,
      "NETWORK_UNAVAILABLE"
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function checkServer() {
  return request("/health", { method: "GET", timeoutMs: 5_000 });
}

export function sendChatMessage({ message, conversationId = null, clientRequestId, history = [], preferredLanguage = "ru" }) {
  if (typeof message !== "string" || !message.trim()) {
    throw new TypeError("Введите сообщение.");
  }

  return request("/chat", {
    method: "POST",
    timeoutMs: 45_000,
    body: JSON.stringify({
      message: message.trim(),
      conversationId,
      clientRequestId,
      preferredLanguage: preferredLanguage === "uk" ? "uk" : "ru",
      history: Array.isArray(history) ? history.slice(-20) : []
    })
  });
}

export function listPushReminders() {
  return request("/push/reminders", { method: "GET" });
}

export function savePushReminder(reminder) {
  return request("/push/reminders", {
    method: "POST",
    body: JSON.stringify({
      id: reminder.id,
      title: reminder.title,
      body: reminder.note || "",
      dueAt: reminder.dueAt,
      timeZone: reminder.timeZone || "UTC",
      repeat: reminder.repeat || { frequency: "none", interval: 1 }
    })
  });
}

export function deletePushReminder(id) {
  return request(`/push/reminders/${encodeURIComponent(id)}`, { method: "DELETE" });
}
