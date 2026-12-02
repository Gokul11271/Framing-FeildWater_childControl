/* Bootstrap: language, router, sync, online/offline status. */
(function () {
  // Only Tamil and English are offered; move older Kannada/Malayalam choices to English.
  const st = FW.store.get();
  if (st.lang && !["ta", "en", "hi"].includes(st.lang)) FW.store.update((s) => { s.lang = "en"; s.profile.language = "en"; }, { local: true });

  // Growth stages were standardised: move any saved old stage id to its new id
  const legacy = FW.AGRONOMY.legacy_stage_ids || {};
  if (st.fields.some((f) => f.crop && legacy[f.crop.stage_id])) {
    FW.store.update((s) => s.fields.forEach((f) => { if (f.crop && legacy[f.crop.stage_id]) f.crop.stage_id = legacy[f.crop.stage_id]; }));
  }

  function applyLang() {
    const lang = FW.store.get().lang || "ta";
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
  }

  FW.store.subscribe(applyLang);
  applyLang();

  window.addEventListener("online", () => { FW.ui.refreshChip(); FW.ui.toast(FW.t("back_online"), "ok"); });
  window.addEventListener("offline", () => { FW.ui.refreshChip(); FW.ui.toast(FW.t("offline_mode")); });
  FW.events.on("sync", () => FW.ui.refreshChip());

  // Opened from a reminder notification in the Android app -> go to the running timer
  window.FWOpenTimer = () => {
    const run = FW.store.runningSession();
    FW.router.go("irrigation", run ? { id: run.field_id } : null);
  };

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("boot").remove();
    FW.router.start();
    FW.sync.start();
  });
})();
