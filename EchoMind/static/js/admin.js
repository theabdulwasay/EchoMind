/**
 * EchoMind Admin & Analytics Panel Controller
 */

let intentsData = [];
let chartIntentsInstance = null;
let chartVolumeInstance = null;

// DOM Cache
const intentsList = document.getElementById("intentsList");
const fallbackLogsList = document.getElementById("fallbackLogsList");
const searchIntents = document.getElementById("searchIntents");
const btnCreateIntent = document.getElementById("btnCreateIntent");
const intentModal = document.getElementById("intentModal");
const intentForm = document.getElementById("intentForm");
const intentModalTitle = document.getElementById("intentModalTitle");
const btnCloseIntentModal = document.getElementById("btnCloseIntentModal");
const btnCancelIntentModal = document.getElementById("btnCancelIntentModal");

// Form inputs
const intentIdField = document.getElementById("intentIdField");
const intentTagField = document.getElementById("intentTagField");
const intentPatternsField = document.getElementById("intentPatternsField");
const intentResponsesField = document.getElementById("intentResponsesField");

window.addEventListener("DOMContentLoaded", () => {
  setupTabs();
  loadAnalytics(); // Load default tab (Analytics)
  setupIntentForm();
  
  searchIntents.addEventListener("input", filterIntentsTable);
});

// Setup tab navigation switching
function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      // Deactivate current active tab
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      
      // Activate selected tab
      btn.classList.add("active");
      const targetPanel = document.getElementById(btn.dataset.tab);
      if (targetPanel) targetPanel.classList.add("active");

      // Lazy load tab data
      if (btn.dataset.tab === "tabAnalytics") {
        loadAnalytics();
      } else if (btn.dataset.tab === "tabIntents") {
        loadIntents();
      } else if (btn.dataset.tab === "tabLogs") {
        loadFallbackLogs();
      }
    });
  });
}

// Fetch Telemetry & Analytics and render metrics + charts
async function loadAnalytics() {
  try {
    const res = await fetch("/api/analytics");
    const data = await res.json();
    
    // Update metric cards
    document.getElementById("metricTotalMsg").textContent = data.total_messages;
    document.getElementById("metricAvgConf").textContent = (data.avg_confidence * 100).toFixed(1) + "%";
    document.getElementById("metricAvgLat").textContent = data.avg_latency.toFixed(3) + "s";
    document.getElementById("metricFallbackRate").textContent = (data.fallback_rate * 100).toFixed(1) + "%";
    
    const thumbsUp = data.feedback.thumbs_up;
    const thumbsDown = data.feedback.thumbs_down;
    document.getElementById("metricFeedbackRatio").innerHTML = `
      <span style="color:var(--accent)">▲ ${thumbsUp}</span> / 
      <span style="color:var(--danger)">▼ ${thumbsDown}</span>
    `;

    renderCharts(data.intent_distribution, data.daily_volume);
  } catch (err) {
    console.error("Failed to load analytics:", err);
  }
}

// Render dynamic charts using Chart.js CDN
function renderCharts(distribution, volume) {
  // Chart Colors config
  const gridColor = "#1e2d4a";
  const textColor = "#94a3b8";

  // --- 1. Intent triggers bar chart ---
  const ctxIntents = document.getElementById("chartIntents").getContext("2d");
  
  const labels = distribution.map(d => d.tag);
  const counts = distribution.map(d => d.count);
  
  if (chartIntentsInstance) {
    chartIntentsInstance.destroy();
  }
  
  chartIntentsInstance = new Chart(ctxIntents, {
    type: "bar",
    data: {
      labels: labels.length > 0 ? labels : ["No data"],
      datasets: [{
        label: "Messages Matched",
        data: counts.length > 0 ? counts : [0],
        backgroundColor: "rgba(16, 185, 129, 0.4)",
        borderColor: "rgba(16, 185, 129, 1)",
        borderWidth: 1.5,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { color: gridColor }, ticks: { color: textColor } },
        y: { grid: { color: gridColor }, ticks: { color: textColor, stepSize: 1 } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });

  // --- 2. Load daily message line chart ---
  const ctxVolume = document.getElementById("chartVolume").getContext("2d");
  
  const volLabels = volume.map(v => v.date);
  const volCounts = volume.map(v => v.count);
  
  if (chartVolumeInstance) {
    chartVolumeInstance.destroy();
  }
  
  chartVolumeInstance = new Chart(ctxVolume, {
    type: "line",
    data: {
      labels: volLabels.length > 0 ? volLabels : ["No data"],
      datasets: [{
        label: "Exchange Count",
        data: volCounts.length > 0 ? volCounts : [0],
        backgroundColor: "rgba(139, 92, 246, 0.2)",
        borderColor: "rgba(139, 92, 246, 1)",
        borderWidth: 2,
        tension: 0.3,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { grid: { color: gridColor }, ticks: { color: textColor } },
        y: { grid: { color: gridColor }, ticks: { color: textColor, stepSize: 5 } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// Fetch all database intents
async function loadIntents() {
  try {
    const res = await fetch("/api/intents");
    intentsData = await res.json();
    renderIntentsTable(intentsData);
  } catch (err) {
    console.error("Failed to load intents:", err);
  }
}

// Render database intents table HTML rows
function renderIntentsTable(intents) {
  intentsList.innerHTML = "";
  
  intents.forEach(intent => {
    const tr = document.createElement("tr");
    
    // Format patterns as badge lists
    const patternsHTML = intent.patterns.map(p => 
      `<span class="badge badge-pattern">${escapeHtml(p)}</span>`
    ).join(" ");

    // Format responses as bullet lists
    const responsesHTML = "<ul>" + intent.responses.map(r => 
      `<li>${escapeHtml(r)}</li>`
    ).join("") + "</ul>";

    tr.innerHTML = `
      <td><span class="badge badge-tag">${escapeHtml(intent.tag)}</span></td>
      <td><div style="max-height:120px; overflow-y:auto;">${patternsHTML || '<span class="text-muted">None</span>'}</div></td>
      <td><div style="max-height:120px; overflow-y:auto;">${responsesHTML}</div></td>
      <td class="actions-cell">
        <button class="btn btn-secondary btn-icon-only edit-intent-btn" title="Edit intent">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="btn btn-secondary btn-icon-only delete delete-intent-btn" title="Delete intent">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </td>
    `;

    // Bind actions
    tr.querySelector(".edit-intent-btn").addEventListener("click", () => openEditIntentModal(intent));
    tr.querySelector(".delete-intent-btn").addEventListener("click", () => deleteIntent(intent.id, intent.tag));

    intentsList.appendChild(tr);
  });
}

// Search bar filters
function filterIntentsTable() {
  const query = searchIntents.value.toLowerCase().trim();
  if (!query) {
    renderIntentsTable(intentsData);
    return;
  }

  const filtered = intentsData.filter(intent => {
    const matchTag = intent.tag.toLowerCase().includes(query);
    const matchPatterns = intent.patterns.some(p => p.toLowerCase().includes(query));
    const matchResponses = intent.responses.some(r => r.toLowerCase().includes(query));
    return matchTag || matchPatterns || matchResponses;
  });

  renderIntentsTable(filtered);
}

// Hook Form Submit and Modal closures
function setupIntentForm() {
  btnCreateIntent.addEventListener("click", () => {
    openCreateIntentModal();
  });

  const closeModal = () => {
    intentModal.classList.remove("active");
  };

  btnCloseIntentModal.addEventListener("click", closeModal);
  btnCancelIntentModal.addEventListener("click", closeModal);

  intentForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    
    const intentId = intentIdField.value;
    const tag = intentTagField.value.trim();
    
    // Split textareas by newline to extract lists
    const patterns = intentPatternsField.value
      .split("\n")
      .map(p => p.trim())
      .filter(p => p.length > 0);
      
    const responses = intentResponsesField.value
      .split("\n")
      .map(r => r.trim())
      .filter(r => r.length > 0);

    const payload = { tag, patterns, responses };
    const method = intentId ? "PUT" : "POST";
    const url = intentId ? `/api/intents/${intentId}` : "/api/intents";

    try {
      const res = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      const data = await res.json();
      if (!res.ok) {
        alert("Error saving intent: " + (data.error || "Unknown error"));
        return;
      }

      closeModal();
      loadIntents();
      showToast(intentId ? "Intent updated successfully!" : "Intent created successfully!");
    } catch (err) {
      console.error(err);
      alert("API request failed.");
    }
  });
}

function openCreateIntentModal(prefilledPattern = "") {
  intentModalTitle.textContent = "Add Predefined Intent";
  intentIdField.value = "";
  intentTagField.value = "";
  intentTagField.disabled = false;
  intentPatternsField.value = prefilledPattern;
  intentResponsesField.value = "";
  
  intentModal.classList.add("active");
  intentTagField.focus();
}

function openEditIntentModal(intent) {
  intentModalTitle.textContent = "Edit Predefined Intent";
  intentIdField.value = intent.id;
  intentTagField.value = intent.tag;
  intentTagField.disabled = true; // Tag names act as identifiers, edit patterns/responses instead
  intentPatternsField.value = intent.patterns.join("\n");
  intentResponsesField.value = intent.responses.join("\n");
  
  intentModal.classList.add("active");
  intentPatternsField.focus();
}

async function deleteIntent(id, tag) {
  if (!confirm(`Are you sure you want to delete the intent tag '${tag}'? This will remove all its patterns and replies.`)) return;
  
  try {
    const res = await fetch(`/api/intents/${id}`, { method: "DELETE" });
    if (res.ok) {
      loadIntents();
      showToast(`Deleted intent '${tag}'`);
    }
  } catch (err) {
    console.error(err);
  }
}

// Fetch Fallback unrecognized logs
async function loadFallbackLogs() {
  try {
    const res = await fetch("/api/analytics");
    const data = await res.json();
    renderFallbackLogsTable(data.unresolved_queries);
  } catch (err) {
    console.error("Failed to load logs:", err);
  }
}

// Render fallback inputs table rows
function renderFallbackLogsTable(queries) {
  fallbackLogsList.innerHTML = "";
  
  if (queries.length === 0) {
    fallbackLogsList.innerHTML = `
      <tr>
        <td colspan="4" class="text-muted" style="text-align:center; padding: 24px;">
          No fallback events recorded. The bot is matching everything successfully!
        </td>
      </tr>
    `;
    return;
  }

  queries.forEach(item => {
    const tr = document.createElement("tr");
    const dateStr = new Date(item.timestamp).toLocaleString();
    
    let handledBadge = `<span class="badge badge-local">${item.handled_by}</span>`;
    if (item.handled_by.includes("Gemini")) {
      handledBadge = `<span class="badge badge-llm">${item.handled_by}</span>`;
    }

    tr.innerHTML = `
      <td style="font-weight:500; font-family:var(--font-mono); font-size:0.82rem;">${escapeHtml(item.query)}</td>
      <td>${handledBadge}</td>
      <td class="text-muted">${dateStr}</td>
      <td class="actions-cell">
        <button class="btn btn-primary btn-add-trained">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          Add to Intents
        </button>
      </td>
    `;

    // Clicking "Add to Intents" pre-fills pattern in create modal
    tr.querySelector(".btn-add-trained").addEventListener("click", () => {
      openCreateIntentModal(item.query);
    });

    fallbackLogsList.appendChild(tr);
  });
}

// Show toast notifications
function showToast(message) {
  const toast = document.createElement("div");
  toast.style.position = "fixed";
  toast.style.bottom = "24px";
  toast.style.right = "24px";
  toast.style.background = "#10b981";
  toast.style.color = "#04251a";
  toast.style.padding = "12px 20px";
  toast.style.borderRadius = "8px";
  toast.style.fontFamily = "var(--font-body)";
  toast.style.fontSize = "0.88rem";
  toast.style.fontWeight = "600";
  toast.style.boxShadow = "var(--shadow-lg)";
  toast.style.zIndex = "1000";
  toast.style.opacity = "0";
  toast.style.transition = "opacity 0.25s ease";
  toast.textContent = message;

  document.body.appendChild(toast);
  setTimeout(() => toast.style.opacity = "1", 50);

  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 250);
  }, 3000);
}

// Helpers
function escapeHtml(text) {
  if (!text) return "";
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.toString().replace(/[&<>"']/g, function(m) { return map[m]; });
}
