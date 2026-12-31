(function () {
  const {
    DRAFT_KEY,
    collectRefs,
    createToast,
    onAction,
    getSettings,
    getDivisions,
    submitApplication,
    reserveUpload,
    uploadFile,
    verifyUploads,
    trackApplicant,
    formatDateID,
    formatBytes,
    statusBadgeClass,
    escapeHtml,
    programLabel
  } = window.PHKT;

  let ui;
  let showToast;

  let currentStep = 1;
  let activeCategory = 'Semua';
  let lastCreatedCode = '';
  let divisionsCache = [];
  const uploadedFiles = {
    suratPengantar: null,
    proposal: null,
    cvTranskrip: null,
    ktmKtp: null
  };

  document.addEventListener('DOMContentLoaded', async () => {
    ui = collectRefs();
    showToast = createToast(ui.toast);

    bindActions();
    bindNavigation();
    bindDivisionFilters();
    bindFormEvents();
    bindTrackerEvents();
    bindFaqEvents();
    bindNavHighlight();

    try {
      const [settings, divisions] = await Promise.all([getSettings(), getDivisions()]);
      divisionsCache = divisions;
      renderSettings(settings);
      renderDivisions();
      populateDivisionSelects();
      loadDraft();
    } catch (err) {
      console.error(err);
      ui.divisionsGrid.innerHTML =
        '<p style="color: var(--ink-muted);">Data bidang belum bisa dimuat. Periksa koneksi internet lalu muat ulang halaman.</p>';
      ui.formShell.style.display = 'none';
      showToast('Gagal memuat data portal. Muat ulang halaman.');
    }
  });

  function bindActions() {
    onAction({
      'select-program': (el) => selectProgramPreset(el.dataset.program),
      'select-division': (el) => selectDivisionPreset(el.dataset.name, el.dataset.location),
      'open-guide': () => ui.guideModal.classList.add('open'),
      'close-modal': (el) => ui[el.dataset.modal].classList.remove('open'),
      'jump-step': (el) => jumpToStepIfAllowed(Number(el.dataset.step)),
      'remove-member': (el) => el.closest('.member-row').remove(),
      'print-receipt': () => window.print(),
      'track-from-receipt': trackFromReceipt
    });
  }

  function renderSettings(settings) {
    const divisions = divisionsCache;

    ui.heroDivCount.textContent = `${divisions.length} Fungsi`;

    const closedAlert = ui.closedAlert;
    const formShell = ui.formShell;

    if (settings.isOpen) {
      closedAlert.style.display = 'none';
      formShell.style.display = 'block';
    } else {
      closedAlert.style.display = 'flex';
      formShell.style.display = 'none';
    }

    ui.footerAddress.textContent = settings.officeAddress;
    ui.footerEmail.textContent = settings.contactEmail;
  }

  function renderDivisions() {
    const divisions = divisionsCache;
    const filtered =
      activeCategory === 'Semua'
        ? divisions
        : divisions.filter((d) => d.category === activeCategory);

    const grid = ui.divisionsGrid;
    if (filtered.length === 0) {
      grid.innerHTML = `<p style="color: var(--ink-muted);">Belum ada bidang pada kategori ini.</p>`;
      return;
    }

    grid.innerHTML = filtered
      .map((div) => {
        const remaining = Math.max(0, div.quota - div.filled);
        const majorsHtml = div.majors
          .map((m) => `<span class="major-tag">${escapeHtml(m)}</span>`)
          .join('');
        const disabledAttr = remaining === 0 ? 'disabled' : '';
        const btnText = remaining === 0 ? 'Tidak tersedia' : 'Pilih Bidang';

        return `
        <article class="division-card">
          <div>
            <div class="division-top">
              <span class="division-cat">${escapeHtml(div.category)}</span>
            </div>
            <h3>${escapeHtml(div.name)}</h3>
            <p>${escapeHtml(div.desc)}</p>
          </div>

          <div class="division-majors">${majorsHtml}</div>

          <div class="division-foot">
            <span class="division-loc">
              <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <span>${escapeHtml(div.location)}</span>
            </span>
            <button type="button" class="btn btn-primary btn-sm" ${disabledAttr}
              data-action="select-division" data-name="${escapeHtml(div.name)}" data-location="${escapeHtml(div.location)}">
              ${btnText}
            </button>
          </div>
        </article>
      `;
      })
      .join('');
  }

  function populateDivisionSelects() {
    const divisions = divisionsCache;
    const sel1 = ui.division1;
    const sel2 = ui.division2;

    const prev1 = sel1.value;
    const prev2 = sel2.value;

    sel1.innerHTML =
      '<option value="">-- Pilih Bidang Utama --</option>' +
      divisions
        .map((d) => {
          const rem = Math.max(0, d.quota - d.filled);
          return `<option value="${escapeHtml(d.name)}" ${rem === 0 ? 'disabled' : ''}>${escapeHtml(d.name)}${rem === 0 ? ' (Tidak tersedia)' : ''}</option>`;
        })
        .join('');

    sel2.innerHTML =
      '<option value="">-- Tidak Ada Alternatif --</option>' +
      divisions
        .map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`)
        .join('');

    if (prev1) sel1.value = prev1;
    if (prev2) sel2.value = prev2;
  }

  function bindDivisionFilters() {
    const pills = document.querySelectorAll('#divisionFilterPills .filter-tab');
    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        activeCategory = pill.dataset.cat;
        renderDivisions();
      });
    });
  }

  function selectProgramPreset(programName) {
    const el = ui.programType;
    el.value = programName;
    saveDraft();
    ui.daftar.scrollIntoView({ behavior: 'smooth' });
    showToast(`Program "${programName}" dipilih.`);
  }

  function selectDivisionPreset(divName, locationName) {
    const div1 = ui.division1;
    div1.value = divName;
    const loc = ui.locationPref;
    if ([...loc.options].some((o) => o.value === locationName)) {
      loc.value = locationName;
    }
    saveDraft();
    ui.daftar.scrollIntoView({ behavior: 'smooth' });
    showToast(`Bidang "${divName}" dipilih pada formulir.`);
  }

  function bindNavigation() {
    const btn = ui.mobileMenuBtn;
    const nav = ui.navLinks;
    const navbar = document.querySelector('.navbar');

    const setOpen = (open) => {
      if (open) nav.style.setProperty('--nav-bottom', `${Math.round(navbar.getBoundingClientRect().bottom)}px`);
      nav.classList.toggle('mobile-open', open);
      btn.classList.toggle('open', open);
      document.body.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    };

    btn.addEventListener('click', () => setOpen(!nav.classList.contains('mobile-open')));
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 768) setOpen(false);
    });
  }

  function bindFormEvents() {
    const form = ui.kptaForm;
    const nextBtn = ui.nextStepBtn;
    const prevBtn = ui.prevStepBtn;
    const resetBtn = ui.resetDraftBtn;

    nextBtn.addEventListener('click', () => {
      if (validateStep(currentStep)) {
        goToStep(currentStep + 1);
      }
    });

    prevBtn.addEventListener('click', () => {
      goToStep(currentStep - 1);
    });

    resetBtn.addEventListener('click', () => {
      if (!confirm('Hapus seluruh isian formulir dan mulai ulang?')) return;
      form.reset();
      ui.membersContainer.innerHTML = '';
      ui.groupPanel.classList.remove('active');
      Object.keys(uploadedFiles).forEach((k) => {
        uploadedFiles[k] = null;
        updateUploadCardUI(k, null);
      });
      localStorage.removeItem(DRAFT_KEY);
      clearAllErrors();
      updateDurationPreview();
      goToStep(1);
      showToast('Formulir berhasil direset.');
    });

    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.type === 'file') return;
      el.addEventListener('input', () => {
        clearFieldError(el.id);
        saveDraft();
      });
      el.addEventListener('change', () => {
        clearFieldError(el.id);
        saveDraft();
      });
    });

    ui.gpa.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      const warn = ui.gpaWarnBox;
      if (!isNaN(val) && val > 0 && val < 3.0) {
        warn.style.display = 'flex';
      } else {
        warn.style.display = 'none';
      }
    });

    ui.mode.addEventListener('change', toggleGroupPanel);
    ui.addMemberBtn.addEventListener('click', () => addMemberRow());

    ui.startDate.addEventListener('change', updateDurationPreview);
    ui.endDate.addEventListener('change', updateDurationPreview);

    Object.keys(uploadedFiles).forEach((key) => {
      const input = ui[`file-${key}`];
      input.addEventListener('change', (e) => handleFileSelect(key, e.target.files[0]));
    });

    form.addEventListener('submit', handleFormSubmit);
  }

  function toggleGroupPanel() {
    const mode = ui.mode.value;
    const panel = ui.groupPanel;
    const container = ui.membersContainer;
    if (mode === 'Kelompok') {
      panel.classList.add('active');
      if (container.children.length === 0) {
        addMemberRow();
      }
    } else {
      panel.classList.remove('active');
    }
  }

  function addMemberRow(data = {}) {
    const container = ui.membersContainer;
    if (container.children.length >= 2) {
      showToast('Maksimal 2 anggota tambahan (total 3 orang per kelompok).');
      return;
    }
    const row = document.createElement('div');
    row.className = 'member-row';
    row.innerHTML = `
      <input type="text" class="form-control member-name" placeholder="Nama Lengkap Anggota" value="${escapeHtml(data.name || '')}" />
      <input type="text" class="form-control member-nim" placeholder="NIM" value="${escapeHtml(data.nim || '')}" />
      <input type="text" class="form-control member-major" placeholder="Program Studi" value="${escapeHtml(data.major || '')}" />
      <button type="button" class="btn btn-outline btn-sm" data-action="remove-member">Hapus</button>
    `;
    container.appendChild(row);
  }

  function collectMembers() {
    if (ui.mode.value !== 'Kelompok') return [];
    const rows = document.querySelectorAll('#membersContainer .member-row');
    const list = [];
    rows.forEach((row) => {
      const name = row.querySelector('.member-name').value.trim();
      const nim = row.querySelector('.member-nim').value.trim();
      const major = row.querySelector('.member-major').value.trim();
      if (name || nim) {
        list.push({ name, nim, major });
      }
    });
    return list;
  }

  function updateDurationPreview() {
    const s = ui.startDate.value;
    const e = ui.endDate.value;
    const preview = ui.durationPreview;
    if (!s || !e) {
      preview.value = 'Pilih tanggal mulai & selesai';
      return;
    }
    const d1 = new Date(s);
    const d2 = new Date(e);
    const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      preview.value = 'Rentang tanggal belum valid';
      return;
    }
    const months = (diffDays / 30).toFixed(1);
    preview.value = `${diffDays} hari (~${months} bulan)`;
  }

  const FILE_EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

  function handleFileSelect(key, file) {
    if (!file) return;
    if (!FILE_EXT[file.type]) {
      showToast(`Format "${file.name}" tidak didukung. Gunakan PDF, JPG, atau PNG.`);
      return;
    }
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast(`Ukuran "${file.name}" melebihi batas 5 MB.`);
      return;
    }
    uploadedFiles[key] = {
      name: file.name,
      size: file.size,
      type: file.type,
      file
    };
    updateUploadCardUI(key, uploadedFiles[key]);
    ui['err-uploads'].classList.remove('visible');
  }

  function updateUploadCardUI(key, meta) {
    const card = ui[`card-${key}`];
    const status = ui[`status-${key}`];
    const metaEl = ui[`meta-${key}`];

    card.classList.remove('error');
    if (meta) {
      card.classList.add('has-file');
      status.className = 'badge badge-accepted';
      status.textContent = 'Terlampir';
      metaEl.textContent = `${meta.name} (${formatBytes(meta.size)})`;
    } else {
      card.classList.remove('has-file');
      status.className = 'badge badge-pending';
      status.textContent = 'Belum dipilih';
      metaEl.textContent = '';
    }
  }

  function jumpToStepIfAllowed(targetStep) {
    if (targetStep <= currentStep) {
      goToStep(targetStep);
      return;
    }
    for (let s = currentStep; s < targetStep; s++) {
      if (!validateStep(s)) return;
    }
    goToStep(targetStep);
  }

  function goToStep(step) {
    if (step < 1 || step > 4) return;
    currentStep = step;

    document.querySelectorAll('.form-step').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.step) === step);
    });

    document.querySelectorAll('.step-indicator').forEach((el) => {
      const s = Number(el.dataset.step);
      el.classList.remove('active', 'done');
      if (s === step) el.classList.add('active');
      else if (s < step) el.classList.add('done');
    });

    ui.prevStepBtn.style.display = step > 1 ? 'inline-flex' : 'none';
    ui.nextStepBtn.style.display = step < 4 ? 'inline-flex' : 'none';
    ui.submitFormBtn.style.display = step === 4 ? 'inline-flex' : 'none';

    if (step === 4) renderReviewSummary();
  }

  function setFieldError(id, msg) {
    if (ui.has(id)) ui[id].classList.add('error');
    if (ui.has(`err-${id}`)) {
      const err = ui[`err-${id}`];
      if (msg) err.textContent = msg;
      err.classList.add('visible');
    }
  }

  function clearFieldError(id) {
    if (ui.has(id)) ui[id].classList.remove('error');
    if (ui.has(`err-${id}`)) ui[`err-${id}`].classList.remove('visible');
  }

  function clearAllErrors() {
    document.querySelectorAll('.form-control.error').forEach((el) => el.classList.remove('error'));
    document
      .querySelectorAll('.field-error.visible')
      .forEach((el) => el.classList.remove('visible'));
    document.querySelectorAll('.upload-card.error').forEach((el) => el.classList.remove('error'));
  }

  function validateStep(step) {
    clearAllErrors();
    let ok = true;

    if (step === 1) {
      const fullName = ui.fullName.value.trim();
      const nim = ui.nim.value.trim();
      const email = ui.email.value.trim();
      const phone = ui.phone.value.trim();
      const university = ui.university.value.trim();
      const faculty = ui.faculty.value.trim();
      const degree = ui.degree.value;
      const semester = ui.semester.value;
      const gpa = parseFloat(ui.gpa.value);
      const address = ui.address.value.trim();

      if (!fullName) {
        setFieldError('fullName');
        ok = false;
      }
      if (!nim) {
        setFieldError('nim');
        ok = false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError('email');
        ok = false;
      }
      if (phone.replace(/\D/g, '').length < 10) {
        setFieldError('phone');
        ok = false;
      }
      if (!university) {
        setFieldError('university');
        ok = false;
      }
      if (!faculty) {
        setFieldError('faculty');
        ok = false;
      }
      if (!degree) {
        setFieldError('degree');
        ok = false;
      }
      if (!semester) {
        setFieldError('semester');
        ok = false;
      }
      if (isNaN(gpa) || gpa < 0 || gpa > 4) {
        setFieldError('gpa');
        ok = false;
      }
      if (!address) {
        setFieldError('address');
        ok = false;
      }
    }

    if (step === 2) {
      const programType = ui.programType.value;
      const division1 = ui.division1.value;
      const locationPref = ui.locationPref.value;
      const startDate = ui.startDate.value;
      const endDate = ui.endDate.value;
      const topic = ui.topic.value.trim();

      if (!programType) {
        setFieldError('programType');
        ok = false;
      }
      if (!division1) {
        setFieldError('division1');
        ok = false;
      }
      if (!locationPref) {
        setFieldError('locationPref');
        ok = false;
      }
      if (!startDate) {
        setFieldError('startDate');
        ok = false;
      }
      if (!endDate || (startDate && new Date(endDate) <= new Date(startDate))) {
        setFieldError('endDate');
        ok = false;
      }
      if (topic.length < 10) {
        setFieldError('topic');
        ok = false;
      }
    }

    if (step === 3) {
      Object.keys(uploadedFiles).forEach((key) => {
        if (!uploadedFiles[key]) {
          ui[`card-${key}`].classList.add('error');
          ok = false;
        }
      });
      if (!ok) {
        ui['err-uploads'].classList.add('visible');
      }
    }

    if (!ok) {
      showToast('Mohon lengkapi seluruh kolom wajib yang ditandai.');
    }
    return ok;
  }

  function collectFormData() {
    return {
      personal: {
        fullName: ui.fullName.value.trim(),
        nim: ui.nim.value.trim(),
        email: ui.email.value.trim(),
        phone: ui.phone.value.trim(),
        university: ui.university.value.trim(),
        faculty: ui.faculty.value.trim(),
        degree: ui.degree.value,
        semester: ui.semester.value,
        gpa: parseFloat(ui.gpa.value).toFixed(2),
        address: ui.address.value.trim()
      },
      program: {
        type: ui.programType.value,
        mode: ui.mode.value,
        division1: ui.division1.value,
        division2: ui.division2.value || '-',
        locationPref: ui.locationPref.value,
        startDate: ui.startDate.value,
        endDate: ui.endDate.value,
        topic: ui.topic.value.trim(),
        members: collectMembers()
      },
      documents: Object.fromEntries(
        Object.entries(uploadedFiles).map(([k, f]) => [k, f && { name: f.name, size: f.size, type: f.type }])
      )
    };
  }

  function renderReviewSummary() {
    const data = collectFormData();
    const p = data.personal;
    const pr = data.program;
    const docs = data.documents;

    const membersTxt = pr.members.length
      ? pr.members.map((m) => `${m.name} (${m.nim})`).join(', ')
      : 'Tidak ada (Individu)';

    ui.reviewSummaryGrid.innerHTML = `
      <div class="review-card">
        <h4>Data Mahasiswa &amp; Akademik</h4>
        <div class="review-row"><span class="review-key">Nama Lengkap</span><span class="review-val">${escapeHtml(p.fullName)}</span></div>
        <div class="review-row"><span class="review-key">NIM</span><span class="review-val">${escapeHtml(p.nim)}</span></div>
        <div class="review-row"><span class="review-key">Email</span><span class="review-val">${escapeHtml(p.email)}</span></div>
        <div class="review-row"><span class="review-key">WhatsApp</span><span class="review-val">${escapeHtml(p.phone)}</span></div>
        <div class="review-row"><span class="review-key">Perguruan Tinggi</span><span class="review-val">${escapeHtml(p.university)}</span></div>
        <div class="review-row"><span class="review-key">Prodi / Jenjang</span><span class="review-val">${escapeHtml(p.faculty)} (${escapeHtml(p.degree)} · Smt ${escapeHtml(p.semester)})</span></div>
        <div class="review-row"><span class="review-key">IPK Terakhir</span><span class="review-val">${escapeHtml(p.gpa)}</span></div>
      </div>

      <div class="review-card">
        <h4>Program, Bidang &amp; Berkas</h4>
        <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(programLabel(pr.type))} (${escapeHtml(pr.mode)})</span></div>
        <div class="review-row"><span class="review-key">Bidang Utama</span><span class="review-val">${escapeHtml(pr.division1)}</span></div>
        <div class="review-row"><span class="review-key">Bidang Alternatif</span><span class="review-val">${escapeHtml(pr.division2)}</span></div>
        <div class="review-row"><span class="review-key">Lokasi</span><span class="review-val">${escapeHtml(pr.locationPref)}</span></div>
        <div class="review-row"><span class="review-key">Periode</span><span class="review-val">${formatDateID(pr.startDate)} – ${formatDateID(pr.endDate)}</span></div>
        <div class="review-row"><span class="review-key">Anggota</span><span class="review-val">${escapeHtml(membersTxt)}</span></div>
        <div class="review-row"><span class="review-key">Berkas Terlampir</span><span class="review-val">${Object.values(docs).filter(Boolean).length} / ${Object.keys(docs).length} Dokumen Lengkap</span></div>
      </div>

      <div class="review-card" style="grid-column: 1 / -1;">
        <h4>Judul / Rencana Topik Usulan</h4>
        <p style="font-size: 0.9rem; color: var(--p-navy); font-weight: 500;">${escapeHtml(pr.topic)}</p>
      </div>
    `;
  }

  let isSubmitting = false;

  const SUBMIT_ERRORS = {
    rate_limited: 'Terlalu banyak pengiriman dari jaringan Anda. Coba lagi dalam satu jam.',
    closed: 'Maaf, pendaftaran saat ini sedang ditutup.'
  };

  async function handleFormSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    if (!ui.consentCheck.checked) {
      ui['err-consent'].classList.add('visible');
      showToast('Centang persetujuan pakta integritas terlebih dahulu.');
      return;
    }
    ui['err-consent'].classList.remove('visible');

    const payload = collectFormData();

    isSubmitting = true;
    ui.submitFormBtn.disabled = true;
    const submitLabel = ui.submitFormBtn.textContent;
    ui.submitFormBtn.textContent = 'Mengunggah berkas...';
    let result;
    try {
      const reserved = await reserveUpload();
      if (!reserved || !reserved.ok) {
        showToast(SUBMIT_ERRORS[reserved && reserved.error] || 'Pendaftaran ditolak. Coba lagi nanti.');
        return;
      }
      for (const [key, meta] of Object.entries(uploadedFiles)) {
        const path = `${reserved.token}/${key}.${FILE_EXT[meta.type]}`;
        await uploadFile(path, meta.file);
        payload.documents[key].path = path;
      }
      ui.submitFormBtn.textContent = 'Memeriksa berkas...';
      const check = await verifyUploads(reserved.token);
      if (!check.ok) {
        showToast(
          check.error === 'rejected'
            ? `Berkas ${check.file} ditolak: ${check.reason}. Ganti file lalu kirim ulang.`
            : 'Pemeriksaan berkas gagal. Coba lagi.'
        );
        return;
      }
      payload.uploadToken = reserved.token;
      result = await submitApplication(payload);
    } catch (err) {
      console.error(err);
      showToast('Pendaftaran gagal terkirim. Periksa koneksi Anda lalu coba lagi.');
      return;
    } finally {
      isSubmitting = false;
      ui.submitFormBtn.disabled = false;
      ui.submitFormBtn.textContent = submitLabel;
    }

    if (!result || !result.ok) {
      const code = result && result.error;
      if (code === 'invalid' && result.field) {
        const step = ['fullName', 'nim', 'email', 'phone', 'university', 'faculty', 'degree', 'semester', 'gpa', 'address'].includes(result.field) ? 1 : 2;
        goToStep(step);
        setFieldError(result.field);
        showToast('Ada isian yang belum sesuai. Periksa kolom yang ditandai.');
      } else {
        showToast(SUBMIT_ERRORS[code] || 'Pendaftaran ditolak. Muat ulang halaman lalu coba lagi.');
      }
      return;
    }

    lastCreatedCode = result.regCode;

    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (err) {
      // draft tidak kritis
    }
    ui.kptaForm.reset();
    ui.membersContainer.innerHTML = '';
    ui.groupPanel.classList.remove('active');
    Object.keys(uploadedFiles).forEach((k) => {
      uploadedFiles[k] = null;
      updateUploadCardUI(k, null);
    });
    updateDurationPreview();
    goToStep(1);

    showReceiptModal({
      ...payload,
      regCode: result.regCode,
      createdAt: result.createdAt,
      status: 'Menunggu Verifikasi'
    });
  }

  function showReceiptModal(record) {
    ui.receiptBody.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; flex-wrap: wrap;">
        <img src="assets/logo-phkt.png" alt="PT Pertamina Hulu Kalimantan Timur" style="height: 34px; width: auto;" />
        <span style="font-size: 0.72rem; font-weight: 700; color: var(--ink-muted); text-transform: uppercase;">Human Capital &middot; Zona 10</span>
      </div>
      <div style="font-size: 0.78rem; text-transform: uppercase; color: var(--ink-muted); font-weight: 700;">Nomor Registrasi Resmi</div>
      <div class="receipt-code">${escapeHtml(record.regCode)}</div>
      <hr style="border: none; border-top: 1px dashed var(--border); margin: 12px 0;" />
      <div class="review-row"><span class="review-key">Nama Pendaftar</span><span class="review-val">${escapeHtml(record.personal.fullName)}</span></div>
      <div class="review-row"><span class="review-key">NIM / Kampus</span><span class="review-val">${escapeHtml(record.personal.nim)} · ${escapeHtml(record.personal.university)}</span></div>
      <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(programLabel(record.program.type))}</span></div>
      <div class="review-row"><span class="review-key">Bidang Tujuan</span><span class="review-val">${escapeHtml(record.program.division1)}</span></div>
      <div class="review-row"><span class="review-key">Rencana Pelaksanaan</span><span class="review-val">${formatDateID(record.program.startDate)} – ${formatDateID(record.program.endDate)}</span></div>
      <div class="review-row"><span class="review-key">Tanggal Pengajuan</span><span class="review-val">${formatDateID(record.createdAt)}</span></div>
      <div class="review-row"><span class="review-key">Status Awal</span><span class="review-val"><span class="badge ${statusBadgeClass(record.status)}">${escapeHtml(record.status)}</span></span></div>
    `;
    ui.receiptModal.classList.add('open');
  }

  function trackFromReceipt() {
    ui.receiptModal.classList.remove('open');
    if (lastCreatedCode) {
      ui.trackerQuery.value = lastCreatedCode;
      lookupApplicant(lastCreatedCode);
      ui['cek-status'].scrollIntoView({ behavior: 'smooth' });
    }
  }

  function saveDraft() {
    const fieldIds = [
      'fullName',
      'nim',
      'email',
      'phone',
      'university',
      'faculty',
      'degree',
      'semester',
      'gpa',
      'address',
      'programType',
      'mode',
      'division1',
      'division2',
      'locationPref',
      'startDate',
      'endDate',
      'topic'
    ];
    const draft = {};
    fieldIds.forEach((id) => {
      if (ui.has(id)) draft[id] = ui[id].value;
    });
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
      // storage penuh atau diblokir
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      Object.keys(draft).forEach((id) => {
        if (ui.has(id) && draft[id] !== undefined) ui[id].value = draft[id];
      });
      toggleGroupPanel();
      updateDurationPreview();
    } catch (e) {
      // draft rusak
    }
  }

  function bindTrackerEvents() {
    ui.trackerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = ui.trackerQuery.value.trim();
      lookupApplicant(q);
    });
  }

  async function lookupApplicant(query) {
    let found;
    try {
      found = await trackApplicant(query.trim().toUpperCase());
    } catch (err) {
      const limited = String(err && err.message).includes('rate_limited');
      showToast(
        limited
          ? 'Terlalu banyak pengecekan. Coba lagi beberapa menit lagi.'
          : 'Gagal mengecek status. Periksa koneksi Anda lalu coba lagi.'
      );
      return;
    }

    const notFoundEl = ui.trackerNotFound;
    const resultEl = ui.trackerResult;

    if (!found) {
      resultEl.classList.remove('active');
      notFoundEl.style.display = 'flex';
      return;
    }

    notFoundEl.style.display = 'none';
    resultEl.classList.add('active');

    const stepOrder = ['Menunggu Verifikasi', 'Seleksi Administrasi', 'Review Fungsi', 'Diterima'];
    const currentIdx =
      found.status === 'Ditolak' ? 3 : Math.max(0, stepOrder.indexOf(found.status));

    const stepsHtml = [
      { title: '1. Diterima Sistem', desc: 'Berkas masuk ke portal' },
      { title: '2. Seleksi Administrasi', desc: 'Verifikasi HC PHKT' },
      { title: '3. Review Fungsi', desc: 'Penilaian mentor bidang' },
      {
        title: found.status === 'Ditolak' ? '4. Tidak Lolos' : '4. Diterima / LoA',
        desc: found.status === 'Ditolak' ? 'Belum dapat diterima' : 'Surat penerimaan terbit'
      }
    ]
      .map((s, idx) => {
        let cls = 'status-step';
        if (idx === 3 && found.status === 'Diterima') cls += ' approved';
        else if (idx === 3 && found.status === 'Ditolak') cls += ' rejected';
        else if (idx <= currentIdx) cls += ' reached';
        return `
        <div class="${cls}">
          <div style="font-size: 0.84rem; font-weight: 800; color: var(--p-navy);">${s.title}</div>
          <div style="font-size: 0.76rem; color: var(--ink-muted); margin-top: 3px;">${s.desc}</div>
        </div>
      `;
      })
      .join('');

    resultEl.innerHTML = `
      <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
        <div>
          <div style="font-size: 0.78rem; color: var(--ink-muted); font-weight: 700;">NOMOR REGISTRASI</div>
          <div style="font-size: 1.25rem; font-weight: 800; color: var(--p-blue-dark);">${escapeHtml(found.regCode)}</div>
        </div>
        <span class="badge ${statusBadgeClass(found.status)}" style="font-size: 0.84rem; padding: 6px 14px;">
          Status: ${escapeHtml(found.status)}
        </span>
      </div>

      <div class="status-steps">${stepsHtml}</div>

      <div class="review-grid" style="margin-bottom: 14px;">
        <div class="review-card" style="background: #fff;">
          <h4>Informasi Pendaftar</h4>
          <div class="review-row"><span class="review-key">Nama</span><span class="review-val">${escapeHtml(found.personal.fullName)}</span></div>
          <div class="review-row"><span class="review-key">NIM / Kampus</span><span class="review-val">${escapeHtml(found.personal.nim)} · ${escapeHtml(found.personal.university)}</span></div>
          <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(programLabel(found.program.type))}</span></div>
        </div>
        <div class="review-card" style="background: #fff;">
          <h4>Penempatan &amp; Jadwal</h4>
          <div class="review-row"><span class="review-key">Bidang Utama</span><span class="review-val">${escapeHtml(found.program.division1)}</span></div>
          <div class="review-row"><span class="review-key">Lokasi</span><span class="review-val">${escapeHtml(found.program.locationPref)}</span></div>
          <div class="review-row"><span class="review-key">Periode</span><span class="review-val">${formatDateID(found.program.startDate)} – ${formatDateID(found.program.endDate)}</span></div>
        </div>
      </div>

      <div class="alert-box alert-info" style="margin-bottom: 0;">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
        </svg>
        <div>
          <strong>Catatan Tim HC PHKT:</strong><br />
          ${escapeHtml(found.adminNote || 'Pengajuan Anda sedang dalam proses peninjauan.')}
          <div style="font-size: 0.76rem; margin-top: 4px; opacity: 0.8;">Terakhir diperbarui: ${formatDateID(found.updatedAt)}</div>
        </div>
      </div>
    `;
  }

  function bindNavHighlight() {
    const navbar = document.querySelector('.navbar');
    const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const sections = links
      .map((link) => document.querySelector(link.getAttribute('href')))
      .filter(Boolean);

    const update = () => {
      navbar.classList.toggle('scrolled', window.scrollY > 8);
      // di atas video hero navbar transparan; setelah lewat hero berubah putih
      const heroEl = document.querySelector('.hero');
      if (heroEl) {
        const heroEnd = heroEl.offsetTop + heroEl.offsetHeight;
        navbar.classList.toggle('on-hero', window.scrollY < heroEnd - navbar.offsetHeight - 10);
      }
      // di dasar halaman, logo footer sudah terlihat: sembunyikan navbar agar logo tidak dobel
      const footLogo = document.querySelector('.footer-logo');
      if (footLogo) {
        const r = footLogo.getBoundingClientRect();
        navbar.classList.toggle('nav-away', r.top < window.innerHeight && r.bottom > 0);
      }
      const line = window.scrollY + navbar.offsetHeight + window.innerHeight * 0.3;
      let current = null;
      sections.forEach((section) => {
        if (section.offsetTop <= line) current = section.id;
      });
      links.forEach((link) => {
        link.classList.toggle('active', link.getAttribute('href') === `#${current}`);
      });
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function bindFaqEvents() {
    document.querySelectorAll('#faqList .faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.parentElement;
        const wasOpen = item.classList.contains('open');
        document
          .querySelectorAll('#faqList .faq-item')
          .forEach((el) => el.classList.remove('open'));
        if (!wasOpen) item.classList.add('open');
      });
    });
  }
})();
