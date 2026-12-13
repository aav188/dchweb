(function() {
  const practice = JSON.parse(document.getElementById('practice-data').textContent);
  const requestedSection = new URLSearchParams(location.search).get('apartado');
  const sections = practice.sections;
  const sectionId = sections && Object.hasOwn(sections, requestedSection)
    ? requestedSection
    : Object.keys(sections || {})[0];
  const section = sections && sections[sectionId];
  const {QUESTIONS, FLASHCARDS, GAPS} = section || practice;

  if (section) {
    const heading = document.getElementById('practice-heading');
    heading.textContent = section.title;
    document.title = section.title + ' · Práctica | Curso IPO';
    heading.nextElementSibling.textContent = 'Test, flashcards y huecos de este apartado.';
    document.getElementById('practice-counts').textContent =
      QUESTIONS.length + ' preg • ' + FLASHCARDS.length + ' tarj • ' + GAPS.length + ' text';

    for (const [mode, items] of [['quiz', QUESTIONS], ['cards', FLASHCARDS], ['gaps', GAPS]]) {
      const label = document.querySelector('#tab-' + mode + ' span:last-child');
      label.textContent = label.textContent.replace(/\(\d+\)/, '(' + items.length + ')');
    }
    const lesson = document.querySelector('main a[href]').getAttribute('href');
    for (const link of document.querySelectorAll('a[href]')) {
      if (link.getAttribute('href') === lesson) link.hash = sectionId;
    }
  }

  let currentMode = 'quiz';
  let activeKeyHandler = null;

  const appEl = document.getElementById('interactive-app');
  const hintEl = document.getElementById('shortcuts-hint');

  const shuffle = arr => {
    const a = [...arr];
    for(let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const norm = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  document.addEventListener('keydown', e => {
    if (activeKeyHandler && e.target.tagName !== 'INPUT') {
      activeKeyHandler(e);
    }
  });

  window.switchMode = function(mode) {
    currentMode = mode;
    ['quiz', 'cards', 'gaps'].forEach(m => {
      const btn = document.getElementById(`tab-${m}`);
      if (!btn) return;
      btn.setAttribute('aria-selected', m === mode ? 'true' : 'false');
      if (m === mode) {
        btn.className = "flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-label-md text-label-md transition-all duration-150 bg-primary-container text-on-primary-container shadow-sm font-semibold";
      } else {
        btn.className = "flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-label-md text-label-md transition-all duration-150 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest";
      }
    });

    if (mode === 'quiz') {
      hintEl.textContent = '[1-4] Responder · [Enter] Siguiente';
      renderQuiz();
    } else if (mode === 'cards') {
      hintEl.textContent = '[Espacio] Girar · [← →] Moverte · [S] Sabida';
      renderCards();
    } else if (mode === 'gaps') {
      hintEl.textContent = '[Enter] Siguiente hueco o Validar';
      renderGaps();
    }
  };

  /* ================== QUIZ MODE ================== */
  function renderQuiz() {
    activeKeyHandler = null;
    appEl.innerHTML = '';

    const deck = shuffle(QUESTIONS).map(q => {
      const order = shuffle(q.options.map((_, i) => i));
      return {
        ...q,
        shuffledOpts: order.map(i => q.options[i]),
        correctIdx: order.indexOf(q.a)
      };
    });

    let currentIdx = 0;
    let hits = 0;
    let answered = false;
    const wrong = [];

    function renderStep() {
      appEl.innerHTML = '';
      answered = false;

      if (currentIdx >= deck.length) {
        renderQuizEnd();
        return;
      }

      const q = deck[currentIdx];
      const progressPct = ((currentIdx) / deck.length) * 100;

      const container = document.createElement('div');
      container.className = 'bg-surface-container-lowest rounded-2xl p-space-md md:p-space-lg shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] flex flex-col gap-space-md';

      // Meta & Bar
      const meta = document.createElement('div');
      meta.className = 'flex items-center justify-between font-code-inline text-code-inline text-on-surface-variant';
      meta.innerHTML = `
        <span class="font-medium text-primary">Pregunta ${currentIdx + 1} de ${deck.length}</span>
        <span class="bg-surface-container-high px-2 py-0.5 rounded text-on-surface font-semibold">Aciertos: ${hits}</span>
      `;

      const barWrap = document.createElement('div');
      barWrap.className = 'w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden';
      barWrap.innerHTML = `<div class="h-full bg-primary-container transition-all duration-300 rounded-full" style="width: ${progressPct}%"></div>`;

      // Question
      const qText = document.createElement('h2');
      qText.className = 'font-headline-md text-headline-md text-on-surface tracking-tight leading-snug';
      qText.textContent = q.q;

      // Options
      const optionsBox = document.createElement('div');
      optionsBox.className = 'grid grid-cols-1 gap-2.5';

      q.shuffledOpts.forEach((optText, k) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'group flex items-start gap-3 w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface text-left transition-all font-body-md text-body-md cursor-pointer';
        btn.innerHTML = `
          <span class="w-6 h-6 rounded-lg bg-surface-container-lowest font-code-inline text-code-inline font-semibold text-on-surface-variant flex items-center justify-center shrink-0 group-hover:bg-primary-container group-hover:text-on-primary-container transition-colors shadow-sm">${k + 1}</span>
          <span class="leading-snug pt-0.5">${optText}</span>
        `;
        btn.onclick = () => pick(k);
        optionsBox.appendChild(btn);
      });

      const fbBox = document.createElement('div');
      fbBox.setAttribute('role', 'status');
      fbBox.setAttribute('aria-live', 'polite');
      const actionRow = document.createElement('div');
      actionRow.className = 'flex justify-end items-center gap-space-sm pt-2';

      container.appendChild(meta);
      container.appendChild(barWrap);
      container.appendChild(qText);
      container.appendChild(optionsBox);
      container.appendChild(fbBox);
      container.appendChild(actionRow);

      appEl.appendChild(container);

      function pick(k) {
        if (answered) return;
        answered = true;

        const btns = Array.from(optionsBox.children);
        btns.forEach(b => {
          b.disabled = true;
          b.classList.remove('hover:bg-surface-container-high', 'cursor-pointer');
          b.classList.add('cursor-default');
        });

        const isGood = k === q.correctIdx;
        if (isGood) {
          hits++;
          btns[k].className = 'flex items-start gap-3 w-full p-3.5 rounded-xl bg-surface-container-high text-on-surface text-left transition-all font-body-md text-body-md shadow-sm';
          btns[k].querySelector('span').className = 'w-6 h-6 rounded-lg bg-primary-container text-on-primary-container font-code-inline text-code-inline font-bold flex items-center justify-center shrink-0 shadow-sm';
        } else {
          wrong.push(q);
          btns[k].className = 'flex items-start gap-3 w-full p-3.5 rounded-xl bg-error-container text-on-error-container text-left transition-all font-body-md text-body-md';
          btns[k].querySelector('span').className = 'w-6 h-6 rounded-lg bg-error text-on-error font-code-inline text-code-inline font-bold flex items-center justify-center shrink-0';
          
          btns[q.correctIdx].className = 'flex items-start gap-3 w-full p-3.5 rounded-xl bg-surface-container-high text-on-surface text-left font-body-md text-body-md shadow-sm';
          btns[q.correctIdx].querySelector('span').className = 'w-6 h-6 rounded-lg bg-primary-container text-on-primary-container font-code-inline text-code-inline font-bold flex items-center justify-center shrink-0';
        }

        fbBox.className = `p-4 rounded-xl font-body-sm text-body-sm leading-relaxed ${isGood ? 'bg-surface-container-high text-on-surface' : 'bg-surface-container-high text-on-surface'}`;
        fbBox.innerHTML = `
          <div class="flex items-center gap-1.5 font-headline-sm text-headline-sm ${isGood ? 'text-primary' : 'text-error'} mb-1">
            <span class="material-symbols-outlined text-[20px]">${isGood ? 'check_circle' : 'cancel'}</span>
            <span>${isGood ? '¡Correcto!' : 'Respuesta incorrecta'}</span>
          </div>
          <div class="text-on-surface-variant font-body-sm text-body-sm">${q.exp}</div>
        `;

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'px-5 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container font-label-md text-label-md transition-all shadow-sm active:scale-95 flex items-center gap-1.5';
        nextBtn.innerHTML = `
          <span>${currentIdx + 1 < deck.length ? 'Siguiente pregunta' : 'Ver resultado'}</span>
          <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
        `;
        nextBtn.onclick = () => {
          currentIdx++;
          renderStep();
        };

        actionRow.appendChild(nextBtn);
        nextBtn.focus();
      }

      activeKeyHandler = e => {
        const num = parseInt(e.key, 10);
        if (!answered && num >= 1 && num <= q.shuffledOpts.length) {
          pick(num - 1);
        } else if (answered && e.key === 'Enter') {
          e.preventDefault();
          currentIdx++;
          renderStep();
        }
      };
    }

    function renderQuizEnd() {
      activeKeyHandler = e => {
        if (e.key === 'Enter') renderQuiz();
      };

      const score = ((hits / deck.length) * 10).toFixed(1).replace('.0', '');
      try {
        const pageKey = (location.pathname.split('/').pop() || 'practica') + (sectionId ? '#' + sectionId : '');
        const scores = JSON.parse(localStorage.getItem('ipo_quiz_scores') || '{}') || {};
        const prev = scores[pageKey];
        const numScore = parseFloat(score);
        if (!prev || numScore >= prev.score) {
          scores[pageKey] = { score: numScore, hits, total: deck.length, date: Date.now() };
          localStorage.setItem('ipo_quiz_scores', JSON.stringify(scores));
          if (window.IPO && window.IPO.save) window.IPO.save();
        }
      } catch (e) {}
      let feedbackMsg = 'Toca repasar el tema.';
      if (hits === deck.length) feedbackMsg = '¡Perfecto! Dominas todo el temario a la perfección.';
      else if (hits / deck.length >= 0.7) feedbackMsg = '¡Muy bien! Un gran resultado, repasa los fallos puntuales.';
      else if (hits / deck.length >= 0.5) feedbackMsg = 'Aprobado, pero conviene revisar los conceptos del modelo.';

      const card = document.createElement('div');
      card.className = 'bg-surface-container-lowest rounded-2xl p-space-lg shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] flex flex-col items-center text-center gap-space-md';

      card.innerHTML = `
        <div class="w-16 h-16 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-3xl font-bold shadow-sm">
          ${score}
        </div>
        <div class="flex flex-col">
          <span class="font-headline-lg text-headline-lg text-on-surface">Puntuación: ${score} / 10</span>
          <span class="font-label-md text-label-md text-outline mt-0.5">${hits} de ${deck.length} preguntas acertadas</span>
          <p class="font-body-md text-body-md text-on-surface-variant font-medium mt-2 max-w-md">${feedbackMsg}</p>
        </div>
      `;

      if (wrong.length > 0) {
        const reviewBox = document.createElement('div');
        reviewBox.className = 'w-full text-left bg-surface-container-low rounded-xl p-space-md mt-2 flex flex-col gap-2.5';
        reviewBox.innerHTML = `<span class="font-headline-sm text-headline-sm text-on-surface">Repaso de preguntas falladas (${wrong.length}):</span>`;

        wrong.forEach(w => {
          const item = document.createElement('div');
          item.className = 'bg-surface-container-lowest p-3 rounded-lg text-left shadow-sm flex flex-col gap-1';
          item.innerHTML = `
            <span class="font-label-md text-label-md text-on-surface font-semibold">${w.q}</span>
            <span class="font-body-sm text-body-sm text-primary flex items-center gap-1">
              <span class="material-symbols-outlined text-[16px]">check</span> Solución: ${w.options[w.a]}
            </span>
          `;
          reviewBox.appendChild(item);
        });

        card.appendChild(reviewBox);
      }

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'px-6 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container font-label-md text-label-md shadow-sm transition-all mt-2 flex items-center gap-2';
      retryBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">replay</span><span>Volver a jugar</span>`;
      retryBtn.onclick = () => renderQuiz();

      card.appendChild(retryBtn);
      appEl.appendChild(card);
    }

    renderStep();
  }

  /* ================== FLASHCARDS MODE ================== */
  function renderCards() {
    let deck = FLASHCARDS.map((c, idx) => ({ ...c, originalIdx: idx }));
    let currentIdx = 0;
    const knownSet = new Set();

    function showCard() {
      appEl.innerHTML = '';

      if (deck.length === 0) {
        activeKeyHandler = null;
        const completeCard = document.createElement('div');
        completeCard.className = 'bg-surface-container-lowest rounded-2xl p-space-lg shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] flex flex-col items-center text-center gap-space-md';
        const topicTitle = (section && section.title) || (document.getElementById('practice-heading') && document.getElementById('practice-heading').textContent.trim()) || 'este apartado';
        completeCard.innerHTML = `
          <div class="w-16 h-16 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shadow-sm">
            <span class="material-symbols-outlined text-[36px]">done_all</span>
          </div>
          <h2 class="font-headline-lg text-headline-lg text-on-surface">¡Todas aprendidas!</h2>
          <p class="font-body-md text-body-md text-on-surface-variant max-w-md">Has marcado las ${FLASHCARDS.length} tarjetas conceptuales de «${topicTitle}» como sabidas.</p>
          <button type="button" id="restart-cards-btn" class="px-5 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container font-label-md text-label-md shadow-sm transition-all flex items-center gap-2 mt-2">
            <span class="material-symbols-outlined text-[18px]">refresh</span>
            <span>Reiniciar baraja</span>
          </button>
        `;
        completeCard.querySelector('#restart-cards-btn').onclick = () => renderCards();
        appEl.appendChild(completeCard);
        return;
      }

      currentIdx = (currentIdx + deck.length) % deck.length;
      const c = deck[currentIdx];

      const wrap = document.createElement('div');
      wrap.className = 'flex flex-col gap-space-md';

      // Meta
      const meta = document.createElement('div');
      meta.className = 'flex items-center justify-between font-code-inline text-code-inline text-on-surface-variant';
      meta.innerHTML = `
        <span class="font-medium text-primary">Tarjeta ${currentIdx + 1} de ${deck.length}</span>
        <span class="bg-surface-container-high px-2.5 py-0.5 rounded-full text-on-surface font-semibold">Sabidas: ${knownSet.size} / ${FLASHCARDS.length}</span>
      `;

      // 3D Card Container
      const scene = document.createElement('div');
      scene.className = 'w-full h-72 [perspective:1200px] cursor-pointer select-none rounded-2xl';
      scene.setAttribute('role', 'button');
      scene.setAttribute('tabindex', '0');
      scene.setAttribute('aria-pressed', 'false');
      scene.setAttribute('aria-label', `Tarjeta ${currentIdx + 1} de ${deck.length}: ${c.f}. Pulsa para ver la definición.`);

      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const cardInner = document.createElement('div');
      cardInner.className = `relative w-full h-full ${reduceMotion ? 'duration-0' : 'duration-500'} [transform-style:preserve-3d] transition-transform rounded-2xl shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)]`;

      let isFlipped = false;
      const toggleFlip = () => {
        isFlipped = !isFlipped;
        cardInner.style.transform = isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
        scene.setAttribute('aria-pressed', isFlipped ? 'true' : 'false');
        scene.setAttribute('aria-label', isFlipped
          ? `Definición: ${c.b}. Pulsa para volver al concepto.`
          : `Tarjeta ${currentIdx + 1} de ${deck.length}: ${c.f}. Pulsa para ver la definición.`);
      };
      scene.onclick = toggleFlip;
      scene.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          toggleFlip();
        }
      });

      // Front Face
      const front = document.createElement('div');
      front.className = 'absolute inset-0 w-full h-full [backface-visibility:hidden] bg-surface-container-lowest rounded-2xl p-space-lg flex flex-col items-center justify-between text-center';
      front.innerHTML = `
        <div class="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-high text-primary font-label-sm text-label-sm uppercase tracking-wider font-semibold">
          <span class="material-symbols-outlined text-[14px]">psychology</span>
          <span>Concepto Clave</span>
        </div>
        <h2 class="font-headline-lg text-headline-lg text-on-surface tracking-tight max-w-xl">${c.f}</h2>
        <div class="font-code-inline text-code-inline text-outline flex items-center gap-1">
          <span class="material-symbols-outlined text-[16px]">touch_app</span> Pulsa o [Espacio] para girar
        </div>
      `;

      // Back Face
      const back = document.createElement('div');
      back.className = 'absolute inset-0 w-full h-full [backface-visibility:hidden] [transform:rotateY(180deg)] bg-primary-container text-on-primary-container rounded-2xl p-space-lg flex flex-col items-center justify-between text-center';
      back.innerHTML = `
        <div class="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-on-primary-container font-label-sm text-label-sm uppercase tracking-wider font-semibold">
          <span class="material-symbols-outlined text-[14px]">lightbulb</span>
          <span>Definición / Significado</span>
        </div>
        <p class="font-body-lg text-body-lg text-on-primary-container leading-relaxed max-w-xl">${c.b}</p>
        <div class="font-code-inline text-code-inline text-white/70 flex items-center gap-1">
          <span class="material-symbols-outlined text-[16px]">replay</span> Pulsa para volver
        </div>
      `;

      cardInner.appendChild(front);
      cardInner.appendChild(back);
      scene.appendChild(cardInner);

      // Controls Row
      const controls = document.createElement('div');
      controls.className = 'flex flex-wrap items-center justify-between gap-space-sm pt-2';

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md flex items-center gap-1.5 transition-all shadow-sm';
      prevBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">chevron_left</span><span>Anterior</span>`;
      prevBtn.onclick = () => { currentIdx--; showCard(); };

      const midGroup = document.createElement('div');
      midGroup.className = 'flex items-center gap-2';

      const shuffleBtn = document.createElement('button');
      shuffleBtn.type = 'button';
      shuffleBtn.className = 'px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md flex items-center gap-1.5 transition-all shadow-sm';
      shuffleBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">shuffle</span><span>Barajar</span>`;
      shuffleBtn.onclick = () => {
        deck = shuffle(deck);
        currentIdx = 0;
        showCard();
      };

      const knowBtn = document.createElement('button');
      knowBtn.type = 'button';
      knowBtn.className = 'px-4 py-2 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container font-label-md text-label-md flex items-center gap-1.5 transition-all shadow-sm';
      knowBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">check</span><span>Me la sé</span>`;
      knowBtn.onclick = markKnown;

      midGroup.appendChild(shuffleBtn);
      midGroup.appendChild(knowBtn);

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md flex items-center gap-1.5 transition-all shadow-sm';
      nextBtn.innerHTML = `<span>Siguiente</span><span class="material-symbols-outlined text-[18px]">chevron_right</span>`;
      nextBtn.onclick = () => { currentIdx++; showCard(); };

      controls.appendChild(prevBtn);
      controls.appendChild(midGroup);
      controls.appendChild(nextBtn);

      wrap.appendChild(meta);
      wrap.appendChild(scene);
      wrap.appendChild(controls);

      appEl.appendChild(wrap);

      function markKnown() {
        knownSet.add(c.originalIdx);
        deck.splice(currentIdx, 1);
        showCard();
      }

      activeKeyHandler = e => {
        if (e.key === ' ') {
          e.preventDefault();
          toggleFlip();
        } else if (e.key === 'ArrowRight') {
          currentIdx++;
          showCard();
        } else if (e.key === 'ArrowLeft') {
          currentIdx--;
          showCard();
        } else if (e.key.toLowerCase() === 's') {
          markKnown();
        }
      };
    }

    showCard();
  }

  /* ================== GAPS (HUECOS) MODE ================== */
  function renderGaps() {
    activeKeyHandler = null;
    appEl.innerHTML = '';

    const inputs = [];
    const allWords = [];

    const container = document.createElement('div');
    container.className = 'flex flex-col gap-space-md';

    // Word Bank Card
    const bankCard = document.createElement('div');
    bankCard.className = 'bg-surface-container-lowest rounded-2xl p-space-md shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] flex flex-col gap-2';
    
    const bankTitle = document.createElement('div');
    bankTitle.className = 'flex items-center justify-between';
    bankTitle.innerHTML = `
      <span class="font-headline-sm text-headline-sm text-on-surface">Banco de palabras a encajar</span>
      <span class="font-label-sm text-label-sm text-outline">Insensible a tildes y mayúsculas</span>
    `;

    const chipsContainer = document.createElement('div');
    chipsContainer.className = 'flex flex-wrap gap-2 pt-1';

    bankCard.appendChild(bankTitle);
    bankCard.appendChild(chipsContainer);
    container.appendChild(bankCard);

    // Gaps texts
    const textsContainer = document.createElement('div');
    textsContainer.className = 'flex flex-col gap-3.5';

    GAPS.forEach((g, textIdx) => {
      const gCard = document.createElement('div');
      gCard.className = 'bg-surface-container-lowest rounded-2xl p-space-md shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] flex flex-col gap-1.5';

      const h3 = document.createElement('h3');
      h3.className = 'font-label-md text-label-md text-primary font-semibold uppercase tracking-wider';
      h3.textContent = `${textIdx + 1}. ${g.title}`;

      const p = document.createElement('p');
      p.className = 'font-body-md text-body-md text-on-surface leading-loose';

      const parts = g.text.split(/\[([^\]]+)\]/);
      parts.forEach((part, k) => {
        if (k % 2 === 0) {
          p.appendChild(document.createTextNode(part));
        } else {
          const answers = part.split('|');
          allWords.push(answers[0]);

          const inp = document.createElement('input');
          inp.type = 'text';
          inp.spellcheck = false;
          inp.autocomplete = 'off';
          inp.setAttribute('aria-label', `Hueco ${inputs.length + 1} del texto ${textIdx + 1}`);
          inp.dataset.answers = JSON.stringify(answers);
          inp.className = 'mx-1 px-2.5 py-0.5 rounded-lg bg-surface-container-low font-body-md text-body-md text-on-surface text-center font-medium focus:bg-primary-fixed focus:outline-none transition-colors shadow-sm inline-block';
          inp.style.width = Math.max(5, answers[0].length + 3) + 'ch';

          inp.addEventListener('input', () => {
            inp.classList.remove('bg-surface-container-high', 'bg-error-container', 'text-on-error-container');
            inp.classList.add('bg-surface-container-low', 'text-on-surface');
          });

          inp.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const currIdx = inputs.indexOf(inp);
              const nextInp = inputs[currIdx + 1];
              if (nextInp) {
                nextInp.focus();
              } else {
                checkAnswers();
              }
            }
          });

          inputs.push(inp);
          p.appendChild(inp);
        }
      });

      gCard.appendChild(h3);
      gCard.appendChild(p);
      textsContainer.appendChild(gCard);
    });

    container.appendChild(textsContainer);

    // Build Word Chips
    const shuffledBank = shuffle(allWords);
    const chipElements = shuffledBank.map(w => {
      const chip = document.createElement('span');
      chip.className = 'px-3 py-1 rounded-full bg-surface-container text-on-surface font-code-inline text-code-inline transition-all select-none shadow-sm';
      chip.textContent = w;
      chipsContainer.appendChild(chip);
      return chip;
    });

    // Score & Actions Row
    const actionRow = document.createElement('div');
    actionRow.className = 'flex flex-col sm:flex-row items-center justify-between gap-space-sm pt-2';

    const scoreIndicator = document.createElement('span');
    scoreIndicator.className = 'font-label-md text-label-md font-semibold text-primary';
    scoreIndicator.setAttribute('role', 'status');
    scoreIndicator.setAttribute('aria-live', 'polite');

    const btnGroup = document.createElement('div');
    btnGroup.className = 'flex items-center gap-2';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-all shadow-sm';
    resetBtn.textContent = 'Reiniciar';
    resetBtn.onclick = () => renderGaps();

    const revealBtn = document.createElement('button');
    revealBtn.type = 'button';
    revealBtn.className = 'px-4 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-all shadow-sm';
    revealBtn.textContent = 'Ver soluciones';
    revealBtn.onclick = revealAnswers;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'px-5 py-2 rounded-xl bg-primary-container hover:bg-primary text-on-primary-container font-label-md text-label-md transition-all shadow-sm font-semibold';
    checkBtn.textContent = 'Comprobar';
    checkBtn.onclick = checkAnswers;

    btnGroup.appendChild(resetBtn);
    btnGroup.appendChild(revealBtn);
    btnGroup.appendChild(checkBtn);

    actionRow.appendChild(scoreIndicator);
    actionRow.appendChild(btnGroup);
    container.appendChild(actionRow);

    appEl.appendChild(container);

    function isRight(inp) {
      const val = norm(inp.value);
      if (!val) return false;
      const ansArr = JSON.parse(inp.dataset.answers);
      return ansArr.some(a => norm(a) === val);
    }

    function checkAnswers() {
      let correctCount = 0;
      inputs.forEach(inp => {
        const correct = isRight(inp);
        inp.classList.remove('bg-surface-container-low', 'bg-surface-container-high', 'bg-error-container', 'text-on-error-container');
        if (correct) {
          inp.classList.add('bg-surface-container-high', 'text-primary', 'font-bold');
          correctCount++;
        } else {
          inp.classList.add('bg-error-container', 'text-on-error-container');
        }
      });

      updateChips();
      scoreIndicator.textContent = `${correctCount} / ${inputs.length} huecos correctos` + (correctCount === inputs.length ? ' · ¡Completado con éxito!' : '');
    }

    function revealAnswers() {
      inputs.forEach(inp => {
        const correct = isRight(inp);
        inp.classList.remove('bg-surface-container-low', 'bg-surface-container-high', 'bg-error-container', 'text-on-error-container');
        if (!correct) {
          inp.value = JSON.parse(inp.dataset.answers)[0];
          inp.classList.add('bg-error-container', 'text-on-error-container');
        } else {
          inp.classList.add('bg-surface-container-high', 'text-primary', 'font-bold');
        }
      });
      updateChips();
      scoreIndicator.textContent = 'Respuestas mostradas (en rojo las que no tenías correctas).';
    }

    function updateChips() {
      const usedAnswers = inputs.filter(isRight).map(inp => norm(JSON.parse(inp.dataset.answers)[0]));
      chipElements.forEach(chip => {
        const chipWordNorm = norm(chip.textContent);
        const idx = usedAnswers.indexOf(chipWordNorm);
        if (idx >= 0) {
          chip.className = 'px-3 py-1 rounded-full bg-surface-container-high text-outline line-through opacity-40 font-code-inline text-code-inline select-none';
          usedAnswers.splice(idx, 1);
        } else {
          chip.className = 'px-3 py-1 rounded-full bg-surface-container text-on-surface font-code-inline text-code-inline transition-all select-none shadow-sm';
        }
      });
    }
  }

  // Inicializar en Quiz al cargar
  renderQuiz();
})();
