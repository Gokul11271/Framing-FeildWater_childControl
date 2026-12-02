/* Schemes tab: Central (Government of India) and Tamil Nadu State irrigation subsidy schemes, with official links. */
(function () {
  const esc = FW.esc;

  const SCHEMES = {
    central: [
      { name: "PMKSY – Per Drop More Crop (PDMC)",
        ta: "பிரதம மந்திரி விவசாய நீர்ப்பாசனத் திட்டம் – ஒவ்வொரு துளிக்கும் அதிக பயிர்",
        aid: "Financial assistance for drip and sprinkler irrigation. Implemented through state subsidy norms.",
        aid_ta: "சொட்டு நீர் மற்றும் தெளிப்பு நீர்ப் பாசனத்துக்கு நிதி உதவி. மாநில மானிய விதிகளின்படி செயல்படுத்தப்படுகிறது.",
        link: "https://pmksy.gov.in/microirrigation/", label: "Official portal" },
      { name: "PM-KUSUM – Component B",
        ta: "பிஎம்-குசும் – பகுதி B",
        aid: "30% Central Financial Assistance for standalone solar irrigation pumps in Tamil Nadu, subject to approved project and state contribution.",
        aid_ta: "தனி சோலார் பாசன பம்புகளுக்கு 30% மத்திய நிதி உதவி, அங்கீகரிக்கப்பட்ட திட்டம் மற்றும் மாநில பங்களிப்புக்கு உட்பட்டு.",
        link: "https://pmkusum.mnre.gov.in/", label: "Apply / details" },
      { name: "PM-KUSUM – Component C",
        ta: "பிஎம்-குசும் – பகுதி C",
        aid: "30% Central Financial Assistance for solarisation of existing grid-connected agricultural pumps, subject to scheme conditions.",
        aid_ta: "ஏற்கனவே மின் இணைப்புள்ள விவசாய பம்புகளை சோலாராக மாற்ற 30% மத்திய நிதி உதவி, திட்ட நிபந்தனைகளுக்கு உட்பட்டு.",
        link: "https://pmkusum.mnre.gov.in/", label: "Apply / details" },
      { name: "WDC-PMKSY 2.0",
        ta: "நீர்வடிப்பகுதி மேம்பாடு – PMKSY 2.0",
        aid: "Financial support for watershed development, rainwater harvesting, check dams, farm ponds and groundwater recharge through approved projects.",
        aid_ta: "நீர்வடிப்பகுதி மேம்பாடு, மழைநீர் சேகரிப்பு, தடுப்பணை, பண்ணைக் குட்டை, நிலத்தடி நீர் செறிவூட்டலுக்கு நிதி உதவி.",
        link: "https://dolr.gov.in/", label: "Official portal" },
    ],
    state: [
      { name: "Micro Irrigation Scheme (Drip & Sprinkler)",
        ta: "நுண்ணீர்ப் பாசனத் திட்டம் (சொட்டு & தெளிப்பு)",
        aid: "Small and marginal farmers: 100%; other farmers: 75%, subject to eligible area and scheme conditions.",
        aid_ta: "சிறு, குறு விவசாயிகளுக்கு 100%; மற்ற விவசாயிகளுக்கு 75%, தகுதியான பரப்பு மற்றும் நிபந்தனைகளுக்கு உட்பட்டு.",
        link: "https://tnhorticulture.tn.gov.in/tnhortnet/", label: "TN-Hortnet" },
      { name: "Chief Minister's Scheme of Solar Powered Pumpsets",
        ta: "முதலமைச்சரின் சூரிய சக்தி பம்புசெட் திட்டம்",
        aid: "Solar pump subsidy under approved state allocations and eligibility conditions.",
        aid_ta: "மாநில ஒதுக்கீடு மற்றும் தகுதி நிபந்தனைகளின்படி சோலார் பம்பு மானியம்.",
        link: "https://aed.tn.gov.in/", label: "Agricultural Engineering Department" },
      { name: "Electric Motor Pumpsets with Subsidy",
        ta: "மானியத்துடன் மின் மோட்டார் பம்புசெட்",
        aid: "50% subsidy, maximum ₹15,000 per pumpset under the 2025–26 announcement.",
        aid_ta: "50% மானியம், 2025–26 அறிவிப்பின்படி ஒரு பம்புசெட்டுக்கு அதிகபட்சம் ₹15,000.",
        link: "https://aed.tn.gov.in/", label: "MIMIS portal" },
      { name: "Supplementary Water Management Activities (SWMA)",
        ta: "துணை நீர் மேலாண்மை செயல்பாடுகள் (SWMA)",
        aid: "Assistance for eligible water-management and irrigation-related equipment and infrastructure.",
        aid_ta: "தகுதியான நீர் மேலாண்மை மற்றும் பாசனக் கருவிகள், கட்டமைப்புகளுக்கு உதவி.",
        link: "https://www.tn.gov.in/scheme", label: "Tamil Nadu scheme portal" },
    ],
  };

  let cat = "central";

  function list() {
    const ta = FW.store.get().lang === "ta";
    return SCHEMES[cat].map((s, i) =>
      '<article class="scheme-card" tabindex="0" aria-expanded="false">' +
      '<span class="scheme-no">' + (i + 1) + "</span>" +
      '<div class="scheme-main"><h3>' + esc(ta ? s.ta : s.name) + "</h3>" +
      '<p class="scheme-aid"><span>' + esc(ta ? s.aid_ta : s.aid) + "</span></p>" +
      '<a class="btn btn-primary scheme-link" href="' + esc(s.link) + '" target="_blank" rel="noopener">' +
      esc(s.label) + " " + FW.icon("arrow-right") + "</a></div>" +
      FW.icon("chevron-down", "scheme-more") + "</article>").join("");
  }

  function paint(root) {
    root.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("on", b.dataset.cat === cat));
    root.querySelector("#schemeGov").textContent = FW.t(cat === "central" ? "gov_india" : "gov_tn");
    root.querySelector("#schemeList").innerHTML = list();
  }

  FW.screens.schemes = {
    id: "schemes",
    titleKey: "schemes_title",
    render() {
      return {
        body:
          '<div class="schemes">' +
          '<div class="scheme-tabs" role="tablist">' +
          ["central", "state"].map((c) => '<button role="tab" data-cat="' + c + '">' + esc(FW.t("scheme_" + c)) + "</button>").join("") +
          "</div>" +
          '<p class="scheme-gov" id="schemeGov"></p>' +
          '<div class="scheme-list" id="schemeList"></div>' +
          '<p class="scheme-note">' + esc(FW.t("scheme_note")) + "</p></div>",
      };
    },
    mount(root) {
      paint(root);
      root.querySelector(".scheme-tabs").addEventListener("click", (e) => {
        const b = e.target.closest("[data-cat]");
        if (b) { cat = b.dataset.cat; paint(root); }
      });
      // Cards show a 2-line summary; tap a card (not its link) to read the full details
      root.querySelector("#schemeList").addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        const card = e.target.closest(".scheme-card");
        if (!card) return;
        const open = card.classList.toggle("open");
        card.setAttribute("aria-expanded", open);
      });
    },
  };
})();
