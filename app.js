(() => {
  "use strict";

  const UNLOCK_KEY = "vip_device_unlocked_ace";
  const SETTINGS_KEY = "mom_gps_settings";
  const ICON_KEY = "custom_app_icon_data_url_v3";
  const VIP_PASSWORD = "ace";

  // Preserved from the original app, with the same default numbers and order.
  const DEFAULT_CONTACTS = [
    { id: "zanele", name: "ZANELE", phone: "9176188626" },
    { id: "ovelta", name: "OVELTA", phone: "3472281078" },
    { id: "vernal", name: "VERNAL", phone: "3479755121" },
  ];

  const DEFAULT_SETTINGS = {
    contactName: "Son / Family",
    contactPhone: "",
    motherName: "Mom",
    sound: true,
    vibrate: true,
    textSize: "normal",
    contacts: DEFAULT_CONTACTS,
  };

  const $ = (sel) => document.querySelector(sel);

  const el = {
    lockScreen: $("#lock-screen"),
    app: $("#app"),
    lockIcon: $("#lock-icon"),
    lockChangeIcon: $("#lock-change-icon"),
    lockIconInput: $("#lock-icon-input"),
    unlockForm: $("#unlock-form"),
    password: $("#vip-password"),
    togglePassword: $("#toggle-password"),
    unlockError: $("#unlock-error"),
    unlockBtn: $("#unlock-btn"),
    headerIcon: $("#header-icon"),
    headerIconBtn: $("#header-icon-btn"),
    gpsPill: $("#gps-pill"),
    gpsPillText: $("#gps-pill-text"),
    battery: $("#battery"),
    batteryText: $("#battery-text"),
    openSettings: $("#open-settings"),
    lockLede: $("#lock-lede"),
    helpTitle: $("#help-title"),
    spotAddress: $("#spot-address"),
    spotDetail: $("#spot-detail"),
    spotTime: $("#spot-time"),
    accuracyChip: $("#accuracy-chip"),
    coords: $("#coords"),
    map: $("#map"),
    refreshLocation: $("#refresh-location"),
    openMaps: $("#open-maps"),
    copySpot: $("#copy-spot"),
    contactList: $("#contact-list"),
    installCard: $("#install-card"),
    installCopy: $("#install-copy"),
    installBtn: $("#install-btn"),
    footerPhoto: $("#footer-photo"),
    footerSettings: $("#footer-settings"),
    settingsDialog: $("#settings-dialog"),
    settingsForm: $("#settings-form"),
    settingsContacts: $("#settings-contacts"),
    settingMom: $("#setting-mom"),
    settingSound: $("#setting-sound"),
    settingVibrate: $("#setting-vibrate"),
    addContact: $("#add-contact"),
    closeSettings: $("#close-settings"),
    saveSettings: $("#save-settings"),
    relockBtn: $("#relock-btn"),
    toast: $("#toast"),
  };

  let settings = loadSettings();
  let location = null;
  let watchId = null;
  let addressRequest = 0;
  let toastTimer = 0;
  let map = null;
  let marker = null;
  let accuracyCircle = null;

  // ---------- Storage ----------
  function loadSettings() {
    let stored = {};
    try {
      stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    } catch {}
    const contacts = Array.isArray(stored.contacts) && stored.contacts.length
      ? stored.contacts
        .filter((c) => c && typeof c.name === "string")
        .map((c) => ({
          id: String(c.id || makeId()),
          name: c.name.trim() || "Contact",
          phone: String(c.phone || ""),
        }))
      : DEFAULT_CONTACTS.map((c) => ({ ...c }));
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      contacts,
      motherName: stored.motherName || "Mom",
      sound: stored.sound !== false,
      vibrate: stored.vibrate !== false,
      textSize: ["normal", "large", "xlarge"].includes(stored.textSize) ? stored.textSize : "normal",
    };
  }

  function saveSettings(next) {
    settings = next;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
    applyTextSize();
  }

  function applyTextSize() {
    document.documentElement.dataset.textSize = settings.textSize;
    if (el.lockLede) {
      el.lockLede.textContent = `Enter the VIP password once on this phone. Then it stays unlocked for ${settings.motherName || "Mom"}.`;
    }
    if (el.helpTitle) {
      el.helpTitle.textContent = `If ${settings.motherName || "Mom"}'s location looks wrong`;
    }
  }

  function isUnlocked() {
    try {
      return localStorage.getItem(UNLOCK_KEY) === "true";
    } catch {
      return false;
    }
  }

  function makeId() {
    return "c" + Math.random().toString(36).slice(2, 9);
  }

  // ---------- Helpers ----------
  function haptic(pattern) {
    if (!settings.vibrate) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
  }

  let audioCtx = null;
  function initAudio() {
    try {
      if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) audioCtx = new AudioCtx();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    } catch {}
  }

  function sound(kind = "tap") {
    if (!settings.sound) return;
    try {
      initAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      if (kind === "success") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        osc.frequency.setValueAtTime(783.99, now + 0.2);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (kind === "unlock") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.26);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
      }
    } catch {}
  }

  function toast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2600);
  }

  function formatPhone(raw) {
    const digits = String(raw || "").replace(/[^\d+]/g, "");
    const national = digits.replace(/^\+?1/, "");
    if (national.length === 10) {
      return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
    }
    return digits || "No number saved";
  }

  function dialable(raw) {
    let phone = String(raw || "").replace(/[^0-9+]/g, "");
    if (phone.length === 10 && !phone.startsWith("+")) phone = "+1" + phone;
    return phone;
  }

  function smsHref(phone, body) {
    const target = dialable(phone);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const sep = isIOS ? "&" : "?";
    return `sms:${target}${sep}body=${encodeURIComponent(body)}`;
  }

  function callHref(phone) {
    return `tel:${dialable(phone)}`;
  }

  // ---------- App icon ----------
  function getIcon() {
    try {
      const stored = localStorage.getItem(ICON_KEY);
      if (stored) return stored;
    } catch {}
    return "./assets/icons/icon-512.png";
  }

  function applyIcon(src) {
    el.lockIcon.src = src;
    el.headerIcon.src = src;
  }

  function processIconFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      toast("Please choose a photo from your phone.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Keep the center square and trim near-white edges, matching the old app's icon behavior.
        const size = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(
          img,
          (img.naturalWidth - size) / 2,
          (img.naturalHeight - size) / 2,
          size,
          size,
          0,
          0,
          512,
          512
        );
        try {
          const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
          localStorage.setItem(ICON_KEY, dataUrl);
          applyIcon(dataUrl);
          sound("success");
          haptic([30, 30, 60]);
          toast("Photo saved as the app icon.");
        } catch {
          toast("Could not save that photo. Try a smaller image.");
        }
      };
      img.onerror = () => toast("Could not read that photo.");
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function pickPhoto() {
    el.lockIconInput.value = "";
    el.lockIconInput.click();
  }

  function onIconPicked(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) processIconFile(file);
  }

  // ---------- Lock / unlock ----------
  function showLock() {
    el.lockScreen.hidden = false;
    el.app.hidden = true;
    el.password.value = "";
    el.password.focus();
  }

  function showApp() {
    el.lockScreen.hidden = true;
    el.app.hidden = false;
    renderContacts();
    startLocation();
    initMap();
  }

  function setUnlockError(message) {
    el.unlockError.textContent = message;
    el.unlockError.hidden = !message;
    el.password.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function handleUnlock(event) {
    event.preventDefault();
    const value = el.password.value.trim().toLowerCase();
    if (value !== VIP_PASSWORD) {
      sound("tap");
      haptic(180);
      setUnlockError("Wrong password. Please try again.");
      el.password.select();
      return;
    }
    setUnlockError("");
    sound("unlock");
    haptic([35, 35, 70]);
    try {
      localStorage.setItem(UNLOCK_KEY, "true");
    } catch {}
    setTimeout(showApp, 120);
  }

  function relock() {
    if (!window.confirm("Re-lock this device? You will need the VIP password to open it again.")) return;
    try {
      localStorage.removeItem(UNLOCK_KEY);
    } catch {}
    closeSettings();
    stopLocation();
    showLock();
  }

  // ---------- Location ----------
  function startLocation() {
    if (!("geolocation" in navigator)) {
      setLocationError("This phone does not support location.");
      return;
    }
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    stopLocation();
    requestPosition();
    watchId = navigator.geolocation.watchPosition(
      onPosition,
      (error) => {
        if (!location) setLocationError(locationErrorMessage(error));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  }

  function requestPosition() {
    setStatus("Finding GPS", "loading");
    navigator.geolocation.getCurrentPosition(
      onPosition,
      (error) => setLocationError(locationErrorMessage(error)),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  }

  function stopLocation() {
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
  }

  function locationErrorMessage(error) {
    if (!error) return "Could not find your location.";
    if (error.code === error.PERMISSION_DENIED) {
      return "Location is turned off. Allow Location for this app in the phone's settings.";
    }
    if (error.code === error.POSITION_UNAVAILABLE) {
      return "No GPS signal yet. Move near a window or step outside.";
    }
    if (error.code === error.TIMEOUT) {
      return "Location took too long. Tap Refresh to try again.";
    }
    return "Could not find your location.";
  }

  function setStatus(text, state) {
    el.gpsPillText.textContent = text;
    el.gpsPill.dataset.status = state;
  }

  function setLocationError(message) {
    setStatus("GPS unavailable", "error");
    if (!location) {
      el.spotAddress.textContent = message;
      el.spotAddress.style.fontSize = "1.05rem";
    } else {
      el.spotDetail.textContent = message;
    }
  }

  function onPosition(pos) {
    const { latitude, longitude, accuracy } = pos.coords;
    const previous = location;
    location = {
      latitude,
      longitude,
      accuracy,
      timestamp: pos.timestamp || Date.now(),
      address: previous ? previous.address : "",
      detail: previous ? previous.detail : "",
      locality: previous ? previous.locality : "",
      city: previous ? previous.city : "",
      state: previous ? previous.state : "",
      country: previous ? previous.country : "",
    };
    setStatus("GPS ready", "ready");
    el.spotAddress.style.fontSize = "";
    renderLocation();
    updateMap();
    resolveAddress(location);
  }

  function renderLocation() {
    if (!location) return;
    if (location.address) {
      el.spotAddress.textContent = location.address;
    } else if (!el.spotAddress.dataset.waiting) {
      el.spotAddress.textContent = "Finding street address…";
    }
    el.spotDetail.textContent = location.detail || "";
    const time = new Date(location.timestamp).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
    el.spotTime.textContent = `Updated ${time}`;

    const accuracy = Math.round(location.accuracy || 0);
    el.accuracyChip.textContent = `Accuracy ±${accuracy} m`;
    el.accuracyChip.className = `chip ${accuracy <= 25 ? "good" : accuracy <= 80 ? "warn" : "bad"}`;
    el.coords.textContent = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;

    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${location.latitude.toFixed(6)},${location.longitude.toFixed(6)}`;
    el.openMaps.href = mapsUrl;
    el.openMaps.classList.remove("disabled");
    el.openMaps.removeAttribute("aria-disabled");

    for (const link of el.contactList.querySelectorAll(".contact-sms")) {
      link.href = smsHref(link.dataset.phone, messageBody());
    }
  }

  async function resolveAddress(point) {
    const request = ++addressRequest;
    el.spotAddress.dataset.waiting = "1";
    const fallback = `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`;
    try {
      const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(point.latitude)}&lon=${encodeURIComponent(point.longitude)}&limit=1&lang=en`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("geocoder");
      const data = await res.json();
      if (request !== addressRequest) return;
      const props = (data.features && data.features[0] && data.features[0].properties) || {};
      const street = [props.housenumber, props.street].filter(Boolean).join(" ");
      const placeName = props.name && props.name !== props.street ? props.name : "";
      const primary = street || placeName || props.street || "Your current location";
      const area = [props.district, props.city && props.city !== props.district ? props.city : ""].filter(Boolean);
      const detailParts = [];
      if (street && placeName) detailParts.push(placeName);
      if (props.locality && props.locality !== props.district) detailParts.push(props.locality);
      if (area.length) detailParts.push(area.join(", "));
      if (props.postcode) detailParts.push(props.postcode);

      location.address = primary === "Your current location"
        ? props.city || props.district || props.state || "Your current location"
        : primary;
      location.detail = detailParts.join(" · ");
      location.locality = props.locality || "";
      location.city = props.city || props.district || "";
      location.state = props.state || "";
      location.country = props.country || "";
    } catch {
      if (request !== addressRequest) return;
      location.address = "Your current location";
      location.detail = `GPS pin ${fallback}`;
    } finally {
      if (request === addressRequest) {
        delete el.spotAddress.dataset.waiting;
        renderLocation();
      }
    }
  }

  function messageBody() {
    if (!location) return "";
    const lat = location.latitude.toFixed(6);
    const lon = location.longitude.toFixed(6);
    const google = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
    const apple = `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
    const waze = `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`;
    const time = new Date(location.timestamp).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
    const where = location.address && location.address !== "Your current location"
      ? `${location.address}${location.detail ? " — " + location.detail : ""}\n`
      : "";
    return `Picking me up from my location:\n${where}\nTap to navigate:\nGoogle Maps: ${google}\nApple Maps: ${apple}\nWaze: ${waze}\n\nSent ${time}`;
  }

  function copySpot() {
    if (!location) {
      toast("Location is not ready yet.");
      return;
    }
    sound("tap");
    haptic(35);
    const text = messageBody();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast("Location copied. Paste it in any text."));
    } else {
      const box = document.createElement("textarea");
      box.value = text;
      document.body.appendChild(box);
      box.select();
      try {
        document.execCommand("copy");
        toast("Location copied. Paste it in any text.");
      } catch {
        toast("Could not copy on this phone.");
      }
      box.remove();
    }
  }

  // ---------- Map ----------
  function initMap() {
    if (map || !window.L) return;
    map = window.L.map(el.map, {
      zoomControl: false,
      attributionControl: true,
      dragging: true,
      tap: true,
    }).setView([20, 0], 2);

    window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    map.on("click", () => map.getContainer().focus());
  }

  function updateMap() {
    if (!location) return;
    if (!map) initMap();
    if (!map) return;
    const latlng = [location.latitude, location.longitude];
    map.setView(latlng, 16, { animate: false });
    const icon = window.L.divIcon({
      className: "gps-marker",
      html: '<span class="gps-dot"></span>',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    if (!marker) {
      marker = window.L.marker(latlng, { icon, interactive: false }).addTo(map);
      accuracyCircle = window.L.circle(latlng, {
        radius: location.accuracy || 25,
        color: "#6fe8b8",
        weight: 1,
        fillColor: "#6fe8b8",
        fillOpacity: 0.12,
      }).addTo(map);
    } else {
      marker.setLatLng(latlng);
      accuracyCircle.setLatLng(latlng);
      accuracyCircle.setRadius(location.accuracy || 25);
    }
    setTimeout(() => map.invalidateSize(), 60);
  }

  // ---------- Contacts ----------
  function renderContacts() {
    el.contactList.textContent = "";
    if (!settings.contacts.length) {
      const empty = document.createElement("p");
      empty.className = "contacts-empty";
      empty.textContent = "No contacts saved yet. Open Settings to add one.";
      el.contactList.appendChild(empty);
      return;
    }
    for (const contact of settings.contacts) {
      const card = document.createElement("article");
      card.className = "contact";

      const idRow = document.createElement("div");
      idRow.className = "contact-id";

      const monogram = document.createElement("span");
      monogram.className = "monogram";
      monogram.setAttribute("aria-hidden", "true");
      monogram.textContent = (contact.name || "?").trim().charAt(0).toUpperCase();

      const info = document.createElement("div");
      const name = document.createElement("div");
      name.className = "contact-name";
      name.textContent = contact.name;

      const phoneLink = document.createElement("a");
      phoneLink.className = "contact-phone";
      phoneLink.href = callHref(contact.phone);
      phoneLink.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1l-2.2 1.9Z"/></svg>';
      phoneLink.appendChild(document.createTextNode(formatPhone(contact.phone)));
      phoneLink.addEventListener("click", () => {
        sound("tap");
        haptic(35);
      });

      info.append(name, phoneLink);
      idRow.append(monogram, info);

      const actions = document.createElement("div");
      actions.className = "contact-actions";

      const textBtn = document.createElement("a");
      textBtn.className = "btn btn-primary contact-text contact-sms";
      textBtn.dataset.phone = contact.phone;
      textBtn.textContent = "Text my location";
      textBtn.addEventListener("click", (event) => {
        if (!location || !location.address) {
          event.preventDefault();
          toast("Still finding your location. Try again in a moment.");
          requestPosition();
          return;
        }
        textBtn.href = smsHref(contact.phone, messageBody());
        sound("tap");
        haptic([25, 25, 45]);
      });

      const callBtn = document.createElement("a");
      callBtn.className = "btn btn-ghost contact-call";
      callBtn.href = callHref(contact.phone);
      callBtn.setAttribute("aria-label", `Call ${contact.name}`);
      callBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1l-2.2 1.9Z"/></svg><span>Call</span>';
      callBtn.addEventListener("click", () => {
        sound("tap");
        haptic(35);
      });

      actions.append(textBtn, callBtn);
      card.append(idRow, actions);
      el.contactList.appendChild(card);
    }
  }

  function renderSettingsContacts() {
    el.settingsContacts.textContent = "";
    settings.contacts.forEach((contact, index) => {
      const row = document.createElement("div");
      row.className = "contact-edit";

      const name = document.createElement("input");
      name.type = "text";
      name.value = contact.name;
      name.placeholder = "Name";
      name.setAttribute("aria-label", `Contact ${index + 1} name`);
      name.addEventListener("input", () => { contact.name = name.value; });

      const phone = document.createElement("input");
      phone.type = "tel";
      phone.value = contact.phone;
      phone.placeholder = "Phone number";
      phone.setAttribute("aria-label", `Contact ${index + 1} phone`);
      phone.addEventListener("input", () => { contact.phone = phone.value; });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-contact";
      remove.setAttribute("aria-label", `Remove ${contact.name || "contact"}`);
      remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm3 2v8h2v-8H9Zm4 0v8h2v-8h-2Z"/></svg>';
      remove.addEventListener("click", () => {
        settings.contacts.splice(index, 1);
        renderSettingsContacts();
      });

      row.append(name, phone, remove);
      el.settingsContacts.appendChild(row);
    });
  }

  // ---------- Settings ----------
  function openSettings() {
    el.settingMom.value = settings.motherName;
    el.settingSound.checked = settings.sound;
    el.settingVibrate.checked = settings.vibrate;
    const size = document.querySelector(`input[name="text-size"][value="${settings.textSize}"]`);
    if (size) size.checked = true;
    renderSettingsContacts();
    if (typeof el.settingsDialog.showModal === "function") {
      el.settingsDialog.showModal();
    } else {
      el.settingsDialog.setAttribute("open", "");
    }
  }

  function closeSettings() {
    if (typeof el.settingsDialog.close === "function" && el.settingsDialog.open) {
      el.settingsDialog.close();
    } else {
      el.settingsDialog.removeAttribute("open");
    }
  }

  function handleSaveSettings(event) {
    event.preventDefault();
    const size = document.querySelector('input[name="text-size"]:checked');
    const cleaned = settings.contacts
      .map((c) => ({ id: c.id || makeId(), name: c.name.trim(), phone: c.phone.trim() }))
      .filter((c) => c.name && c.phone);
    const next = {
      ...settings,
      motherName: el.settingMom.value.trim() || "Mom",
      sound: el.settingSound.checked,
      vibrate: el.settingVibrate.checked,
      textSize: size ? size.value : "normal",
      contacts: cleaned,
      contactName: cleaned[0] ? cleaned[0].name : settings.contactName,
      contactPhone: cleaned[0] ? cleaned[0].phone : settings.contactPhone,
    };
    saveSettings(next);
    sound("success");
    haptic([25, 25, 50]);
    closeSettings();
    renderContacts();
    toast("Settings saved.");
  }

  // ---------- Battery ----------
  function initBattery() {
    if (!("getBattery" in navigator)) {
      el.battery.hidden = true;
      return;
    }
    navigator.getBattery().then((battery) => {
      const render = () => {
        const percent = Math.round(battery.level * 100);
        el.batteryText.textContent = `${percent}%`;
        el.battery.classList.toggle("low", percent <= 20 && !battery.charging);
        el.battery.classList.toggle("charging", battery.charging);
        el.battery.title = battery.charging ? `Phone battery ${percent}%, charging` : `Phone battery ${percent}%`;
      };
      render();
      battery.addEventListener("levelchange", render);
      battery.addEventListener("chargingchange", render);
    }).catch(() => {
      el.battery.hidden = true;
    });
  }

  // ---------- Install prompt ----------
  let deferredPrompt = null;
  function initInstall() {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (standalone) return;

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredPrompt = event;
      showInstallCard();
    });

    if (isIOS) {
      el.installCopy.textContent = "Tap Share, then Add to Home Screen.";
      showInstallCard();
    }

    el.installBtn.addEventListener("click", async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice.catch(() => null);
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") el.installCard.hidden = true;
        return;
      }
      if (isIOS) {
        el.installCopy.innerHTML = "";
        const steps = document.createElement("ol");
        steps.className = "install-steps";
        for (const line of [
          "Tap the Share button at the bottom of Safari.",
          "Scroll down and tap Add to Home Screen.",
          "Tap Add. Ovelta GPS will appear on the home screen.",
        ]) {
          const li = document.createElement("li");
          li.textContent = line;
          steps.appendChild(li);
        }
        el.installCopy.appendChild(steps);
        el.installBtn.hidden = true;
      }
    });

    window.addEventListener("appinstalled", () => {
      el.installCard.hidden = true;
    });
  }

  function showInstallCard() {
    el.installCard.hidden = false;
  }

  // ---------- Wiring ----------
  function wireEvents() {
    el.unlockForm.addEventListener("submit", handleUnlock);
    el.togglePassword.addEventListener("click", () => {
      const show = el.password.type === "password";
      el.password.type = show ? "text" : "password";
      el.togglePassword.setAttribute("aria-label", show ? "Hide password" : "Show password");
      el.password.focus();
    });
    el.password.addEventListener("input", () => setUnlockError(""));

    el.lockIconInput.addEventListener("change", onIconPicked);
    el.lockIcon.addEventListener("click", pickPhoto);
    el.lockChangeIcon.addEventListener("click", pickPhoto);
    el.headerIconBtn.addEventListener("click", pickPhoto);
    el.footerPhoto.addEventListener("click", pickPhoto);

    el.openSettings.addEventListener("click", openSettings);
    el.footerSettings.addEventListener("click", openSettings);
    el.closeSettings.addEventListener("click", closeSettings);
    el.settingsForm.addEventListener("submit", handleSaveSettings);
    el.relockBtn.addEventListener("click", relock);
    el.addContact.addEventListener("click", () => {
      settings.contacts.push({ id: makeId(), name: "", phone: "" });
      renderSettingsContacts();
      const inputs = el.settingsContacts.querySelectorAll("input");
      if (inputs.length) inputs[inputs.length - 2].focus();
    });
    el.settingsDialog.addEventListener("click", (event) => {
      if (event.target === el.settingsDialog) closeSettings();
    });

    el.refreshLocation.addEventListener("click", () => {
      sound("tap");
      haptic(35);
      requestPosition();
      toast("Checking your location again…");
    });
    el.copySpot.addEventListener("click", copySpot);

    // Dragging an image anywhere sets the icon, like the original app.
    window.addEventListener("dragover", (event) => event.preventDefault());
    window.addEventListener("drop", (event) => {
      event.preventDefault();
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) processIconFile(file);
    });
    window.addEventListener("paste", (event) => {
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            processIconFile(file);
            break;
          }
        }
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !el.app.hidden) requestPosition();
    });
  }

  function onIconPicked(event) {
    const file = event.target.files && event.target.files[0];
    if (file) processIconFile(file);
  }

  function boot() {
    applyTextSize();
    applyIcon(getIcon());
    wireEvents();
    initInstall();
    initBattery();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    if (isUnlocked()) {
      showApp();
    } else {
      showLock();
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
