
"use strict";

/* ==========================================
   NEXORA 3.1 — CORE SYSTEM
========================================== */

const STORAGE_KEY = "nexora_business_data";
const DOCS_STORAGE_KEY = "nexora_docs_v1";

// Add your Nexpilot backend integration here later.
// Do not put private API keys in browser-side code.
const NEXPILOT_API_URL = "";

const defaultData = { products: [], sales: [] };

let data = loadData();
let documents = loadDocuments();
let activeDocumentId = null;
let saveTimer = null;
let toastTimer = null;
let introFinished = false;
let latestAIResult = "";

/* ==========================================
   STORAGE
========================================== */

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return structuredClone(defaultData);

    const parsed = JSON.parse(saved);

    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : []
    };
  } catch (error) {
    console.error("NEXORA: Could not load business data.", error);
    return structuredClone(defaultData);
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("NEXORA: Could not save business data.", error);
    showToast("Unable to save business data.");
  }
}

function loadDocuments() {
  try {
    const saved = localStorage.getItem(DOCS_STORAGE_KEY);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(doc =>
      doc &&
      typeof doc.id === "string" &&
      typeof doc.title === "string" &&
      typeof doc.content === "string"
    );
  } catch (error) {
    console.error("NEXORA: Could not load documents.", error);
    return [];
  }
}

function saveDocuments() {
  try {
    localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(documents));
    setSaveIndicator("saved");
  } catch (error) {
    console.error("NEXORA: Could not save documents.", error);
    setSaveIndicator("error");
    showToast("Document could not be saved. Browser storage may be full.");
  }
}

/* ==========================================
   ELEMENTS
========================================== */

const cinematic = document.getElementById("cinematic");
const loginScreen = document.getElementById("loginScreen");
const application = document.getElementById("application");

const loginForm = document.getElementById("loginForm");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const rememberMe = document.getElementById("rememberMe");

const productForm = document.getElementById("productForm");
const saleForm = document.getElementById("saleForm");

const documentEditor = document.getElementById("documentEditor");
const documentTitle = document.getElementById("documentTitle");

/* ==========================================
   UTILITIES
========================================== */

function money(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(Number(value) || 0);
}

function createId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return Date.now().toString(36) +
    Math.random().toString(36).slice(2);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

function formatDate(date) {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Unknown date";

  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function getProduct(id) {
  return data.products.find(product => product.id === id);
}

/* ==========================================
   CINEMATIC INTRO
========================================== */

function finishIntro() {
  if (introFinished) return;
  introFinished = true;

  cinematic.classList.add("leaving");

  setTimeout(() => {
    cinematic.classList.add("hidden");
    openLogin();
  }, 1000);
}

document.getElementById("skipIntro")
  .addEventListener("click", finishIntro);

window.addEventListener("load", () => {
  setTimeout(finishIntro, 6500);
});

/* ==========================================
   LOGIN
========================================== */

function openLogin() {
  loginScreen.classList.remove("hidden");

  const remembered = localStorage.getItem("nexora_remembered_email");

  if (remembered) {
    loginEmail.value = remembered;
    rememberMe.checked = true;
  }
}

loginForm.addEventListener("submit", event => {
  event.preventDefault();

  const email = loginEmail.value.trim();
  const password = loginPassword.value;

  if (!email || !password) return;

  if (rememberMe.checked) {
    localStorage.setItem("nexora_remembered_email", email);
  } else {
    localStorage.removeItem("nexora_remembered_email");
  }

  loginPassword.value = "";
  document.getElementById("loginError").textContent = "";

  loginScreen.classList.add("hidden");
  application.classList.remove("hidden");

  renderAll();
  renderDocuments();
  showToast("Welcome to NEXORA 3.1!");
});

// DEMO LOGIN ONLY:
// This accepts any nonempty email and password.
// It does not authenticate an account or protect private data.

/* ==========================================
   LOG OUT
========================================== */

document.getElementById("logoutButton")
  .addEventListener("click", () => {
    application.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    loginPassword.value = "";
  });

/* ==========================================
   NAVIGATION
========================================== */

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === pageId);
  });

  document.querySelectorAll(".nav-button").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageId
    );
  });

  if (pageId === "dashboard") renderDashboard();
  if (pageId === "inventory") renderInventory();
  if (pageId === "sales") renderSaleOptions();
  if (pageId === "history") renderHistory();
  if (pageId === "docs") renderDocuments();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

/* ==========================================
   PRODUCT MANAGEMENT
========================================== */

productForm.addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("productName").value.trim();
  const price = Number(document.getElementById("productPrice").value);
  const stock = Number(document.getElementById("productStock").value);
  const editingId = document.getElementById("editingProductId").value;

  if (
    !name ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isInteger(stock) ||
    stock < 0
  ) {
    showToast("Please enter valid product information.");
    return;
  }

  if (editingId) {
    const product = getProduct(editingId);

    if (!product) {
      showToast("Product could not be found.");
      resetProductForm();
      return;
    }

    product.name = name;
    product.price = price;
    product.stock = stock;

    showToast("Product updated successfully!");
  } else {
    data.products.push({
      id: createId(),
      name,
      price,
      stock,
      createdAt: new Date().toISOString()
    });

    showToast("Product added successfully!");
  }

  saveData();
  resetProductForm();
  renderAll();
});

function editProduct(id) {
  const product = getProduct(id);
  if (!product) return;

  document.getElementById("editingProductId").value = id;
  document.getElementById("productName").value = product.name;
  document.getElementById("productPrice").value = product.price;
  document.getElementById("productStock").value = product.stock;

  document.getElementById("productFormTitle").textContent = "Edit Product";
  document.getElementById("saveProductButton").textContent = "SAVE CHANGES";
  document.getElementById("cancelEdit").classList.remove("hidden");

  document.getElementById("productForm").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

function resetProductForm() {
  productForm.reset();

  document.getElementById("editingProductId").value = "";
  document.getElementById("productFormTitle").textContent = "Add New Product";
  document.getElementById("saveProductButton").textContent = "ADD PRODUCT +";
  document.getElementById("cancelEdit").classList.add("hidden");
}

document.getElementById("cancelEdit")
  .addEventListener("click", resetProductForm);

function deleteProduct(id) {
  const product = getProduct(id);
  if (!product) return;

  if (!confirm(`Delete "${product.name}" from inventory?`)) return;

  data.products = data.products.filter(item => item.id !== id);

  saveData();
  renderAll();
  showToast("Product deleted.");
}

function renderInventory() {
  const table = document.getElementById("productTable");

  document.getElementById("inventoryCount").textContent =
    `${data.products.length} PRODUCTS`;

  if (!data.products.length) {
    table.innerHTML = `
      <tr><td colspan="5" class="empty-state">
        No products yet. Add your first product above.
      </td></tr>`;
    return;
  }

  table.innerHTML = data.products.map(product => {
    let status = "In Stock";
    let statusClass = "";

    if (Number(product.stock) === 0) {
      status = "Out of Stock";
      statusClass = "out";
    } else if (Number(product.stock) <= 5) {
      status = "Low Stock";
      statusClass = "low";
    }

    return `
      <tr>
        <td><strong>${escapeHTML(product.name)}</strong></td>
        <td>${money(product.price)}</td>
        <td>${Number(product.stock) || 0}</td>
        <td><span class="status ${statusClass}">${status}</span></td>
        <td>
          <button class="table-action" data-edit="${escapeHTML(product.id)}">EDIT</button>
          <button class="table-action delete" data-delete="${escapeHTML(product.id)}">DELETE</button>
        </td>
      </tr>`;
  }).join("");
}

/* ==========================================
   SALES MANAGEMENT
========================================== */

function renderSaleOptions() {
  const select = document.getElementById("saleProduct");

  select.innerHTML = '<option value="">Choose a product...</option>';

  data.products.forEach(product => {
    if (Number(product.stock) <= 0) return;

    const option = document.createElement("option");
    option.value = product.id;
    option.textContent =
      `${product.name} — ${money(product.price)} (${product.stock} available)`;

    select.appendChild(option);
  });

  updateSaleTotal();
}

function updateSaleTotal() {
  const id = document.getElementById("saleProduct").value;
  const quantity = Number(document.getElementById("saleQuantity").value);
  const product = getProduct(id);

  const total = product && Number.isFinite(quantity) && quantity > 0
    ? product.price * quantity
    : 0;

  document.getElementById("saleTotal").textContent = money(total);
}

document.getElementById("saleProduct")
  .addEventListener("change", updateSaleTotal);

document.getElementById("saleQuantity")
  .addEventListener("input", updateSaleTotal);

saleForm.addEventListener("submit", event => {
  event.preventDefault();

  const productId = document.getElementById("saleProduct").value;
  const quantity = Number(document.getElementById("saleQuantity").value);

  const product = getProduct(productId);
  const message = document.getElementById("saleMessage");

  if (!product) {
    message.textContent = "Please select a valid product.";
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    message.textContent = "Enter a valid quantity.";
    return;
  }

  if (quantity > product.stock) {
    message.textContent = `Only ${product.stock} units are available.`;
    return;
  }

  const total = product.price * quantity;

  product.stock -= quantity;

  data.sales.unshift({
    id: createId(),
    productId: product.id,
    productName: product.name,
    quantity,
    price: product.price,
    total,
    date: new Date().toISOString()
  });

  saveData();

  saleForm.reset();
  document.getElementById("saleQuantity").value = 1;
  message.textContent = "Transaction completed successfully!";

  renderAll();
  showToast(`Sale recorded: ${money(total)}`);
});

/* ==========================================
   SALES HISTORY
========================================== */

function renderHistory() {
  const table = document.getElementById("historyTable");

  document.getElementById("historyCount").textContent =
    `${data.sales.length} TRANSACTIONS`;

  if (!data.sales.length) {
    table.innerHTML = `
      <tr><td colspan="4" class="empty-state">
        No sales have been recorded yet.
      </td></tr>`;
    return;
  }

  table.innerHTML = data.sales.map(sale => `
    <tr>
      <td><strong>${escapeHTML(sale.productName || "Product")}</strong></td>
      <td>${Number(sale.quantity) || 0}</td>
      <td><strong>${money(sale.total)}</strong></td>
      <td>${escapeHTML(formatDate(sale.date))}</td>
    </tr>
  `).join("");
}

/* ==========================================
   DASHBOARD
========================================== */

function renderDashboard() {
  const revenue = data.sales.reduce(
    (sum, sale) => sum + (Number(sale.total) || 0), 0
  );

  document.getElementById("totalRevenue").textContent = money(revenue);
  document.getElementById("totalOrders").textContent = data.sales.length;
  document.getElementById("totalProducts").textContent = data.products.length;

  document.getElementById("lowStockCount").textContent =
    data.products.filter(product => Number(product.stock) <= 5).length;

  document.getElementById("currentDate").textContent =
    new Date().toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });

  renderChart();
  renderInventorySummary();
  renderRecentActivity();
}

function renderChart() {
  const chart = document.getElementById("revenueChart");
  const days = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - i);

    const key = date.toDateString();

    const total = data.sales
      .filter(sale => new Date(sale.date).toDateString() === key)
      .reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);

    days.push({
      label: date.toLocaleDateString([], { weekday: "short" }),
      total
    });
  }

  const max = Math.max(...days.map(day => day.total), 1);

  chart.innerHTML = days.map(day => {
    const height = day.total === 0
      ? 3
      : Math.max(5, (day.total / max) * 100);

    return `
      <div class="chart-column" title="${money(day.total)}">
        <div class="chart-bar" style="height:${height}%"></div>
        <span>${day.label}</span>
      </div>`;
  }).join("");
}

function renderInventorySummary() {
  const summary = document.getElementById("inventorySummary");

  const totalUnits = data.products.reduce(
    (sum, product) => sum + (Number(product.stock) || 0), 0
  );

  const low = data.products.filter(product =>
    Number(product.stock) > 0 && Number(product.stock) <= 5
  ).length;

  const out = data.products.filter(product =>
    Number(product.stock) === 0
  ).length;

  summary.innerHTML = `
    <div class="summary-row">
      <span>Total inventory units</span>
      <strong>${totalUnits}</strong>
    </div>
    <div class="summary-row">
      <span>Products in stock</span>
      <strong>${data.products.filter(p => Number(p.stock) > 0).length}</strong>
    </div>
    <div class="summary-row">
      <span>Low stock alerts</span>
      <strong>${low}</strong>
    </div>
    <div class="summary-row">
      <span>Out of stock</span>
      <strong>${out}</strong>
    </div>
  `;
}

function renderRecentActivity() {
  const container = document.getElementById("recentActivity");

  if (!data.sales.length) {
    container.innerHTML =
      '<div class="empty-state">Your latest sales will appear here.</div>';
    return;
  }

  container.innerHTML = data.sales.slice(0, 5).map(sale => `
    <div class="activity-row">
      <div>
        <strong>${escapeHTML(sale.productName || "Product")}</strong>
        <small>${Number(sale.quantity) || 0} unit(s) · ${escapeHTML(formatDate(sale.date))}</small>
      </div>
      <strong>${money(sale.total)}</strong>
    </div>
  `).join("");
}

/* ==========================================
   GLOBAL TABLE ACTIONS
========================================== */

document.addEventListener("click", event => {
  const editButton = event.target.closest("[data-edit]");
  const deleteButton = event.target.closest("[data-delete]");

  if (editButton) editProduct(editButton.dataset.edit);
  if (deleteButton) deleteProduct(deleteButton.dataset.delete);
});

/* ==========================================
   NEXORA DOCS — DOCUMENT MANAGEMENT
========================================== */

function makeDocument(title, content = "") {
  return {
    id: createId(),
    title,
    content,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function getActiveDocument() {
  return documents.find(doc => doc.id === activeDocumentId);
}

function setSaveIndicator(state) {
  const indicator = document.getElementById("saveIndicator");
  if (!indicator) return;

  indicator.classList.remove("saving");

  if (state === "saving") {
    indicator.textContent = "● SAVING...";
    indicator.classList.add("saving");
  } else if (state === "error") {
    indicator.textContent = "● SAVE ERROR";
    indicator.classList.add("saving");
  } else {
    indicator.textContent = "● SAVED";
  }
}

/*
  Clean editor HTML before it is saved or restored.
  Only basic text-formatting elements are allowed.
*/
function sanitizeEditorHTML(html) {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(String(html), "text/html");

  const allowedTags = new Set([
    "P", "BR", "H1", "H2", "H3",
    "B", "STRONG", "I", "EM", "U",
    "UL", "OL", "LI", "BLOCKQUOTE"
  ]);

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent);
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return document.createDocumentFragment();
    }

    const fragment = document.createDocumentFragment();

    if (!allowedTags.has(node.tagName)) {
      node.childNodes.forEach(child => {
        fragment.appendChild(cleanNode(child));
      });
      return fragment;
    }

    const safeElement = document.createElement(node.tagName.toLowerCase());

    node.childNodes.forEach(child => {
      safeElement.appendChild(cleanNode(child));
    });

    fragment.appendChild(safeElement);
    return fragment;
  }

  const result = document.createElement("div");

  parsed.body.childNodes.forEach(node => {
    result.appendChild(cleanNode(node));
  });

  return result.innerHTML;
}

function createNewDocument(title = "Untitled Document", content = "") {
  const doc = makeDocument(title, content);

  documents.unshift(doc);
  activeDocumentId = doc.id;

  saveDocuments();
  renderDocuments();
  loadDocumentIntoEditor(doc.id);

  documentTitle.focus();
  documentTitle.select();

  showToast("New document created.");
}

function loadDocumentIntoEditor(id) {
  const doc = documents.find(item => item.id === id);
  if (!doc) return;

  activeDocumentId = id;

  documentTitle.value = doc.title;
  documentEditor.innerHTML = sanitizeEditorHTML(doc.content);

  setSaveIndicator("saved");
  updateWordCount();
  renderDocumentList();
}

function renderDocuments() {
  if (!documents.length) {
    activeDocumentId = null;
    documentTitle.value = "";
    documentEditor.innerHTML = "";
    setSaveIndicator("saved");
    updateWordCount();
    renderDocumentList();
    return;
  }

  if (!getActiveDocument()) {
    activeDocumentId = documents[0].id;
  }

  loadDocumentIntoEditor(activeDocumentId);
}

function renderDocumentList() {
  const list = document.getElementById("documentList");
  const search = document.getElementById("documentSearch").value
    .trim().toLowerCase();

  const filtered = documents.filter(doc =>
    doc.title.toLowerCase().includes(search)
  );

  document.getElementById("documentCount").textContent =
    `${documents.length} document${documents.length === 1 ? "" : "s"}`;

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        ${documents.length ? "No matching documents." : "No documents yet. Create your first one!"}
      </div>`;
    return;
  }

  list.innerHTML = filtered.map(doc => `
    <button class="document-item ${doc.id === activeDocumentId ? "active" : ""}"
      data-document-id="${escapeHTML(doc.id)}">
      <strong>${escapeHTML(doc.title || "Untitled Document")}</strong>
      <small>Edited ${escapeHTML(formatDate(doc.updatedAt || doc.createdAt))}</small>
    </button>
  `).join("");
}

function scheduleDocumentSave() {
  const doc = getActiveDocument();
  if (!doc) return;

  setSaveIndicator("saving");
  clearTimeout(saveTimer);

  saveTimer = setTimeout(saveActiveDocument, 500);
}

function saveActiveDocument() {
  const doc = getActiveDocument();
  if (!doc) return;

  doc.title = documentTitle.value.trim() || "Untitled Document";
  doc.content = sanitizeEditorHTML(documentEditor.innerHTML);
  doc.updatedAt = new Date().toISOString();

  saveDocuments();
  renderDocumentList();
  updateWordCount();
}

function updateWordCount() {
  const text = documentEditor.innerText.trim();
  const words = text ? text.split(/\s+/).length : 0;

  document.getElementById("documentWordCount").textContent =
    `${words} word${words === 1 ? "" : "s"}`;
}

document.getElementById("newDocumentButton")
  .addEventListener("click", () => {
    createNewDocument();
  });

document.getElementById("documentList")
  .addEventListener("click", event => {
    const button = event.target.closest("[data-document-id]");
    if (!button) return;

    if (activeDocumentId) saveActiveDocument();

    loadDocumentIntoEditor(button.dataset.documentId);
  });

document.getElementById("documentSearch")
  .addEventListener("input", renderDocumentList);

documentTitle.addEventListener("input", scheduleDocumentSave);
documentEditor.addEventListener("input", () => {
  scheduleDocumentSave();
  updateWordCount();
});

documentEditor.addEventListener("blur", saveActiveDocument);

/* ==========================================
   DOCS FORMATTING TOOLBAR
========================================== */

document.querySelector(".editor-toolbar")
  .addEventListener("mousedown", event => {
    // Keep the editor selection while clicking toolbar buttons.
    if (event.target.closest("button")) event.preventDefault();
  });

document.querySelector(".editor-toolbar")
  .addEventListener("click", event => {
    const button = event.target.closest("[data-command]");
    if (!button) return;

    const command = button.dataset.command;
    const value = button.dataset.value || null;

    documentEditor.focus();

    if (command === "formatBlock") {
      document.execCommand(command, false, value);
    } else {
      document.execCommand(command, false, null);
    }

    scheduleDocumentSave();
    updateWordCount();
  });

/* ==========================================
   DOCS RENAME / DELETE / EXPORT
========================================== */

document.getElementById("renameDocumentButton")
  .addEventListener("click", () => {
    const doc = getActiveDocument();
    if (!doc) {
      showToast("Create a document first.");
      return;
    }

    const newName = prompt("Enter a new document name:", doc.title);
    if (newName === null) return;

    const cleanedName = newName.trim();

    if (!cleanedName) {
      showToast("Document name cannot be empty.");
      return;
    }

    doc.title = cleanedName.slice(0, 100);
    doc.updatedAt = new Date().toISOString();

    documentTitle.value = doc.title;
    saveDocuments();
    renderDocumentList();
    showToast("Document renamed.");
  });

document.getElementById("deleteDocumentButton")
  .addEventListener("click", () => {
    const doc = getActiveDocument();
    if (!doc) {
      showToast("There is no document to delete.");
      return;
    }

    if (!confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;

    documents = documents.filter(item => item.id !== doc.id);
    activeDocumentId = documents.length ? documents[0].id : null;

    saveDocuments();
    renderDocuments();
    showToast("Document deleted.");
  });

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById("exportDocumentButton")
  .addEventListener("click", () => {
    const doc = getActiveDocument();
    if (!doc) {
      showToast("Create a document first.");
      return;
    }

    saveActiveDocument();

    const safeName = (doc.title || "Nexora Document")
      .replace(/[^\w\- ]/g, "")
      .trim()
      .replace(/\s+/g, "-") || "Nexora-Document";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHTML(doc.title)}</title>
<style>
body{font-family:Arial,sans-serif;max-width:850px;margin:50px auto;padding:20px;line-height:1.7;color:#222}
h1,h2,h3{line-height:1.3}
</style>
</head>
<body>
${sanitizeEditorHTML(doc.content)}
</body>
</html>`;

    downloadFile(`${safeName}.html`, html, "text/html;charset=utf-8");
    showToast("Document exported.");
  });

/* ==========================================
   DOCS TEMPLATES
========================================== */

const templates = {
  blank: {
    title: "Untitled Document",
    content: ""
  },

  meeting: {
    title: "Meeting Notes",
    content: `
      <h1>Meeting Notes</h1>
      <p><strong>Date:</strong> Add date here</p>
      <p><strong>Attendees:</strong> Add names here</p>
      <h2>Meeting Agenda</h2>
      <ul><li>First topic</li><li>Second topic</li><li>Third topic</li></ul>
      <h2>Discussion Notes</h2>
      <p>Write your notes here...</p>
      <h2>Action Items</h2>
      <ul><li>Task — Person responsible — Due date</li></ul>
    `
  },

  report: {
    title: "Business Report",
    content: `
      <h1>Business Report</h1>
      <p><strong>Prepared by:</strong> Add name</p>
      <p><strong>Date:</strong> Add date</p>
      <h2>Executive Summary</h2>
      <p>Summarize the most important information here.</p>
      <h2>Performance Overview</h2>
      <p>Describe business performance and results.</p>
      <h2>Challenges</h2>
      <p>List current challenges and opportunities.</p>
      <h2>Next Steps</h2>
      <ul><li>First action</li><li>Second action</li></ul>
    `
  },

  proposal: {
    title: "Project Proposal",
    content: `
      <h1>Project Proposal</h1>
      <p><strong>Project name:</strong> Add project name</p>
      <p><strong>Prepared by:</strong> Add name</p>
      <h2>Project Overview</h2>
      <p>Describe the project.</p>
      <h2>Goals</h2>
      <ul><li>Goal one</li><li>Goal two</li></ul>
      <h2>Plan and Timeline</h2>
      <p>Describe the main steps and schedule.</p>
      <h2>Resources</h2>
      <p>List the resources needed.</p>
      <h2>Expected Outcome</h2>
      <p>Describe the result you want to achieve.</p>
    `
  }
};

document.querySelectorAll("[data-template]").forEach(button => {
  button.addEventListener("click", () => {
    const template = templates[button.dataset.template];
    if (!template) return;

    createNewDocument(template.title, template.content);
    showToast("Template added to your documents.");
    showPage("docs");
  });
});

/* ==========================================
   NEXPILOT AI WRITER
========================================== */

document.getElementById("aiGenerateButton")
  .addEventListener("click", async () => {
    const promptText = document.getElementById("aiWritingPrompt")
      .value.trim();

    const type = document.getElementById("aiWritingType").value;
    const message = document.getElementById("aiWriterMessage");
    const button = document.getElementById("aiGenerateButton");

    if (!promptText) {
      message.textContent = "Please enter a writing prompt first.";
      return;
    }

    if (!NEXPILOT_API_URL) {
      message.textContent =
        "Nexpilot is not connected yet. Add your working Nexpilot backend URL in the NEXPILOT_API_URL setting at the top of script.js, then connect the matching API request.";
      showToast("Nexpilot connection has not been configured.");
      return;
    }

    /*
      The Nexpilot server's request and response format must be
      confirmed before enabling a live connection. This avoids
      sending requests to an unknown API format.
    */
    message.textContent =
      "The backend URL is set, but the Nexpilot API request format still needs to be configured.";
  });

document.getElementById("useAIResultButton")
  .addEventListener("click", () => {
    if (!latestAIResult) return;

    showPage("docs");
    createNewDocument("Nexpilot Draft", "");

    documentEditor.textContent = latestAIResult;
    scheduleDocumentSave();

    showToast("Draft opened in Nexora Docs.");
  });

/* ==========================================
   RENDER EVERYTHING
========================================== */

function renderAll() {
  renderDashboard();
  renderInventory();
  renderSaleOptions();
  renderHistory();
}

/* ==========================================
   STARTUP
========================================== */

renderDocuments();

console.log("NEXORA 3.1 INITIALIZED");
console.log("BUSINESS SYSTEM READY");
console.log("NEXORA DOCS READY");
