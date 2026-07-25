const STORAGE_KEY = "box-pallet-count";
const ADD_MANUAL_VALUE = "__add_manual__";

const {
  addManual,
  deleteManual,
  deleteManualAndPallets,
  getManualBreakdown,
  inspectRename,
  mergeManual,
  normalizeProductCode,
  reassignManual,
  renameManual,
} = ManualState;

const {
  MAX_PALLETS,
  assignDraftManual,
  assignEditManual,
  cancelEdit,
  cancelManualEdit,
  cleanInput,
  createFreshState,
  deletePallet,
  getAvailableDraftSlots,
  getLiveManualBreakdown,
  getLiveTotals,
  getSavedTotals,
  hasActiveDrafts,
  hydrateState,
  isValidCount,
  manualEditHasChanges,
  manualEditIsValid,
  replaceManualReference,
  saveDrafts,
  saveEdit,
  saveManualEdit,
  setDraftMode,
  setEditMode,
  startEdit,
  startManualEdit,
  updateDraft,
  updateEdit,
  updateManualEdit,
  withSession,
} = PalletState;

const totalBoxes = document.querySelector("#totalBoxes");
const totalPallets = document.querySelector("#totalPallets");
const savedState = document.querySelector("#savedState");
const savedCount = document.querySelector("#savedCount");
const statusLine = document.querySelector("#statusLine");
const activeEntry = document.querySelector("#activeEntry");
const activeFields = document.querySelector("#activeFields");
const limitMessage = document.querySelector("#limitMessage");
const savePalletsBtn = document.querySelector("#savePalletsBtn");
const historyList = document.querySelector("#historyList");
const manualBreakdownList = document.querySelector("#manualBreakdownList");
const addManualBtn = document.querySelector("#addManualBtn");
const submitBtn = document.querySelector("#submitBtn");
const clearBtn = document.querySelector("#clearBtn");
const appDialog = document.querySelector("#appDialog");
const dialogTitle = document.querySelector("#dialogTitle");
const dialogBody = document.querySelector("#dialogBody");
const dialogError = document.querySelector("#dialogError");
const dialogActions = document.querySelector("#dialogActions");

let state = loadState();
let expandedManualIds = new Set(
  state.manualEdit ? [state.manualEdit.manualCategoryId] : [],
);
let isSubmitting = false;
let submitFailed = false;
let focusModeTimer;

function loadState() {
  try {
    return hydrateState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return createFreshState();
  }
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  savedState.textContent = "Saved";
}

function clearPersistedState() {
  localStorage.removeItem(STORAGE_KEY);
  savedState.textContent = "Saved";
}

function setStatus(message, tone = "neutral") {
  statusLine.textContent = message;
  statusLine.dataset.tone = tone;
}

function blockForManualEdit() {
  if (!state.manualEdit) return false;
  expandedManualIds.add(state.manualEdit.manualCategoryId);
  setStatus("Save or cancel the Manual changes first.", "error");
  document.querySelector(
    `[data-manual-card-id="${state.manualEdit.manualCategoryId}"]`,
  )?.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

function countError(value) {
  if (value === "") return "";
  return isValidCount(value) ? "" : "Enter a whole number from 1 to 300.";
}

function setInputError(row, value) {
  const error = row.querySelector(".field-error");
  const input = row.querySelector(".count-input");
  const message = countError(value);
  error.textContent = message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
}

function createCountInput({ id, label, value, disabled = false, enterKeyHint = "done" }) {
  const input = document.createElement("input");
  input.className = "count-input";
  input.id = id;
  input.type = "text";
  input.inputMode = "numeric";
  input.pattern = "[0-9]*";
  input.maxLength = 3;
  input.autocomplete = "off";
  input.placeholder = "Boxes";
  input.value = value;
  input.disabled = disabled || isSubmitting;
  input.enterKeyHint = enterKeyHint;
  input.setAttribute("aria-label", label);
  return input;
}

function enterInputMode() {
  clearTimeout(focusModeTimer);
  document.body.classList.add("input-mode");
  syncVisualViewport();
}

function leaveInputModeSoon() {
  clearTimeout(focusModeTimer);
  focusModeTimer = setTimeout(() => {
    if (!document.activeElement?.classList.contains("count-input")) {
      document.body.classList.remove("input-mode");
      syncVisualViewport();
    }
  }, 80);
}

function bindInputMode(input) {
  input.addEventListener("focus", enterInputMode);
  input.addEventListener("blur", leaveInputModeSoon);
}

function bindBreakdownInputMode(input) {
  bindInputMode(input);
  input.addEventListener("focus", () => {
    document.body.classList.add("breakdown-editing");
  });
  input.addEventListener("blur", () => {
    setTimeout(() => {
      if (!document.activeElement?.closest(".manual-pallet-edit")) {
        document.body.classList.remove("breakdown-editing");
      }
    }, 80);
  });
}

function createManualSelect(selectedId, ariaLabel, onChange) {
  const select = document.createElement("select");
  select.className = "manual-select";
  select.disabled = isSubmitting || Boolean(state.manualEdit);
  select.setAttribute("aria-label", ariaLabel);

  state.session.manuals.forEach((manual) => {
    const option = document.createElement("option");
    option.value = manual.id;
    option.textContent = manual.label;
    option.selected = manual.id === selectedId;
    select.append(option);
  });

  const addOption = document.createElement("option");
  addOption.value = ADD_MANUAL_VALUE;
  addOption.textContent = "Add new manual...";
  select.append(addOption);
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function createManualToggle({ id, checked, disabled, onChange }) {
  const wrapper = document.createElement("div");
  wrapper.className = "manual-toggle";

  const checkbox = document.createElement("input");
  checkbox.id = id;
  checkbox.type = "checkbox";
  checkbox.checked = checked;
  checkbox.disabled = disabled || isSubmitting || Boolean(state.manualEdit);
  checkbox.addEventListener("change", () => onChange(checkbox.checked));

  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = "Manual";
  wrapper.append(checkbox, label);
  return wrapper;
}

function appendManualActions(container, manualId) {
  const renameButton = document.createElement("button");
  renameButton.type = "button";
  renameButton.className = "text-button";
  renameButton.textContent = "Rename";
  renameButton.disabled = isSubmitting || Boolean(state.manualEdit);
  renameButton.addEventListener("click", () => renameManualFlow(manualId));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "text-button danger-text";
  deleteButton.textContent = "Delete";
  deleteButton.disabled = isSubmitting || Boolean(state.manualEdit);
  deleteButton.addEventListener("click", () => deleteManualFlow(manualId));

  container.append(renameButton, deleteButton);
}

function updateActiveControls() {
  const rows = [...activeFields.querySelectorAll(".active-row")];
  const slots = getAvailableDraftSlots(state);
  const firstValid = slots > 0 && isValidCount(state.drafts[0].value);

  if (rows[1]) {
    const secondInput = rows[1].querySelector(".count-input");
    const secondToggle = rows[1].querySelector('.manual-toggle input[type="checkbox"]');
    secondInput.disabled = !firstValid || isSubmitting || Boolean(state.manualEdit);
    if (secondToggle) {
      secondToggle.disabled = !firstValid || isSubmitting || Boolean(state.manualEdit);
    }
    if (secondInput.value !== state.drafts[1].value) {
      secondInput.value = state.drafts[1].value;
    }
  }

  rows.forEach((row, index) => {
    row.querySelector(".count-input").disabled = Boolean(state.manualEdit)
      || isSubmitting
      || (index === 1 && !firstValid);
    setInputError(row, state.drafts[index].value);
  });
  const secondOkay = slots < 2
    || state.drafts[1].value === ""
    || isValidCount(state.drafts[1].value);
  savePalletsBtn.disabled = isSubmitting
    || Boolean(state.manualEdit)
    || !firstValid
    || !secondOkay;
}

function renderActiveFields(focusIndex = null) {
  activeFields.innerHTML = "";
  const slots = getAvailableDraftSlots(state);
  const isAtLimit = slots === 0;

  limitMessage.hidden = !isAtLimit;
  savePalletsBtn.hidden = isAtLimit;

  for (let index = 0; index < slots; index += 1) {
    const draft = state.drafts[index];
    const palletNumber = state.session.pallets.length + index + 1;
    const row = document.createElement("div");
    row.className = `active-row${draft.mode === "manual" ? " is-manual" : ""}`;

    const label = document.createElement("label");
    label.htmlFor = `active-pallet-${index}`;
    label.textContent = `Pallet ${palletNumber}`;

    const input = createCountInput({
      id: `active-pallet-${index}`,
      label: `Boxes in pallet ${palletNumber}`,
      value: draft.value,
      disabled: Boolean(state.manualEdit)
        || (index === 1 && !isValidCount(state.drafts[0].value)),
      enterKeyHint: index === 0 && slots > 1 ? "next" : "done",
    });
    input.dataset.activeIndex = String(index);

    const error = document.createElement("p");
    error.className = "field-error";
    error.id = `active-pallet-error-${index}`;
    input.setAttribute("aria-describedby", error.id);

    input.addEventListener("input", () => {
      const cleaned = cleanInput(input.value);
      if (input.value !== cleaned) input.value = cleaned;
      const secondWasManual = index === 0 && state.drafts[1].mode === "manual";
      state = updateDraft(state, index, cleaned);
      if (secondWasManual && state.drafts[1].mode !== "manual") {
        renderActiveFields(0);
      } else {
        updateActiveControls();
      }
      updateSummary();
      updateActionState();
      setStatus("Ready");
      persistState();
    });

    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (index === 0) {
        const second = activeFields.querySelector('[data-active-index="1"]:not(:disabled)');
        if (second) {
          second.focus();
          return;
        }
      }
      input.blur();
    });
    bindInputMode(input);

    const toggle = createManualToggle({
      id: `active-manual-${index}`,
      checked: draft.mode === "manual",
      disabled: index === 1 && !isValidCount(state.drafts[0].value),
      onChange: (checked) => {
        state = setDraftMode(state, index, checked ? "manual" : "normal");
        persistState();
        renderAll({ focusActive: index });
      },
    });

    row.append(label, input, toggle, error);

    if (draft.mode === "manual") {
      const controls = document.createElement("div");
      controls.className = "manual-entry-controls";
      const select = createManualSelect(
        draft.manualCategoryId,
        `Manual category for pallet ${palletNumber}`,
        (selectedId) => {
          if (selectedId === ADD_MANUAL_VALUE) {
            addManualForDraft(index);
          } else {
            state = assignDraftManual(state, index, selectedId);
            persistState();
            renderAll({ focusActive: index });
          }
        },
      );
      const actions = document.createElement("div");
      actions.className = "inline-actions draft-manual-actions";
      appendManualActions(actions, draft.manualCategoryId);
      controls.append(select, actions);
      row.append(controls);
    }

    activeFields.append(row);
  }

  updateActiveControls();
  if (Number.isInteger(focusIndex) && slots > 0) {
    requestAnimationFrame(() => {
      const target = activeFields.querySelector(
        `[data-active-index="${Math.min(focusIndex, slots - 1)}"]`,
      );
      target?.focus({ preventScroll: true });
      activeEntry.scrollIntoView({ block: "start", behavior: "auto" });
    });
  }
}

function addManualForDraft(index) {
  if (blockForManualEdit()) return;
  const result = addManual(state.session);
  state = withSession(state, result.session);
  state = assignDraftManual(state, index, result.manual.id);
  setStatus(`${result.manual.label} added.`, "success");
  persistState();
  renderAll({ focusActive: index });
}

function updateSummary() {
  const totals = getLiveTotals(state);
  totalBoxes.textContent = totals.totalBoxes.toLocaleString();
  totalPallets.textContent = totals.totalPallets.toLocaleString();
}

function sessionHasManualChanges() {
  return state.session.manuals.length !== 1
    || state.session.manuals[0]?.kind !== "default"
    || state.session.manuals[0]?.ordinal !== 1;
}

function updateActionState() {
  const savedPallets = state.session.pallets.length;
  const hasTruckState = savedPallets > 0
    || hasActiveDrafts(state)
    || Boolean(state.edit)
    || Boolean(state.manualEdit)
    || sessionHasManualChanges();
  submitBtn.disabled = isSubmitting || savedPallets === 0;
  clearBtn.disabled = isSubmitting || !hasTruckState;
  addManualBtn.disabled = isSubmitting || Boolean(state.manualEdit);
  savePalletsBtn.disabled = savePalletsBtn.disabled || isSubmitting;
  submitBtn.textContent = isSubmitting
    ? "Submitting..."
    : submitFailed
      ? "Try again"
      : "Submit load";
}

function renderHistory(focusEdit = false) {
  historyList.innerHTML = "";
  const pallets = state.session.pallets;
  savedCount.textContent = `${pallets.length} saved`;
  document.body.classList.toggle("history-editing", Boolean(state.edit));

  if (pallets.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Saved pallets will appear here.";
    historyList.append(empty);
    return;
  }

  for (let index = pallets.length - 1; index >= 0; index -= 1) {
    const pallet = pallets[index];
    const row = document.createElement("article");
    const isEditing = state.edit?.palletId === pallet.id;
    row.className = `history-row${isEditing ? " history-edit" : ""}`;
    row.dataset.palletId = pallet.id;

    if (isEditing) {
      renderHistoryEdit(row, pallet, index, focusEdit);
    } else {
      const view = document.createElement("div");
      view.className = "history-view";

      const identity = document.createElement("div");
      const label = document.createElement("span");
      label.className = "history-label";
      label.textContent = `Pallet ${index + 1}`;
      identity.append(label);
      if (pallet.mode === "manual") {
        const manual = state.session.manuals.find(
          (candidate) => candidate.id === pallet.manualCategoryId,
        );
        const badge = document.createElement("span");
        badge.className = "manual-badge";
        badge.textContent = manual?.label ?? "Manual";
        identity.append(badge);
      }

      const countButton = document.createElement("button");
      countButton.className = "history-count-button";
      countButton.type = "button";
      countButton.textContent = pallet.boxes.toLocaleString();
      countButton.disabled = isSubmitting;
      countButton.setAttribute(
        "aria-label",
        `Edit pallet ${index + 1}, currently ${pallet.boxes} boxes`,
      );
      countButton.addEventListener("click", () => {
        if (blockForManualEdit()) return;
        state = startEdit(state, pallet.id);
        setStatus(`Editing Pallet ${index + 1}.`);
        persistState();
        renderAll({ focusEdit: true });
      });

      view.append(identity, countButton);
      row.append(view);
    }
    historyList.append(row);
  }
}

function renderHistoryEdit(row, pallet, index, focusEdit) {
  const editLine = document.createElement("div");
  editLine.className = "history-edit-line";

  const label = document.createElement("label");
  label.className = "history-edit-label";
  label.htmlFor = `edit-pallet-${pallet.id}`;
  label.textContent = `Pallet ${index + 1}`;

  const input = createCountInput({
    id: `edit-pallet-${pallet.id}`,
    label: `Edit boxes in pallet ${index + 1}`,
    value: state.edit.value,
  });
  input.dataset.editInput = "true";

  const error = document.createElement("p");
  error.className = "field-error";
  error.id = `edit-pallet-error-${pallet.id}`;
  input.setAttribute("aria-describedby", error.id);
  error.textContent = countError(state.edit.value);
  input.setAttribute("aria-invalid", error.textContent ? "true" : "false");

  input.addEventListener("input", () => {
    const cleaned = cleanInput(input.value);
    if (input.value !== cleaned) input.value = cleaned;
    state = updateEdit(state, cleaned);
    error.textContent = countError(cleaned);
    input.setAttribute("aria-invalid", error.textContent ? "true" : "false");
    updateSummary();
    persistState();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSaveEdit(error, input);
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleCancelEdit();
    }
  });
  bindInputMode(input);
  editLine.append(label, input);

  const toggle = createManualToggle({
    id: `edit-manual-${pallet.id}`,
    checked: state.edit.mode === "manual",
    disabled: false,
    onChange: (checked) => {
      state = setEditMode(state, checked ? "manual" : "normal");
      persistState();
      renderAll({ focusEdit: true });
    },
  });
  toggle.classList.add("history-manual-toggle");

  row.append(editLine, toggle);

  if (state.edit.mode === "manual") {
    const controls = document.createElement("div");
    controls.className = "manual-entry-controls history-manual-controls";
    const select = createManualSelect(
      state.edit.manualCategoryId,
      `Manual category for pallet ${index + 1}`,
      (selectedId) => {
        if (selectedId === ADD_MANUAL_VALUE) {
          const result = addManual(state.session);
          state = withSession(state, result.session);
          state = assignEditManual(state, result.manual.id);
          setStatus(`${result.manual.label} added.`, "success");
        } else {
          state = assignEditManual(state, selectedId);
        }
        persistState();
        renderAll({ focusEdit: true });
      },
    );
    const manualActions = document.createElement("div");
    manualActions.className = "inline-actions";
    appendManualActions(manualActions, state.edit.manualCategoryId);
    controls.append(select, manualActions);
    row.append(controls);
  }

  row.append(error);

  const actions = document.createElement("div");
  actions.className = "history-edit-actions";
  const saveButton = document.createElement("button");
  saveButton.className = "primary-button";
  saveButton.type = "button";
  saveButton.textContent = "Save";
  saveButton.disabled = isSubmitting;
  saveButton.addEventListener("click", () => handleSaveEdit(error, input));

  const cancelButton = document.createElement("button");
  cancelButton.className = "secondary-button";
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.disabled = isSubmitting;
  cancelButton.addEventListener("click", handleCancelEdit);

  const deleteButton = document.createElement("button");
  deleteButton.className = "danger-button delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete pallet";
  deleteButton.disabled = isSubmitting;
  deleteButton.addEventListener("click", () => handleDeletePallet(pallet.id, index));

  actions.append(saveButton, cancelButton, deleteButton);
  row.append(actions);

  if (focusEdit) {
    requestAnimationFrame(() => {
      input.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center", behavior: "auto" });
    });
  }
}

function handleSaveEdit(errorElement, input) {
  const result = saveEdit(state);
  if (result.error) {
    errorElement.textContent = result.error;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    setStatus(result.error, "error");
    return;
  }
  state = result.state;
  setStatus("Pallet updated.", "success");
  persistState();
  renderAll();
}

function handleCancelEdit() {
  state = cancelEdit(state);
  setStatus("Edit cancelled.");
  persistState();
  renderAll();
}

async function handleDeletePallet(palletId, index) {
  const pallet = state.session.pallets.find((candidate) => candidate.id === palletId);
  if (!pallet) return;
  const confirmed = await confirmAction({
    title: `Delete Pallet ${index + 1}?`,
    message: `Delete Pallet ${index + 1} with ${pallet.boxes} boxes? Later pallets will be renumbered.`,
    confirmLabel: "Delete pallet",
    danger: true,
  });
  if (!confirmed) return;

  state = deletePallet(state, palletId);
  setStatus("Pallet deleted and numbering updated.", "success");
  persistState();
  renderAll();
}

function handleSavePallets() {
  if (blockForManualEdit()) return;
  const result = saveDrafts(state);
  if (result.error) {
    setStatus(result.error, "error");
    updateActiveControls();
    const invalidIndex = !isValidCount(state.drafts[0].value) ? 0 : 1;
    activeFields.querySelector(`[data-active-index="${invalidIndex}"]`)?.focus();
    return;
  }

  state = result.state;
  submitFailed = false;
  const label = result.counts.length === 1 ? "Pallet saved." : "Two pallets saved.";
  setStatus(label, "success");
  persistState();
  renderAll({
    focusActive: state.session.pallets.length < MAX_PALLETS ? 0 : null,
  });
}

function manualCountError(value) {
  return isValidCount(value) ? "" : "Enter a whole number from 1 to 300.";
}

function beginManualEdit(manualCategoryId, palletId) {
  if (state.edit) {
    setStatus("Save or cancel the pallet edit before editing Manual counts.", "error");
    return;
  }
  if (blockForManualEdit()) return;
  state = startManualEdit(state, manualCategoryId);
  if (!state.manualEdit) return;
  expandedManualIds.add(manualCategoryId);
  setStatus("Editing Manual pallet counts.");
  persistState();
  renderAll({ focusManualPalletId: palletId });
}

function handleSaveManualEdit() {
  const result = saveManualEdit(state);
  if (result.error) {
    setStatus(result.error, "error");
    const invalid = state.manualEdit?.values.find(
      (entry) => !isValidCount(entry.value),
    );
    document.querySelector(
      `[data-manual-edit-pallet="${invalid?.palletId ?? ""}"]`,
    )?.focus();
    return;
  }
  state = result.state;
  setStatus("Manual pallet counts updated.", "success");
  persistState();
  renderAll();
}

function handleCancelManualEdit() {
  state = cancelManualEdit(state);
  setStatus("Manual changes cancelled.");
  persistState();
  renderAll();
}

function renderManualBreakdown(focusManualPalletId = null) {
  manualBreakdownList.innerHTML = "";
  document.body.classList.toggle("manual-editing", Boolean(state.manualEdit));
  const breakdown = getLiveManualBreakdown(state);
  if (breakdown.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No manual categories. Add one to record a manual pallet.";
    manualBreakdownList.append(empty);
    return;
  }

  breakdown.forEach((category) => {
    const card = document.createElement("article");
    card.className = "manual-card";
    card.dataset.manualCardId = category.id;
    const heading = document.createElement("div");
    heading.className = "manual-card-heading";

    const summary = document.createElement("button");
    summary.type = "button";
    summary.className = "manual-summary-button";
    summary.disabled = isSubmitting;
    const isExpanded = expandedManualIds.has(category.id);
    const isEditing = state.manualEdit?.manualCategoryId === category.id;
    summary.setAttribute("aria-expanded", String(isExpanded));
    summary.setAttribute("aria-controls", `manual-details-${category.id}`);

    const label = document.createElement("strong");
    label.textContent = category.label;
    const counts = document.createElement("span");
    counts.textContent = `${category.palletCount} ${category.palletCount === 1 ? "pallet" : "pallets"} · ${category.boxSubtotal.toLocaleString()} boxes`;
    const icon = document.createElement("span");
    icon.className = "expand-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = isExpanded ? "−" : "+";
    summary.append(label, counts, icon);
    summary.addEventListener("click", () => {
      if (isEditing) {
        blockForManualEdit();
        return;
      }
      if (expandedManualIds.has(category.id)) expandedManualIds.delete(category.id);
      else expandedManualIds.add(category.id);
      renderManualBreakdown();
    });

    const actions = document.createElement("div");
    actions.className = "inline-actions breakdown-actions";
    appendManualActions(actions, category.id);
    heading.append(summary, actions);
    card.append(heading);

    const details = document.createElement("div");
    details.id = `manual-details-${category.id}`;
    details.className = "manual-details";
    details.hidden = !isExpanded;

    if (category.pallets.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No pallets use this manual yet.";
      details.append(empty);
    } else if (!isEditing) {
      category.pallets.forEach((pallet) => {
        const palletIndex = state.session.pallets.findIndex(
          (candidate) => candidate.id === pallet.id,
        );
        const viewRow = document.createElement("div");
        viewRow.className = "manual-pallet-view";
        const palletLabel = document.createElement("span");
        palletLabel.textContent = `Pallet ${palletIndex + 1}`;
        const countButton = document.createElement("button");
        countButton.type = "button";
        countButton.className = "manual-count-button";
        countButton.textContent = `${pallet.boxes.toLocaleString()} boxes`;
        countButton.disabled = isSubmitting;
        countButton.setAttribute(
          "aria-label",
          `Edit Manual pallet ${palletIndex + 1}, currently ${pallet.boxes} boxes`,
        );
        countButton.addEventListener("click", () => {
          if (state.manualEdit) {
            blockForManualEdit();
            return;
          }
          beginManualEdit(category.id, pallet.id);
        });
        viewRow.append(palletLabel, countButton);
        details.append(viewRow);
      });
    } else {
      const draftByPalletId = new Map(
        state.manualEdit.values.map((entry) => [entry.palletId, entry.value]),
      );
      category.pallets.forEach((pallet, categoryIndex) => {
        const palletIndex = state.session.pallets.findIndex(
          (candidate) => candidate.id === pallet.id,
        );
        const editRow = document.createElement("div");
        editRow.className = "manual-pallet-edit";
        const editLabel = document.createElement("label");
        const inputId = `breakdown-pallet-${pallet.id}`;
        editLabel.htmlFor = inputId;
        editLabel.textContent = `Pallet ${palletIndex + 1}`;
        const value = draftByPalletId.get(pallet.id) ?? String(pallet.boxes);
        const input = createCountInput({
          id: inputId,
          label: `Edit boxes in manual pallet ${palletIndex + 1}`,
          value,
          enterKeyHint: categoryIndex < category.pallets.length - 1 ? "next" : "done",
        });
        input.dataset.manualEditPallet = pallet.id;
        const error = document.createElement("p");
        error.className = "field-error";
        error.id = `breakdown-pallet-error-${pallet.id}`;
        input.setAttribute("aria-describedby", error.id);
        error.textContent = manualCountError(value);
        input.setAttribute("aria-invalid", error.textContent ? "true" : "false");
        input.addEventListener("input", () => {
          const cleaned = cleanInput(input.value);
          if (input.value !== cleaned) input.value = cleaned;
          state = updateManualEdit(state, pallet.id, cleaned);
          error.textContent = manualCountError(cleaned);
          input.setAttribute("aria-invalid", error.textContent ? "true" : "false");
          updateSummary();
          const liveCategory = getLiveManualBreakdown(state).find(
            (candidate) => candidate.id === category.id,
          );
          counts.textContent = `${liveCategory.palletCount} ${liveCategory.palletCount === 1 ? "pallet" : "pallets"} · ${liveCategory.boxSubtotal.toLocaleString()} boxes`;
          const saveChangesButton = card.querySelector("[data-save-manual-edit]");
          if (saveChangesButton) {
            saveChangesButton.disabled = isSubmitting
              || !manualEditHasChanges(state)
              || !manualEditIsValid(state);
          }
          persistState();
        });
        input.addEventListener("keydown", (event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          const nextInput = card.querySelectorAll("[data-manual-edit-pallet]")[
            categoryIndex + 1
          ];
          if (nextInput) nextInput.focus();
          else input.blur();
        });
        bindBreakdownInputMode(input);
        editRow.append(editLabel, input, error);
        details.append(editRow);
      });

      const editActions = document.createElement("div");
      editActions.className = "manual-edit-actions";
      const saveChangesButton = document.createElement("button");
      saveChangesButton.type = "button";
      saveChangesButton.className = "primary-button";
      saveChangesButton.textContent = "Save changes";
      saveChangesButton.dataset.saveManualEdit = "true";
      saveChangesButton.disabled = isSubmitting
        || !manualEditHasChanges(state)
        || !manualEditIsValid(state);
      saveChangesButton.addEventListener("click", handleSaveManualEdit);
      const cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.className = "secondary-button";
      cancelButton.textContent = "Cancel";
      cancelButton.disabled = isSubmitting;
      cancelButton.addEventListener("click", handleCancelManualEdit);
      editActions.append(saveChangesButton, cancelButton);
      details.append(editActions);
    }
    card.append(details);
    manualBreakdownList.append(card);
  });

  if (focusManualPalletId) {
    requestAnimationFrame(() => {
      const input = manualBreakdownList.querySelector(
        `[data-manual-edit-pallet="${focusManualPalletId}"]`,
      );
      input?.focus({ preventScroll: true });
      input?.closest(".manual-card")?.scrollIntoView({
        block: "center",
        behavior: "auto",
      });
    });
  }
}

function renderAll(options = {}) {
  renderActiveFields(options.focusActive ?? null);
  renderHistory(Boolean(options.focusEdit));
  renderManualBreakdown(options.focusManualPalletId ?? null);
  updateSummary();
  updateActionState();
}

function showDialog({ title, message = "", renderBody, actions, validate, initialFocus }) {
  if (typeof appDialog.showModal !== "function") {
    const confirmActionConfig = actions.find((action) => action.value !== "cancel");
    return Promise.resolve(
      window.confirm(message)
        ? { value: confirmActionConfig?.value ?? "confirm", context: {} }
        : null,
    );
  }

  dialogTitle.textContent = title;
  dialogBody.innerHTML = "";
  dialogError.textContent = "";
  dialogActions.innerHTML = "";

  if (message) {
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    dialogBody.append(paragraph);
  }
  const context = renderBody?.(dialogBody) ?? {};

  return new Promise((resolve) => {
    let result = null;
    actions.forEach((action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = action.className ?? "secondary-button";
      button.textContent = action.label;
      button.disabled = Boolean(action.disabled);
      button.addEventListener("click", () => {
        if (action.value === "cancel") {
          appDialog.close();
          return;
        }
        const error = validate?.(action.value, context) ?? "";
        if (error) {
          dialogError.textContent = error;
          context.focusOnError?.();
          return;
        }
        result = { value: action.value, context };
        appDialog.close();
      });
      dialogActions.append(button);
    });
    appDialog.addEventListener("close", () => resolve(result), { once: true });
    appDialog.showModal();
    requestAnimationFrame(() => {
      (initialFocus?.(context) ?? dialogActions.querySelector("button"))?.focus();
    });
  });
}

async function confirmAction({ title, message, confirmLabel, danger = false }) {
  const result = await showDialog({
    title,
    message,
    actions: [
      { label: "Cancel", value: "cancel", className: "secondary-button" },
      {
        label: confirmLabel,
        value: "confirm",
        className: danger ? "danger-button" : "primary-button",
      },
    ],
  });
  return result?.value === "confirm";
}

async function renameManualFlow(manualId) {
  if (blockForManualEdit()) return;
  let proposedValue = "";
  while (true) {
    const manual = state.session.manuals.find((candidate) => candidate.id === manualId);
    if (!manual) return;
    if (!proposedValue && manual.kind === "productCode") proposedValue = manual.label;

    const prompt = await showDialog({
      title: `Rename ${manual.label}`,
      message: "Enter a numeric product code. Leading zeros are preserved.",
      renderBody: (container) => {
        const field = document.createElement("div");
        field.className = "dialog-field";
        const label = document.createElement("label");
        label.htmlFor = "productCodeInput";
        label.textContent = "Product code";
        const input = document.createElement("input");
        input.id = "productCodeInput";
        input.type = "text";
        input.inputMode = "numeric";
        input.autocomplete = "off";
        input.value = proposedValue;
        field.append(label, input);
        container.append(field);
        return { input, focusOnError: () => input.focus() };
      },
      actions: [
        { label: "Cancel", value: "cancel", className: "secondary-button" },
        { label: "Continue", value: "continue", className: "primary-button" },
      ],
      validate: (_value, context) => normalizeProductCode(context.input.value).error ?? "",
      initialFocus: (context) => context.input,
    });
    if (!prompt) return;

    proposedValue = normalizeProductCode(prompt.context.input.value).code;
    const inspection = inspectRename(state.session, manualId, proposedValue);
    if (inspection.duplicate) {
      const conflict = await showDialog({
        title: `${proposedValue} already exists`,
        message: `Merge ${inspection.source.label} and its ${inspection.affectedPallets} ${inspection.affectedPallets === 1 ? "pallet" : "pallets"} into ${inspection.duplicate.label}?`,
        actions: [
          { label: "Enter another number", value: "another", className: "secondary-button" },
          {
            label: `Merge with ${inspection.duplicate.label}`,
            value: "merge",
            className: "primary-button",
          },
        ],
      });
      if (!conflict) return;
      if (conflict.value === "another") continue;
      const result = mergeManual(state.session, manualId, inspection.duplicate.id);
      state = withSession(state, result.session);
      state = replaceManualReference(state, manualId, inspection.duplicate.id);
      expandedManualIds.delete(manualId);
      setStatus(`Merged with ${inspection.duplicate.label}.`, "success");
      persistState();
      renderAll();
      return;
    }

    if (inspection.unchanged) {
      setStatus(`${inspection.source.label} is unchanged.`);
      return;
    }
    const confirmed = await confirmAction({
      title: `Rename ${inspection.source.label} to ${inspection.code}?`,
      message: `This will update ${inspection.affectedPallets} ${inspection.affectedPallets === 1 ? "pallet entry" : "pallet entries"}.`,
      confirmLabel: "Rename",
    });
    if (!confirmed) return;

    const result = renameManual(state.session, manualId, proposedValue);
    state = withSession(state, result.session);
    setStatus(`${inspection.source.label} renamed to ${proposedValue}.`, "success");
    persistState();
    renderAll();
    return;
  }
}

async function deleteManualFlow(manualId) {
  if (blockForManualEdit()) return;
  const category = getManualBreakdown(state.session).find(
    (manual) => manual.id === manualId,
  );
  if (!category) return;

  if (category.palletCount === 0) {
    const confirmed = await confirmAction({
      title: `Delete ${category.label}?`,
      message: "This unused manual category will be removed.",
      confirmLabel: "Delete manual",
      danger: true,
    });
    if (!confirmed) return;
    const result = deleteManual(state.session, manualId);
    state = withSession(state, result.session);
    state = replaceManualReference(state, manualId);
    expandedManualIds.delete(manualId);
    setStatus(`${category.label} deleted.`, "success");
    persistState();
    renderAll();
    return;
  }

  const targets = state.session.manuals.filter((manual) => manual.id !== manualId);
  const choice = await showDialog({
    title: `${category.label} is in use`,
    message: `${category.palletCount} ${category.palletCount === 1 ? "pallet uses" : "pallets use"} this manual category.`,
    actions: [
      { label: "Cancel", value: "cancel", className: "secondary-button" },
      {
        label: "Reassign all pallets",
        value: "reassign",
        className: "secondary-button",
        disabled: targets.length === 0,
      },
      {
        label: `Delete all ${category.palletCount} pallet ${category.palletCount === 1 ? "entry" : "entries"}`,
        value: "delete",
        className: "danger-button",
      },
    ],
  });
  if (!choice) return;

  if (choice.value === "reassign") {
    const reassign = await showDialog({
      title: `Reassign ${category.label}`,
      message: `Choose a category for all ${category.palletCount} affected pallets.`,
      renderBody: (container) => {
        const field = document.createElement("div");
        field.className = "dialog-field";
        const label = document.createElement("label");
        label.htmlFor = "reassignTarget";
        label.textContent = "New manual category";
        const select = document.createElement("select");
        select.id = "reassignTarget";
        targets.forEach((manual) => {
          const option = document.createElement("option");
          option.value = manual.id;
          option.textContent = manual.label;
          select.append(option);
        });
        field.append(label, select);
        container.append(field);
        return { select };
      },
      actions: [
        { label: "Cancel", value: "cancel", className: "secondary-button" },
        { label: "Reassign all pallets", value: "confirm", className: "primary-button" },
      ],
    });
    if (!reassign) return;
    const targetId = reassign.context.select.value;
    const target = state.session.manuals.find((manual) => manual.id === targetId);
    const result = reassignManual(state.session, manualId, targetId);
    state = withSession(state, result.session);
    state = replaceManualReference(state, manualId, targetId);
    expandedManualIds.delete(manualId);
    setStatus(`Pallets reassigned to ${target.label}.`, "success");
  } else if (choice.value === "delete") {
    const confirmed = await confirmAction({
      title: `Delete ${category.palletCount} pallet ${category.palletCount === 1 ? "entry" : "entries"}?`,
      message: `Delete every pallet assigned to ${category.label} and remove the category?`,
      confirmLabel: "Delete all pallet entries",
      danger: true,
    });
    if (!confirmed) return;
    const result = deleteManualAndPallets(state.session, manualId);
    state = withSession(state, result.session);
    state = replaceManualReference(state, manualId);
    expandedManualIds.delete(manualId);
    setStatus(`${category.label} and its pallets deleted.`, "success");
  }
  persistState();
  renderAll();
}

async function clearTruck() {
  const confirmed = await confirmAction({
    title: "Clear this truck?",
    message: "Clear all saved pallets, active entries, and manual products for this truck? This cannot be undone.",
    confirmLabel: "Clear truck",
    danger: true,
  });
  if (!confirmed) return;

  state = createFreshState();
  expandedManualIds = new Set();
  submitFailed = false;
  clearPersistedState();
  renderAll({ focusActive: 0 });
  setStatus("Truck cleared.");
}

async function submitLoad() {
  if (state.session.pallets.length === 0) {
    setStatus("Save at least one pallet before submitting.", "error");
    renderActiveFields(0);
    return;
  }
  if (state.manualEdit) {
    blockForManualEdit();
    renderManualBreakdown();
    return;
  }
  if (hasActiveDrafts(state)) {
    setStatus("Save or clear the active pallet entries before submitting.", "error");
    const focusIndex = state.drafts[0].value !== "" ? 0 : 1;
    renderActiveFields(focusIndex);
    return;
  }
  if (state.edit) {
    setStatus("Save or cancel the pallet edit before submitting.", "error");
    renderHistory(true);
    return;
  }

  const totals = getSavedTotals(state);
  const confirmed = await confirmAction({
    title: "Submit this load?",
    message: `Submit ${totals.totalPallets} ${totals.totalPallets === 1 ? "pallet" : "pallets"} with ${totals.totalBoxes.toLocaleString()} boxes?`,
    confirmLabel: "Submit load",
  });
  if (!confirmed) return;

  isSubmitting = true;
  submitFailed = false;
  setStatus("Submitting load...");
  renderAll();

  try {
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pallets: state.session.pallets.map((pallet) => pallet.boxes),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      throw new Error(result.message || "The load could not be submitted.");
    }

    state = createFreshState();
    expandedManualIds = new Set();
    clearPersistedState();
    isSubmitting = false;
    renderAll({ focusActive: 0 });
    setStatus(`Submitted ${result.row.totalBoxes.toLocaleString()} boxes.`, "success");
  } catch (error) {
    isSubmitting = false;
    submitFailed = true;
    setStatus(error.message || "The load could not be submitted. Try again.", "error");
    renderAll();
  }
}

function syncVisualViewport() {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const offsetTop = viewport?.offsetTop ?? 0;
  document.documentElement.style.setProperty(
    "--visual-viewport-height",
    `${Math.round(height)}px`,
  );
  document.documentElement.style.setProperty(
    "--visual-viewport-top",
    `${Math.round(offsetTop)}px`,
  );
}

savePalletsBtn.addEventListener("click", handleSavePallets);
addManualBtn.addEventListener("click", () => {
  if (blockForManualEdit()) return;
  const result = addManual(state.session);
  state = withSession(state, result.session);
  setStatus(`${result.manual.label} added.`, "success");
  persistState();
  renderAll();
});
submitBtn.addEventListener("click", submitLoad);
clearBtn.addEventListener("click", clearTruck);
window.visualViewport?.addEventListener("resize", syncVisualViewport);
window.visualViewport?.addEventListener("scroll", syncVisualViewport);
window.addEventListener("resize", syncVisualViewport);

syncVisualViewport();
renderAll();
if (state.manualEdit) {
  setStatus("Manual changes restored. Save or cancel them before continuing.");
}
