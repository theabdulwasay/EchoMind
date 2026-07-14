/**
 * EchoMind Chat Client Logical Suite
 */

let activeSessionId = null;
let currentFeedbackMsgId = null;
const settings = {
  confidenceThreshold: 0.35,
  geminiApiKey: ""
};

// DOM Cache
const chatLog = document.getElementById("chatLog");
const composer = document.getElementById("composer");
const userInput = document.getElementById("userInput");
const sessionList = document.getElementById("sessionList");
const btnNewChat = document.getElementById("btnNewChat");
const btnSettings = document.getElementById("btnSettings");
const btnCloseSettings = document.getElementById("btnCloseSettings");
const btnSaveSettings = document.getElementById("btnSaveSettings");
const btnResetSettings = document.getElementById("btnResetSettings");
const settingsModal = document.getElementById("settingsModal");
const activeChatTitle = document.getElementById("activeChatTitle");
const activeChatSub = document.getElementById("activeChatSub");
const welcomeCard = document.getElementById("welcomeCard");
const inputConfidence = document.getElementById("inputConfidence");
const confValue = document.getElementById("confValue");
const inputApiKey = document.getElementById("inputApiKey");
const sidebar = document.getElementById("sidebar");
const btnSidebarToggle = document.getElementById("btnSidebarToggle");

// Feedback Modal DOM Cache
const feedbackModal = document.getElementById("feedbackModal");
const btnCloseFeedback = document.getElementById("btnCloseFeedback");
const btnCancelFeedback = document.getElementById("btnCancelFeedback");
const btnSubmitFeedback = document.getElementById("btnSubmitFeedback");
const feedbackText = document.getElementById("feedbackText");

// Initialize Client Application
window.addEventListener("DOMContentLoaded", () => {
  loadLocalSettings();
  loadSessions();
  setupEventListeners();
});

// Load settings from LocalStorage
function loadLocalSettings() {
  const savedConf = localStorage.getItem("em_conf_threshold");
  const savedKey = localStorage.getItem("em_gemini_key");
  
  if (savedConf !== null) {
    settings.confidenceThreshold = parseFloat(savedConf);
    inputConfidence.value = savedConf;
    confValue.textContent = savedConf;
  }
  if (savedKey !== null) {
    settings.geminiApiKey = savedKey;
    inputApiKey.value = savedKey;
  }
}

// Bind UI event listeners
function setupEventListeners() {
  // Composer Form
  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = userInput.value.trim();
    if (!text) return;
    userInput.value = "";
    sendMessage(text);
  });

  // New Chat Action
  btnNewChat.addEventListener("click", () => {
    startNewChat();
  });

  // Toggle Sidebar
  btnSidebarToggle.addEventListener("click", () => {
    sidebar.classList.toggle("open");
  });

  // Close sidebar on main click if mobile
  chatLog.addEventListener("click", () => {
    if (window.innerWidth <= 768) {
      sidebar.classList.remove("open");
    }
  });

  // Settings Modal Controls
  btnSettings.addEventListener("click", () => {
    settingsModal.classList.add("active");
  });
  btnCloseSettings.addEventListener("click", () => {
    settingsModal.classList.remove("active");
  });
  btnSaveSettings.addEventListener("click", saveSettings);
  btnResetSettings.addEventListener("click", resetSettings);
  inputConfidence.addEventListener("input", (e) => {
    confValue.textContent = e.target.value;
  });

  // Feedback Modal Controls
  btnCloseFeedback.addEventListener("click", closeFeedbackDialog);
  btnCancelFeedback.addEventListener("click", closeFeedbackDialog);
  btnSubmitFeedback.addEventListener("click", submitNegativeFeedback);

  // Suggested queries clicks
  document.querySelectorAll(".suggested-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const queryText = btn.textContent;
      if (welcomeCard) welcomeCard.remove();
      sendMessage(queryText);
    });
  });
}

// Save Settings Event Handler
function saveSettings() {
  settings.confidenceThreshold = parseFloat(inputConfidence.value);
  settings.geminiApiKey = inputApiKey.value.trim();

  localStorage.setItem("em_conf_threshold", settings.confidenceThreshold);
  localStorage.setItem("em_gemini_key", settings.geminiApiKey);

  settingsModal.classList.remove("active");
  showToast("Settings saved successfully!");
}

// Reset Settings Event Handler
function resetSettings() {
  inputConfidence.value = 0.35;
  confValue.textContent = "0.35";
  inputApiKey.value = "";
}

// Fetch all conversation threads from SQLite backend
async function loadSessions() {
  try {
    const res = await fetch("/api/sessions");
    const data = await res.json();
    renderSessionList(data);
    
    // Auto-select first thread if URL hash doesn't dictate one
    if (data.length > 0) {
      const activeId = window.location.hash.substring(1) || data[0].id;
      selectSession(activeId);
    } else {
      startNewChat();
    }
  } catch (err) {
    console.error("Failed to load sessions:", err);
  }
}

// Render Sessions sidebar list
function renderSessionList(sessions) {
  sessionList.innerHTML = "";
  
  sessions.forEach(session => {
    const li = document.createElement("li");
    li.className = `session-item ${session.id === activeSessionId ? 'active' : ''}`;
    li.dataset.id = session.id;

    li.innerHTML = `
      <div class="session-item-content">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" class="chat-icon">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
        <span class="session-item-title">${escapeHtml(session.title)}</span>
      </div>
      <div class="session-actions">
        <button class="session-act-btn edit-btn" title="Rename conversation">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="session-act-btn delete-btn" title="Delete conversation">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            <line x1="10" y1="11" x2="10" y2="17"></line>
            <line x1="14" y1="11" x2="14" y2="17"></line>
          </svg>
        </button>
      </div>
    `;

    // Click on chat session list item
    li.querySelector(".session-item-content").addEventListener("click", () => {
      selectSession(session.id);
      sidebar.classList.remove("open");
    });

    // Rename Button click
    li.querySelector(".edit-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      enableSessionRename(li, session.id, session.title);
    });

    // Delete Button click
    li.querySelector(".delete-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      deleteSession(session.id);
    });

    sessionList.appendChild(li);
  });
}

// Select chat session and load messages
async function selectSession(id) {
  activeSessionId = id;
  window.location.hash = id;

  // Toggle active styling
  document.querySelectorAll(".session-item").forEach(el => {
    el.classList.toggle("active", el.dataset.id === id);
  });

  if (welcomeCard) welcomeCard.remove();
  chatLog.innerHTML = "";
  
  try {
    const res = await fetch(`/api/sessions/${id}/messages`);
    const messages = await res.json();
    
    // Find active session object for headers
    const currentSession = document.querySelector(`.session-item[data-id="${id}"]`);
    if (currentSession) {
      const title = currentSession.querySelector(".session-item-title").textContent;
      activeChatTitle.textContent = title;
      activeChatSub.textContent = `Conversation session ID: ${id}`;
    }

    if (messages.length === 0) {
      showWelcomeScreen();
    } else {
      messages.forEach(msg => {
        appendMessageBubble(msg.id, msg.content, msg.sender, msg.tag, msg.confidence, msg.latency, msg.feedback_rating);
      });
      scrollToBottom();
    }
  } catch (err) {
    console.error("Failed to load messages:", err);
  }
}

// Clean UI to New Chat placeholder
function startNewChat() {
  activeSessionId = null;
  window.location.hash = "";
  document.querySelectorAll(".session-item").forEach(el => el.classList.remove("active"));
  
  activeChatTitle.textContent = "New Conversation";
  activeChatSub.textContent = "Your messages will initialize a new session thread.";
  
  chatLog.innerHTML = "";
  showWelcomeScreen();
}

function showWelcomeScreen() {
  chatLog.innerHTML = `
    <div class="welcome-card" id="welcomeCard">
      <div class="card-icon">🧠</div>
      <h2>Get Started with EchoMind</h2>
      <p>A dual-tier hybrid conversational chatbot. We prioritize local TF-IDF intent matching for fast responses, falling back to Google Gemini for smart dialogues when uncertainty arises.</p>
      <div class="suggested-queries">
        <button class="suggested-btn">Hi, who are you?</button>
        <button class="suggested-btn">Tell me a programmer joke</button>
        <button class="suggested-btn">What are your capabilities?</button>
      </div>
    </div>
  `;

  // Bind click handlers to newly added suggested buttons
  document.querySelectorAll(".suggested-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const queryText = btn.textContent;
      const card = document.getElementById("welcomeCard");
      if (card) card.remove();
      sendMessage(queryText);
    });
  });
}

// Create new session via dynamic API
async function createSessionAndGetId(initialMsg) {
  try {
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: initialMsg.substring(0, 30) + (initialMsg.length > 30 ? "..." : "") })
    });
    const session = await res.json();
    activeSessionId = session.id;
    window.location.hash = session.id;
    return session.id;
  } catch (err) {
    console.error("Failed to create session:", err);
  }
  return null;
}

// Delete Chat session
async function deleteSession(id) {
  if (!confirm("Are you sure you want to delete this conversation? This action is permanent.")) return;
  
  try {
    const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (activeSessionId === id) {
        activeSessionId = null;
      }
      loadSessions();
    }
  } catch (err) {
    console.error("Failed to delete session:", err);
  }
}

// In-line rename input setup
function enableSessionRename(liElement, id, oldTitle) {
  const container = liElement.querySelector(".session-item-content");
  const titleSpan = liElement.querySelector(".session-item-title");
  
  const input = document.createElement("input");
  input.type = "text";
  input.className = "session-rename-input";
  input.value = oldTitle;
  
  container.replaceChild(input, titleSpan);
  input.focus();
  input.select();

  // Save on enter or click out
  const saveRename = async () => {
    const newTitle = input.value.trim();
    if (!newTitle || newTitle === oldTitle) {
      container.replaceChild(titleSpan, input);
      return;
    }
    
    try {
      const res = await fetch(`/api/sessions/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle })
      });
      if (res.ok) {
        const updated = await res.json();
        titleSpan.textContent = updated.title;
        container.replaceChild(titleSpan, input);
        if (activeSessionId === id) {
          activeChatTitle.textContent = updated.title;
        }
      }
    } catch (err) {
      container.replaceChild(titleSpan, input);
    }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") saveRename();
    if (e.key === "Escape") container.replaceChild(titleSpan, input);
  });
  
  input.addEventListener("blur", saveRename);
}

// Send Message pipeline
async function sendMessage(text) {
  // Remove welcome card if visible
  const card = document.getElementById("welcomeCard");
  if (card) card.remove();

  // Append user bubble instantly
  appendMessageBubble(null, text, "user");
  appendTypingIndicator();
  scrollToBottom();

  try {
    const res = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        session_id: activeSessionId,
        gemini_api_key: settings.geminiApiKey
      })
    });

    const data = await res.json();
    removeTypingIndicator();

    if (!res.ok) {
      appendMessageBubble(null, `Error: ${data.error || "Unknown server error."}`, "bot", "error");
      return;
    }

    const firstExchange = !activeSessionId;
    activeSessionId = data.session_id;
    window.location.hash = data.session_id;

    // Render chatbot response bubble
    appendMessageBubble(
      data.message_id, 
      data.response, 
      "bot", 
      data.tag, 
      data.confidence, 
      data.latency
    );
    
    if (firstExchange) {
      // Reload sessions to populate sidebar with new thread
      await loadSessions();
    }
    scrollToBottom();
  } catch (err) {
    removeTypingIndicator();
    appendMessageBubble(null, "Connection error. Is the EchoMind server running?", "bot", "error");
    console.error(err);
  }
}

// HTML construction of message bubbles
function appendMessageBubble(id, content, sender, tag = null, confidence = null, latency = null, rating = null) {
  const msgDiv = document.createElement("div");
  msgDiv.className = `msg ${sender}`;
  if (id) msgDiv.dataset.id = id;

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = content;
  msgDiv.appendChild(bubble);

  // Bot Metadata & Feedback Bar
  if (sender === "bot" && tag !== "error") {
    const metaGroup = document.createElement("div");
    metaGroup.className = "meta-group";

    // Telemetry text
    const metaText = document.createElement("span");
    metaText.className = "meta";
    
    let badgeClass = "badge-pattern";
    if (tag === "llm-fallback") badgeClass = "badge-llm";
    else if (tag === "fallback") badgeClass = "badge-local";
    else if (tag && tag !== "empty") badgeClass = "badge-tag";

    metaText.innerHTML = `
      <span class="badge ${badgeClass}">${escapeHtml(tag)}</span>
      ${confidence !== null ? `confidence: ${confidence}` : ""} 
      ${latency !== null ? `· latency: ${latency}s` : ""}
    `;
    metaGroup.appendChild(metaText);

    // Feedback Thumbs elements
    const feedbackActions = document.createElement("div");
    feedbackActions.className = "feedback-actions";

    const thumbUp = document.createElement("button");
    thumbUp.className = `feedback-btn up ${rating === 1 ? "active" : ""}`;
    thumbUp.title = "Good response";
    thumbUp.innerHTML = `
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>
      </svg>
    `;

    const thumbDown = document.createElement("button");
    thumbDown.className = `feedback-btn down ${rating === -1 ? "active" : ""}`;
    thumbDown.title = "Poor or mismatched response";
    thumbDown.innerHTML = `
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path>
      </svg>
    `;

    // Hook listeners
    thumbUp.addEventListener("click", () => handleFeedbackClick(id, 1, thumbUp, thumbDown));
    thumbDown.addEventListener("click", () => handleFeedbackClick(id, -1, thumbUp, thumbDown));

    feedbackActions.appendChild(thumbUp);
    feedbackActions.appendChild(thumbDown);
    metaGroup.appendChild(feedbackActions);
    msgDiv.appendChild(metaGroup);
  }

  chatLog.appendChild(msgDiv);
}

// Handle Positive or Negative Feedback trigger
async function handleFeedbackClick(messageId, rating, upBtn, downBtn) {
  if (!messageId) return;

  if (rating === 1) {
    // Thumbs up can be written immediately
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_id: messageId, rating: 1 })
      });
      if (res.ok) {
        upBtn.classList.add("active");
        downBtn.classList.remove("active");
        showToast("Thanks for your feedback!");
      }
    } catch (err) {
      console.error(err);
    }
  } else {
    // Open Dialog box for Thumbs down comment
    currentFeedbackMsgId = messageId;
    feedbackModal.classList.add("active");
    feedbackText.value = "";
    feedbackText.focus();
  }
}

// Submit Negative Feedback comment payload
async function submitNegativeFeedback() {
  const comment = feedbackText.value.trim();
  if (!currentFeedbackMsgId) return;

  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message_id: currentFeedbackMsgId,
        rating: -1,
        text: comment
      })
    });
    if (res.ok) {
      // Find the message block and highlight down button
      const msgEl = document.querySelector(`.msg[data-id="${currentFeedbackMsgId}"]`);
      if (msgEl) {
        const downBtn = msgEl.querySelector(".feedback-btn.down");
        const upBtn = msgEl.querySelector(".feedback-btn.up");
        if (downBtn) downBtn.classList.add("active");
        if (upBtn) upBtn.classList.remove("active");
      }
      closeFeedbackDialog();
      showToast("Thank you. Feedback saved.");
    }
  } catch (err) {
    console.error(err);
  }
}

function closeFeedbackDialog() {
  feedbackModal.classList.remove("active");
  currentFeedbackMsgId = null;
}

// Typing dots elements
function appendTypingIndicator() {
  const msg = document.createElement("div");
  msg.className = "msg bot";
  msg.id = "typingIndicator";
  
  const bubble = document.createElement("div");
  bubble.className = "bubble typing-dots";
  bubble.innerHTML = "<span></span><span></span><span></span>";
  
  msg.appendChild(bubble);
  chatLog.appendChild(msg);
}

function removeTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

function scrollToBottom() {
  chatLog.scrollTop = chatLog.scrollHeight;
}

// Utility Toast notifier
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
