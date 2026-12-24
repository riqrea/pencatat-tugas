const form = document.querySelector("#task-form");
const tasksBody = document.querySelector("#tasks");
const message = document.querySelector("#message");

async function loadTasks() {
  const response = await fetch("/api/tugas");
  const tasks = await response.json();
  tasksBody.innerHTML = "";

  tasks.forEach((task) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(task.nama_aplikasi)}</td>
      <td>${escapeHtml(task.modul)}</td>
      <td>${escapeHtml(task.tugas)}</td>
      <td>${escapeHtml(task.keterangan || "")}</td>
      <td>
        <select class="status" data-id="${task.id}">
          <option value="antri" ${task.status === "antri" ? "selected" : ""}>Antri</option>
          <option value="selesai" ${task.status === "selesai" ? "selected" : ""}>Selesai</option>
          <option value="dibatalkan" ${task.status === "dibatalkan" ? "selected" : ""}>Dibatalkan</option>
        </select>
      </td>
      <td><button type="button" class="delete" data-id="${task.id}">Hapus</button></td>
    `;
    tasksBody.appendChild(row);
  });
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
  await fetch(`/api/tugas/${event.target.dataset.id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: event.target.value })
  });
});

tasksBody.addEventListener("click", async (event) => {
  if (!event.target.classList.contains("delete")) return;
  if (!confirm("Hapus tugas ini?")) return;
  await fetch(`/api/tugas/${event.target.dataset.id}`, { method: "DELETE" });
  await loadTasks();
});

loadTasks();
