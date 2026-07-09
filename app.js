const STORAGE_KEY = "box-pallet-count";

const palletList = document.querySelector("#palletList");
const totalBoxes = document.querySelector("#totalBoxes");
const loadedPallets = document.querySelector("#loadedPallets");
const savedState = document.querySelector("#savedState");
const statusLine = document.querySelector("#statusLine");
const submitBtn = document.querySelector("#submitBtn");
const clearBtn = document.querySelector("#clearBtn");

let palletValues = loadValues();
let saveTimer;

function loadValues() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved)) {
      const cleaned = saved.map((value) => sanitizeValue(value));
      return ensureTrailingBlank(cleaned.length ? cleaned : [""]);
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  return [""];
}

function sanitizeValue(value) {
  const asText = String(value ?? "").replace(/[^\d]/g, "");
  if (asText === "") return "";
  return String(Math.max(0, Number(asText)));
}

function getLoadedPallets() {
  return palletValues
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
}

function ensureTrailingBlank(values) {
  const trimmed = [...values];
  while (trimmed.length > 1 && trimmed.at(-1) === "" && trimmed.at(-2) === "") {
    trimmed.pop();
  }

  if (trimmed.at(-1) !== "") {
    trimmed.push("");
  }

  return trimmed;
}

function renderPallets(focusIndex) {
  palletList.innerHTML = "";

  palletValues.forEach((value, index) => {
    const row = document.createElement("div");
    row.className = `pallet-row${value ? " is-filled" : ""}`;

    const label = document.createElement("label");
    const inputId = `pallet-${index + 1}`;
    label.setAttribute("for", inputId);
    label.textContent = `Pallet ${index + 1}`;

    const input = document.createElement("input");
    input.id = inputId;
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "0";
    input.placeholder = "Boxes";
    input.value = value;
    input.setAttribute("aria-label", `Boxes in pallet ${index + 1}`);

    input.addEventListener("input", () => {
      palletValues[index] = sanitizeValue(input.value);
      palletValues = ensureTrailingBlank(palletValues);
      renderPallets(index);
      updateSummary();
      setStatus("Ready");
      saveValues();
    });

    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;

      event.preventDefault();
      const direction = event.shiftKey ? -1 : 1;
      const inputs = palletList.querySelectorAll("input");
      inputs[index + direction]?.focus();
    });

    row.append(label, input);
    palletList.append(row);
  });

  if (Number.isInteger(focusIndex)) {
    const inputs = palletList.querySelectorAll("input");
    inputs[Math.min(focusIndex, inputs.length - 1)]?.focus();
  }
}

function updateSummary() {
  const pallets = getLoadedPallets();
  const total = pallets.reduce((sum, value) => sum + value, 0);

  totalBoxes.textContent = total.toLocaleString();
  loadedPallets.textContent = pallets.length.toLocaleString();
  submitBtn.disabled = pallets.length === 0;
}

function saveValues() {
  savedState.textContent = "Saving";
  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(palletValues));
    savedState.textContent = "Saved";
  }, 120);
}

function setStatus(message, tone = "neutral") {
  statusLine.textContent = message;
  statusLine.dataset.tone = tone;
}

function resetTruck() {
  palletValues = [""];
  renderPallets(0);
  updateSummary();
  saveValues();
}

function clearTruck() {
  const hasValues = getLoadedPallets().length > 0;
  if (hasValues && !window.confirm("Clear all pallet counts for this truck?")) {
    return;
  }

  setStatus("Ready");
  resetTruck();
}

async function submitLoad() {
  const pallets = getLoadedPallets();
  if (pallets.length === 0) {
    setStatus("Enter at least one pallet before submitting.", "error");
    return;
  }

  submitBtn.disabled = true;
  clearBtn.disabled = true;
  setStatus("Submitting load...");

  try {
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pallets }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.ok) {
      throw new Error(result.message || "The load could not be submitted.");
    }

    setStatus(`Submitted ${result.row.totalBoxes.toLocaleString()} boxes.`, "success");
    resetTruck();
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    clearBtn.disabled = false;
    updateSummary();
  }
}

submitBtn.addEventListener("click", submitLoad);
clearBtn.addEventListener("click", clearTruck);

renderPallets();
updateSummary();
