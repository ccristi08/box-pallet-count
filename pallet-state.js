(function initPalletState(root, factory) {
  const manualApi = root?.ManualState
    ?? (typeof module !== "undefined" && module.exports ? require("./manual-state") : null);
  const api = factory(manualApi);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.PalletState = api;
}(typeof globalThis !== "undefined" ? globalThis : this, (ManualState) => {
  if (!ManualState) throw new Error("ManualState is required.");

  const {
    addPallet,
    assignPalletManual,
    createFreshSession,
    deletePallet: deleteSessionPallet,
    ensureManualSelection,
    getManualBreakdown,
    getTotals,
    hydrateSession,
    setPalletMode,
    updatePalletBoxes,
  } = ManualState;

  const MIN_BOXES = 1;
  const MAX_BOXES = 300;
  const MAX_PALLETS = 30;
  const STATE_VERSION = 4;

  function createDraft() {
    return { value: "", mode: "normal", manualCategoryId: null };
  }

  function createFreshState() {
    return {
      version: STATE_VERSION,
      session: createFreshSession(),
      drafts: [createDraft(), createDraft()],
      edit: null,
      manualEdit: null,
    };
  }

  function cleanInput(value) {
    return String(value ?? "").trim().slice(0, 8);
  }

  function toCount(value) {
    const text = String(value ?? "");
    if (!/^\d{1,3}$/.test(text)) return null;
    const count = Number(text);
    return Number.isInteger(count) && count >= MIN_BOXES && count <= MAX_BOXES
      ? count
      : null;
  }

  function isValidCount(value) {
    return toCount(value) !== null;
  }

  function manualExists(session, manualId) {
    return session.manuals.some((manual) => manual.id === manualId);
  }

  function normalizeDraft(raw, session) {
    const mode = raw?.mode === "manual" ? "manual" : "normal";
    const requestedId = typeof raw?.manualCategoryId === "string"
      ? raw.manualCategoryId
      : null;
    return {
      value: cleanInput(raw?.value ?? raw ?? ""),
      mode,
      manualCategoryId: mode === "manual" && manualExists(session, requestedId)
        ? requestedId
        : mode === "manual"
          ? session.lastManualId
          : null,
    };
  }

  function hydrateBoundedSession(value) {
    const session = hydrateSession(value);
    return {
      ...session,
      pallets: session.pallets
        .filter((pallet) => pallet.boxes <= MAX_BOXES)
        .slice(0, MAX_PALLETS),
    };
  }

  function buildManualEdit(session, manualCategoryId, rawValues = []) {
    if (!manualExists(session, manualCategoryId)) return null;
    const rawByPalletId = new Map(
      Array.isArray(rawValues)
        ? rawValues
          .filter((entry) => typeof entry?.palletId === "string")
          .map((entry) => [entry.palletId, entry])
        : [],
    );
    const values = session.pallets
      .filter(
        (pallet) => pallet.mode === "manual"
          && pallet.manualCategoryId === manualCategoryId,
      )
      .map((pallet) => ({
        palletId: pallet.id,
        value: cleanInput(rawByPalletId.get(pallet.id)?.value ?? pallet.boxes),
      }));
    return values.length > 0 ? { manualCategoryId, values } : null;
  }

  function hydrateState(value) {
    const fresh = createFreshState();
    if (!value) return fresh;

    if (Array.isArray(value)) {
      fresh.session = hydrateBoundedSession(value);
      return fresh;
    }

    if (value.version === STATE_VERSION && value.session) {
      fresh.session = hydrateBoundedSession(value.session);
    } else if (value.session) {
      fresh.session = hydrateBoundedSession(value.session);
    } else if (Array.isArray(value.saved)) {
      fresh.session = hydrateBoundedSession(value.saved);
    } else if (Array.isArray(value.pallets) && Array.isArray(value.manuals)) {
      fresh.session = hydrateBoundedSession(value);
    }

    if (Array.isArray(value.drafts)) {
      fresh.drafts = [
        normalizeDraft(value.drafts[0], fresh.session),
        normalizeDraft(value.drafts[1], fresh.session),
      ];
    } else if (value.draft) {
      fresh.drafts[0] = normalizeDraft(value.draft, fresh.session);
    }

    if (!isValidCount(fresh.drafts[0].value)) {
      fresh.drafts[1] = createDraft();
    }

    const availableSlots = getAvailableDraftSlots(fresh);
    if (availableSlots < 2) fresh.drafts[1] = createDraft();
    if (availableSlots === 0) fresh.drafts[0] = createDraft();

    const editPalletId = typeof value.edit?.palletId === "string"
      ? value.edit.palletId
      : Number.isInteger(Number(value.edit?.index))
        ? fresh.session.pallets[Number(value.edit.index)]?.id
        : null;
    const pallet = fresh.session.pallets.find((candidate) => candidate.id === editPalletId);
    if (pallet) {
      fresh.edit = {
        palletId: pallet.id,
        value: cleanInput(value.edit.value ?? pallet.boxes),
        mode: value.edit.mode === "manual" ? "manual" : pallet.mode,
        manualCategoryId: value.edit.mode === "manual"
          ? (manualExists(fresh.session, value.edit.manualCategoryId)
            ? value.edit.manualCategoryId
            : fresh.session.lastManualId)
          : pallet.manualCategoryId ?? null,
      };
    }

    if (!fresh.edit && typeof value.manualEdit?.manualCategoryId === "string") {
      fresh.manualEdit = buildManualEdit(
        fresh.session,
        value.manualEdit.manualCategoryId,
        value.manualEdit.values,
      );
    }

    return fresh;
  }

  function cloneState(state) {
    return {
      version: STATE_VERSION,
      session: state.session,
      drafts: state.drafts.map((draft) => ({ ...draft })),
      edit: state.edit ? { ...state.edit } : null,
      manualEdit: state.manualEdit
        ? {
          manualCategoryId: state.manualEdit.manualCategoryId,
          values: state.manualEdit.values.map((entry) => ({ ...entry })),
        }
        : null,
    };
  }

  function withSession(state, session) {
    const next = cloneState(state);
    next.session = session;
    const fallbackId = session.lastManualId;
    next.drafts = next.drafts.map((draft) => {
      if (draft.mode !== "manual") return draft;
      return {
        ...draft,
        manualCategoryId: manualExists(session, draft.manualCategoryId)
          ? draft.manualCategoryId
          : fallbackId,
      };
    });
    if (next.edit?.mode === "manual" && !manualExists(session, next.edit.manualCategoryId)) {
      next.edit.manualCategoryId = fallbackId;
    }
    if (
      next.edit
      && !session.pallets.some((pallet) => pallet.id === next.edit.palletId)
    ) {
      next.edit = null;
    }
    if (next.manualEdit) {
      next.manualEdit = buildManualEdit(
        session,
        next.manualEdit.manualCategoryId,
        next.manualEdit.values,
      );
    }
    return next;
  }

  function replaceManualReference(state, sourceId, targetId = null) {
    const next = cloneState(state);
    const fallbackId = targetId ?? next.session.lastManualId;
    next.drafts = next.drafts.map((draft) => (
      draft.mode === "manual" && draft.manualCategoryId === sourceId
        ? { ...draft, manualCategoryId: fallbackId }
        : draft
    ));
    if (next.edit?.mode === "manual" && next.edit.manualCategoryId === sourceId) {
      next.edit.manualCategoryId = fallbackId;
    }
    if (next.manualEdit?.manualCategoryId === sourceId) {
      next.manualEdit = null;
    }
    return next;
  }

  function getAvailableDraftSlots(state) {
    return Math.max(0, Math.min(2, MAX_PALLETS - state.session.pallets.length));
  }

  function updateDraft(state, index, rawValue) {
    const next = cloneState(state);
    const slots = getAvailableDraftSlots(next);
    if (!Number.isInteger(index) || index < 0 || index >= slots) return next;
    if (index === 1 && !isValidCount(next.drafts[0].value)) {
      next.drafts[1] = createDraft();
      return next;
    }

    next.drafts[index].value = cleanInput(rawValue);
    if (index === 0 && !isValidCount(next.drafts[0].value)) {
      next.drafts[1] = createDraft();
    }
    return next;
  }

  function setDraftMode(state, index, mode) {
    const next = cloneState(state);
    const slots = getAvailableDraftSlots(next);
    if (!Number.isInteger(index) || index < 0 || index >= slots) return next;
    if (index === 1 && !isValidCount(next.drafts[0].value)) return next;

    if (mode !== "manual") {
      next.drafts[index] = {
        ...next.drafts[index],
        mode: "normal",
        manualCategoryId: null,
      };
      return next;
    }

    const selection = ensureManualSelection(next.session, next.session.lastManualId);
    next.session = selection.session;
    next.drafts[index] = {
      ...next.drafts[index],
      mode: "manual",
      manualCategoryId: selection.manualCategoryId,
    };
    return next;
  }

  function assignDraftManual(state, index, manualCategoryId) {
    if (!manualExists(state.session, manualCategoryId)) return state;
    const next = cloneState(state);
    if (!next.drafts[index] || next.drafts[index].mode !== "manual") return next;
    next.drafts[index].manualCategoryId = manualCategoryId;
    next.session = { ...next.session, lastManualId: manualCategoryId };
    return next;
  }

  function getDraftCounts(state) {
    const slots = getAvailableDraftSlots(state);
    const first = slots > 0 ? toCount(state.drafts[0].value) : null;
    const second = slots > 1 && first !== null
      ? toCount(state.drafts[1].value)
      : null;
    return [first, second].slice(0, slots);
  }

  function getLiveTotals(state) {
    const saved = getTotals(state.session);
    let totalBoxes = saved.totalBoxes;
    let totalPallets = saved.totalPallets;

    if (state.edit) {
      const pallet = state.session.pallets.find(
        (candidate) => candidate.id === state.edit.palletId,
      );
      const editedCount = toCount(state.edit.value);
      if (pallet && editedCount !== null) {
        totalBoxes -= pallet.boxes;
        totalBoxes += editedCount;
      }
    }

    if (state.manualEdit) {
      state.manualEdit.values.forEach((entry) => {
        const pallet = state.session.pallets.find(
          (candidate) => candidate.id === entry.palletId
            && candidate.mode === "manual"
            && candidate.manualCategoryId === state.manualEdit.manualCategoryId,
        );
        const editedCount = toCount(entry.value);
        if (pallet && editedCount !== null) {
          totalBoxes -= pallet.boxes;
          totalBoxes += editedCount;
        }
      });
    }

    getDraftCounts(state).forEach((count) => {
      if (count !== null) {
        totalBoxes += count;
        totalPallets += 1;
      }
    });

    return { totalBoxes, totalPallets };
  }

  function getLiveManualBreakdown(state) {
    const breakdown = getManualBreakdown(state.session);
    if (!state.manualEdit) return breakdown;
    const draftByPalletId = new Map(
      state.manualEdit.values.map((entry) => [entry.palletId, entry.value]),
    );
    return breakdown.map((category) => {
      if (category.id !== state.manualEdit.manualCategoryId) return category;
      const pallets = category.pallets.map((pallet) => ({
        ...pallet,
        boxes: toCount(draftByPalletId.get(pallet.id)) ?? pallet.boxes,
      }));
      return {
        ...category,
        pallets,
        boxSubtotal: pallets.reduce((sum, pallet) => sum + pallet.boxes, 0),
      };
    });
  }

  function manualEditHasChanges(state) {
    if (!state.manualEdit) return false;
    return state.manualEdit.values.some((entry) => {
      const pallet = state.session.pallets.find(
        (candidate) => candidate.id === entry.palletId,
      );
      return pallet && String(pallet.boxes) !== entry.value;
    });
  }

  function manualEditIsValid(state) {
    return Boolean(
      state.manualEdit
      && state.manualEdit.values.length > 0
      && state.manualEdit.values.every((entry) => toCount(entry.value) !== null),
    );
  }

  function getSavedTotals(state) {
    const totals = getTotals(state.session);
    return {
      totalBoxes: totals.totalBoxes,
      totalPallets: totals.totalPallets,
    };
  }

  function saveDrafts(state) {
    if (state.manualEdit) {
      return { state, error: "Save or cancel the Manual changes first." };
    }
    const slots = getAvailableDraftSlots(state);
    if (slots === 0) {
      return { state, error: "Truck has reached the 30-pallet limit." };
    }

    const first = toCount(state.drafts[0].value);
    const secondText = state.drafts[1].value;
    const second = slots > 1 ? toCount(secondText) : null;
    if (first === null) {
      return { state, error: "Enter 1 to 300 boxes for the first pallet." };
    }
    if (slots > 1 && secondText !== "" && second === null) {
      return { state, error: "Enter 1 to 300 boxes for the second pallet." };
    }

    const activeDrafts = second === null
      ? [state.drafts[0]]
      : [state.drafts[0], state.drafts[1]];
    let session = state.session;
    const pallets = [];

    for (const draft of activeDrafts) {
      if (
        draft.mode === "manual"
        && !manualExists(session, draft.manualCategoryId)
      ) {
        return { state, error: "Choose an available manual category." };
      }
      const result = addPallet(
        session,
        draft.value,
        draft.mode,
        draft.manualCategoryId,
      );
      if (result.error) return { state, error: result.error };
      session = result.session;
      pallets.push(result.pallet);
    }

    const next = withSession(state, session);
    next.drafts = [createDraft(), createDraft()];
    return {
      state: next,
      counts: pallets.map((pallet) => pallet.boxes),
      pallets,
      error: null,
    };
  }

  function startEdit(state, palletIdOrIndex) {
    if (state.manualEdit) return state;
    const pallet = typeof palletIdOrIndex === "string"
      ? state.session.pallets.find((candidate) => candidate.id === palletIdOrIndex)
      : state.session.pallets[palletIdOrIndex];
    if (!pallet) return state;
    const next = cloneState(state);
    next.edit = {
      palletId: pallet.id,
      value: String(pallet.boxes),
      mode: pallet.mode,
      manualCategoryId: pallet.manualCategoryId ?? null,
    };
    return next;
  }

  function updateEdit(state, rawValue) {
    if (!state.edit) return state;
    const next = cloneState(state);
    next.edit.value = cleanInput(rawValue);
    return next;
  }

  function setEditMode(state, mode) {
    if (!state.edit) return state;
    const next = cloneState(state);
    if (mode !== "manual") {
      next.edit.mode = "normal";
      next.edit.manualCategoryId = null;
      return next;
    }
    const selection = ensureManualSelection(next.session, next.session.lastManualId);
    next.session = selection.session;
    next.edit.mode = "manual";
    next.edit.manualCategoryId = selection.manualCategoryId;
    return next;
  }

  function assignEditManual(state, manualCategoryId) {
    if (!state.edit || !manualExists(state.session, manualCategoryId)) return state;
    const next = cloneState(state);
    next.edit.mode = "manual";
    next.edit.manualCategoryId = manualCategoryId;
    next.session = { ...next.session, lastManualId: manualCategoryId };
    return next;
  }

  function cancelEdit(state) {
    if (!state.edit) return state;
    const next = cloneState(state);
    next.edit = null;
    return next;
  }

  function saveEdit(state) {
    if (!state.edit) return { state, error: null };
    const count = toCount(state.edit.value);
    if (count === null) {
      return { state, error: "Enter a whole number from 1 to 300." };
    }
    if (
      state.edit.mode === "manual"
      && !manualExists(state.session, state.edit.manualCategoryId)
    ) {
      return { state, error: "Choose an available manual category." };
    }

    let result = updatePalletBoxes(state.session, state.edit.palletId, count);
    if (result.error) return { state, error: result.error };
    result = setPalletMode(
      result.session,
      state.edit.palletId,
      state.edit.mode,
      state.edit.manualCategoryId,
    );
    if (result.error) return { state, error: result.error };
    if (state.edit.mode === "manual") {
      result = assignPalletManual(
        result.session,
        state.edit.palletId,
        state.edit.manualCategoryId,
      );
      if (result.error) return { state, error: result.error };
    }

    const next = withSession(state, result.session);
    next.edit = null;
    return { state: next, count, error: null };
  }

  function deletePallet(state, palletIdOrIndex) {
    if (state.manualEdit) return state;
    const pallet = typeof palletIdOrIndex === "string"
      ? state.session.pallets.find((candidate) => candidate.id === palletIdOrIndex)
      : state.session.pallets[palletIdOrIndex];
    if (!pallet) return state;
    const next = withSession(state, deleteSessionPallet(state.session, pallet.id));
    next.edit = null;
    return next;
  }

  function startManualEdit(state, manualCategoryId) {
    if (state.edit || state.manualEdit) return state;
    const manualEdit = buildManualEdit(state.session, manualCategoryId);
    if (!manualEdit) return state;
    const next = cloneState(state);
    next.manualEdit = manualEdit;
    return next;
  }

  function updateManualEdit(state, palletId, rawValue) {
    if (!state.manualEdit) return state;
    const entryIndex = state.manualEdit.values.findIndex(
      (entry) => entry.palletId === palletId,
    );
    if (entryIndex < 0) return state;
    const next = cloneState(state);
    next.manualEdit.values[entryIndex].value = cleanInput(rawValue);
    return next;
  }

  function cancelManualEdit(state) {
    if (!state.manualEdit) return state;
    const next = cloneState(state);
    next.manualEdit = null;
    return next;
  }

  function saveManualEdit(state) {
    if (!state.manualEdit) return { state, error: null };
    if (!manualEditIsValid(state)) {
      return {
        state,
        error: "Enter a whole number from 1 to 300 for every Manual pallet.",
      };
    }

    let session = state.session;
    for (const entry of state.manualEdit.values) {
      const result = updatePalletBoxes(session, entry.palletId, entry.value);
      if (result.error) return { state, error: result.error };
      session = result.session;
    }
    const next = withSession(state, session);
    next.manualEdit = null;
    return { state: next, error: null };
  }

  function hasActiveDrafts(state) {
    return state.drafts.some((draft) => draft.value !== "");
  }

  return {
    MAX_BOXES,
    MAX_PALLETS,
    MIN_BOXES,
    assignDraftManual,
    assignEditManual,
    cancelEdit,
    cleanInput,
    createDraft,
    createFreshState,
    deletePallet,
    getAvailableDraftSlots,
    getDraftCounts,
    getLiveManualBreakdown,
    getLiveTotals,
    getSavedTotals,
    hasActiveDrafts,
    hydrateState,
    isValidCount,
    manualEditHasChanges,
    manualEditIsValid,
    replaceManualReference,
    cancelManualEdit,
    saveDrafts,
    saveEdit,
    saveManualEdit,
    setDraftMode,
    setEditMode,
    startEdit,
    startManualEdit,
    toCount,
    updateDraft,
    updateEdit,
    updateManualEdit,
    withSession,
  };
}));
