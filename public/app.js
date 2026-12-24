const form = document.querySelector("#task-form");
const tasksBody = document.querySelector("#tasks");
const message = document.querySelector("#message");
const editDialog = document.querySelector("#edit-dialog");
const editForm = document.querySelector("#edit-form");
const editMessage = document.querySelector("#edit-message");
const filterApp = document.querySelector("#filter-app");
const filterModule = document.querySelector("#filter-module");
const filterStatus = document.querySelector("#filter-status");
const resetFilters = document.querySelector("#reset-filters");
let editingTaskId = null;
let allTasks = [];

async function loadTasks() {
  const response = await fetch("/api/tugas");
  allTasks = await response.json();
  renderTasks();
}

function renderTasks() {
  tasksBody.innerHTML = "";
  const appQuery = filterApp.value.trim().toLowerCase();
  const moduleQuery = filterModule.value.trim().toLowerCase();
  const statusQuery = filterStatus.value;
  const tasks = allTasks.filter((task) =>
    task.nama_aplikasi.toLowerCase().includes(appQuery) &&
    task.modul.toLowerCase().includes(moduleQuery) &&
    (!statusQuery || task.status === statusQuery)
  );

  tasks.forEach((task) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(task.nama_aplikasi)}</td>
      <td>${escapeHtml(task.modul)}</td>
      <td>${escapeHtml(task.tugas)}</td>
      <td>${escapeHtml(task.keterangan || "")}</td>
      <td>
        <select class="status status-${task.status}" data-id="${task.id}">
          ${statusOptions(task.status)}
        </select>
      </td>
      <td>${renderHistory(task.history)}</td>
      <td class="action-buttons">
        <button type="button" class="edit" data-id="${task.id}">Edit</button>
        <button type="button" class="delete" data-id="${task.id}">Hapus</button>
      </td>
    `;
    tasksBody.appendChild(row);
  });
}

const STATUS_LABELS = {
  antri: "Antri",
  progress: "Progress",
  selesai: "Selesai",
  publish: "Publish",
  batal: "Batal",
  revisi: "Revisi"
};

function statusOptions(current) {
  return Object.entries(STATUS_LABELS).map(([value, label]) =>
    `<option value="${value}" ${current === value ? "selected" : ""}>${label}</option>`
  ).join("");
}

function renderHistory(history = []) {
  if (!history.length) return "-";
  return history.map((item) =>
    `<span class="history-item status-${item.status}">${escapeHtml(STATUS_LABELS[item.status] || item.status)} · ${escapeHtml(item.changed_at)}</span>`
  ).join("<br>");
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "";
  const data = Object.fromEntries(new FormData(form));

  const response = await fetch("/api/tugas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    const result = await response.json();
    message.textContent = result.error;
    return;
  }

  form.reset();
  await loadTasks();
});

tasksBody.addEventListener("change", async (event) => {
  if (!event.target.classList.contains("status")) return;
  const response = await fetch(`/api/tugas/${event.target.dataset.id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: event.target.value })
  });
  if (response.ok) await loadTasks();
});

tasksBody.addEventListener("click", async (event) => {
  if (event.target.classList.contains("edit")) {
    const id = event.target.dataset.id;
    const response = await fetch("/api/tugas");
    const tasks = await response.json();
    const task = tasks.find((item) => item.id === Number(id));
    if (!task) return;
    editingTaskId = task.id;
    editForm.elements.nama_aplikasi.value = task.nama_aplikasi;
    editForm.elements.modul.value = task.modul;
    editForm.elements.tugas.value = task.tugas;
    editForm.elements.keterangan.value = task.keterangan || "";
    editForm.elements.status.value = task.status;
    editMessage.textContent = "";
    editDialog.showModal();
    return;
  }

  if (!event.target.classList.contains("delete")) return;
  if (!confirm("Hapus tugas ini?")) return;
  await fetch(`/api/tugas/${event.target.dataset.id}`, { method: "DELETE" });
  await loadTasks();
});

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  editMessage.textContent = "";
  const data = Object.fromEntries(new FormData(editForm));
  const response = await fetch(`/api/tugas/${editingTaskId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    const result = await response.json();
    editMessage.textContent = result.error;
    return;
  }
  editDialog.close();
  await loadTasks();
});

document.querySelector("#cancel-edit").addEventListener("click", () => editDialog.close());

[filterApp, filterModule, filterStatus].forEach((control) => {
  control.addEventListener(control.tagName === "SELECT" ? "change" : "input", renderTasks);
});

resetFilters.addEventListener("click", () => {
  filterApp.value = "";
  filterModule.value = "";
  filterStatus.value = "";
  renderTasks();
});

loadTasks();
