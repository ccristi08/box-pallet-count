const test = require("node:test");
const assert = require("node:assert/strict");

const ManualState = require("../manual-state");
const {
  MAX_PALLETS,
  assignDraftManual,
  cancelEdit,
  cancelManualEdit,
  createFreshState,
  deletePallet,
  getAvailableDraftSlots,
  getLiveManualBreakdown,
  getLiveTotals,
  hasActiveDrafts,
  hydrateState,
  manualEditHasChanges,
  manualEditIsValid,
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
} = require("../pallet-state");

function stateWithSaved(saved) {
  return hydrateState({ saved });
}

function savedCounts(state) {
  return state.session.pallets.map((pallet) => pallet.boxes);
}

function stateWithManualCounts(counts) {
  let state = createFreshState();
  const manualId = state.session.manuals[0].id;
  counts.forEach((count) => {
    const result = ManualState.addPallet(
      state.session,
      count,
      "manual",
      manualId,
    );
    state = withSession(state, result.session);
  });
  return state;
}

test("drafts do not save on individual digits and valid drafts preview live totals", () => {
  let state = stateWithSaved([34, 35]);
  state = updateDraft(state, 0, "1");

  assert.deepEqual(savedCounts(state), [34, 35]);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 70, totalPallets: 3 });

  state = updateDraft(state, 0, "12");
  assert.deepEqual(savedCounts(state), [34, 35]);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 81, totalPallets: 3 });

  state = updateDraft(state, 0, "125");
  assert.deepEqual(savedCounts(state), [34, 35]);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 194, totalPallets: 3 });
});

test("one valid active pallet saves by explicit action", () => {
  const state = updateDraft(createFreshState(), 0, "42");
  const result = saveDrafts(state);

  assert.equal(result.error, null);
  assert.deepEqual(result.counts, [42]);
  assert.deepEqual(savedCounts(result.state), [42]);
  assert.deepEqual(result.state.drafts.map((draft) => draft.value), ["", ""]);
});

test("two valid active pallets save together", () => {
  let state = updateDraft(createFreshState(), 0, "42");
  state = updateDraft(state, 1, "38");
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 80, totalPallets: 2 });

  const result = saveDrafts(state);
  assert.equal(result.error, null);
  assert.deepEqual(result.counts, [42, 38]);
  assert.deepEqual(savedCounts(result.state), [42, 38]);
});

test("the second draft is unavailable until the first is valid", () => {
  let state = updateDraft(createFreshState(), 1, "38");
  assert.deepEqual(state.drafts.map((draft) => draft.value), ["", ""]);

  state = updateDraft(state, 0, "301");
  state = updateDraft(state, 1, "38");
  assert.deepEqual(state.drafts.map((draft) => draft.value), ["301", ""]);

  state = updateDraft(state, 0, "42");
  state = updateDraft(state, 1, "38");
  assert.deepEqual(state.drafts.map((draft) => draft.value), ["42", "38"]);

  state = updateDraft(state, 0, "");
  assert.deepEqual(state.drafts.map((draft) => draft.value), ["", ""]);
});

test("counts must be whole numbers from 1 through 300", () => {
  for (const invalid of ["", "0", "301", "1000", "-1", "1.5", "bad"]) {
    const state = updateDraft(createFreshState(), 0, invalid);
    assert.ok(saveDrafts(state).error, `${invalid} should be rejected`);
  }

  for (const valid of ["1", "42", "300"]) {
    const state = updateDraft(createFreshState(), 0, valid);
    assert.equal(saveDrafts(state).error, null, `${valid} should be accepted`);
  }
});

test("a mobile draft can save a manual pallet with the selected category", () => {
  let state = createFreshState();
  const manualId = state.session.manuals[0].id;
  state = updateDraft(state, 0, "84");
  state = setDraftMode(state, 0, "manual");
  state = assignDraftManual(state, 0, manualId);

  const result = saveDrafts(state);
  const pallet = result.state.session.pallets[0];
  assert.equal(pallet.mode, "manual");
  assert.equal(pallet.manualCategoryId, manualId);
  assert.equal(result.state.session.lastManualId, manualId);
  assert.equal(ManualState.getManualBreakdown(result.state.session)[0].boxSubtotal, 84);
});

test("normal and manual drafts save together in pallet order", () => {
  let state = createFreshState();
  const manualId = state.session.manuals[0].id;
  state = updateDraft(state, 0, "35");
  state = updateDraft(state, 1, "84");
  state = setDraftMode(state, 1, "manual");
  state = assignDraftManual(state, 1, manualId);

  const result = saveDrafts(state);
  assert.deepEqual(savedCounts(result.state), [35, 84]);
  assert.equal(result.state.session.pallets[0].mode, "normal");
  assert.equal(result.state.session.pallets[1].mode, "manual");
});

test("editing previews the replacement total and requires an explicit save", () => {
  let state = stateWithSaved([30, 40, 50]);
  state = startEdit(state, 1);
  state = updateEdit(state, "44");

  assert.deepEqual(savedCounts(state), [30, 40, 50]);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 124, totalPallets: 3 });

  const result = saveEdit(state);
  assert.equal(result.error, null);
  assert.deepEqual(savedCounts(result.state), [30, 44, 50]);
  assert.equal(result.state.edit, null);
});

test("saved pallet editing can toggle manual mode without changing boxes", () => {
  let state = stateWithSaved([45]);
  const manualId = state.session.manuals[0].id;
  state = startEdit(state, 0);
  state = setEditMode(state, "manual");
  const result = saveEdit(state);

  assert.equal(result.error, null);
  assert.equal(result.state.session.pallets[0].boxes, 45);
  assert.equal(result.state.session.pallets[0].mode, "manual");
  assert.equal(result.state.session.pallets[0].manualCategoryId, manualId);
});

test("an invalid edit retains the saved value in live totals", () => {
  let state = startEdit(stateWithSaved([30, 40]), 1);
  state = updateEdit(state, "301");

  assert.deepEqual(getLiveTotals(state), { totalBoxes: 70, totalPallets: 2 });
  assert.ok(saveEdit(state).error);
  assert.deepEqual(savedCounts(state), [30, 40]);
});

test("cancelling an edit restores the saved state", () => {
  let state = startEdit(stateWithSaved([30, 40]), 1);
  state = updateEdit(state, "44");
  state = cancelEdit(state);

  assert.deepEqual(savedCounts(state), [30, 40]);
  assert.equal(state.edit, null);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 70, totalPallets: 2 });
});

test("grouped Manual edits preview overall and category totals without saving", () => {
  let state = stateWithManualCounts([84, 45, 17]);
  const manualId = state.session.manuals[0].id;
  const [first, second] = state.session.pallets;
  state = startManualEdit(state, manualId);
  state = updateManualEdit(state, first.id, "80");
  state = updateManualEdit(state, second.id, "48");

  assert.deepEqual(savedCounts(state), [84, 45, 17]);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 145, totalPallets: 3 });
  assert.equal(getLiveManualBreakdown(state)[0].boxSubtotal, 145);
  assert.equal(getLiveManualBreakdown(state)[0].palletCount, 3);
  assert.equal(manualEditHasChanges(state), true);
  assert.equal(manualEditIsValid(state), true);
});

test("invalid Manual drafts retain saved preview values and block the group save", () => {
  let state = stateWithManualCounts([84, 45]);
  const manualId = state.session.manuals[0].id;
  state = startManualEdit(state, manualId);
  state = updateManualEdit(state, state.session.pallets[0].id, "");
  state = updateManualEdit(state, state.session.pallets[1].id, "301");

  assert.deepEqual(getLiveTotals(state), { totalBoxes: 129, totalPallets: 2 });
  assert.equal(getLiveManualBreakdown(state)[0].boxSubtotal, 129);
  assert.equal(manualEditIsValid(state), false);
  assert.match(saveManualEdit(state).error, /1 to 300/);
  assert.deepEqual(savedCounts(state), [84, 45]);
});

test("grouped Manual edits save atomically or cancel every draft", () => {
  let state = stateWithManualCounts([84, 45, 17]);
  const manualId = state.session.manuals[0].id;
  state = startManualEdit(state, manualId);
  state = updateManualEdit(state, state.session.pallets[0].id, "80");
  state = updateManualEdit(state, state.session.pallets[1].id, "48");

  const cancelled = cancelManualEdit(state);
  assert.deepEqual(savedCounts(cancelled), [84, 45, 17]);
  assert.equal(cancelled.manualEdit, null);

  const saved = saveManualEdit(state);
  assert.equal(saved.error, null);
  assert.deepEqual(savedCounts(saved.state), [80, 48, 17]);
  assert.equal(saved.state.manualEdit, null);
});

test("Manual edit persistence restores valid drafts and history edit takes precedence", () => {
  let state = stateWithManualCounts([84, 45]);
  const manualId = state.session.manuals[0].id;
  state = startManualEdit(state, manualId);
  state = updateManualEdit(state, state.session.pallets[1].id, "48");

  const restored = hydrateState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.manualEdit.manualCategoryId, manualId);
  assert.equal(restored.manualEdit.values[1].value, "48");
  assert.deepEqual(getLiveTotals(restored), { totalBoxes: 132, totalPallets: 2 });

  const corrupted = {
    ...state,
    edit: {
      palletId: state.session.pallets[0].id,
      value: "80",
      mode: "manual",
      manualCategoryId: manualId,
    },
  };
  const repaired = hydrateState(JSON.parse(JSON.stringify(corrupted)));
  assert.equal(repaired.edit.value, "80");
  assert.equal(repaired.manualEdit, null);
});

test("Manual editing blocks competing saves and includes existing active drafts", () => {
  let state = stateWithManualCounts([84, 45]);
  state = updateDraft(state, 0, "20");
  state = startManualEdit(state, state.session.manuals[0].id);
  state = updateManualEdit(state, state.session.pallets[1].id, "48");

  assert.deepEqual(getLiveTotals(state), { totalBoxes: 152, totalPallets: 3 });
  assert.match(saveDrafts(state).error, /Save or cancel/);
  assert.equal(startEdit(state, state.session.pallets[0].id).edit, null);
  assert.deepEqual(savedCounts(deletePallet(state, state.session.pallets[0].id)), [84, 45]);
});

test("deleting a middle pallet closes the numbering gap", () => {
  const state = stateWithSaved([30, 40, 50]);
  const middleId = state.session.pallets[1].id;
  const next = deletePallet(state, middleId);
  assert.deepEqual(savedCounts(next), [30, 50]);
  assert.deepEqual(getLiveTotals(next), { totalBoxes: 80, totalPallets: 2 });
});

test("the 30-pallet limit offers one slot at 29 and no slots at 30", () => {
  const twentyNine = stateWithSaved(Array.from({ length: 29 }, () => 30));
  assert.equal(getAvailableDraftSlots(twentyNine), 1);

  let withLastDraft = updateDraft(twentyNine, 0, "30");
  withLastDraft = updateDraft(withLastDraft, 1, "30");
  assert.deepEqual(withLastDraft.drafts.map((draft) => draft.value), ["30", ""]);

  const full = saveDrafts(withLastDraft).state;
  assert.equal(full.session.pallets.length, MAX_PALLETS);
  assert.equal(getAvailableDraftSlots(full), 0);
  assert.ok(saveDrafts(full).error);

  const reopened = deletePallet(full, full.session.pallets[8].id);
  assert.equal(reopened.session.pallets.length, 29);
  assert.equal(getAvailableDraftSlots(reopened), 1);
});

test("hydration restores manual session, active drafts, and an edit draft", () => {
  let source = createFreshState();
  const manualId = source.session.manuals[0].id;
  source = updateDraft(source, 0, "50");
  source = setDraftMode(source, 0, "manual");
  source = saveDrafts(source).state;
  source = updateDraft(source, 0, "60");
  source = startEdit(source, 0);
  source = updateEdit(source, "55");

  const state = hydrateState(JSON.parse(JSON.stringify(source)));
  assert.equal(state.session.pallets[0].manualCategoryId, manualId);
  assert.equal(state.drafts[0].value, "60");
  assert.equal(state.edit.value, "55");
  assert.equal(hasActiveDrafts(state), true);
  assert.deepEqual(getLiveTotals(state), { totalBoxes: 115, totalPallets: 2 });
});

test("withSession repairs transient references after a category is removed", () => {
  let state = createFreshState();
  const sourceId = state.session.manuals[0].id;
  const second = ManualState.addManual(state.session);
  state = withSession(state, second.session);
  state = setDraftMode(state, 0, "manual");
  state = assignDraftManual(state, 0, sourceId);

  const removed = ManualState.deleteManual(state.session, sourceId).session;
  state = withSession(state, removed);
  assert.equal(state.drafts[0].manualCategoryId, second.manual.id);
});

test("hydration migrates pre-mobile arrays and counting-manuals session data", () => {
  const oldArray = hydrateState(["30", "40", ""]);
  assert.deepEqual(savedCounts(oldArray), [30, 40]);

  let manualSession = ManualState.createFreshSession();
  manualSession = ManualState.addPallet(
    manualSession,
    44,
    "manual",
    manualSession.manuals[0].id,
  ).session;
  const migrated = hydrateState({ session: manualSession, draft: { mode: "manual" } });
  assert.deepEqual(savedCounts(migrated), [44]);
  assert.equal(migrated.session.pallets[0].mode, "manual");
  assert.equal(migrated.drafts[0].mode, "manual");
});

test("hydration enforces the 300-box and 30-pallet limits", () => {
  const restored = hydrateState([
    ...Array.from({ length: 31 }, (_, index) => index + 1),
    301,
  ]);

  assert.equal(restored.session.pallets.length, 30);
  assert.equal(restored.session.pallets.at(-1).boxes, 30);
  assert.equal(restored.session.pallets.some((pallet) => pallet.boxes > 300), false);
});
