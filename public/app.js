"use strict";
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem("tk") || "";
let convId = null;

function show(loggedIn) {
  $("login").hidden = loggedIn;
  $("chat").hidden = !loggedIn;
  if (loggedIn) $("q").focus();
}

function add(role, text) {
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = text; // zawsze textContent: brak wstrzykiwania HTML
  $("log").appendChild(div);
  div.scrollIntoView({ block: "end" });
  return div;
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const t = $("token").value.trim();
  const r = await fetch("/api/v1/limits", { headers: { Authorization: "Bearer " + t } });
  if (r.ok) {
    token = t;
    sessionStorage.setItem("tk", t);
    $("login-err").hidden = true;
    show(true);
  } else {
    const d = await r.json().catch(() => ({}));
    $("login-err").textContent = d.message || "Nieprawidłowy kod.";
    $("login-err").hidden = false;
  }
});

$("logout").addEventListener("click", (e) => {
  e.preventDefault();
  sessionStorage.removeItem("tk");
  token = "";
  convId = null;
  $("log").innerHTML = "";
  show(false);
});

$("q").addEventListener("input", () => { $("count").textContent = $("q").value.length + "/1000"; });
$("q").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("ask-form").requestSubmit(); }
});
document.querySelectorAll(".chip").forEach((b) =>
  b.addEventListener("click", () => { $("q").value = b.textContent; $("ask-form").requestSubmit(); }));

$("ask-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("q").value.trim();
  if (!q) return;
  add("user", q);
  $("q").value = "";
  $("count").textContent = "0/1000";
  $("send").disabled = true;
  const wait = add("bot pending", "…");
  try {
    const r = await fetch("/api/v1/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ message: q, conversation_id: convId }),
    });
    const d = await r.json().catch(() => ({}));
    wait.classList.remove("pending");
    if (r.ok) {
      convId = d.conversation_id;
      wait.textContent = d.answer;
    } else {
      wait.classList.add("error");
      wait.textContent = d.message || "Błąd " + r.status;
      if (r.status === 401) { sessionStorage.removeItem("tk"); setTimeout(() => show(false), 1500); }
    }
  } catch {
    wait.classList.remove("pending");
    wait.classList.add("error");
    wait.textContent = "Brak połączenia z serwerem.";
  } finally {
    $("send").disabled = false;
  }
});

show(Boolean(token));
