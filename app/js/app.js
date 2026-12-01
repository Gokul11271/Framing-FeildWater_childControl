/* Bootstrap: language, router, sync, online/offline status. */
(function () {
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
