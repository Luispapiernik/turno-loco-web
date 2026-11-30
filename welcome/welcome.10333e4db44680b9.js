/* The welcome screen stays up until the game's first frame, including slow connections. */
(() => {
  "use strict";
  const strings = {
    en: {
      tagline: "¡Permiso, permiso, que va caliente!", place: "PLAZA LA ESPERANZA", shift: "YOUR SHIFT",
      heading: "A full tray. A busy plaza.", intro: "Step into Yuli’s shoes. Dodge the bustle, serve it hot, and keep that tray steady.",
      footer: "Made of paper. Served with heart.", keyboard: "Keyboard to play · Sound after you enter",
      download: "Downloading", cached: "Loading saved market", preparing: "Preparing the plaza", loading: "Loading", downloaded: "Downloaded",
      unpack: "Setting up the stalls", prepare: "Getting the plaza ready", audio: "Unpacking the plaza’s sounds", opening: "Opening the plaza…",
      waiting: "Getting your shift ready…", ready: "Ready", enter: "Enter the plaza",
      first: "The first visit takes a little longer. Keep this tab open.",
      readyNote: "Enter when you’re ready. Sound starts with you.", openingNote: "Getting the market ready for your shift.",
      openingSounds: "Generating and loading sounds", openingScene: "Preparing the market", openingFinish: "Getting your tray ready",
      reconnecting: "Reconnecting… Your download will continue.", error: "Couldn’t finish loading", retry: "Try again",
      errorNote: "Check your connection, then try again. Your saved game will stay here.", progress: "Game loading"
    },
    es: {
      tagline: "¡Permiso, permiso, que va caliente!", place: "PLAZA LA ESPERANZA", shift: "TU TURNO",
      heading: "Bandeja llena. Plaza en movimiento.", intro: "Ponte en los zapatos de Yuli. Esquiva el afán, sirve calientico y cuida esa bandeja.",
      footer: "Hecho de papel. Servido con cariño.", keyboard: "Juega con teclado · Sonido al entrar",
      download: "Descargando", cached: "Cargando la plaza guardada", preparing: "Preparando la plaza", loading: "Cargando", downloaded: "Descargado",
      unpack: "Acomodando los puestos", prepare: "Alistando la plaza", audio: "Desempacando los sonidos de la plaza", opening: "Abriendo la plaza…",
      waiting: "Preparando tu turno…", ready: "Listo", enter: "Entrar a la plaza",
      first: "La primera visita toma un poco más. Mantén esta pestaña abierta.",
      readyNote: "Entra cuando quieras. El sonido empieza contigo.", openingNote: "Alistando la plaza para tu turno.",
      openingSounds: "Generando y cargando sonidos", openingScene: "Preparando el escenario", openingFinish: "Alistando tu bandeja",
      reconnecting: "Reconectando… Tu descarga continuará.", error: "No pudimos terminar de cargar", retry: "Intentar de nuevo",
      errorNote: "Revisa tu conexión e inténtalo de nuevo. Tu partida guardada sigue aquí.", progress: "Carga del juego"
    }
  };
  let language = navigator.language || "en";
  try { language = JSON.parse(localStorage.getItem("turno-loco.options.json"))?.language || language; } catch { /* OS locale is the fallback. */ }
  language = language.toLowerCase().startsWith("es") ? "es" : "en";
  const copy = strings[language];
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-copy]")) element.textContent = copy[element.dataset.copy];

  const element = id => document.getElementById(id);
  const button = element("enter-plaza");
  const bar = element("download-progress");
  const manifest = JSON.parse(element("game-manifest").textContent);
  const total = manifest.parts.reduce((sum, part) => sum + part.size, 0);
  let received = 0;
  let allCached = true;
  let archiveParts = [];
  let cache;
  let overall = 0;
  let openingPercent = 0;
  bar.setAttribute("aria-label", copy.progress);
  const size = value => (value / 1_000_000).toFixed(1);
  const showProgress = value => {
    overall = Math.max(overall, Math.floor(value));
    element("load-percent").textContent = String(overall);
    element("progress-fill").style.width = `${overall}%`;
    bar.setAttribute("aria-valuenow", String(overall));
  };
  const progress = () => {
    showProgress(Math.min(70, received / total * 70));
    element("download-size").textContent = `${size(received)} / ${size(total)} MB`;
  };
  // These are measured work stages, not a time estimate. Only readyToStart can reach 100%.
  const stages = {engine: [70, 70], mount: [70, 75], unpack: [75, 95], prepare: [95, 96], audio: [96, 99]};

  const boot = window.turnoBoot = {
    error: "", entered: false, archiveMounted: false, audioPrepared: false, state: "download", unpackedBytes: manifest.unpacked_bytes || 1,
    async prepareAudio() {
      try {
        this.phase("audio");
        await window.turnoAudio.prepare(window.python.FS, fraction => this.loading("audio", fraction));
        this.audioPrepared = true;
      } catch (error) { this.fail(error); }
    },
    phase(name) {
      if (this.error) return;
      this.state = name;
      element("load-label").textContent = copy.loading;
      element("load-step").textContent = copy[name] || copy.preparing;
      element("download-size").textContent = `${copy.downloaded} · ${size(total)} MB`;
      if (stages[name]) showProgress(stages[name][0]);
      if (name === "opening") {
        element("load-label").textContent = copy.opening;
        element("load-percentage").hidden = true;
        bar.hidden = true;
        button.disabled = true;
        button.setAttribute("data-opening", "true");
        button.setAttribute("aria-busy", "true");
        element("button-label").textContent = copy.opening;
        element("load-note").textContent = copy.openingNote;
        this.openingProgress(0);
      }
    },
    loading(name, fraction) {
      if (this.error || !stages[name]) return;
      this.phase(name);
      const [start, end] = stages[name];
      showProgress(start + (end - start) * Math.max(0, Math.min(1, fraction)));
    },
    readyToStart() {
      if (this.error || !this.audioPrepared) return;
      this.state = "ready";
      showProgress(100);
      element("load-label").textContent = copy.ready;
      element("load-step").textContent = "";
      element("button-label").textContent = copy.enter;
      element("load-note").textContent = copy.readyNote;
      button.disabled = false;
      button.focus({preventScroll: true});
    },
    openingProgress(fraction, ready = false) {
      if (this.error || this.state !== "opening") return;
      const completed = Math.min(ready ? 100 : 99, Math.floor(Math.max(0, Math.min(1, fraction)) * 100));
      openingPercent = Math.max(openingPercent, completed);
      button.style.setProperty("--opening-progress", `${openingPercent}%`);
      const label = `${copy.opening} ${openingPercent}%`;
      element("button-label").textContent = label;
      element("opening-label").textContent = label;
      element("load-step").textContent = openingPercent < 82 ? copy.openingSounds : openingPercent < 95 ? copy.openingScene : copy.openingFinish;
      button.setAttribute("aria-label", label);
    },
    gameReady() {
      if (this.error) return;
      this.openingProgress(1, true);
      button.setAttribute("aria-busy", "false");
      this.state = "playing";
      document.body.classList.add("is-playing");
      element("welcome").setAttribute("aria-hidden", "true");
      element("canvas").focus({preventScroll: true});
    },
    fail(error) {
      if (this.error || this.state === "playing") return;
      this.error = String(error);
      this.state = "error";
      console.error("Turno Loco startup:", error);
      element("load-label").textContent = copy.error;
      element("load-step").textContent = "";
      element("button-label").textContent = copy.retry;
      button.removeAttribute("data-opening");
      button.setAttribute("aria-busy", "false");
      element("load-note").textContent = copy.errorNote;
      button.disabled = false;
    },
    async mountArchive() {
      try {
        await download;
        if (this.error) return;
        const fs = window.python.FS;
        this.phase("mount");
        const path = "/tmp/turno-game.tar.gz";
        const file = fs.open(path, "w");
        try {
          fs.truncate(path, total);
          let offset = 0;
          for (let index = 0; index < archiveParts.length; index++) {
            const bytes = archiveParts[index];
            fs.write(file, bytes, 0, bytes.length, offset);
            offset += bytes.length;
            archiveParts[index] = null;
            this.loading("mount", offset / total);
          }
        } finally { fs.close(file); }
        archiveParts = [];
        this.archiveMounted = true;
      } catch (error) { this.fail(error); }
    }
  };
  button.addEventListener("click", () => {
    if (boot.error) { location.reload(); return; }
    if (boot.state !== "ready") return;
    boot.entered = true;
    boot.phase("opening");
  });
  window.addEventListener("error", event => { if (event.message) boot.fail(event.error || event.message); });
  element("load-label").textContent = copy.download;
  element("load-step").textContent = copy.preparing;
  element("button-label").textContent = copy.waiting;
  element("load-note").textContent = copy.first;
  progress();

  const download = (async () => {
    try {
      try { cache = await caches.open("turno-loco-game-v1"); } catch { /* Storage can be unavailable or full. */ }
      for (const part of manifest.parts) {
        const bytes = new Uint8Array(part.size);
        const completed = received;
        let offset = 0;
        let verified = false;
        let cached = false;
        const append = value => {
          if (offset + value.length > part.size) throw new Error("Game download exceeds its expected size");
          bytes.set(value, offset);
          offset += value.length;
          received = completed + offset;
          progress();
        };
        for (let attempt = 0; attempt < 8 && !verified; attempt++) {
          try {
            let response;
            cached = false;
            if (attempt === 0) {
              try { response = await cache?.match(part.path); } catch { /* Storage is optional. */ }
              cached = Boolean(response);
            }
            if (offset < part.size) {
              if (!response) {
                allCached = false;
                const options = offset ? {headers: {Range: `bytes=${offset}-`}, cache: "no-cache"} : {cache: attempt ? "reload" : "default"};
                response = await fetch(part.path, options);
              }
              if (!response.ok) throw new Error(`Download returned ${response.status}: ${part.path}`);
              if (offset && response.status === 206) {
                const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") || "");
                if (!range || Number(range[1]) !== offset || Number(range[3]) !== part.size) {
                  offset = 0;
                  throw new Error("Server returned an invalid download range");
                }
              } else if (offset) { offset = 0; } // A host without ranges can still send the full file.
              element("load-label").textContent = allCached ? copy.cached : copy.download;
              if (response.body) {
                const reader = response.body.getReader();
                try {
                  while (true) {
                    const {value, done} = await reader.read();
                    if (done) break;
                    append(value);
                  }
                } finally { reader.releaseLock(); }
              } else { append(new Uint8Array(await response.arrayBuffer())); }
            }
            if (offset !== part.size) throw new Error("Game download was incomplete");
            const digest = await crypto.subtle.digest("SHA-256", bytes);
            const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
            if (hash !== part.sha256) {
              offset = 0;
              throw new Error("Game download failed its integrity check");
            }
            verified = true;
          } catch (error) {
            if (cached) {
              offset = 0;
              try { await cache?.delete(part.path); } catch { /* Retry from the network. */ }
            }
            if (attempt === 7) throw error;
            element("load-note").textContent = copy.reconnecting;
            await new Promise(resolve => setTimeout(resolve, Math.min(1500, 250 * (attempt + 1))));
          }
        }
        element("load-note").textContent = copy.first;
        archiveParts.push(bytes);
        if (!cached) {
          try { await cache?.put(part.path, new Response(bytes)); } catch { /* Caching never blocks play. */ }
        }
      }
      boot.phase("engine");
      // Keep only this build in optional persistent storage, rather than accumulating large archives.
      try {
        const current = new Set(manifest.parts.map(part => new URL(part.path, location.href).href));
        for (const request of await cache?.keys() || []) if (!current.has(request.url)) await cache.delete(request);
      } catch { /* Cache maintenance is optional too. */ }
    } catch (error) { boot.fail(error); }
  })();
})();

// Pygbag's callbacks; developer widgets stay out of the player's welcome screen.
function custom_onload() {}
function custom_prerun() {}
function custom_postrun() {}
function show_infobox() {}
globalThis.__canvas_resized = () => {};
