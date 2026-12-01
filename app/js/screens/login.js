/* Login: mobile number + 4-digit PIN (restores fields, crops, family and history from the cloud). */
(function () {
  const esc = FW.esc;

  FW.screens.login = {
    id: "login",
    titleKey: "login_title",
    subKey: "login_sub",
    alwaysBack: true,
    render() {
      const needServer = !FW.api.base();
      return {
        body:
          '<div class="auth-wrap">' +
          FW.mascot.html({ size: "md", say: FW.t("mascot_login") }) +
          '<form class="card auth-card" id="loginForm" novalidate>' +
          FW.ui.field(FW.t("mobile"), '<div class="input-group"><span class="prefix">+91</span><input id="lPhone" class="input" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98765 43210"></div>', { icon: "phone" }) +
          FW.ui.field(FW.t("pin"), '<div class="input-group"><input id="lPin" class="input pin" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password" placeholder="••••">' +
            '<button type="button" class="suffix eye-btn" id="lShow" aria-label="' + esc(FW.t("show_pin")) + '">' + FW.icon("eye") + "</button></div>", { icon: "lock" }) +
          (needServer ? FW.ui.field(FW.t("server_url"), '<input id="lServer" class="input" type="url" inputmode="url" placeholder="https://your-app.onrender.com/api">', { icon: "server", hint: FW.t("login_server_hint") }) : "") +
          '<p class="form-error" id="lErr" role="alert" hidden></p>' +
          '<button class="btn btn-primary btn-lg block" type="submit" id="lGo">' + FW.icon("log-in") + esc(FW.t("login")) + "</button>" +
          '<p class="muted small center">' + esc(FW.t("forgot_pin_help")) + "</p>" +
          "</form>" +
          '<p class="center">' + esc(FW.t("new_farmer")) + ' <a class="link" href="#/register">' + esc(FW.t("create_account")) + "</a></p>" +
          "</div>",
      };
    },
    mount(root) {
      FW.mascot.bind(root);
      const $ = (id) => root.querySelector(id);
      const phone = $("#lPhone"), pin = $("#lPin"), err = $("#lErr"), btn = $("#lGo");
      [phone, pin].forEach((el) => el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, ""); err.hidden = true; }));
      $("#lShow").addEventListener("click", () => { pin.type = pin.type === "password" ? "text" : "password"; });
      const remembered = FW.store.get().lastPhone;
      if (remembered) { phone.value = remembered; pin.focus(); }

      $("#loginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
        if (!/^[6-9]\d{9}$/.test(phone.value)) return FW.ui.setError(phone, FW.t("err_phone"));
        FW.ui.setError(phone, "");
        if (!/^\d{4}$/.test(pin.value)) return FW.ui.setError(pin, FW.t("err_pin"));
        FW.ui.setError(pin, "");
        const server = $("#lServer");
        if (server) {
          const url = server.value.trim().replace(/\/+$/, "");
          if (!/^https?:\/\//.test(url)) return FW.ui.setError(server, FW.t("err_server"));
          FW.store.update((s) => { s.settings.apiBase = url; }, { local: true });
        }
        btn.disabled = true; btn.classList.add("loading");
        try {
          const user = await FW.account.login(phone.value, pin.value);
          FW.store.update((s) => { s.lastPhone = phone.value; }, { local: true });
          FW.ui.toast(FW.t("welcome_back", { name: user.name }), "ok");
          FW.mascot.cheer();
          FW.router.go(FW.store.get().onboarded ? "home" : "field");
        } catch (ex) {
          showErr(FW.account.errorText(ex));
          pin.value = "";
          pin.focus();
        } finally { btn.disabled = false; btn.classList.remove("loading"); }
      });
    },
  };
})();
