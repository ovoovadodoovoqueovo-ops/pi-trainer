(() => {
  const PI = window.PI_DECIMALS || '';
  const audio = window.piAudio;

  // Estado do jogo
  // practiceMode: 'challenge' (1ª casa, vale recorde) | 'training' (casa livre, não vale recorde)
  let practiceMode = 'challenge';
  let trainingStartCasa = parseInt(localStorage.getItem('pi_trainer_start_casa') || '0', 10) || 0;

  let bestScore = parseInt(localStorage.getItem('pi_trainer_best') || '0', 10) || 0;
  let bestTimeMs = parseInt(localStorage.getItem('pi_trainer_best_time') || '0', 10) || 0;

  // Se ainda não tinha escolhido uma casa de treino, sugere logo após o recorde (ou casa 11)
  if (trainingStartCasa < 1 || trainingStartCasa > PI.length) {
    trainingStartCasa = bestScore > 0 && bestScore < PI.length ? bestScore + 1 : 11;
  }

  let startIndex = 0;   // Índice 0-based de onde a tentativa atual começa
  let currentIndex = 0; // Índice 0-based da próxima casa a digitar

  // Cronômetro
  let timerRunning = false;
  let timerStartPerf = 0;
  let accumulatedMs = 0;
  let timerIntervalId = null;

  let activeTab = 'practice'; // 'practice' | 'cheat'
  let cheatLimit = 100;
  let rowPlaybackTimer = null;
  let activePlayBtn = null;

  // Elementos DOM
  const tabPractice = document.getElementById('tab-practice');
  const tabCheat = document.getElementById('tab-cheat');
  const panelPractice = document.getElementById('panel-practice');
  const panelCheat = document.getElementById('panel-cheat');
  const btnSoundMode = document.getElementById('btn-sound-mode');
  const btnSound = document.getElementById('btn-sound');
  const btnReset = document.getElementById('btn-reset');

  const btnModeChallenge = document.getElementById('mode-challenge');
  const btnModeTraining = document.getElementById('mode-training');
  const trainingControlsEl = document.getElementById('training-controls');
  const startPosInput = document.getElementById('start-pos-input');
  const btnStepDown = document.getElementById('btn-step-down');
  const btnStepUp = document.getElementById('btn-step-up');
  const btnJumpRecord = document.getElementById('btn-jump-record');

  const scoreLabelEl = document.getElementById('score-label');
  const currentScoreEl = document.getElementById('current-score');
  const timerCardEl = document.getElementById('timer-card');
  const timerDisplayEl = document.getElementById('timer-display');
  const bestScoreEl = document.getElementById('best-score');
  const bestTimeEl = document.getElementById('best-time');
  const bestCardEl = document.getElementById('best-card');

  const sequenceBoxEl = document.getElementById('sequence-box');
  const digitsTrackEl = document.getElementById('digits-track');
  const piPrefixEl = document.getElementById('pi-prefix');
  const contextDigitsEl = document.getElementById('context-digits');
  const typedDigitsEl = document.getElementById('typed-digits');
  const nextPosLabelEl = document.getElementById('next-position-label');
  const ruleBadgeEl = document.getElementById('rule-badge');
  const feedbackBannerEl = document.getElementById('feedback-banner');

  const colorLegendEl = document.getElementById('color-legend');
  const cheatRowsEl = document.getElementById('cheat-rows');
  const limitBtns = document.querySelectorAll('.limit-btn');
  const numpadGridEl = document.getElementById('numpad-grid');
  const numKeys = document.querySelectorAll('.num-key[data-digit]');
  const padSizeBtns = document.querySelectorAll('[data-pad-size]');
  const padAlignBtns = document.querySelectorAll('[data-pad-align]');

  // Ergonomia do teclado (no celular inicia compacto 'md' por padrão; no PC 'lg')
  const defaultPadSize = window.innerWidth <= 600 ? 'md' : 'lg';
  let padSize = localStorage.getItem('pi_trainer_pad_size') || defaultPadSize;
  let padAlign = localStorage.getItem('pi_trainer_pad_align') || 'center';

  function applyPadErgonomics() {
    if (!numpadGridEl) return;
    numpadGridEl.classList.remove('size-sm', 'size-md', 'size-lg', 'align-left', 'align-center', 'align-right');
    numpadGridEl.classList.add(`size-${padSize}`, `align-${padAlign}`);

    padSizeBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.padSize === padSize);
    });
    padAlignBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.padAlign === padAlign);
    });
  }

  padSizeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      padSize = btn.dataset.padSize;
      localStorage.setItem('pi_trainer_pad_size', padSize);
      applyPadErgonomics();
      btn.blur();
    });
  });

  padAlignBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      padAlign = btn.dataset.padAlign;
      localStorage.setItem('pi_trainer_pad_align', padAlign);
      applyPadErgonomics();
      btn.blur();
    });
  });

  // ================= CRONÔMETRO =================

  function formatStopwatch(ms) {
    const safeMs = Math.max(0, ms);
    const totalTenths = Math.floor(safeMs / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }

  function formatShortTime(ms) {
    if (!ms || ms <= 0) return '';
    const totalTenths = Math.floor(ms / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    if (totalSeconds < 60) {
      return `${totalSeconds}.${tenths}s`;
    }
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    return `${minutes}m${String(seconds).padStart(2, '0')}.${tenths}s`;
  }

  function getElapsedMs() {
    if (!timerRunning) return accumulatedMs;
    return accumulatedMs + (performance.now() - timerStartPerf);
  }

  function renderTimer() {
    timerDisplayEl.textContent = formatStopwatch(getElapsedMs());
  }

  function startTimer() {
    if (timerRunning) return;
    timerRunning = true;
    timerStartPerf = performance.now();
    timerCardEl.classList.add('running');
    clearInterval(timerIntervalId);
    timerIntervalId = setInterval(renderTimer, 50);
  }

  function pauseTimer() {
    if (!timerRunning) return;
    accumulatedMs += performance.now() - timerStartPerf;
    timerRunning = false;
    timerCardEl.classList.remove('running');
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    renderTimer();
  }

  function resetTimer() {
    timerRunning = false;
    accumulatedMs = 0;
    timerStartPerf = 0;
    timerCardEl.classList.remove('running');
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    timerDisplayEl.textContent = '00:00.0';
  }

  // ================= SOM E TIMBRES (VARIADOS vs CLÁSSICO) =================

  function syncSoundControls() {
    btnSound.textContent = audio.muted ? '🔇' : '🔊';
    btnSound.title = audio.muted ? 'Som desativado (clique para ativar)' : 'Som ativado (clique para silenciar)';

    const isClassic = audio.soundMode === 'classic';
    btnSoundMode.textContent = isClassic ? '🎹 Notas' : '🎛️ Variados';
    btnSoundMode.classList.toggle('classic', isClassic);
    btnSoundMode.title = isClassic
      ? 'Usando Notas Clássicas (clique para mudar para Sons Variados)'
      : 'Usando Sons Variados (clique para voltar às Notas Clássicas)';

    // Atualiza rótulo em cada tecla do teclado numérico
    numKeys.forEach((btn) => {
      const d = btn.dataset.digit;
      const noteEl = btn.querySelector('.key-note');
      if (noteEl) {
        noteEl.textContent = audio.getNoteInfo(d).label;
      }
    });

    buildColorLegend();
  }

  btnSound.addEventListener('click', () => {
    audio.toggleMute();
    syncSoundControls();
    if (!audio.muted) {
      audio.playDigit('1');
    }
  });

  btnSoundMode.addEventListener('click', () => {
    audio.toggleSoundMode();
    syncSoundControls();
    if (!audio.muted) {
      audio.playDigit('1');
    }
  });

  // ================= MODO DESAFIO vs MODO TREINO LIVRE =================

  function clampCasa(val) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n) || n < 1) return 1;
    if (n > PI.length) return PI.length;
    return n;
  }

  function renderLeadInContext() {
    if (startIndex === 0) {
      piPrefixEl.classList.remove('hidden');
      contextDigitsEl.classList.add('hidden');
      contextDigitsEl.innerHTML = '';
      return;
    }

    // Mostra até 5 casas imediatamente anteriores à casa inicial escolhida para dar contexto
    const ctxStart = Math.max(0, startIndex - 5);
    piPrefixEl.classList.toggle('hidden', ctxStart > 0);
    contextDigitsEl.classList.remove('hidden');
    contextDigitsEl.innerHTML = '';

    if (ctxStart > 0) {
      const dots = document.createElement('span');
      dots.className = 'context-ellipsis';
      dots.textContent = '…';
      contextDigitsEl.appendChild(dots);
    }

    for (let i = ctxStart; i < startIndex; i++) {
      const d = PI[i];
      const chip = document.createElement('span');
      chip.className = `context-chip d-${d}`;
      chip.textContent = d;
      chip.title = `${i + 1}ª casa decimal: ${d}`;
      contextDigitsEl.appendChild(chip);
    }
  }

  function applyPracticeMode(mode, customCasa) {
    practiceMode = mode === 'training' ? 'training' : 'challenge';

    if (customCasa !== undefined) {
      trainingStartCasa = clampCasa(customCasa);
      localStorage.setItem('pi_trainer_start_casa', String(trainingStartCasa));
    }

    startPosInput.value = String(trainingStartCasa);

    const isTraining = practiceMode === 'training';
    startIndex = isTraining ? trainingStartCasa - 1 : 0;

    btnModeChallenge.classList.toggle('active', !isTraining);
    btnModeTraining.classList.toggle('active', isTraining);
    trainingControlsEl.classList.toggle('hidden', !isTraining);
    sequenceBoxEl.classList.toggle('training-active', isTraining);
    bestCardEl.classList.toggle('training-locked', isTraining);
    ruleBadgeEl.classList.toggle('training', isTraining);

    if (isTraining) {
      ruleBadgeEl.textContent = `🎯 Sem recorde • Volta p/ ${trainingStartCasa}ª`;
      ruleBadgeEl.title = `Modo treino: não altera seu recorde e, ao errar, volta para a ${trainingStartCasa}ª casa`;
    } else {
      ruleBadgeEl.textContent = '⚡ Reinicia ao errar';
      ruleBadgeEl.title = 'Modo desafio: vale recorde e, ao errar, volta para a 1ª casa';
    }

    syncJumpRecordButton();
    resetSequence(true);
  }

  function syncJumpRecordButton() {
    if (bestScore > 0 && bestScore < PI.length) {
      const targetCasa = bestScore + 1;
      btnJumpRecord.textContent = `Ir p/ ${targetCasa}ª (após recorde)`;
      btnJumpRecord.classList.remove('hidden');
    } else {
      btnJumpRecord.classList.add('hidden');
    }
  }

  btnModeChallenge.addEventListener('click', () => applyPracticeMode('challenge'));
  btnModeTraining.addEventListener('click', () => applyPracticeMode('training'));

  btnStepDown.addEventListener('click', () => {
    applyPracticeMode('training', Math.max(1, trainingStartCasa - 5));
  });

  btnStepUp.addEventListener('click', () => {
    applyPracticeMode('training', Math.min(PI.length, trainingStartCasa + 5));
  });

  btnJumpRecord.addEventListener('click', () => {
    if (bestScore > 0 && bestScore < PI.length) {
      applyPracticeMode('training', bestScore + 1);
    }
  });

  startPosInput.addEventListener('change', () => {
    applyPracticeMode('training', startPosInput.value);
  });

  startPosInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyPracticeMode('training', startPosInput.value);
      startPosInput.blur();
    }
  });

  // ================= ABAS (PRATICAR vs COLINHA) =================

  function switchTab(tab) {
    stopRowPlayback();
    activeTab = tab;
    const isPractice = tab === 'practice';

    if (!isPractice && timerRunning) {
      pauseTimer();
    } else if (isPractice && currentIndex > startIndex && !timerRunning) {
      startTimer();
    }

    tabPractice.classList.toggle('active', isPractice);
    tabPractice.setAttribute('aria-selected', String(isPractice));
    panelPractice.classList.toggle('active', isPractice);
    panelPractice.hidden = !isPractice;

    tabCheat.classList.toggle('active', !isPractice);
    tabCheat.setAttribute('aria-selected', String(!isPractice));
    panelCheat.classList.toggle('active', !isPractice);
    panelCheat.hidden = isPractice;

    if (!isPractice) {
      renderCheatSheet();
    }
  }

  tabPractice.addEventListener('click', () => switchTab('practice'));
  tabCheat.addEventListener('click', () => switchTab('cheat'));

  // ================= JOGO E VISOR =================

  function updateHeaderStats() {
    const typedCount = currentIndex - startIndex;
    currentScoreEl.textContent = String(typedCount);
    bestScoreEl.textContent = String(bestScore);

    const isTraining = practiceMode === 'training';
    scoreLabelEl.textContent = isTraining ? 'Acertos' : 'Casas';

    if (isTraining) {
      bestTimeEl.textContent = '🔒 Sem recorde';
      if (typedCount === 0) {
        nextPosLabelEl.textContent = `Treino: digite a ${startIndex + 1}ª casa decimal`;
      } else {
        nextPosLabelEl.textContent = `Treino: próxima é a ${currentIndex + 1}ª casa`;
      }
    } else {
      bestTimeEl.textContent = bestScore > 0 && bestTimeMs > 0 ? `⏱ ${formatShortTime(bestTimeMs)}` : '';
      if (typedCount === 0) {
        nextPosLabelEl.textContent = 'Digite a 1ª casa após 3,';
      } else {
        nextPosLabelEl.textContent = `Próxima: ${currentIndex + 1}ª casa decimal`;
      }
    }
  }

  function appendTypedChip(digit, indexZeroBased) {
    const MAX_VISIBLE = 55;
    const posOneBased = indexZeroBased + 1;

    const chip = document.createElement('span');
    chip.className = `digit-chip d-${digit}` + (posOneBased % 5 === 0 ? ' group-end' : '');
    chip.textContent = digit;
    chip.title = `${posOneBased}ª casa`;
    typedDigitsEl.appendChild(chip);

    while (typedDigitsEl.children.length > MAX_VISIBLE) {
      typedDigitsEl.removeChild(typedDigitsEl.firstChild);
    }

    requestAnimationFrame(() => {
      digitsTrackEl.scrollLeft = digitsTrackEl.scrollWidth;
    });
  }

  function showBanner(html, type = 'error') {
    feedbackBannerEl.innerHTML = `<span>${html}</span>`;
    feedbackBannerEl.classList.remove('hidden', 'info');
    if (type === 'info') {
      feedbackBannerEl.classList.add('info');
    }
  }

  function hideBanner() {
    feedbackBannerEl.classList.add('hidden');
  }

  function triggerErrorFlash() {
    sequenceBoxEl.classList.remove('error-flash');
    void sequenceBoxEl.offsetWidth;
    sequenceBoxEl.classList.add('error-flash');
  }

  function resetSequence(clearBanner = false) {
    currentIndex = startIndex;
    typedDigitsEl.innerHTML = '';
    bestCardEl.classList.remove('new-record');
    renderLeadInContext();
    resetTimer();
    if (clearBanner) {
      hideBanner();
    }
    updateHeaderStats();
  }

  function handleDigitInput(digit) {
    if (activeTab !== 'practice') {
      audio.playDigit(digit);
      return;
    }

    const expected = PI[currentIndex];
    if (!expected) return;

    const isTraining = practiceMode === 'training';

    if (digit === expected) {
      if (currentIndex === startIndex) {
        resetTimer();
        startTimer();
      } else if (!timerRunning) {
        startTimer();
      }

      audio.playDigit(digit);
      hideBanner();
      appendTypedChip(digit, currentIndex);
      currentIndex += 1;

      const nowElapsed = Math.max(100, Math.round(getElapsedMs()));

      // Só atualiza recorde no modo Desafio (começando da 1ª casa)
      if (!isTraining) {
        if (currentIndex > bestScore || (currentIndex === bestScore && (bestTimeMs === 0 || nowElapsed < bestTimeMs))) {
          bestScore = currentIndex;
          bestTimeMs = nowElapsed;
          localStorage.setItem('pi_trainer_best', String(bestScore));
          localStorage.setItem('pi_trainer_best_time', String(bestTimeMs));
          bestCardEl.classList.add('new-record');
          syncJumpRecordButton();
        }
      }

      updateHeaderStats();

      if (currentIndex >= PI.length) {
        pauseTimer();
        showBanner(
          `🎉 Você chegou à 1.000ª casa decimal de Pi em <strong>${formatStopwatch(nowElapsed)}</strong>!`,
          'info'
        );
      }
    } else {
      const failedPosition = currentIndex + 1;
      const typedSoFar = currentIndex - startIndex;
      const attemptMs = getElapsedMs();
      const timeTag = typedSoFar > 0 ? ` (⏱ ${formatShortTime(attemptMs)})` : '';
      const resetTargetText = isTraining ? `voltou p/ ${startIndex + 1}ª casa!` : 'voltou ao início!';

      audio.playError();
      triggerErrorFlash();

      showBanner(
        `❌ Errou na <strong>${failedPosition}ª casa</strong>${timeTag}! Digitou ` +
        `<span class="inline-chip d-${digit}">${digit}</span>, mas era ` +
        `<span class="inline-chip d-${expected}">${expected}</span> — ${resetTargetText}`
      );

      resetSequence(false);
    }
  }

  function flashKeyVisual(el) {
    if (!el) return;
    el.classList.add('pressed');
    clearTimeout(el._pressTimer);
    el._pressTimer = setTimeout(() => {
      el.classList.remove('pressed');
    }, 110);
  }

  numKeys.forEach((btn) => {
    const digit = btn.dataset.digit;

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (document.activeElement === startPosInput) {
        startPosInput.blur();
      }
      flashKeyVisual(btn);
      handleDigitInput(digit);
    });

    btn.addEventListener('keydown', (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        flashKeyVisual(btn);
        handleDigitInput(digit);
      }
    });
  });

  btnReset.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    flashKeyVisual(btnReset);
    resetSequence(true);
  });

  // Teclado físico do computador (ignora quando estiver editando o campo "Começar da casa")
  const NUMPAD_OFF_KEYS = new Set([
    'Insert', 'End', 'ArrowDown', 'PageDown',
    'ArrowLeft', 'Clear', 'ArrowRight',
    'Home', 'ArrowUp', 'PageUp'
  ]);

  function isEditingInput(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  }

  window.addEventListener('keydown', (e) => {
    if (isEditingInput(e.target)) return;
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;

    if (e.key >= '0' && e.key <= '9') {
      e.preventDefault();
      const keyBtn = document.querySelector(`.num-key[data-digit="${e.key}"]`);
      if (keyBtn) keyBtn.classList.add('pressed');
      handleDigitInput(e.key);
      return;
    }

    if (
      activeTab === 'practice' &&
      (e.key === 'Escape' || e.key === 'Enter' || e.key === 'Delete' || e.code === 'NumpadDecimal')
    ) {
      e.preventDefault();
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      flashKeyVisual(btnReset);
      resetSequence(true);
      return;
    }

    if (e.location === 3 && NUMPAD_OFF_KEYS.has(e.key)) {
      showBanner('💡 Dica: ative a tecla <strong>Num Lock</strong> para digitar com o teclado numérico físico!', 'info');
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key >= '0' && e.key <= '9') {
      const keyBtn = document.querySelector(`.num-key[data-digit="${e.key}"]`);
      if (keyBtn) keyBtn.classList.remove('pressed');
    }
  });

  // ================= ABA COLINHA (REFERÊNCIA COLORIDA) =================

  function buildColorLegend() {
    colorLegendEl.innerHTML = '';
    for (let d = 0; d <= 9; d++) {
      const str = String(d);
      const info = audio.getNoteInfo(str);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `legend-item d-${str}`;
      item.title = `Ouvir som do número ${str} (${info.label})`;
      item.innerHTML = `
        <span class="legend-digit">${str}</span>
        <span class="legend-note">${info.label}</span>
      `;
      item.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.playDigit(str);
      });
      colorLegendEl.appendChild(item);
    }
  }

  function stopRowPlayback() {
    if (rowPlaybackTimer) {
      clearInterval(rowPlaybackTimer);
      rowPlaybackTimer = null;
    }
    document.querySelectorAll('.cheat-digit.playing').forEach((el) => el.classList.remove('playing'));
    if (activePlayBtn) {
      activePlayBtn.classList.remove('playing');
      activePlayBtn.textContent = '▶';
      activePlayBtn = null;
    }
  }

  function playCheatRow(rowEl, btnEl) {
    const wasSameBtn = activePlayBtn === btnEl;
    stopRowPlayback();
    if (wasSameBtn) return;

    const digitButtons = Array.from(rowEl.querySelectorAll('.cheat-digit'));
    if (!digitButtons.length) return;

    activePlayBtn = btnEl;
    btnEl.classList.add('playing');
    btnEl.textContent = '■';

    let step = 0;
    const tick = () => {
      digitButtons.forEach((b) => b.classList.remove('playing'));
      if (step >= digitButtons.length) {
        stopRowPlayback();
        return;
      }
      const target = digitButtons[step];
      target.classList.add('playing');
      audio.playDigit(target.dataset.digit);
      step += 1;
    };

    tick();
    rowPlaybackTimer = setInterval(tick, 250);
  }

  function renderCheatSheet() {
    stopRowPlayback();
    const fragment = document.createDocumentFragment();
    const total = Math.min(cheatLimit, PI.length);

    for (let rowStart = 0; rowStart < total; rowStart += 10) {
      const rowEnd = Math.min(rowStart + 10, total);
      const startCasa = rowStart + 1;
      const rowEl = document.createElement('div');
      rowEl.className = 'cheat-row';

      const idxEl = document.createElement('span');
      idxEl.className = 'row-index';
      idxEl.textContent = `${startCasa}–${rowEnd}`;

      const blocksEl = document.createElement('div');
      blocksEl.className = 'row-blocks';

      for (let b = 0; b < 2; b++) {
        const blockStart = rowStart + b * 5;
        if (blockStart >= rowEnd) break;
        const blockEnd = Math.min(blockStart + 5, rowEnd);

        const blockEl = document.createElement('div');
        blockEl.className = 'digit-block';

        for (let i = blockStart; i < blockEnd; i++) {
          const d = PI[i];
          const pos = i + 1;
          const info = audio.getNoteInfo(d);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cheat-digit d-${d}` + (bestScore > 0 && pos === bestScore ? ' record-mark' : '');
          btn.dataset.digit = d;
          btn.textContent = d;
          btn.title = `${pos}ª casa decimal: ${d} (${info.label})` + (pos === bestScore ? ' — Seu recorde atual!' : '');

          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            stopRowPlayback();
            audio.playDigit(d);
            btn.classList.add('playing');
            setTimeout(() => btn.classList.remove('playing'), 180);
          });

          blockEl.appendChild(btn);
        }

        blocksEl.appendChild(blockEl);
      }

      const actionsEl = document.createElement('div');
      actionsEl.className = 'row-actions';

      const trainBtn = document.createElement('button');
      trainBtn.type = 'button';
      trainBtn.className = 'train-row-btn';
      trainBtn.title = `Treinar sem recorde começando da ${startCasa}ª casa`;
      trainBtn.textContent = '🎯';
      trainBtn.addEventListener('click', () => {
        applyPracticeMode('training', startCasa);
        switchTab('practice');
      });

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'play-row-btn';
      playBtn.title = `Ouvir sequência das casas ${startCasa} a ${rowEnd}`;
      playBtn.textContent = '▶';
      playBtn.addEventListener('click', () => playCheatRow(rowEl, playBtn));

      actionsEl.appendChild(trainBtn);
      actionsEl.appendChild(playBtn);

      rowEl.appendChild(idxEl);
      rowEl.appendChild(blocksEl);
      rowEl.appendChild(actionsEl);
      fragment.appendChild(rowEl);
    }

    cheatRowsEl.innerHTML = '';
    cheatRowsEl.appendChild(fragment);
  }

  limitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      limitBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      cheatLimit = parseInt(btn.dataset.limit, 10) || 100;
      renderCheatSheet();
    });
  });

  // Inicialização
  applyPadErgonomics();
  syncSoundControls();
  applyPracticeMode('challenge');

  // Registra e atualiza Service Worker automaticamente
  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }
})();
