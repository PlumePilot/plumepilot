(async () => {
  "use strict";
  const t = globalThis.PlumePilotLanguage?.translate || ((parts, ...values) => String.raw({ raw: parts }, ...values));
  if (globalThis.PlumePilotLanguage) await PlumePilotLanguage.initializePage();
  const localized = globalThis.PlumePilotLanguage?.text || ((text) => text);
  const level = globalThis.PausaLevel;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, PX = 226, SPEED = 198;
  const UNIT_W = 65, UNIT_H = 45, SKY_TOP = 18, FLOOR = H - 18;
  const PENCIL_Y = { high: H * .27, middle: H * .50, low: H * .73 };
  // Plume's body, excluding the candle; change these four values after visual tests.
  const PLUME_HITBOX = { left: -20, top: -20, width: 40, height: 46 };
  const overlay = document.getElementById("overlay");
  const card = document.getElementById("card");
  const soundButton = document.getElementById("sound");
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const themeSettings = {};
  const imageResources = new Map();
  const snowParticles = [];
  const bellVoices = new Set();
  // Crossing fractions and gain, quietest at the edges.
  const bellCues = [[.2, .022], [.5, .042], [.8, .026]];
  let bellBuffer = null, loadingBells = false;
  let visibleTheme, pendingTheme;
  // Fixed, uneven star positions; no random jump between animation frames.
  const stars = [];
  let seed = 3079;
  while (stars.length < 29) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const sx = 28 + (seed % 905);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const sy = 24 + (seed % 225);
    if (stars.every(([x, y]) => Math.hypot(x - sx, y - sy) > 24)) stars.push([sx, sy]);
  }
  const totals = { dispensa: 0, test: 0, obiettivo: 0 };
  const collected = [];
  let soundEnabled = false, audioContext = null;
  let state = "ready", elapsed = 0, lastFrame = 0, y = H * .48, velocity = 0;
  let invulnerable = 0, flash = "", flashUntil = 0;
  const showHitbox = new URLSearchParams(window.location.search).get("hitbox") === "1";
  const hitHazards = new Set(), taken = new Set();

  function retainImage(theme, source, fallback) {
    const key = `${source}|${fallback || ""}`;
    let resource = imageResources.get(key);
    if (!resource) {
      resource = { settled: false };
      resource.image = globalThis.PlumePilotPausaTheme.loadImage(source, fallback, () => {
        resource.settled = true;
        showReadyTheme();
      });
      imageResources.set(key, resource);
    }
    theme.resources.add(resource);
    return resource;
  }

  function releaseUnusedImages() {
    for (const [key, resource] of imageResources) {
      if (visibleTheme?.resources.has(resource) || pendingTheme?.resources.has(resource)) continue;
      resource.image.onload = null;
      resource.image.onerror = null;
      resource.image.removeAttribute?.("src");
      imageResources.delete(key);
    }
  }

  function showReadyTheme() {
    if (!pendingTheme) return;
    for (const { image, settled } of pendingTheme.resources) {
      if (!settled && !(image.complete && image.naturalWidth)) return;
    }
    visibleTheme = pendingTheme;
    pendingTheme = null;
    document.documentElement.dataset.theme = visibleTheme.appearance;
    document.documentElement.dataset.extensionTheme = visibleTheme.id;
    syncSleigh();
    releaseUnusedImages();
  }

  function syncSleigh() {
    if (!visibleTheme?.sleigh || reducedMotion.matches) cancelBells();
    if (!visibleTheme?.sleigh) return;
    if (!reducedMotion.matches) {
      // Optional artwork loads after the visible scene has been applied.
      visibleTheme.sleighResource ||= retainImage(visibleTheme, visibleTheme.sleigh.source, null);
      prepareSleighBells();
    } else if (visibleTheme.sleighResource) {
      visibleTheme.resources.delete(visibleTheme.sleighResource);
      visibleTheme.sleighResource = null;
      releaseUnusedImages();
    }
  }

  function resolveTheme() {
    if (state === "closed") return;
    const active = globalThis.PlumePilotThemes.resolve(themeSettings, systemTheme.matches);
    const key = `${active.id}/${active.appearance}`;
    if (key === (pendingTheme || visibleTheme)?.key) return;
    const cosmetics = globalThis.PlumePilotPausaTheme.configuration(active);
    const theme = { key, id: active.id, appearance: active.appearance, resources: new Set(), art: {},
      palette: cosmetics.palette, snow: cosmetics.snow, sleigh: cosmetics.sleigh };
    for (const [name, { source, fallback }] of Object.entries(cosmetics.assets)) {
      theme.art[name] = retainImage(theme, source, fallback).image;
    }
    theme.background = cosmetics.background ? retainImage(theme, cosmetics.background, null).image : null;
    theme.celestial = cosmetics.celestial ? retainImage(theme, cosmetics.celestial, null).image : null;
    pendingTheme = theme;
    releaseUnusedImages();
    showReadyTheme();
  }
  function setSound(value, persist = false) {
    soundEnabled = !!value;
    if (soundEnabled) prepareSleighBells();
    else cancelBells();
    soundButton.textContent = soundEnabled ? "🔊" : "🔇";
    soundButton.setAttribute("aria-label", soundEnabled ? t`Disattiva audio` : "Attiva audio");
    if (persist) {
      if (globalThis.chrome?.storage?.local) chrome.storage.local.set({ pausaSoundEnabled: soundEnabled });
      else localStorage.setItem("pausaSoundEnabled", String(soundEnabled));
    }
  }
  if (globalThis.chrome?.storage?.local) {
    chrome.storage.local.get({ themePreference: "system", visualStyle: "standard", extensionTheme: null, studywingAchievements: null, soundNotificationsEnabled: false, pausaSoundEnabled: null }, (values) => {
      Object.assign(themeSettings, values);
      resolveTheme();
      setSound(values.pausaSoundEnabled === null ? values.soundNotificationsEnabled : values.pausaSoundEnabled);
      effect("doubleChirp");
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let changed = false;
      for (const key of ["themePreference", "visualStyle", "extensionTheme", "studywingAchievements"]) {
        if (!changes[key]) continue;
        themeSettings[key] = changes[key].newValue;
        changed = true;
      }
      if (changed) resolveTheme();
    });
  } else {
    setSound(localStorage.getItem("pausaSoundEnabled") === "true");
    effect("doubleChirp");
    resolveTheme();
  }
  systemTheme.addEventListener("change", resolveTheme);
  reducedMotion.addEventListener("change", syncSleigh);

  function tone(frequency, duration, type = "sine", delay = 0, volume = .065) {
    if (!soundEnabled) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = type; oscillator.frequency.value = frequency;
      const start = audioContext.currentTime + delay;
      gain.gain.setValueAtTime(.001, start);
      gain.gain.linearRampToValueAtTime(volume, start + .014);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start); oscillator.stop(start + duration + .01);
    } catch { /* A browser without Web Audio keeps the game playable. */ }
  }
  async function prepareSleighBells() {
    if (!soundEnabled || reducedMotion.matches || !visibleTheme?.sleigh || bellBuffer || loadingBells) return;
    loadingBells = true;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const response = await fetch("../assets/audio/sleigh-bells.mp3");
      if (!response.ok) return;
      const buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
      if (state !== "closed") bellBuffer = buffer;
    } catch { /* Missing audio or unavailable Web Audio leaves the game playable. */ }
    finally { loadingBells = false; }
  }

  function cancelBells() {
    for (const voice of bellVoices) {
      voice.disconnect();
      voice.stop();
    }
    bellVoices.clear();
  }

  function playSleighBells(progress, previousProgress) {
    if (!soundEnabled || state !== "playing" || !bellBuffer || audioContext.state !== "running") return;
    for (const [cue, volume] of bellCues) {
      if (!(previousProgress < cue && progress >= cue)) continue;
      const voice = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      voice.buffer = bellBuffer;
      gain.gain.value = volume;
      voice.connect(gain).connect(audioContext.destination);
      voice.onended = () => {
        bellVoices.delete(voice);
        gain.disconnect();
      };
      voice.start();
      bellVoices.add(voice);
    }
  }

  function effect(name) {
    if (name === "dispensa") tone(480, .075, "sine");
    if (name === "test") tone(620, .055, "triangle");
    if (name === "obiettivo") { tone(660, .09); tone(880, .10, "sine", .07); }
    if (name === "hit") tone(150, .13, "triangle", 0, .05);
    if (name === "doubleChirp") {
      for (const delay of [0, .23]) {
        tone(1240, .045, "sine", delay, .032);
        tone(1580, .055, "sine", delay + .052, .026);
      }
    }
    if (name === "finish") { tone(523, .13); tone(659, .13, "sine", .13); tone(784, .22, "sine", .26); }
  }
  function show(title, body, buttons) {
    overlay.hidden = false;
    card.replaceChildren();
    const heading = document.createElement("h2"); heading.textContent = title;
    const info = document.createElement("div"); info.innerHTML = body;
    const row = document.createElement("div"); row.className = "buttons";
    for (const { label, primary, onClick } of buttons) {
      const button = document.createElement("button"); button.type = "button";
      button.className = primary ? "primary" : ""; button.textContent = label;
      button.addEventListener("click", onClick); row.append(button);
    }
    card.append(heading, info, row);
  }
  function reset() {
    cancelBells();
    // Unlock Web Audio on the start/retry gesture when the initial preference is on.
    if (soundEnabled) {
      try {
        audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
        if (audioContext.state === "suspended") audioContext.resume();
      } catch { /* Audio is optional. */ }
    }
    elapsed = 0; y = H * .48; velocity = 0; invulnerable = 0; flash = "";
    taken.clear(); hitHazards.clear(); collected.length = 0;
    for (const kind of Object.keys(totals)) totals[kind] = 0;
    updateHud(); state = "playing"; overlay.hidden = true; effect("doubleChirp");
  }
  function close() {
    state = "closed";
    cancelBells();
    bellBuffer = null;
    visibleTheme = pendingTheme = null;
    releaseUnusedImages();
    audioContext?.close();
    window.close();
  }
  function pause() {
    if (state === "playing") {
      state = "paused";
      cancelBells();
      show(t`Pausa`, `<p>${t`Il livello riprende da qui quando vuoi.`}</p>`, [
        { label: t`Riprendi`, primary: true, onClick: () => { state = "playing"; overlay.hidden = true; lastFrame = performance.now(); } },
        { label: t`Torna a studiare`, onClick: close },
      ]);
    } else if (state === "paused") { state = "playing"; overlay.hidden = true; lastFrame = performance.now(); }
  }
  function finish() {
    state = "finished"; cancelBells(); effect("finish");
    const sum = Object.values(totals).reduce((a, b) => a + b, 0);
    const cfu = Math.round(30 * sum / level.collectibles.length);
    show(t`Ecco come è andata`, `<div class="scores">📚 ${t`Dispense`} · ${totals.dispensa} / 30<br>📝 ${t`Test`} · ${totals.test} / 30<br>🎯 ${t`Obiettivi`} · ${totals.obiettivo} / 30</div><p><strong>${sum} / 90 ${t`raccolti`}</strong><br>🎓 <strong>${cfu} / 30 ${t`CFU di Plume`}</strong></p><p><em>${t`Ok, pausa finita.`}</em></p>`, [
      { label: t`Torna a studiare`, primary: true, onClick: close },
      { label: t`Riprova`, onClick: reset },
    ]);
  }
  function updateHud() {
    for (const kind of Object.keys(totals)) document.getElementById(kind).textContent = totals[kind];
    document.getElementById("time").textContent = `${Math.max(0, Math.ceil(level.duration - elapsed))} s`;
  }
  function flap() { if (state === "playing") velocity = Math.max(-245, velocity - 175); }
  function plumeBounds() {
    return [PX + PLUME_HITBOX.left, y + PLUME_HITBOX.top,
      PLUME_HITBOX.width, PLUME_HITBOX.height];
  }
  function circleRect(cx, cy, radius, [x0, y0, width, height]) {
    const nearestX = Math.max(x0, Math.min(cx, x0 + width));
    const nearestY = Math.max(y0, Math.min(cy, y0 + height));
    return Math.hypot(cx - nearestX, cy - nearestY) < radius;
  }
  function collide(x, cy, radius = 20) { return circleRect(x, cy, radius, plumeBounds()); }
  function rectsOverlap([ax, ay, aw, ah], [bx, by, bw, bh]) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
  function hazardX(item) {
    return PX + (item.time - elapsed) * (item.type === "pencil" ? 280 : SPEED);
  }
  function hazardBounds(item, x, frame = 0) {
    if (item.type === "books") return [x - UNIT_W / 2, FLOOR - item.count * UNIT_H, UNIT_W, item.count * UNIT_H];
    if (item.type === "cloud") return [x - UNIT_W / 2, SKY_TOP, UNIT_W, item.count * UNIT_H];
    const vertical = frame % 2 === 1;
    return [x - (vertical ? 6 : 20), PENCIL_Y[item.lane] - (vertical ? 20 : 6), vertical ? 12 : 40, vertical ? 40 : 12];
  }
  function hit(index) {
    if (invulnerable > 0) return;
    hitHazards.add(index); invulnerable = 1.7; velocity = -155;
    const lost = collected.pop();
    if (lost) { totals[lost.type] -= 1; flash = t`Urto · -1 ${localized(lost.type)}`; }
    else flash = t`Piccolo urto!`;
    flashUntil = elapsed + 1.1; effect("hit"); updateHud();
  }
  function tick(dt) {
    if (state !== "playing") return;
    elapsed = Math.min(level.duration, elapsed + dt);
    velocity = Math.min(260, velocity + 450 * dt);
    y += velocity * dt;
    if (y < 42) { y = 42; velocity = Math.max(0, velocity); }
    if (y > FLOOR - 25) { y = FLOOR - 25; velocity = 0; }
    invulnerable = Math.max(0, invulnerable - dt);
    level.collectibles.forEach((item, index) => {
      if (taken.has(index)) return;
      const x = PX + (item.time - elapsed) * SPEED;
      if (x < -30) { taken.add(index); return; }
      if (collide(x, item.y * H, 20)) {
        taken.add(index); totals[item.type] += 1; collected.push(item);
        flash = `+1 ${localized(item.type)}`; flashUntil = elapsed + .6;
        effect(item.type);
      }
    });
    level.hazards.forEach((item, index) => {
      const x = hazardX(item);
      if (x < PX - 60 || x > PX + 80 || hitHazards.has(index)) return;
      const bounds = hazardBounds(item, x, Math.floor(elapsed * 7) % 4);
      if (rectsOverlap(plumeBounds(), bounds)) hit(index);
    });
    updateHud();
    if (elapsed >= level.duration) finish();
  }
  function rounded(x, y0, w, h, r, fill) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y0, w, h, r); ctx.fill();
  }
  function renderCelestial(sprite, palette, crescent) {
    // The orbit indicates level progress, including with reduced motion.
    const progress = elapsed / level.duration;
    const x = 884 - progress * 792;
    const y = 94 - 17 * Math.sin(Math.PI * progress);
    if (sprite?.naturalWidth) {
      ctx.drawImage(sprite, Math.round(x) - sprite.naturalWidth, Math.round(y) - sprite.naturalHeight,
        sprite.naturalWidth * 2, sprite.naturalHeight * 2);
      return;
    }
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fillStyle = palette.celestial; ctx.fill();
    if (crescent) {
      ctx.beginPath(); ctx.arc(x + 12, y - 9, 27, 0, Math.PI * 2);
      ctx.fillStyle = palette.sky; ctx.fill();
    }
  }

  function renderBackground({ background, celestial, palette, appearance }) {
    const dark = appearance === "dark";
    if (background?.naturalWidth) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(background, 0, 0, W, H);
      renderCelestial(celestial, palette, false);
      return;
    }
    ctx.fillStyle = palette.sky; ctx.fillRect(0, 0, W, H);
    if (dark) {
      for (let i = 0; i < stars.length; i += 1) {
        const [sx, sy] = stars[i];
        ctx.fillStyle = i % 4 ? "#b9c8ff" : "#fff"; ctx.fillRect(sx, sy, i % 3 ? 2 : 3, i % 3 ? 2 : 3);
      }
    }
    renderCelestial(null, palette, dark);
    ctx.fillStyle = palette.clouds;
    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 257 - elapsed * 18) % 1250 + 1250) % 1250 - 120;
      ctx.beginPath(); ctx.ellipse(x, H * .67 + i % 3 * 38, 110, 28, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = palette.ground; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  }

  function renderEnvironment({ snow, sleigh, sleighResource }, previousElapsed) {
    if (document.hidden || reducedMotion.matches) return;
    const sprite = sleighResource?.image;
    if (sprite?.complete && sprite.naturalWidth && elapsed > sleigh.start && elapsed < sleigh.start + sleigh.duration) {
      const progress = (elapsed - sleigh.start) / sleigh.duration;
      const width = sprite.naturalWidth * 2;
      const x = Math.round(W - (W + width) * progress);
      if (x < W && x + width > 0) {
        // The sprite fits above the moon's orbit.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, x, 4, width, sprite.naturalHeight * 2);
        playSleighBells(progress, (previousElapsed - sleigh.start) / sleigh.duration);
      }
    }
    if (!snow) return;
    // Fixed seeds spread the flakes around the canvas without using gameplay randomness.
    while (snowParticles.length < snow.count) {
      const index = snowParticles.length;
      snowParticles.push({
        x: (index * 239 + 91) % W, y: (index * 153 + 52) % H,
        drift: 2 + index % 5, fall: 8 + (index * 7) % 13,
        size: index % 11 === 0 ? 3 : index % 3 === 0 ? 1 : 2,
      });
    }
    ctx.fillStyle = snow.color;
    ctx.globalAlpha = .65;
    const half = Math.floor(snow.count / 2);
    for (let index = 0; index < snow.count; index += 1) {
      if (index === half) ctx.globalAlpha = 1;
      const { x, y, drift, fall, size } = snowParticles[index];
      ctx.fillRect(Math.floor((x + drift * elapsed) % W), Math.floor((y + fall * elapsed) % H), size, size);
    }
  }

  function render(previousElapsed) {
    if (!visibleTheme) return;
    const { art, appearance } = visibleTheme;
    const dark = appearance === "dark";
    renderBackground(visibleTheme);
    if (visibleTheme.snow || visibleTheme.sleigh) renderEnvironment(visibleTheme, previousElapsed);
    level.collectibles.forEach((item, index) => {
      if (taken.has(index)) return;
      const x = PX + (item.time - elapsed) * SPEED, cy = item.y * H;
      if (x < -40 || x > W + 40) return;
      const sprite = art[item.type];
      if (sprite.complete && sprite.naturalWidth) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, Math.floor(elapsed * 6) % 4 * 16, 0, 16, 16, x - 26, cy - 26, 52, 52);
      } else rounded(x - 20, cy - 20, 40, 40, 5, "#f8de78");
    });
    level.hazards.forEach((item, index) => {
      const x = hazardX(item);
      if (x < -70 || x > W + 70) return;
      ctx.globalAlpha = hitHazards.has(index) ? .4 : 1;
      const sprite = art[item.type];
      if (item.type === "books" || item.type === "cloud") {
        for (let n = 0; n < item.count; n += 1) {
          const top = item.type === "books" ? FLOOR - (n + 1) * UNIT_H : SKY_TOP + n * UNIT_H;
          if (sprite.complete && sprite.naturalWidth) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sprite, x - UNIT_W / 2, top, UNIT_W, UNIT_H);
          } else rounded(x - UNIT_W / 2, top, UNIT_W, UNIT_H, 4, "#785894");
        }
      } else {
        const cy = PENCIL_Y[item.lane];
        if (sprite.complete && sprite.naturalWidth) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sprite, Math.floor(elapsed * 7) % 4 * 16, 0, 16, 16, x - 32, cy - 32, 64, 64);
        } else {
          rounded(x - 20, cy - 6, 40, 12, 3, "#785894");
        }
      }
      ctx.globalAlpha = 1;
    });
    ctx.globalAlpha = invulnerable > 0 && Math.floor(elapsed * 12) % 2 ? .45 : 1;
    const sprite = art.plume;
    if (sprite.complete && sprite.naturalWidth) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, Math.floor(elapsed * 7) % 5 * 32, 0, 32, 32, PX - 32, y - 32, 64, 64);
    } else { rounded(PX - 20, y - 20, 40, 40, 10, "#7655b9"); }
    ctx.globalAlpha = 1;
    if (showHitbox) {
      const [bx, by, bw, bh] = plumeBounds();
      ctx.fillStyle = "#ff334433";
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = "#ff3040";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
    if (flash && flashUntil > elapsed) {
      rounded(W / 2 - 108, 14, 216, 38, 10, dark ? "#303958" : "#fff");
      ctx.fillStyle = dark ? "#fff" : "#354063"; ctx.font = "bold 16px system-ui";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(flash, W / 2, 33);
    }
    if (elapsed > 82) {
      ctx.font = "bold 34px system-ui"; ctx.fillStyle = dark ? "#f5d88d" : "#654d9a";
      ctx.textAlign = "right"; ctx.fillText(t`🎓 Arrivo`, W - 40, 280);
    }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    if (state === "closed") return;
    const previousElapsed = elapsed;
    tick(dt); render(previousElapsed); requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") pause(); lastFrame = performance.now(); });
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") { event.preventDefault(); if (state === "playing") flap(); else if (state === "ready") reset(); }
    if (event.code === "KeyP" || event.code === "Escape") { event.preventDefault(); pause(); }
  });
  canvas.addEventListener("pointerdown", (event) => { event.preventDefault(); flap(); });
  soundButton.addEventListener("click", () => { setSound(!soundEnabled, true); if (soundEnabled) effect("doubleChirp"); });
  document.getElementById("close").addEventListener("click", close);
  show(t`Una piccola pausa`, `<p>${t`Vola con Plume, raccogli dispense, test e obiettivi. Puoi fermarti quando vuoi.`}</p><p><strong>${t`Spazio, clic o tocco`}</strong>${t` per salire.`}</p>`, [
    { label: t`Inizia`, primary: true, onClick: reset }, { label: t`Torna a studiare`, onClick: close },
  ]);
  requestAnimationFrame(frame);
})();
