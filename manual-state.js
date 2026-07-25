(function exposeManualState(root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  root.ManualState = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createManualStateApi() {
  const SESSION_VERSION = 2;
  let fallbackIdCounter = 0;

  function makeId(prefix) {
    if (globalThis.crypto?.randomUUID) {
      return `${prefix}-${globalThis.crypto.randomUUID()}`;
    }

    fallbackIdCounter += 1;
    return `${prefix}-${Date.now()}-${fallbackIdCounter}`;
  }

  function positiveInteger(value) {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  function sortByCreatedOrder(items) {
    return [...items].sort((left, right) => left.createdOrder - right.createdOrder);
  }

  function nextAvailableManualOrdinal(manuals) {
    const activeOrdinals = new Set(
      manuals
        .map((manual) => positiveInteger(manual.ordinal))
        .filter(Boolean),
    );
    let ordinal = 1;
    while (activeOrdinals.has(ordinal)) ordinal += 1;
    return ordinal;
  }

  function createManual(ordinal, createdOrder = ordinal, id = makeId("manual")) {
    return {
      id,
      label: `Manual #${ordinal}`,
      kind: "default",
      ordinal,
      createdOrder,
    };
  }

  function createFreshSession(values = []) {
    const firstManual = createManual(1);
    const pallets = values
      .map(positiveInteger)
      .filter(Boolean)
      .map((boxes, index) => ({
        id: makeId("pallet"),
        boxes,
        mode: "normal",
        createdOrder: index + 1,
      }));

    return {
      version: SESSION_VERSION,
      pallets,
      manuals: [firstManual],
      lastManualId: firstManual.id,
      nextManualOrdinal: 2,
    };
  }

  function fallbackManualId(session) {
    const manualIds = new Set(session.manuals.map((manual) => manual.id));
    if (session.lastManualId && manualIds.has(session.lastManualId)) {
      return session.lastManualId;
    }

    for (let index = session.pallets.length - 1; index >= 0; index -= 1) {
      const categoryId = session.pallets[index].manualCategoryId;
      if (categoryId && manualIds.has(categoryId)) {
        return categoryId;
      }
    }

    return sortByCreatedOrder(session.manuals)[0]?.id ?? null;
  }

  function hydrateSession(raw) {
    if (Array.isArray(raw)) {
      return createFreshSession(raw);
    }

    if (!raw || typeof raw !== "object" || !Array.isArray(raw.pallets) || !Array.isArray(raw.manuals)) {
      return createFreshSession();
    }

    const seenManualIds = new Set();
    const seenProductCodes = new Set();
    const manuals = [];

    raw.manuals.forEach((candidate, index) => {
      const ordinal = positiveInteger(candidate?.ordinal);
      if (!ordinal) return;

      const id = typeof candidate.id === "string" && candidate.id ? candidate.id : makeId("manual");
      if (seenManualIds.has(id)) return;

      const isProductCode = candidate.kind === "productCode" && /^\d+$/.test(String(candidate.label ?? ""));
      const label = isProductCode ? String(candidate.label) : `Manual #${ordinal}`;
      if (isProductCode && seenProductCodes.has(label)) return;

      seenManualIds.add(id);
      if (isProductCode) seenProductCodes.add(label);
      manuals.push({
        id,
        label,
        kind: isProductCode ? "productCode" : "default",
        ordinal,
        createdOrder: positiveInteger(candidate.createdOrder) ?? index + 1,
      });
    });

    const seenPalletIds = new Set();
    const manualIds = new Set(manuals.map((manual) => manual.id));
    const pallets = [];

    raw.pallets.forEach((candidate, index) => {
      const boxes = positiveInteger(candidate?.boxes);
      if (!boxes) return;

      let id = typeof candidate.id === "string" && candidate.id ? candidate.id : makeId("pallet");
      if (seenPalletIds.has(id)) id = makeId("pallet");
      seenPalletIds.add(id);

      const isManual = candidate.mode === "manual" && manualIds.has(candidate.manualCategoryId);
      const pallet = {
        id,
        boxes,
        mode: isManual ? "manual" : "normal",
        createdOrder: positiveInteger(candidate.createdOrder) ?? index + 1,
      };
      if (isManual) pallet.manualCategoryId = candidate.manualCategoryId;
      pallets.push(pallet);
    });

    const session = {
      version: SESSION_VERSION,
      pallets: sortByCreatedOrder(pallets),
      manuals: sortByCreatedOrder(manuals),
      lastManualId: typeof raw.lastManualId === "string" ? raw.lastManualId : null,
      nextManualOrdinal: nextAvailableManualOrdinal(manuals),
    };
    session.lastManualId = fallbackManualId(session);
    return session;
  }

  function addManual(session) {
    const ordinal = nextAvailableManualOrdinal(session.manuals);
    const nextCreatedOrder = session.manuals.reduce(
      (highest, manual) => Math.max(highest, manual.createdOrder),
      0,
    ) + 1;
    const manual = createManual(ordinal, nextCreatedOrder);
    const manuals = [...session.manuals, manual];

    return {
      session: {
        ...session,
        manuals,
        lastManualId: manual.id,
        nextManualOrdinal: nextAvailableManualOrdinal(manuals),
      },
      manual,
    };
  }

  function ensureManualSelection(session, requestedId) {
    const requestedExists = session.manuals.some((manual) => manual.id === requestedId);
    if (requestedExists) {
      return { session, manualCategoryId: requestedId };
    }

    const fallbackId = fallbackManualId(session);
    if (fallbackId) {
      return {
        session: { ...session, lastManualId: fallbackId },
        manualCategoryId: fallbackId,
      };
    }

    const result = addManual(session);
    return { session: result.session, manualCategoryId: result.manual.id };
  }

  function addPallet(session, boxes, mode = "normal", requestedManualId = null) {
    const validBoxes = positiveInteger(boxes);
    if (!validBoxes) return { session, error: "Enter a positive whole number of boxes." };

    let nextSession = session;
    let manualCategoryId;
    if (mode === "manual") {
      const selection = ensureManualSelection(session, requestedManualId);
      nextSession = selection.session;
      manualCategoryId = selection.manualCategoryId;
    }

    const createdOrder = nextSession.pallets.reduce(
      (highest, pallet) => Math.max(highest, pallet.createdOrder),
      0,
    ) + 1;
    const pallet = {
      id: makeId("pallet"),
      boxes: validBoxes,
      mode: mode === "manual" ? "manual" : "normal",
      createdOrder,
    };
    if (pallet.mode === "manual") pallet.manualCategoryId = manualCategoryId;

    return {
      session: {
        ...nextSession,
        pallets: [...nextSession.pallets, pallet],
        lastManualId: pallet.mode === "manual" ? manualCategoryId : nextSession.lastManualId,
      },
      pallet,
    };
  }

  function updatePalletBoxes(session, palletId, boxes) {
    const validBoxes = positiveInteger(boxes);
    if (!validBoxes) return { session, error: "Enter a positive whole number of boxes." };

    let found = false;
    const pallets = session.pallets.map((pallet) => {
      if (pallet.id !== palletId) return pallet;
      found = true;
      return { ...pallet, boxes: validBoxes };
    });

    return found ? { session: { ...session, pallets } } : { session, error: "Pallet not found." };
  }

  function deletePallet(session, palletId) {
    return { ...session, pallets: session.pallets.filter((pallet) => pallet.id !== palletId) };
  }

  function setPalletMode(session, palletId, mode, requestedManualId = null) {
    const pallet = session.pallets.find((candidate) => candidate.id === palletId);
    if (!pallet) return { session, error: "Pallet not found." };

    if (mode !== "manual") {
      const pallets = session.pallets.map((candidate) => {
        if (candidate.id !== palletId) return candidate;
        const { manualCategoryId, ...normalPallet } = candidate;
        return { ...normalPallet, mode: "normal" };
      });
      return { session: { ...session, pallets } };
    }

    const selection = ensureManualSelection(session, requestedManualId);
    const pallets = selection.session.pallets.map((candidate) => (
      candidate.id === palletId
        ? { ...candidate, mode: "manual", manualCategoryId: selection.manualCategoryId }
        : candidate
    ));
    return {
      session: {
        ...selection.session,
        pallets,
        lastManualId: selection.manualCategoryId,
      },
    };
  }

  function assignPalletManual(session, palletId, manualCategoryId) {
    if (!session.manuals.some((manual) => manual.id === manualCategoryId)) {
      return { session, error: "Choose an available manual category." };
    }

    let found = false;
    const pallets = session.pallets.map((pallet) => {
      if (pallet.id !== palletId) return pallet;
      found = true;
      return { ...pallet, mode: "manual", manualCategoryId };
    });
    if (!found) return { session, error: "Pallet not found." };

    return { session: { ...session, pallets, lastManualId: manualCategoryId } };
  }

  function normalizeProductCode(value) {
    const code = String(value ?? "").trim();
    return /^\d+$/.test(code)
      ? { ok: true, code }
      : { ok: false, error: "Enter numbers only." };
  }

  function inspectRename(session, manualId, value) {
    const source = session.manuals.find((manual) => manual.id === manualId);
    if (!source) return { ok: false, error: "Manual category not found." };

    const normalized = normalizeProductCode(value);
    if (!normalized.ok) return normalized;

    const duplicate = session.manuals.find(
      (manual) => manual.id !== manualId
        && manual.kind === "productCode"
        && manual.label === normalized.code,
    );
    const affectedPallets = session.pallets.filter(
      (pallet) => pallet.manualCategoryId === manualId,
    ).length;

    return {
      ok: true,
      code: normalized.code,
      source,
      duplicate: duplicate ?? null,
      affectedPallets,
      unchanged: source.kind === "productCode" && source.label === normalized.code,
    };
  }

  function renameManual(session, manualId, value) {
    const inspection = inspectRename(session, manualId, value);
    if (!inspection.ok) return { session, error: inspection.error };
    if (inspection.duplicate) {
      return { session, conflictId: inspection.duplicate.id, code: inspection.code };
    }
    if (inspection.unchanged) return { session, unchanged: true };

    const manuals = session.manuals.map((manual) => (
      manual.id === manualId
        ? { ...manual, label: inspection.code, kind: "productCode" }
        : manual
    ));
    return { session: { ...session, manuals }, code: inspection.code };
  }

  function sessionAfterManualRemoval(session, manuals, pallets) {
    const candidate = {
      ...session,
      manuals,
      pallets,
      lastManualId: session.lastManualId,
      nextManualOrdinal: nextAvailableManualOrdinal(manuals),
    };
    candidate.lastManualId = fallbackManualId(candidate);
    return candidate;
  }

  function mergeManual(session, sourceId, targetId) {
    if (sourceId === targetId) return { session, error: "Choose a different manual category." };
    const sourceExists = session.manuals.some((manual) => manual.id === sourceId);
    const targetExists = session.manuals.some((manual) => manual.id === targetId);
    if (!sourceExists || !targetExists) return { session, error: "Manual category not found." };

    const pallets = session.pallets.map((pallet) => (
      pallet.manualCategoryId === sourceId
        ? { ...pallet, manualCategoryId: targetId }
        : pallet
    ));
    const manuals = session.manuals.filter((manual) => manual.id !== sourceId);
    return {
      session: {
        ...session,
        pallets,
        manuals,
        lastManualId: targetId,
        nextManualOrdinal: nextAvailableManualOrdinal(manuals),
      },
    };
  }

  function reassignManual(session, sourceId, targetId) {
    return mergeManual(session, sourceId, targetId);
  }

  function deleteManual(session, manualId) {
    const affected = session.pallets.filter((pallet) => pallet.manualCategoryId === manualId);
    if (affected.length > 0) {
      return { session, error: "This manual category still has pallets.", affected: affected.length };
    }

    const manuals = session.manuals.filter((manual) => manual.id !== manualId);
    if (manuals.length === session.manuals.length) {
      return { session, error: "Manual category not found." };
    }

    return { session: sessionAfterManualRemoval(session, manuals, session.pallets) };
  }

  function deleteManualAndPallets(session, manualId) {
    if (!session.manuals.some((manual) => manual.id === manualId)) {
      return { session, error: "Manual category not found." };
    }

    const pallets = session.pallets.filter((pallet) => pallet.manualCategoryId !== manualId);
    const manuals = session.manuals.filter((manual) => manual.id !== manualId);
    return { session: sessionAfterManualRemoval(session, manuals, pallets) };
  }

  function getTotals(session) {
    return {
      totalPallets: session.pallets.length,
      totalBoxes: session.pallets.reduce((total, pallet) => total + pallet.boxes, 0),
      palletCounts: sortByCreatedOrder(session.pallets).map((pallet) => pallet.boxes),
    };
  }

  function getManualBreakdown(session) {
    const orderedPallets = sortByCreatedOrder(session.pallets);
    return sortByCreatedOrder(session.manuals).map((manual) => {
      const pallets = orderedPallets.filter(
        (pallet) => pallet.mode === "manual" && pallet.manualCategoryId === manual.id,
      );
      return {
        ...manual,
        pallets,
        palletCount: pallets.length,
        boxSubtotal: pallets.reduce((total, pallet) => total + pallet.boxes, 0),
      };
    });
  }

  function validateSession(session) {
    const errors = [];
    const manualIds = new Set(session.manuals.map((manual) => manual.id));
    const productCodes = session.manuals
      .filter((manual) => manual.kind === "productCode")
      .map((manual) => manual.label);

    if (manualIds.size !== session.manuals.length) errors.push("Manual IDs must be unique.");
    if (new Set(productCodes).size !== productCodes.length) errors.push("Product codes must be unique.");
    if (new Set(session.pallets.map((pallet) => pallet.id)).size !== session.pallets.length) {
      errors.push("Pallet IDs must be unique.");
    }

    session.pallets.forEach((pallet) => {
      if (!positiveInteger(pallet.boxes)) errors.push(`Pallet ${pallet.id} has invalid boxes.`);
      if (pallet.mode === "manual" && !manualIds.has(pallet.manualCategoryId)) {
        errors.push(`Pallet ${pallet.id} has a missing manual category.`);
      }
      if (pallet.mode === "normal" && "manualCategoryId" in pallet) {
        errors.push(`Normal pallet ${pallet.id} has a manual category.`);
      }
    });

    if (session.nextManualOrdinal !== nextAvailableManualOrdinal(session.manuals)) {
      errors.push("The next manual ordinal must be the smallest available positive ordinal.");
    }

    return errors;
  }

  return {
    SESSION_VERSION,
    addManual,
    addPallet,
    assignPalletManual,
    createFreshSession,
    deleteManual,
    deleteManualAndPallets,
    deletePallet,
    ensureManualSelection,
    fallbackManualId,
    getManualBreakdown,
    getTotals,
    hydrateSession,
    inspectRename,
    mergeManual,
    nextAvailableManualOrdinal,
    normalizeProductCode,
    reassignManual,
    renameManual,
    setPalletMode,
    updatePalletBoxes,
    validateSession,
  };
});
