const summaryGrid = document.getElementById("summaryGrid");
const projectTableBody = document.getElementById("projectTableBody");
const lastUpdated = document.getElementById("lastUpdated");
const searchInput = document.getElementById("searchInput");
const sortInput = document.getElementById("sortInput");
const releaseTitle = document.getElementById("releaseTitle");
const releaseMeta = document.getElementById("releaseMeta");
const releaseIncluded = document.getElementById("releaseIncluded");
const releaseWhy = document.getElementById("releaseWhy");
const intelligenceTitle = document.getElementById("intelligenceTitle");
const intelligenceMeta = document.getElementById("intelligenceMeta");
const intelligenceList = document.getElementById("intelligenceList");
const metadataForm = document.getElementById("metadataForm");
const projectSelect = document.getElementById("projectSelect");
const manualStatusInput = document.getElementById("manualStatusInput");
const ownerInput = document.getElementById("ownerInput");
const priorityInput = document.getElementById("priorityInput");
const nextStepInput = document.getElementById("nextStepInput");
const noteInput = document.getElementById("noteInput");
const saveState = document.getElementById("saveState");
const saveButton = document.getElementById("saveButton");

let allProjects = [];
let selectedProjectName = "";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entityMap = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entityMap[char];
  });
}

function formatVersionDetails(details) {
  if (!Array.isArray(details) || !details.length) {
    return "No version file";
  }

  return details
    .map((detail) => `${detail.label}: ${detail.version}`)
    .join(" • ");
}

function manualStatusClass(value) {
  if (value === "Blocked") {
    return "manual blocked";
  }
  if (value === "Ready to demo") {
    return "manual ready";
  }
  return "manual";
}

function renderSummary(summary) {
  const cards = [
    { label: "Total Projects", value: summary.total, detail: "Folders tracked" },
    { label: "Updated Today", value: summary.updatedToday, detail: "Fresh signal" },
    { label: "High Signal", value: summary.highSignal, detail: "Priority-worthy repo movement" },
    { label: "Blocked", value: summary.blocked, detail: summary.asOf },
  ];

  summaryGrid.innerHTML = cards
    .map(
      (card) => `
        <div class="summary-card">
          <span>${escapeHtml(card.label)}</span>
          <strong>${escapeHtml(card.value)}</strong>
          <p>${escapeHtml(card.detail)}</p>
        </div>
      `,
    )
    .join("");
}

function renderRelease(release) {
  if (!release) {
    releaseTitle.textContent = "Repo Intelligence";
    releaseMeta.textContent = "No release notes available.";
    releaseIncluded.innerHTML = "";
    releaseWhy.innerHTML = "";
    return;
  }

  releaseTitle.textContent = `${release.name} v${release.version}`;
  releaseMeta.textContent = `Released ${release.releasedOn}`;
  releaseIncluded.innerHTML = (release.included || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  releaseWhy.innerHTML = (release.why || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
}

function priorityClass(value) {
  return String(value || "low").toLowerCase();
}

function sortProjects(projects) {
  const items = [...projects];
  const manualStatusOrder = {
    "Ready to demo": 0,
    Blocked: 1,
    Waiting: 2,
    "On track": 3,
    Unspecified: 4,
  };
  const priorityOrder = {
    Critical: 0,
    High: 1,
    Normal: 2,
    Low: 3,
  };

  if (sortInput.value === "manual-status") {
    items.sort((left, right) => {
      const leftRank = manualStatusOrder[left.manual.manualStatus] ?? 99;
      const rightRank = manualStatusOrder[right.manual.manualStatus] ?? 99;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return left.name.localeCompare(right.name);
    });
    return items;
  }

  if (sortInput.value === "priority") {
    items.sort((left, right) => {
      const leftRank = priorityOrder[left.manual.priority] ?? priorityOrder[left.intelligence.importantUpdates[0]?.priority] ?? 99;
      const rightRank = priorityOrder[right.manual.priority] ?? priorityOrder[right.intelligence.importantUpdates[0]?.priority] ?? 99;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return left.name.localeCompare(right.name);
    });
    return items;
  }

  items.sort((left, right) => new Date(right.lastActivityAt).getTime() - new Date(left.lastActivityAt).getTime());
  return items;
}

function getVisibleProjects() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = allProjects.filter((project) => {
    if (!query) {
      return true;
    }

    return [
      project.name,
      project.status,
      project.manual.manualStatus,
      project.manual.owner,
      project.manual.priority,
      project.intelligence.summary,
      ...(project.intelligence.importantUpdates || []).map((item) => `${item.title} ${item.priority} ${item.areas.join(" ")}`),
      project.manual.nextStep,
      project.manual.note,
      project.version,
      formatVersionDetails(project.versionDetails),
      project.whatsNew,
      project.latestRef,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  return sortProjects(filtered);
}

function renderIntelligence(project) {
  if (!project) {
    intelligenceTitle.textContent = "Project update priorities";
    intelligenceMeta.textContent = "Select a project.";
    intelligenceList.innerHTML = "";
    return;
  }

  intelligenceTitle.textContent = `${project.name} priorities`;
  const branch = project.intelligence.branch ? `Branch ${project.intelligence.branch}` : "No branch info";
  intelligenceMeta.textContent = `${project.intelligence.summary} • ${branch}`;

  if (!project.intelligence.importantUpdates.length) {
    intelligenceList.innerHTML = '<div class="empty-row">No high-signal repo updates detected.</div>';
    return;
  }

  intelligenceList.innerHTML = project.intelligence.importantUpdates
    .map(
      (item) => `
        <article class="brief-card">
          <div class="brief-card-header">
            <div>
              <h4>${escapeHtml(item.title)}</h4>
              <div class="brief-tags">
                <span class="priority-pill ${escapeHtml(priorityClass(item.priority))}">${escapeHtml(item.priority)}</span>
                ${item.areas.map((area) => `<span class="brief-tag">${escapeHtml(area)}</span>`).join("")}
              </div>
            </div>
            <small>${escapeHtml(item.latestRef || "")}</small>
          </div>
          <ul class="evidence-list">
            ${item.why.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
          </ul>
          <ul class="file-list">
            ${item.evidence.map((evidence) => `<li>${escapeHtml(evidence)}</li>`).join("")}
          </ul>
        </article>
      `,
    )
    .join("");
}

function renderProjectOptions() {
  projectSelect.innerHTML = allProjects
    .map(
      (project) =>
        `<option value="${escapeHtml(project.name)}">${escapeHtml(project.name)}</option>`,
    )
    .join("");
}

function fillForm(project) {
  if (!project) {
    return;
  }

  selectedProjectName = project.name;
  projectSelect.value = project.name;
  manualStatusInput.value = project.manual.manualStatus;
  ownerInput.value = project.manual.owner;
  priorityInput.value = project.manual.priority;
  nextStepInput.value = project.manual.nextStep;
  noteInput.value = project.manual.note;
  saveState.textContent = project.manual.updatedAt
    ? `Saved ${new Date(project.manual.updatedAt).toLocaleString()}`
    : "No saved overrides yet.";
  renderIntelligence(project);
}

function renderTable(projects) {
  if (!projects.length) {
    projectTableBody.innerHTML = '<tr><td colspan="8" class="empty-row">No matching projects.</td></tr>';
    return;
  }

  projectTableBody.innerHTML = projects
    .map(
      (project) => `
        <tr data-project="${escapeHtml(project.name)}" class="${project.name === selectedProjectName ? "is-selected" : ""}">
          <td class="project-cell">
            <strong>${escapeHtml(project.name)}</strong>
            <small>${escapeHtml(project.manual.owner || project.rootPath)}</small>
          </td>
          <td>
            <span class="status-pill ${escapeHtml(project.freshness)}">${escapeHtml(project.status)}</span>
          </td>
          <td>
            <span class="status-pill ${escapeHtml(manualStatusClass(project.manual.manualStatus))}">${escapeHtml(project.manual.manualStatus)}</span>
            <small>${escapeHtml(project.manual.owner || "No owner")}</small>
          </td>
          <td>
            <span class="priority-pill ${escapeHtml(priorityClass(project.intelligence.importantUpdates[0]?.priority || "Low"))}">${escapeHtml(project.intelligence.importantUpdates[0]?.priority || project.manual.priority)}</span>
            <small>${escapeHtml(project.intelligence.summary)}</small>
          </td>
          <td>
            <div class="version-chip">${escapeHtml(project.version)}</div>
            <small>${escapeHtml(formatVersionDetails(project.versionDetails))}</small>
          </td>
          <td class="what-new">
            <div>${escapeHtml(project.manual.nextStep || "No next step captured")}</div>
            <small>${escapeHtml(project.manual.note || "No notes")}</small>
          </td>
          <td class="what-new">
            <div>${escapeHtml(project.whatsNew)}</div>
            <small class="meta-ref">${escapeHtml(project.latestRef)}</small>
          </td>
          <td>
            <div>${escapeHtml(project.lastActivityLabel)}</div>
            <small>${escapeHtml(new Date(project.lastActivityAt).toLocaleString())}</small>
          </td>
        </tr>
      `,
    )
    .join("");

  for (const row of projectTableBody.querySelectorAll("tr[data-project]")) {
    row.addEventListener("click", () => {
      const project = allProjects.find((item) => item.name === row.dataset.project);
      fillForm(project);
      renderTable(getVisibleProjects());
    });
  }
}

function refreshView(payload) {
  allProjects = payload.projects;
  renderSummary(payload.summary);
  renderRelease(payload.release);
  renderProjectOptions();

  if (!selectedProjectName && allProjects[0]) {
    selectedProjectName = allProjects[0].name;
  }

  const selected = allProjects.find((project) => project.name === selectedProjectName) || allProjects[0];
  if (selected) {
    fillForm(selected);
  }

  renderTable(getVisibleProjects());
  lastUpdated.textContent = `Live as of ${payload.summary.asOf}`;
}

async function loadProjects() {
  try {
    const response = await fetch("/api/projects", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Request failed with ${response.status}`);
    }

    const payload = await response.json();
    refreshView(payload);
  } catch (error) {
    projectTableBody.innerHTML = `<tr><td colspan="8" class="empty-row">${escapeHtml(error.message)}</td></tr>`;
    lastUpdated.textContent = "Refresh failed";
  }
}

async function saveMetadata(event) {
  event.preventDefault();

  saveButton.disabled = true;
  saveState.textContent = "Saving…";

  try {
    const response = await fetch("/api/project-metadata", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        projectName: projectSelect.value,
        manualStatus: manualStatusInput.value,
        owner: ownerInput.value,
        priority: priorityInput.value,
        nextStep: nextStepInput.value,
        note: noteInput.value,
      }),
    });

    if (!response.ok) {
      throw new Error(`Save failed with ${response.status}`);
    }

    selectedProjectName = projectSelect.value;
    saveState.textContent = "Saved. Refreshing table…";
    await loadProjects();
  } catch (error) {
    saveState.textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
}

searchInput.addEventListener("input", () => renderTable(getVisibleProjects()));
sortInput.addEventListener("change", () => renderTable(getVisibleProjects()));
projectSelect.addEventListener("change", () => {
  const project = allProjects.find((item) => item.name === projectSelect.value);
  fillForm(project);
  renderTable(getVisibleProjects());
});
metadataForm.addEventListener("submit", saveMetadata);

loadProjects();
setInterval(loadProjects, 60_000);
