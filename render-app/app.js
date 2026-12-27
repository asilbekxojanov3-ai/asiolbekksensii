const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
let currentUser = null;
let lessons = [];
let completedIds = new Set();
let completedLessons = [];

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const result = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(result.error || "So‘rov bajarilmadi.");
  return result;
}

const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector("#main-nav");
const themeToggle = document.querySelector(".theme-toggle");
const systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)");

function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeToggle?.setAttribute("aria-pressed", String(dark));
  themeToggle?.setAttribute("aria-label", dark ? "Yorug‘ rejimni yoqish" : "Qorong‘i rejimni yoqish");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#151a18" : "#f7f5ef");
}

let savedTheme = null;
try { savedTheme = localStorage.getItem("asilbek-sensei-theme"); } catch {}
applyTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : systemTheme?.matches ? "dark" : "light");
themeToggle?.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try { localStorage.setItem("asilbek-sensei-theme", nextTheme); } catch {}
});
systemTheme?.addEventListener?.("change", (event) => {
  let hasSavedTheme = false;
  try { hasSavedTheme = Boolean(localStorage.getItem("asilbek-sensei-theme")); } catch {}
  if (!hasSavedTheme) applyTheme(event.matches ? "dark" : "light");
});

// Sichqoncha bilan yurganda asosiy kartalar juda yengil 3D qiyalik oladi.
if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll(".hero-art, .level-card, .path-card, .feature-grid article").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.setProperty("--tilt-x", `${(-y * 5).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${(x * 6).toFixed(2)}deg`);
      card.classList.add("tilt-active");
    });
    card.addEventListener("pointerleave", () => {
      card.classList.remove("tilt-active");
      card.style.removeProperty("--tilt-x");
      card.style.removeProperty("--tilt-y");
    });
  });
}

// Har bir katta bo‘limni alohida sahifa ko‘rinishida ochamiz. URL hash bo‘lgani uchun
// o‘quvchi sahifani yangilasa ham tanlagan bo‘limi ochiq qoladi.
const pageForId = {
  "bosh-sahifa": "home", kurslar: "courses", n5: "lessons", n4: "lessons", n3: "lessons", n2: "lessons", n1: "lessons",
  yonalishlar: "learning", uslub: "home", "qanday-boshlash": "getting-started", darslar: "lessons",
  yozuvlar: "alphabet", kanji: "kanji", lugat: "vocabulary", grammatika: "grammar",
  tinglash: "listening", oqish: "reading", mashq: "quiz", savollar: "faq", profil: "profile",
  kirish: "login", "royxatdan-otish": "signup", admin: "admin",
};
const pageNodes = [...document.querySelector("main").children];
pageNodes.forEach((node) => {
  const id = node.id;
  node.dataset.view = id === "bosh-sahifa" ? "home"
    : id === "" && node.matches(".proof-strip, .dashboard-grid") ? "home"
    : pageForId[id] || "home";
});

function showPageFromHash() {
  const hash = decodeURIComponent(location.hash.slice(1)) || "bosh-sahifa";
  let page = pageForId[hash] || "home";
  const levelRoute = /^n[1-5]$/i.test(hash);
  if (levelRoute || hash === "darslar") {
    document.querySelector("#level-filter").value = levelRoute ? hash.toUpperCase() : "all";
    document.querySelector("#type-filter").value = "all";
    renderLessons();
  }
  if (page === "admin" && !currentUser?.isAdmin) page = "login";
  pageNodes.forEach((node) => { node.hidden = node.dataset.view !== page; });
  document.querySelectorAll("#main-nav a").forEach((link) => {
    if (pageForId[link.hash.slice(1)] === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const target = document.getElementById(hash);
  if (target && target.closest("[data-view]")?.dataset.view === page) {
    requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
  } else window.scrollTo({ top: 0, behavior: "smooth" });
}
window.addEventListener("hashchange", showPageFromHash);
showPageFromHash();

const videoScenes = [
  { japanese: "は と です", romaji: "wa · desu", title: "Birinchi grammatik qolip", description: "Tanishish uchun sodda va muloyim gap tuzamiz." },
  { japanese: "わたし は", romaji: "watashi wa", title: "は — gap mavzusi", description: "は mavzuni ko‘rsatadi. Bu yerda u “men” haqida gap ketayotganini bildiradi." },
  { japanese: "学生 です", romaji: "gakusei desu", title: "です — muloyim yakun", description: "です gapni muloyim tasdiq shaklida tugatadi: “...man” yoki “...dir”." },
  { japanese: "わたしは学生です。", romaji: "watashi wa gakusei desu", title: "Qolipni birlashtiramiz", description: "わたしは学生です。 — Men talabaman. Qolip: A は B です。" },
  { japanese: "わたしはアリです。", romaji: "watashi wa Ari desu", title: "Endi sizning navbatingiz", description: "Bu gap “Men Aliman” degani. Ismni o‘zingiznikiga almashtirib ko‘ring." },
];
const videoPlayer = document.querySelector("[data-video-player]");
if (videoPlayer) {
  let sceneIndex = 0;
  let videoTimer = null;
  const playButton = document.querySelector("#video-play");
  const showVideoScene = (index, speak = false) => {
    sceneIndex = Math.max(0, Math.min(videoScenes.length - 1, index));
    const scene = videoScenes[sceneIndex];
    const stage = videoPlayer.querySelector(".video-stage");
    stage.classList.remove("scene-in");
    document.querySelector("#video-japanese").textContent = scene.japanese;
    document.querySelector("#video-romaji").textContent = scene.romaji;
    document.querySelector("#video-title").textContent = scene.title;
    document.querySelector("#video-description").textContent = scene.description;
    document.querySelector("#video-scene-count").textContent = `${String(sceneIndex + 1).padStart(2, "0")} / ${String(videoScenes.length).padStart(2, "0")}`;
    const progress = document.querySelector(".video-progress");
    progress.setAttribute("aria-valuenow", String(sceneIndex + 1));
    document.querySelector("#video-progress-fill").style.width = `${((sceneIndex + 1) / videoScenes.length) * 100}%`;
    requestAnimationFrame(() => stage.classList.add("scene-in"));
    if (speak && "speechSynthesis" in window) {
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(scene.japanese.replace(/[～・]/gu, " "));
      utterance.lang = "ja-JP";
      speechSynthesis.speak(utterance);
    }
  };
  const stopVideo = () => {
    window.clearInterval(videoTimer);
    videoTimer = null;
    playButton.textContent = sceneIndex === videoScenes.length - 1 ? "↺ Qayta ko‘rish" : "▶ Davom ettirish";
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  };
  playButton.addEventListener("click", () => {
    if (videoTimer) { stopVideo(); return; }
    if (sceneIndex === videoScenes.length - 1) showVideoScene(0, true);
    else showVideoScene(sceneIndex, true);
    playButton.textContent = "Ⅱ Pauza";
    videoTimer = window.setInterval(() => {
      if (sceneIndex >= videoScenes.length - 1) { stopVideo(); return; }
      showVideoScene(sceneIndex + 1, true);
    }, 5000);
  });
  document.querySelector("#video-next").addEventListener("click", () => {
    if (sceneIndex >= videoScenes.length - 1) stopVideo();
    else showVideoScene(sceneIndex + 1, Boolean(videoTimer));
  });
  document.querySelector("#video-previous").addEventListener("click", () => showVideoScene(sceneIndex - 1, Boolean(videoTimer)));
  window.addEventListener("hashchange", () => { if (videoTimer) stopVideo(); });
}

menuButton?.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!open));
  mainNav.classList.toggle("is-open", !open);
});
mainNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  menuButton?.setAttribute("aria-expanded", "false");
  mainNav.classList.remove("is-open");
}));

function lessonCard(lesson, admin = false) {
  const article = document.createElement("article");
  article.className = "library-card";
  const meta = document.createElement("p");
  meta.className = "lesson-meta";
  meta.textContent = `${lesson.level} · ${lesson.type}`;
  const title = document.createElement("h3");
  title.textContent = lesson.title;
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Darsni ochish";
  const content = document.createElement("p");
  content.className = "lesson-content";
  content.textContent = lesson.content;
  details.append(summary, content);
  article.append(meta, title, details);
  if (lesson.type === "Tinglash") {
    const listen = document.createElement("button");
    listen.type = "button";
    listen.className = "listen-lesson";
    listen.textContent = "Yaponcha matnni tinglash";
    listen.addEventListener("click", () => {
      const japanese = lesson.content.match(/[\u3040-\u30ff\u3400-\u9fff「」。、！？\s]{4,}/u)?.[0]?.trim();
      if (!japanese || !("speechSynthesis" in window)) { listen.textContent = "Talaffuz bu brauzerda mavjud emas"; return; }
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(japanese);
      utterance.lang = "ja-JP";
      speechSynthesis.speak(utterance);
    });
    article.append(listen);
  }

  if (admin) {
    const controls = document.createElement("div");
    controls.className = "lesson-controls";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Tahrirlash";
    edit.addEventListener("click", () => fillLessonForm(lesson));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "O‘chirish";
    remove.addEventListener("click", async () => {
      if (!window.confirm(`“${lesson.title}” darsini o‘chirasizmi?`)) return;
      try { await api(`/api/lessons/${lesson.id}`, { method: "DELETE" }); await loadLessons(); }
      catch (error) { showAdminMessage(error.message); }
    });
    controls.append(edit, remove);
    article.append(controls);
  } else if (currentUser) {
    const done = completedIds.has(Number(lesson.id));
    const complete = document.createElement("button");
    complete.type = "button";
    complete.className = "complete-lesson";
    complete.textContent = done ? "Dars tugallandi ✓" : "Darsni tugatish · +10 XP";
    complete.disabled = done;
    complete.addEventListener("click", async () => {
      try {
        await api("/api/progress", { method: "POST", body: JSON.stringify({ lessonId: Number(lesson.id) }) });
        completedIds.add(Number(lesson.id));
        completedLessons.push({ lessonId: Number(lesson.id), completedAt: new Date().toISOString() });
        renderLessons();
        renderProfile();
      } catch (error) { window.alert(error.message); }
    });
    article.append(complete);
  }
  return article;
}

function renderLessons() {
  const list = document.querySelector("#lesson-list");
  if (!list) return;
  const level = document.querySelector("#level-filter").value;
  const type = document.querySelector("#type-filter").value;
  document.querySelector("#darslar-title").textContent = level === "all" ? "Dars kutubxonasi" : level + " darslari";
  document.querySelector("#darslar-description").textContent = level === "all"
    ? "Daraja va yo‘nalish bo‘yicha tanlang, o‘zingizga mos darsdan boshlang."
    : level + " bosqichidagi darslar. Mavzuni tanlab, o‘qishni o‘z sur’atingizda davom ettiring.";
  const filtered = lessons.filter((lesson) => (level === "all" || lesson.level === level) && (type === "all" || lesson.type === type));
  list.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("p"); empty.textContent = "Bu tanlovda dars topilmadi."; list.append(empty); return;
  }
  filtered.forEach((lesson) => list.append(lessonCard(lesson)));
}

function showAdminMessage(message) {
  const target = document.querySelector("#admin-message");
  if (target) target.textContent = message;
}

function renderAdmin() {
  const section = document.querySelector("#admin");
  section.hidden = !currentUser?.isAdmin;
  if (!currentUser?.isAdmin) return;
  const list = document.querySelector("#admin-lessons");
  list.replaceChildren();
  lessons.forEach((lesson) => list.append(lessonCard(lesson, true)));
  api("/api/admin/stats").then((stats) => {
    document.querySelector("#admin-stats").textContent = `Foydalanuvchilar: ${stats.users} · Darslar: ${stats.lessons} · Tugallangan darslar: ${stats.completions}`;
  }).catch(() => {});
}

function fillLessonForm(lesson) {
  const form = document.querySelector("#lesson-form");
  form.elements.id.value = lesson.id;
  form.elements.level.value = lesson.level;
  form.elements.type.value = lesson.type;
  form.elements.title.value = lesson.title;
  form.elements.content.value = lesson.content;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

function renderProfile() {
  const target = document.querySelector("#profile-summary");
  const progress = document.querySelector("#kurs-progressi");
  if (!currentUser) {
    target.innerHTML = '<p>Rivojlanishingizni saqlash uchun <a href="#kirish">hisobingizga kiring</a> yoki <a href="#royxatdan-otish">yangi hisob yarating</a>.</p>';
    progress.value = 0;
    document.querySelector("#dashboard-completed").textContent = "0";
    document.querySelector("#dashboard-percent").textContent = "0%";
    document.querySelector("#dashboard-xp").textContent = "0";
    document.querySelector("#today-goal-progress").value = 0;
    document.querySelector("#today-goal-label").textContent = "0 / 3 dars";
    const achievements = document.querySelector("#profile-achievements");
    const item = document.createElement("li"); item.textContent = "Yutuqlaringiz saqlanishi uchun hisobingizga kiring.";
    achievements.replaceChildren(item);
    return;
  }
  const done = completedIds.size;
  const dayKey = (date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tashkent" }).format(date);
  const shiftedDay = (key, amount) => {
    const date = new Date(`${key}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
  };
  const activityDays = new Set(completedLessons.map((item) => {
    const timestamp = String(item.completedAt || "").replace(" ", "T");
    const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(timestamp) ? timestamp : `${timestamp}Z`);
    return Number.isNaN(date.getTime()) ? "" : dayKey(date);
  }).filter(Boolean));
  const today = dayKey(new Date());
  const todayCount = completedLessons.filter((item) => {
    const timestamp = String(item.completedAt || "").replace(" ", "T");
    const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(timestamp) ? timestamp : `${timestamp}Z`);
    return !Number.isNaN(date.getTime()) && dayKey(date) === today;
  }).length;
  let streak = 0;
  let streakDate = activityDays.has(today) ? today : shiftedDay(today, -1);
  while (activityDays.has(streakDate)) {
    streak += 1;
    streakDate = shiftedDay(streakDate, -1);
  }
  const dailyGoal = 3;
  document.querySelector("#today-goal-progress").value = Math.min(todayCount, dailyGoal);
  document.querySelector("#today-goal-label").textContent = `${Math.min(todayCount, dailyGoal)} / ${dailyGoal} dars`;
  const selectedLevel = LEVELS.find((level) => lessons.some((lesson) => lesson.level === level && !completedIds.has(Number(lesson.id)))) || "N1";
  const d = document.createElement("dl");
  const entries = [["Ism", currentUser.name], ["Email", currentUser.email], ["Joriy JLPT darajasi", selectedLevel], ["Tugallangan darslar", String(done)], ["XP", String(done * 10)], ["Bugungi darslar", `${todayCount} / ${dailyGoal}`], ["Kunlik ketma-ketlik", `${streak} kun`], ["Saqlanish joyi", "Hisobingiz · server bazasi"]];
  for (const [label, value] of entries) {
    const dt = document.createElement("dt"); dt.textContent = label;
    const dd = document.createElement("dd"); dd.textContent = value;
    d.append(dt, dd);
  }
  target.replaceChildren(d);
  progress.value = lessons.length ? Math.round(done / lessons.length * 100) : 0;
  document.querySelector("#dashboard-completed").textContent = String(done);
  document.querySelector("#dashboard-percent").textContent = `${progress.value}%`;
  document.querySelector("#dashboard-xp").textContent = String(done * 10);
  document.querySelector("#xp-result").textContent = `Darslarni tugatib XP to‘plang. Jami: ${done * 10} XP.`;
  const achievements = document.querySelector("#profile-achievements");
  const badges = [];
  if (done >= 1) badges.push("Birinchi qadam — birinchi darsni tugatdingiz.");
  if (done >= 5) badges.push("Muntazam o‘quvchi — 5 ta darsni yakunladingiz.");
  if (done >= 10) badges.push("Bilim izlovchi — 10 ta darsni yakunladingiz.");
  if (streak >= 3) badges.push(`Izchil o‘quvchi — ${streak} kun ketma-ket mashq qildingiz.`);
  if (!badges.length) badges.push("Birinchi darsingizni tugatganingizdan keyin yutuqlar shu yerda ko‘rinadi.");
  achievements.replaceChildren(...badges.map((badge) => { const item = document.createElement("li"); item.textContent = badge; return item; }));
}

async function refreshSession() {
  try {
    const { user } = await api("/api/session");
    currentUser = user;
    if (user) {
      const result = await api("/api/progress");
      completedIds = new Set(result.lessons.map((item) => Number(item.lessonId)));
      completedLessons = result.lessons;
    } else { completedIds = new Set(); completedLessons = []; }
  } catch { currentUser = null; completedIds = new Set(); completedLessons = []; }
  renderLessons();
  renderProfile();
  renderAdmin();
  showPageFromHash();
  const actions = document.querySelector(".header-actions");
  actions.querySelector(".account-name")?.remove();
  actions.querySelector(".logout-header")?.remove();
  actions.querySelector(".admin-header")?.remove();
  if (currentUser) {
    const name = document.createElement("span"); name.className = "account-name"; name.textContent = currentUser.name;
    const logout = document.createElement("button"); logout.type = "button"; logout.className = "logout-header"; logout.textContent = "Chiqish";
    logout.addEventListener("click", logoutUser);
    actions.append(name, logout);
    if (currentUser.isAdmin) {
      const adminLink = document.createElement("a"); adminLink.className = "admin-header"; adminLink.href = "#admin"; adminLink.textContent = "Admin";
      actions.prepend(adminLink);
    }
  }
}

async function loadLessons() {
  try {
    const result = await api("/api/lessons");
    lessons = result.lessons;
    renderLessons();
    renderAdmin();
    renderProfile();
  } catch {
    const list = document.querySelector("#lesson-list");
    list.replaceChildren();
    const message = document.createElement("p");
    message.textContent = "Darslarni ko‘rish uchun loyihani Node.js serverida ishga tushiring (npm start).";
    list.append(message);
  }
}

document.querySelector("#level-filter")?.addEventListener("change", renderLessons);
document.querySelector("#type-filter")?.addEventListener("change", renderLessons);

document.querySelectorAll("[data-auth]").forEach((form) => form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const message = form.querySelector(".form-message");
  const isRegister = form.dataset.auth === "register";
  const password = String(data.get("password"));
  if (isRegister && password !== String(data.get("confirmPassword"))) {
    message.textContent = "Parollar bir xil emas. Qaytadan tekshiring.";
    return;
  }
  const payload = isRegister
    ? { name: data.get("name"), username: data.get("username"), email: data.get("email"), password }
    : { email: data.get("email"), password };
  try {
    const result = await api(`/api/${form.dataset.auth}`, { method: "POST", body: JSON.stringify(payload) });
    message.textContent = `Xush kelibsiz, ${result.user.name}! Hisobingiz saqlandi.`;
    form.reset();
    await refreshSession();
    location.hash = currentUser?.isAdmin ? "#admin" : "#profil";
  } catch (error) { message.textContent = error.message; }
}));

async function logoutUser() {
  try { await api("/api/logout", { method: "POST", body: "{}" }); } catch { /* session may already have expired */ }
  currentUser = null;
  completedIds = new Set();
  completedLessons = [];
  await refreshSession();
}
document.querySelector("#logout-button")?.addEventListener("click", logoutUser);

const lessonForm = document.querySelector("#lesson-form");
const adminUserForm = document.querySelector("#admin-user-form");
adminUserForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(adminUserForm);
  const message = document.querySelector("#admin-user-message");
  const details = {
    name: String(data.get("name") || "").trim(),
    username: String(data.get("username") || "").trim(),
    email: String(data.get("email") || "").trim(),
    password: String(data.get("password") || ""),
  };
  try {
    const result = await api("/api/admin/users", { method: "POST", body: JSON.stringify(details) });
    message.textContent = `${result.user.name} uchun admin akkaunti yaratildi (${result.user.email}).`;
    adminUserForm.reset();
    await renderAdmin();
  } catch (error) { message.textContent = error.message; }
});

lessonForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(lessonForm);
  const lesson = { level: data.get("level"), type: data.get("type"), title: data.get("title"), content: data.get("content") };
  try {
    if (data.get("id")) await api(`/api/lessons/${data.get("id")}`, { method: "PUT", body: JSON.stringify(lesson) });
    else await api("/api/lessons", { method: "POST", body: JSON.stringify(lesson) });
    lessonForm.reset();
    lessonForm.elements.id.value = "";
    showAdminMessage("Dars muvaffaqiyatli saqlandi.");
    await loadLessons();
  } catch (error) { showAdminMessage(error.message); }
});
document.querySelector("#cancel-edit")?.addEventListener("click", () => {
  lessonForm.reset(); lessonForm.elements.id.value = ""; showAdminMessage("");
});

document.querySelector("#quiz-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = new FormData(event.currentTarget).get("savol1");
  const result = document.querySelector("#natija");
  if (answer !== "suv") {
    result.textContent = "Hali to‘g‘ri emas. 水 (みず / mizu) — suv degani. Yana urinib ko‘ring!";
    return;
  }
  result.textContent = "To‘g‘ri! 水 (みず / mizu) — suv degani. Darsni tugatib XP oling.";
});

document.querySelector("#speak-word")?.addEventListener("click", () => {
  if (!("speechSynthesis" in window)) { document.querySelector("#speak-word").textContent = "Bu brauzer talaffuzni qo‘llamaydi"; return; }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance("みず"); utterance.lang = "ja-JP"; speechSynthesis.speak(utterance);
});

document.querySelector("#speak-listening")?.addEventListener("click", () => {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance("おはようございます。わたしはアリです。");
  utterance.lang = "ja-JP";
  speechSynthesis.speak(utterance);
});

document.querySelector("#flip-card")?.addEventListener("click", (event) => {
  const card = event.currentTarget.closest("article");
  const translation = card.querySelector("dl dd:last-of-type");
  const sentence = card.querySelector("p:nth-of-type(2)");
  const show = translation.hidden;
  translation.hidden = !show;
  if (sentence) sentence.hidden = !show;
  event.currentTarget.textContent = show ? "Tarjimani yashirish" : "Tarjimani ko‘rsatish";
});

async function start() {
  await Promise.all([loadLessons(), refreshSession()]);
}
start();

