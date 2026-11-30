/* Lossless transport only: playback still uses the game's existing PCM bank and mixer. */
(() => {
  "use strict";
  const root = "/data/data/app/assets/src/turno_loco/baked/";
  const hash = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    value => value.toString(16).padStart(2, "0")).join("");

  function restorePcm(buffer, entry, positiveScale = 32767) {
    const planes = entry.twins.reduce((sum, twin) => sum + (twin ? 2 : 1), 0);
    if (buffer.sampleRate !== 48000 || buffer.length !== entry.frames || buffer.numberOfChannels !== planes ||
        entry.headers.length !== entry.twins.length) throw new Error("Decoded sound has an unexpected format");
    const bytes = new Uint8Array(entry.bytes);
    const view = new DataView(bytes.buffer);
    let offset = 0, plane = 0;
    for (let channel = 0; channel < entry.headers.length; channel++) {
      const header = Uint8Array.from(atob(entry.headers[channel]), value => value.charCodeAt(0));
      bytes.set(header, offset);
      offset += header.length;
      for (let twin = 0; twin < (entry.twins[channel] ? 2 : 1); twin++) {
        const samples = buffer.getChannelData(plane++);
        for (let frame = 0; frame < entry.frames; frame++) {
          const value = samples[frame];
          view.setInt16(offset, Math.round(value * (value >= 0 ? positiveScale : 32768)), true);
          offset += 2;
        }
      }
    }
    if (offset !== bytes.length) throw new Error("Decoded sound size does not match its manifest");
    return bytes;
  }

  window.turnoAudio = {
    restorePcm,
    async prepare(fs, progress) {
      const manifest = JSON.parse(fs.readFile(root + "web-assets.json", {encoding: "utf8"}));
      if (manifest.audio_format !== "hybrid-flac-v1") throw new Error("Unsupported browser sound package");
      const entries = manifest.audio_flac;
      const started = performance.now();
      const total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
      let completed = 0, nextPaint = performance.now() + 30;
      // Offline decoding needs no audio permission and never opens/reinitializes the SDL output device.
      const decoder = new OfflineAudioContext(1, 1, 48000);
      for (const entry of entries) {
        if (!/^[a-f0-9]{64}$/.test(entry.key)) throw new Error("Invalid browser sound key");
        const base = root + "cache/" + entry.key.slice(0, 2) + "/" + entry.key;
        const encoded = fs.readFile(base + ".flac");
        const audio = await decoder.decodeAudioData(encoded.slice().buffer);
        let bytes = restorePcm(audio, entry);
        // Browser decoders differ in positive S16 normalization: Chromium uses 32767.
        // Accept either convention only if the reconstructed original bytes match SHA-256 exactly.
        let checksum = await hash(bytes);
        if (checksum !== entry.sha256) {
          bytes = restorePcm(audio, entry, 32768);
          checksum = await hash(bytes);
        }
        if (checksum !== entry.sha256) throw new Error("Decoded sound failed its lossless integrity check: " + entry.key);
        fs.writeFile(base + ".bin", bytes);
        fs.unlink(base + ".flac");
        completed += entry.bytes;
        progress(completed / total);
        if (performance.now() >= nextPaint) {
          await new Promise(resolve => setTimeout(resolve, 0));
          nextPaint = performance.now() + 30;
        }
      }
      progress(1);
      console.info("Turno Loco audio transport", JSON.stringify({files: entries.length, seconds: (performance.now() - started) / 1000}));
    }
  };
})();
