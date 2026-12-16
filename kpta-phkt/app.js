/* ==========================================================================
   MAIN PORTAL LOGIC — PORTAL PENDAFTARAN KPTA PHKT
   ========================================================================== */

(function () {
  const {
    STORAGE_KEYS,
    getSettings,
    getDivisions,
    addApplicant,
    trackApplicant,
    generateRegCode,
    formatDateID,
    formatBytes,
    statusBadgeClass,
    escapeHtml
  } = window.PHKT_DATA;

  let currentStep = 1;
  let activeCategory = 'Semua';
  let lastCreatedCode = '';
  let divisionsCache = [];
  const uploadedFiles = {
    suratPengantar: null,
    proposal: null,
    cvTranskrip: null,
    ktmKtp: null,
    bpjs: null
  };

  // ========================================================================
  // INIT
  // ========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    bindNavigation();
    bindDivisionFilters();
    bindFormEvents();
    bindTrackerEvents();
    bindFaqEvents();

    const [settings, divisions] = await Promise.all([getSettings(), getDivisions()]);
    divisionsCache = divisions;
    renderSettings(settings);
    renderDivisions();
    populateDivisionSelects();
    loadDraft();
  });

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  // ========================================================================
  // SETTINGS & HERO
  // ========================================================================
  function renderSettings(settings) {
    const divisions = divisionsCache;

    const totalRemaining = divisions.reduce((sum, d) => sum + Math.max(0, d.quota - d.filled), 0);
    document.getElementById('heroTotalQuota').textContent = `${totalRemaining} Kursi`;
    document.getElementById('heroDivCount').textContent = `${divisions.length} Fungsi`;

    document.getElementById('heroPeriodName').textContent = settings.periodName;
    document.getElementById('topPeriodText').textContent = settings.isOpen
      ? `Pendaftaran KPTA ${settings.periodName} Dibuka`
      : `Pendaftaran KPTA ${settings.periodName} Ditutup`;

    const deadlineStr = formatDateID(settings.deadlineDate);
    document.getElementById('topDeadlineText').textContent = deadlineStr;
    document.getElementById('heroDeadlineText').textContent = `${deadlineStr} pukul 23:59 WITA`;
    document.getElementById('heroAnnouncementText').textContent = `${formatDateID(settings.announcementDate)} via Email & Portal Cek Status`;

    const badge = document.getElementById('heroStatusBadge');
    const pulse = document.getElementById('topPulseDot');
    const closedAlert = document.getElementById('closedAlert');
    const formShell = document.getElementById('formShell');

    if (settings.isOpen) {
      badge.className = 'status-tag-open';
      badge.textContent = 'DIBUKA';
      pulse.style.background = '#78BE20';
      closedAlert.style.display = 'none';
      formShell.style.display = 'block';
    } else {
      badge.className = 'status-tag-closed';
      badge.textContent = 'DITUTUP';
      pulse.style.background = '#ED1C24';
      closedAlert.style.display = 'flex';
      formShell.style.display = 'none';
    }

    document.getElementById('footerAddress').textContent = settings.officeAddress;
    document.getElementById('footerEmail').textContent = settings.contactEmail;
    document.getElementById('footerPhone').textContent = settings.contactPhone;
  }

  // ========================================================================
  // DIVISIONS & QUOTA
  // ========================================================================
  function renderDivisions() {
    const divisions = divisionsCache;
    const filtered = activeCategory === 'Semua'
      ? divisions
      : divisions.filter((d) => d.category === activeCategory);

    const grid = document.getElementById('divisionsGrid');
    if (filtered.length === 0) {
      grid.innerHTML = `<p style="color: var(--ink-muted);">Belum ada bidang pada kategori ini.</p>`;
      return;
    }

    grid.innerHTML = filtered.map((div) => {
      const remaining = Math.max(0, div.quota - div.filled);
      const pct = div.quota > 0 ? Math.min(100, Math.round((div.filled / div.quota) * 100)) : 100;
      let qClass = 'open';
      let qText = `Sisa ${remaining} dari ${div.quota} kuota`;
      if (remaining === 0) {
        qClass = 'full';
        qText = 'Kuota Penuh';
      } else if (remaining <= 2) {
        qClass = 'limited';
        qText = `Terbatas (${remaining} kursi)`;
      }

      const majorsHtml = div.majors.map((m) => `<span class="major-tag">${escapeHtml(m)}</span>`).join('');
      const disabledAttr = remaining === 0 ? 'disabled' : '';
      const btnText = remaining === 0 ? 'Penuh' : 'Pilih Bidang';

      return `
        <article class="division-card">
          <div>
            <div class="division-top">
              <span class="division-cat">${escapeHtml(div.category)}</span>
              <span class="quota-tag ${qClass}">${qText}</span>
            </div>
            <h3>${escapeHtml(div.name)}</h3>
            <p>${escapeHtml(div.desc)}</p>
          </div>

          <div class="quota-bar-wrap">
            <div style="display:flex; justify-content:space-between; font-size:0.74rem; color:var(--ink-muted);">
              <span>Okupansi Kuota</span>
              <strong>${div.filled} / ${div.quota} terisi</strong>
            </div>
            <div class="quota-bar-track">
              <div class="quota-bar-fill" style="width: ${pct}%; background: ${remaining === 0 ? 'var(--p-red)' : 'var(--p-blue)'};"></div>
            </div>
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
              onclick="selectDivisionPreset('${escapeHtml(div.name)}', '${escapeHtml(div.location)}')">
              ${btnText}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function populateDivisionSelects() {
    const divisions = divisionsCache;
    const sel1 = document.getElementById('division1');
    const sel2 = document.getElementById('division2');

    const prev1 = sel1.value;
    const prev2 = sel2.value;

    sel1.innerHTML = '<option value="">-- Pilih Bidang Utama --</option>' +
      divisions.map((d) => {
        const rem = Math.max(0, d.quota - d.filled);
        return `<option value="${escapeHtml(d.name)}" ${rem === 0 ? 'disabled' : ''}>${escapeHtml(d.name)} (Sisa ${rem})</option>`;
      }).join('');

    sel2.innerHTML = '<option value="">-- Tidak Ada Alternatif --</option>' +
      divisions.map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`).join('');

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

  // Expose quick preset helpers to HTML onclick
  window.selectProgramPreset = function (programName) {
    const el = document.getElementById('programType');
    el.value = programName;
    saveDraft();
    document.getElementById('daftar').scrollIntoView({ behavior: 'smooth' });
    showToast(`Program "${programName}" dipilih.`);
  };

  window.selectDivisionPreset = function (divName, locationName) {
    const div1 = document.getElementById('division1');
    div1.value = divName;
    const loc = document.getElementById('locationPref');
    if ([...loc.options].some((o) => o.value === locationName)) {
      loc.value = locationName;
    }
    saveDraft();
    document.getElementById('daftar').scrollIntoView({ behavior: 'smooth' });
    showToast(`Bidang "${divName}" dipilih pada formulir.`);
  };

  // ========================================================================
  // NAVIGATION & MODAL
  // ========================================================================
  function bindNavigation() {
    const btn = document.getElementById('mobileMenuBtn');
    const nav = document.getElementById('navLinks');
    btn.addEventListener('click', () => nav.classList.toggle('mobile-open'));
    nav.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => nav.classList.remove('mobile-open'));
    });
  }

  window.openGuideModal = function () {
    document.getElementById('guideModal').classList.add('open');
  };

  window.closeModal = function (id) {
    document.getElementById(id).classList.remove('open');
  };

  // ========================================================================
  // MULTI-STEP FORM
  // ========================================================================
  function bindFormEvents() {
    const form = document.getElementById('kptaForm');
    const nextBtn = document.getElementById('nextStepBtn');
    const prevBtn = document.getElementById('prevStepBtn');
    const resetBtn = document.getElementById('resetDraftBtn');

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
      document.getElementById('membersContainer').innerHTML = '';
      document.getElementById('groupPanel').classList.remove('active');
      Object.keys(uploadedFiles).forEach((k) => {
        uploadedFiles[k] = null;
        updateUploadCardUI(k, null);
      });
      localStorage.removeItem(STORAGE_KEYS.DRAFT);
      clearAllErrors();
      updateDurationPreview();
      goToStep(1);
      showToast('Formulir berhasil direset.');
    });

    // Auto-save draft on input changes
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

    // GPA warning live feedback
    document.getElementById('gpa').addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      const warn = document.getElementById('gpaWarnBox');
      if (!isNaN(val) && val > 0 && val < 3.0) {
        warn.style.display = 'flex';
      } else {
        warn.style.display = 'none';
      }
    });

    // Mode change (Individu / Kelompok)
    document.getElementById('mode').addEventListener('change', toggleGroupPanel);
    document.getElementById('addMemberBtn').addEventListener('click', () => addMemberRow());

    // Date duration preview
    document.getElementById('startDate').addEventListener('change', updateDurationPreview);
    document.getElementById('endDate').addEventListener('change', updateDurationPreview);

    // File uploads
    Object.keys(uploadedFiles).forEach((key) => {
      const input = document.getElementById(`file-${key}`);
      input.addEventListener('change', (e) => handleFileSelect(key, e.target.files[0]));
    });

    // Submit
    form.addEventListener('submit', handleFormSubmit);
  }

  function toggleGroupPanel() {
    const mode = document.getElementById('mode').value;
    const panel = document.getElementById('groupPanel');
    const container = document.getElementById('membersContainer');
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
    const container = document.getElementById('membersContainer');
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
      <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove()">Hapus</button>
    `;
    container.appendChild(row);
  }

  function collectMembers() {
    if (document.getElementById('mode').value !== 'Kelompok') return [];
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
    const s = document.getElementById('startDate').value;
    const e = document.getElementById('endDate').value;
    const preview = document.getElementById('durationPreview');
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

  function handleFileSelect(key, file) {
    if (!file) return;
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast(`Ukuran "${file.name}" melebihi batas 5 MB.`);
      return;
    }
    uploadedFiles[key] = {
      name: file.name,
      size: file.size,
      type: file.type
    };
    updateUploadCardUI(key, uploadedFiles[key]);
    document.getElementById('err-uploads').classList.remove('visible');
  }

  function updateUploadCardUI(key, meta) {
    const card = document.getElementById(`card-${key}`);
    const status = document.getElementById(`status-${key}`);
    const metaEl = document.getElementById(`meta-${key}`);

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

  window.jumpToStepIfAllowed = function (targetStep) {
    if (targetStep <= currentStep) {
      goToStep(targetStep);
      return;
    }
    for (let s = currentStep; s < targetStep; s++) {
      if (!validateStep(s)) return;
    }
    goToStep(targetStep);
  };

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

    document.getElementById('prevStepBtn').style.display = step > 1 ? 'inline-flex' : 'none';
    document.getElementById('nextStepBtn').style.display = step < 4 ? 'inline-flex' : 'none';
    document.getElementById('submitFormBtn').style.display = step === 4 ? 'inline-flex' : 'none';

    if (step === 4) renderReviewSummary();
  }

  // ========================================================================
  // VALIDATION
  // ========================================================================
  function setFieldError(id, msg) {
    const input = document.getElementById(id);
    const err = document.getElementById(`err-${id}`);
    if (input) input.classList.add('error');
    if (err) {
      if (msg) err.textContent = msg;
      err.classList.add('visible');
    }
  }

  function clearFieldError(id) {
    const input = document.getElementById(id);
    const err = document.getElementById(`err-${id}`);
    if (input) input.classList.remove('error');
    if (err) err.classList.remove('visible');
  }

  function clearAllErrors() {
    document.querySelectorAll('.form-control.error').forEach((el) => el.classList.remove('error'));
    document.querySelectorAll('.field-error.visible').forEach((el) => el.classList.remove('visible'));
    document.querySelectorAll('.upload-card.error').forEach((el) => el.classList.remove('error'));
  }

  function validateStep(step) {
    clearAllErrors();
    let ok = true;

    if (step === 1) {
      const fullName = document.getElementById('fullName').value.trim();
      const nim = document.getElementById('nim').value.trim();
      const nik = document.getElementById('nik').value.trim();
      const email = document.getElementById('email').value.trim();
      const phone = document.getElementById('phone').value.trim();
      const university = document.getElementById('university').value.trim();
      const faculty = document.getElementById('faculty').value.trim();
      const degree = document.getElementById('degree').value;
      const semester = document.getElementById('semester').value;
      const gpa = parseFloat(document.getElementById('gpa').value);
      const address = document.getElementById('address').value.trim();

      if (!fullName) { setFieldError('fullName'); ok = false; }
      if (!nim) { setFieldError('nim'); ok = false; }
      if (!/^\d{16}$/.test(nik)) { setFieldError('nik'); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setFieldError('email'); ok = false; }
      if (phone.replace(/\D/g, '').length < 10) { setFieldError('phone'); ok = false; }
      if (!university) { setFieldError('university'); ok = false; }
      if (!faculty) { setFieldError('faculty'); ok = false; }
      if (!degree) { setFieldError('degree'); ok = false; }
      if (!semester) { setFieldError('semester'); ok = false; }
      if (isNaN(gpa) || gpa < 0 || gpa > 4) { setFieldError('gpa'); ok = false; }
      if (!address) { setFieldError('address'); ok = false; }
    }

    if (step === 2) {
      const programType = document.getElementById('programType').value;
      const division1 = document.getElementById('division1').value;
      const locationPref = document.getElementById('locationPref').value;
      const startDate = document.getElementById('startDate').value;
      const endDate = document.getElementById('endDate').value;
      const topic = document.getElementById('topic').value.trim();

      if (!programType) { setFieldError('programType'); ok = false; }
      if (!division1) { setFieldError('division1'); ok = false; }
      if (!locationPref) { setFieldError('locationPref'); ok = false; }
      if (!startDate) { setFieldError('startDate'); ok = false; }
      if (!endDate || (startDate && new Date(endDate) <= new Date(startDate))) {
        setFieldError('endDate');
        ok = false;
      }
      if (topic.length < 10) { setFieldError('topic'); ok = false; }
    }

    if (step === 3) {
      Object.keys(uploadedFiles).forEach((key) => {
        if (!uploadedFiles[key]) {
          document.getElementById(`card-${key}`).classList.add('error');
          ok = false;
        }
      });
      if (!ok) {
        document.getElementById('err-uploads').classList.add('visible');
      }
    }

    if (!ok) {
      showToast('Mohon lengkapi seluruh kolom wajib yang ditandai.');
    }
    return ok;
  }

  // ========================================================================
  // REVIEW & SUBMIT
  // ========================================================================
  function collectFormData() {
    return {
      personal: {
        fullName: document.getElementById('fullName').value.trim(),
        nim: document.getElementById('nim').value.trim(),
        nik: document.getElementById('nik').value.trim(),
        email: document.getElementById('email').value.trim(),
        phone: document.getElementById('phone').value.trim(),
        university: document.getElementById('university').value.trim(),
        faculty: document.getElementById('faculty').value.trim(),
        degree: document.getElementById('degree').value,
        semester: document.getElementById('semester').value,
        gpa: parseFloat(document.getElementById('gpa').value).toFixed(2),
        address: document.getElementById('address').value.trim()
      },
      program: {
        type: document.getElementById('programType').value,
        mode: document.getElementById('mode').value,
        division1: document.getElementById('division1').value,
        division2: document.getElementById('division2').value || '-',
        locationPref: document.getElementById('locationPref').value,
        startDate: document.getElementById('startDate').value,
        endDate: document.getElementById('endDate').value,
        topic: document.getElementById('topic').value.trim(),
        members: collectMembers()
      },
      documents: { ...uploadedFiles }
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

    document.getElementById('reviewSummaryGrid').innerHTML = `
      <div class="review-card">
        <h4>Data Mahasiswa &amp; Akademik</h4>
        <div class="review-row"><span class="review-key">Nama Lengkap</span><span class="review-val">${escapeHtml(p.fullName)}</span></div>
        <div class="review-row"><span class="review-key">NIM / NIK</span><span class="review-val">${escapeHtml(p.nim)} / ${escapeHtml(p.nik)}</span></div>
        <div class="review-row"><span class="review-key">Email</span><span class="review-val">${escapeHtml(p.email)}</span></div>
        <div class="review-row"><span class="review-key">WhatsApp</span><span class="review-val">${escapeHtml(p.phone)}</span></div>
        <div class="review-row"><span class="review-key">Perguruan Tinggi</span><span class="review-val">${escapeHtml(p.university)}</span></div>
        <div class="review-row"><span class="review-key">Prodi / Jenjang</span><span class="review-val">${escapeHtml(p.faculty)} (${escapeHtml(p.degree)} · Smt ${escapeHtml(p.semester)})</span></div>
        <div class="review-row"><span class="review-key">IPK Terakhir</span><span class="review-val">${escapeHtml(p.gpa)}</span></div>
      </div>

      <div class="review-card">
        <h4>Program, Bidang &amp; Berkas</h4>
        <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(pr.type)} (${escapeHtml(pr.mode)})</span></div>
        <div class="review-row"><span class="review-key">Bidang Utama</span><span class="review-val">${escapeHtml(pr.division1)}</span></div>
        <div class="review-row"><span class="review-key">Bidang Alternatif</span><span class="review-val">${escapeHtml(pr.division2)}</span></div>
        <div class="review-row"><span class="review-key">Lokasi</span><span class="review-val">${escapeHtml(pr.locationPref)}</span></div>
        <div class="review-row"><span class="review-key">Periode</span><span class="review-val">${formatDateID(pr.startDate)} – ${formatDateID(pr.endDate)}</span></div>
        <div class="review-row"><span class="review-key">Anggota</span><span class="review-val">${escapeHtml(membersTxt)}</span></div>
        <div class="review-row"><span class="review-key">Berkas Terlampir</span><span class="review-val">${Object.values(docs).filter(Boolean).length} / 5 Dokumen Lengkap</span></div>
      </div>

      <div class="review-card" style="grid-column: 1 / -1;">
        <h4>Judul / Rencana Topik Usulan</h4>
        <p style="font-size: 0.9rem; color: var(--p-navy); font-weight: 500;">${escapeHtml(pr.topic)}</p>
      </div>
    `;
  }

  let isSubmitting = false;

  async function handleFormSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const settings = await getSettings();
    if (!settings.isOpen) {
      showToast('Maaf, pendaftaran saat ini sedang ditutup.');
      return;
    }
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    const consent = document.getElementById('consentCheck');
    if (!consent.checked) {
      document.getElementById('err-consent').classList.add('visible');
      showToast('Centang persetujuan pakta integritas terlebih dahulu.');
      return;
    }
    document.getElementById('err-consent').classList.remove('visible');

    const payload = collectFormData();
    const regCode = generateRegCode();
    const nowIso = new Date().toISOString();

    const record = {
      regCode,
      createdAt: nowIso,
      updatedAt: nowIso,
      status: 'Menunggu Verifikasi',
      adminNote: 'Pengajuan diterima oleh sistem. Menunggu antrean verifikasi administrasi Tim Human Capital PHKT.',
      ...payload
    };

    if (isSubmitting) return;
    isSubmitting = true;
    const submitBtn = document.getElementById('submitFormBtn');
    submitBtn.disabled = true;
    try {
      await addApplicant(record);
    } catch (err) {
      showToast('Pendaftaran gagal terkirim. Periksa koneksi Anda lalu coba lagi.');
      return;
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
    }
    lastCreatedCode = regCode;

    // Clear draft & reset form
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
    document.getElementById('kptaForm').reset();
    document.getElementById('membersContainer').innerHTML = '';
    document.getElementById('groupPanel').classList.remove('active');
    Object.keys(uploadedFiles).forEach((k) => {
      uploadedFiles[k] = null;
      updateUploadCardUI(k, null);
    });
    updateDurationPreview();
    goToStep(1);

    showReceiptModal(record);
  }

  function showReceiptModal(record) {
    document.getElementById('receiptBody').innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; flex-wrap: wrap;">
        <img src="assets/logo-phkt.png" alt="PT Pertamina Hulu Kalimantan Timur" style="height: 34px; width: auto;" />
        <span style="font-size: 0.72rem; font-weight: 700; color: var(--ink-muted); text-transform: uppercase;">Human Capital &middot; Zona 10</span>
      </div>
      <div style="font-size: 0.78rem; text-transform: uppercase; color: var(--ink-muted); font-weight: 700;">Nomor Registrasi Resmi</div>
      <div class="receipt-code">${escapeHtml(record.regCode)}</div>
      <hr style="border: none; border-top: 1px dashed var(--border); margin: 12px 0;" />
      <div class="review-row"><span class="review-key">Nama Pendaftar</span><span class="review-val">${escapeHtml(record.personal.fullName)}</span></div>
      <div class="review-row"><span class="review-key">NIM / Kampus</span><span class="review-val">${escapeHtml(record.personal.nim)} · ${escapeHtml(record.personal.university)}</span></div>
      <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(record.program.type)}</span></div>
      <div class="review-row"><span class="review-key">Bidang Tujuan</span><span class="review-val">${escapeHtml(record.program.division1)}</span></div>
      <div class="review-row"><span class="review-key">Rencana Pelaksanaan</span><span class="review-val">${formatDateID(record.program.startDate)} – ${formatDateID(record.program.endDate)}</span></div>
      <div class="review-row"><span class="review-key">Tanggal Pengajuan</span><span class="review-val">${formatDateID(record.createdAt)}</span></div>
      <div class="review-row"><span class="review-key">Status Awal</span><span class="review-val"><span class="badge ${statusBadgeClass(record.status)}">${escapeHtml(record.status)}</span></span></div>
    `;
    document.getElementById('receiptModal').classList.add('open');
  }

  window.trackFromReceipt = function () {
    closeModal('receiptModal');
    if (lastCreatedCode) {
      window.runTrackSample(lastCreatedCode);
      document.getElementById('cek-status').scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ========================================================================
  // DRAFT AUTO-SAVE
  // ========================================================================
  function saveDraft() {
    const fieldIds = [
      'fullName', 'nim', 'nik', 'email', 'phone', 'university', 'faculty',
      'degree', 'semester', 'gpa', 'address', 'programType', 'mode',
      'division1', 'division2', 'locationPref', 'startDate', 'endDate', 'topic'
    ];
    const draft = {};
    fieldIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) draft[id] = el.value;
    });
    localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(draft));
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (!raw) return;
      const draft = JSON.parse(raw);
      Object.keys(draft).forEach((id) => {
        const el = document.getElementById(id);
        if (el && draft[id] !== undefined) el.value = draft[id];
      });
      toggleGroupPanel();
      updateDurationPreview();
    } catch (e) {
      // Ignore corrupt draft
    }
  }

  // ========================================================================
  // STATUS TRACKER
  // ========================================================================
  function bindTrackerEvents() {
    document.getElementById('trackerForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('trackerQuery').value.trim();
      lookupApplicant(q);
    });
  }

  window.runTrackSample = function (code) {
    document.getElementById('trackerQuery').value = code;
    lookupApplicant(code);
  };

  async function lookupApplicant(query) {
    let found;
    try {
      found = await trackApplicant(query.trim().toUpperCase());
    } catch (err) {
      showToast('Gagal mengecek status. Periksa koneksi Anda lalu coba lagi.');
      return;
    }

    const notFoundEl = document.getElementById('trackerNotFound');
    const resultEl = document.getElementById('trackerResult');

    if (!found) {
      resultEl.classList.remove('active');
      notFoundEl.style.display = 'flex';
      return;
    }

    notFoundEl.style.display = 'none';
    resultEl.classList.add('active');

    const stepOrder = ['Menunggu Verifikasi', 'Seleksi Administrasi', 'Review Fungsi', 'Diterima'];
    const currentIdx = found.status === 'Ditolak' ? 3 : Math.max(0, stepOrder.indexOf(found.status));

    const stepsHtml = [
      { title: '1. Diterima Sistem', desc: 'Berkas masuk ke portal' },
      { title: '2. Seleksi Administrasi', desc: 'Verifikasi HC PHKT' },
      { title: '3. Review Fungsi', desc: 'Penilaian mentor bidang' },
      { title: found.status === 'Ditolak' ? '4. Tidak Lolos' : '4. Diterima / LoA', desc: found.status === 'Ditolak' ? 'Belum memenuhi kuota' : 'Surat penerimaan terbit' }
    ].map((s, idx) => {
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
    }).join('');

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
          <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(found.program.type)}</span></div>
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

  // ========================================================================
  // FAQ ACCORDION
  // ========================================================================
  function bindFaqEvents() {
    document.querySelectorAll('#faqList .faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.parentElement;
        const wasOpen = item.classList.contains('open');
        document.querySelectorAll('#faqList .faq-item').forEach((el) => el.classList.remove('open'));
        if (!wasOpen) item.classList.add('open');
      });
    });
  }
})();
