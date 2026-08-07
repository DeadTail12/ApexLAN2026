const form = document.querySelector("#login-form");
const loginInput = document.querySelector("#login");
const passwordInput = document.querySelector("#password");
const button = document.querySelector("#login-button");
const message = document.querySelector("#login-message");

async function readJson(response) {
  return response.json().catch(() => ({}));
}

async function checkConfiguration() {
  try {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    const session = await readJson(response);
    if (session.authenticated) {
      location.replace("/admin");
      return;
    }
    if (!session.configured) {
      message.className = "form-message is-visible is-error";
      message.textContent =
        "Вход ещё не настроен. Создайте .env с ADMIN_LOGIN и ADMIN_PASSWORD и перезапустите сервер.";
      button.disabled = true;
    }
  } catch {
    message.className = "form-message is-visible is-error";
    message.textContent = "Не удалось связаться с сервером.";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  button.classList.add("is-loading");
  message.className = "form-message is-visible";
  message.textContent = "Проверяем данные…";

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        login: loginInput.value,
        password: passwordInput.value,
      }),
    });
    const payload = await readJson(response);
    if (!response.ok) throw new Error(payload.error || "Не удалось войти.");
    location.replace("/admin");
  } catch (error) {
    passwordInput.value = "";
    passwordInput.focus();
    message.className = "form-message is-visible is-error";
    message.textContent = error.message;
    button.disabled = false;
  } finally {
    button.classList.remove("is-loading");
  }
});

await checkConfiguration();
