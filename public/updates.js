const updateForm = document.querySelector("#update-form");
const updatesBody = document.querySelector("#updates");
const updateMessage = document.querySelector("#update-message");
const editUpdateDialog = document.querySelector("#edit-update-dialog");
const editUpdateForm = document.querySelector("#edit-update-form");
const editUpdateMessage = document.querySelector("#edit-update-message");
let editingUpdateId = null;

function escapeUpdateHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

function formatCommits(value) {
  if (!value) return "-";
  return value.split(/\r?\n/).filter(Boolean).map((commit) =>
    `<div class="commit-item">${escapeUpdateHtml(commit)}</div>`
  ).join("");
}

async function loadUpdates() {
  const response = await fetch("/api/pembaharuan");
  const updates = await response.json();
  updatesBody.innerHTML = "";

  updates.forEach((update) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeUpdateHtml(update.isi)}</td>
      <td>${escapeUpdateHtml(update.nama_aplikasi)}</td>
      <td>${escapeUpdateHtml(update.tanggal_pembaharuan)}</td>
      <td>${escapeUpdateHtml(update.keterangan || "")}</td>
      <td>${formatCommits(update.daftar_commit)}</td>
      <td class="action-buttons">
        <button type="button" class="edit-update" data-id="${update.id}">Edit</button>
        <button type="button" class="delete-update" data-id="${update.id}">Hapus</button>
      </td>
    `;
    updatesBody.appendChild(row);
  });
}

updateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  updateMessage.textContent = "";
  const data = Object.fromEntries(new FormData(updateForm));
  const response = await fetch("/api/pembaharuan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    updateMessage.textContent = (await response.json()).error;
    return;
  }
  updateForm.reset();
  await loadUpdates();
});

updatesBody.addEventListener("click", async (event) => {
  if (event.target.classList.contains("edit-update")) {
    const response = await fetch("/api/pembaharuan");
    const updates = await response.json();
    const update = updates.find((item) => item.id === Number(event.target.dataset.id));
    if (!update) return;
    editingUpdateId = update.id;
    editUpdateForm.elements.isi.value = update.isi;
    editUpdateForm.elements.nama_aplikasi.value = update.nama_aplikasi;
    editUpdateForm.elements.tanggal_pembaharuan.value = update.tanggal_pembaharuan;
    editUpdateForm.elements.keterangan.value = update.keterangan || "";
    editUpdateForm.elements.daftar_commit.value = update.daftar_commit || "";
    editUpdateMessage.textContent = "";
    editUpdateDialog.showModal();
  } else if (event.target.classList.contains("delete-update")) {
    if (!confirm("Hapus pembaharuan ini?")) return;
    await fetch(`/api/pembaharuan/${event.target.dataset.id}`, { method: "DELETE" });
    await loadUpdates();
  }
});

editUpdateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(editUpdateForm));
  const response = await fetch(`/api/pembaharuan/${editingUpdateId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    editUpdateMessage.textContent = (await response.json()).error;
    return;
  }
  editUpdateDialog.close();
  await loadUpdates();
});

document.querySelector("#cancel-edit-update").addEventListener("click", () => editUpdateDialog.close());

document.querySelectorAll(".tab-button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab-button").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.remove("active"));
    button.classList.add("active");
    document.querySelector(`#${button.dataset.tab}`).classList.add("active");
  });
});

loadUpdates();
