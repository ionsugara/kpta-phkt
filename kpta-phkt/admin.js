(function () {
  const {
    db,
    collectRefs,
    createToast,
    onAction,
    getSettings,
    getDivisions,
    formatDateID,
    formatBytes,
    statusBadgeClass,
    escapeHtml,
    programLabel
  } = window.PHKT;

  let ui;
  let showToast;
  let activeDetailCode = '';
  let isSuper = false;

  function rowToApplicant(row) {
    const data = row.applicant_data || {};
    return {
      ...data,
      personal: data.personal || {},
      program: data.program || {},
      documents: data.documents || {},
      regCode: row.reg_code,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async function getApplicants() {
    const { data, error } = await db
      .from('applicants')
      .select('reg_code, status, applicant_data, created_at, updated_at')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Gagal mengambil applicants:', error);
      showToast('Gagal memuat data pendaftar.');
      return [];
    }
    return data.map(rowToApplicant);
  }

  async function updateApplicant(record) {
    const { regCode, status, createdAt, updatedAt, ...data } = record;
    const { data: rows, error } = await db
      .from('applicants')
      .update({ status, applicant_data: data, updated_at: new Date().toISOString() })
      .eq('reg_code', regCode)
      .select('reg_code');
    if (error || !rows || rows.length === 0) {
      console.error('Gagal memperbarui applicant:', error);
      return false;
    }
    return true;
  }

  async function removeApplicant(regCode) {
    const { data, error } = await db
      .from('applicants')
      .delete()
      .eq('reg_code', regCode)
      .select('reg_code');
    if (error || !data || data.length === 0) {
      console.error('Gagal menghapus applicant:', error);
      return false;
    }
    return true;
  }

  async function saveSingleton(table, column, value) {
    const { data: rows, error } = await db
      .from(table)
      .update({ [column]: value, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select('id');
    if (error || !rows || rows.length === 0) {
      console.error(`Gagal menyimpan ${table}:`, error);
      return false;
    }
    return true;
  }

  const saveSettings = (next) => saveSingleton('site_settings', 'settings', next);
  const saveDivisions = (list) => saveSingleton('divisions', 'data', list);

  document.addEventListener('DOMContentLoaded', async () => {
    ui = collectRefs();
    showToast = createToast(ui.toast);

    bindActions();
    bindAuthEvents();
    bindNavTabs();
    bindToolbarEvents();
    bindSettingsForm();
    bindAdminForm();

    const {
      data: { session }
    } = await db.auth.getSession();

    if (session) {
      const { data: admin, error } = await db
        .from('admin_users')
        .select('role')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!error && admin) {
        enterAdminShell(admin.role);
      } else {
        await db.auth.signOut();
      }
    }
  });

  function bindActions() {
    onAction({
      'open-detail': (el) => openDetailModal(el.dataset.code),
      'delete-applicant': (el) => deleteApplicant(el.dataset.code),
      'save-quota': (el) => saveDivisionQuota(el.closest('tr')),
      'close-detail': closeDetailModal,
      'open-doc': (el) => openDocument(el.dataset.path),
      'reset-admin-pass': (el) => resetAdminPassword(el.dataset.id, el.dataset.email),
      'remove-admin': (el) => removeAdmin(el.dataset.id, el.dataset.email)
    });
  }

  async function bindAuthEvents() {
    ui.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const email = ui.loginEmail.value.trim().toLowerCase();
      const pass = ui.loginPass.value;
      const errEl = ui.loginErr;

      errEl.classList.remove('visible');

      const { data, error } = await db.auth.signInWithPassword({
        email,
        password: pass
      });

      if (error || !data.user) {
        errEl.classList.add('visible');
        return;
      }

      const { data: admin, error: adminError } = await db
        .from('admin_users')
        .select('role')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (adminError || !admin) {
        await db.auth.signOut();
        errEl.classList.add('visible');
        return;
      }

      enterAdminShell(admin.role);
      if (admin.role === 'super') playWelcome();
    });

    ui.logoutBtn.addEventListener('click', async () => {
      await db.auth.signOut();

      isSuper = false;
      ui.adminShell.classList.remove('active');
      ui.authWrap.style.display = '';
    });
  }

  function playWelcome() {
    const el = document.createElement('div');
    el.className = 'welcome';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div class="w-stage">
        <div class="w-mask w-hello"><span style="--d: 0.35s">Selamat Datang</span></div>
        <div class="w-mask w-title"><span style="--d: 0.55s">Super Admin</span></div>
        <div class="w-line"></div>
      </div>`;

    const close = () => el.remove();
    el.addEventListener('click', close);
    el.addEventListener('animationend', (e) => {
      if (e.target === el && e.animationName === 'w-out') close();
    });
    document.body.appendChild(el);
  }

  function enterAdminShell(role) {
    isSuper = role === 'super';
    ui.navAdmins.style.display = isSuper ? '' : 'none';
    ui.sideRole.textContent = isSuper ? 'Super Admin' : 'Admin';
    document.querySelector('.admin-nav-btn[data-tab="applicants"]').click();
    ui.authWrap.style.display = 'none';
    ui.adminShell.classList.add('active');
    refreshAll();
  }

  async function refreshAll() {
    const settings = await getSettings();

    ui.adminPeriodSubtitle.textContent =
      `${settings.periodName} · Pendaftaran ${settings.isOpen ? 'dibuka' : 'ditutup'}`;
    ui.adminPeriodSubtitle.classList.toggle('closed', !settings.isOpen);

    await renderKPIs();
    await renderApplicantsTable();
    await renderQuotasTable();
    await loadSettingsIntoForm();
    if (isSuper) await renderAdminsTable();
  }

  function bindNavTabs() {
    document.querySelectorAll('.admin-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.admin-nav-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.tab;
        document.querySelectorAll('.admin-tab').forEach((t) => {
          t.classList.toggle('active', t.id === `tab-${target}`);
        });
      });
    });
  }

  async function renderKPIs() {
    const list = await getApplicants();

    const total = list.length;
    const pending = list.filter((a) => a.status === 'Menunggu Verifikasi').length;
    const review = list.filter(
      (a) => a.status === 'Seleksi Administrasi' || a.status === 'Review Fungsi'
    ).length;
    const accepted = list.filter((a) => a.status === 'Diterima').length;
    const rejected = list.filter((a) => a.status === 'Ditolak').length;
    const ICONS = {
      total: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
      wait: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      review: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
      ok: '<path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/>',
      no: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>'
    };
    const cards = [
      ['Total Pendaftar', total, '#006cb8', ICONS.total, 'Seluruh pengajuan masuk', 100],
      ['Menunggu Verifikasi', pending, '#6366f1', ICONS.wait, 'Belum ditinjau HC', total && (pending / total) * 100],
      ['Proses Seleksi', review, '#0ea5e9', ICONS.review, 'Administrasi & review fungsi', total && (review / total) * 100],
      ['Diterima (LoA)', accepted, '#568e12', ICONS.ok, 'Lolos seleksi', total && (accepted / total) * 100],
      ['Ditolak', rejected, '#c8141b', ICONS.no, 'Tidak lolos seleksi', total && (rejected / total) * 100]
    ];
    ui.kpiGrid.innerHTML = cards
      .map(
        ([label, value, color, icon, sub, pct]) => `
      <div class="kpi-card" style="--kc: ${color};">
        <div class="kpi-head">
          <div class="kpi-label">${label}</div>
          <div class="kpi-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></div>
        </div>
        <div class="kpi-val" data-count="${value}">0</div>
        <div class="kpi-bar"><i data-w="${Math.round(pct)}"></i></div>
        <div class="kpi-sub">${sub}</div>
      </div>`
      )
      .join('');

    requestAnimationFrame(() => {
      ui.kpiGrid.querySelectorAll('.kpi-bar i').forEach((bar) => {
        bar.style.setProperty('--w', `${bar.dataset.w}%`);
      });
      ui.kpiGrid.querySelectorAll('[data-count]').forEach(countUp);
    });

    renderInsights(list, { pending, review, accepted, rejected });
  }

  function countUp(el) {
    const target = Number(el.dataset.count) || 0;
    if (target === 0) {
      el.textContent = '0';
      return;
    }
    const start = performance.now();
    const duration = 700;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderInsights(list, counts) {
    const total = list.length;
    const parts = [
      ['Menunggu Verifikasi', counts.pending, '#6366f1'],
      ['Proses Seleksi', counts.review, '#0ea5e9'],
      ['Diterima', counts.accepted, '#78be20'],
      ['Ditolak', counts.rejected, '#ed1c24']
    ];

    if (total === 0) {
      ui.statusDist.innerHTML = '<div class="empty-note">Belum ada pendaftar.</div>';
      ui.divisionDist.innerHTML = '<div class="empty-note">Belum ada data bidang.</div>';
      return;
    }

    ui.statusDist.innerHTML = `
      <div class="dist-bar">
        ${parts.map(([, n, c]) => `<span style="--c: ${c}; --w: ${(n / total) * 100}%"></span>`).join('')}
      </div>
      <div class="dist-legend">
        ${parts.map(([label, n, c]) => `<div><i style="--c: ${c}"></i>${label}<b>${n}</b></div>`).join('')}
      </div>`;

    const byDivision = {};
    list.forEach((a) => {
      const name = a.program.division1;
      if (name) byDivision[name] = (byDivision[name] || 0) + 1;
    });
    const top = Object.entries(byDivision)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 6);
    const max = top.length ? top[0][1] : 1;

    ui.divisionDist.innerHTML = top
      .map(
        ([name, n]) => `
      <div class="hbar-row">
        <span class="hbar-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <span class="hbar-track"><i style="--w: ${(n / max) * 100}%"></i></span>
        <span class="hbar-num">${n}</span>
      </div>`
      )
      .join('');
  }

  function bindToolbarEvents() {
    ['searchInput', 'filterStatus', 'filterProgram'].forEach((id) => {
      ui[id].addEventListener('input', renderApplicantsTable);
      ui[id].addEventListener('change', renderApplicantsTable);
    });

    ui.statusUpdateForm.addEventListener('submit', handleStatusUpdate);
    ui.exportCsvBtn.addEventListener('click', exportCsv);
  }

  async function getFilteredApplicants() {
    const q = ui.searchInput.value.trim().toLowerCase();
    const st = ui.filterStatus.value;
    const pr = ui.filterProgram.value;

    const applicants = await getApplicants();

    return applicants.filter((item) => {
      if (st !== 'Semua' && item.status !== st) return false;
      if (pr !== 'Semua' && item.program.type !== pr) return false;
      if (q) {
        const hay = [
          item.regCode,
          item.personal.fullName,
          item.personal.nim,
          item.personal.university,
          item.program.division1
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function initials(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((words[0] || '?')[0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }

  async function renderApplicantsTable() {
    const list = await getFilteredApplicants();
    const tbody = ui.applicantsTbody;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--ink-muted); padding: 28px;">Tidak ada data pendaftar yang cocok dengan filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (a) => `
      <tr>
        <td><span class="code-chip">${escapeHtml(a.regCode)}</span><div style="font-size: 0.74rem; color: var(--ink-muted); margin-top: 4px;">${formatDateID(a.createdAt)}</div></td>
        <td>
          <div class="person">
            <span class="avatar">${escapeHtml(initials(a.personal.fullName))}</span>
            <div class="person-meta">
              <strong>${escapeHtml(a.personal.fullName)}</strong>
              <small>${escapeHtml(a.personal.nim)} · ${escapeHtml(a.personal.university)}</small>
            </div>
          </div>
        </td>
        <td><span class="prog-tag ${a.program.type.includes('Akhir') ? 'prog-ta' : 'prog-kp'}">${escapeHtml(programLabel(a.program.type))}</span><div style="font-size: 0.75rem; color: var(--ink-muted); margin-top: 4px;">${escapeHtml(a.program.mode)}</div></td>
        <td>${escapeHtml(a.program.division1)}</td>
        <td><strong>${escapeHtml(a.personal.gpa)}</strong></td>
        <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.status)}</span></td>
        <td>
          <div class="row-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="open-detail" data-code="${escapeHtml(a.regCode)}">Tinjau</button>
            <button type="button" class="btn btn-outline btn-sm" data-action="delete-applicant" data-code="${escapeHtml(a.regCode)}">Hapus</button>
          </div>
        </td>
      </tr>
    `
      )
      .join('');
  }

  async function openDetailModal(regCode) {
    const applicants = await getApplicants();
    const item = applicants.find((a) => a.regCode === regCode);
    if (!item) return;
    activeDetailCode = regCode;

    ui.detailRegCode.textContent = item.regCode;
    ui.detailStatusSelect.value = item.status;
    ui.detailAdminNote.value = item.adminNote || '';

    const docLabels = {
      suratPengantar: 'Surat Pengantar Kampus',
      proposal: 'Proposal KP / TA',
      cvTranskrip: 'CV & Transkrip Nilai',
      ktmKtp: 'Scan KTM & KTP',
      bpjs: 'Bukti BPJS / Asuransi'
    };

    const docsHtml = Object.keys(docLabels)
      .map((k) => {
        const d = item.documents && item.documents[k];
        return `
        <div class="review-row">
          <span class="review-key">${docLabels[k]}</span>
          <span class="review-val">${
            d
              ? `${escapeHtml(d.name)} (${formatBytes(d.size)})${
                  d.path
                    ? ` <button type="button" class="btn btn-outline btn-sm" style="margin-left: 8px;" data-action="open-doc" data-path="${escapeHtml(d.path)}">Buka</button>`
                    : ''
                }`
              : 'Tidak tersedia'
          }</span>
        </div>
      `;
      })
      .join('');

    const membersHtml =
      item.program.members && item.program.members.length > 0
        ? item.program.members
            .map((m) => `${escapeHtml(m.name)} (${escapeHtml(m.nim)} - ${escapeHtml(m.major)})`)
            .join('<br />')
        : 'Individu';

    ui.detailContent.innerHTML = `
      <div class="review-grid" style="margin-bottom: 12px;">
        <div class="review-card">
          <h4>Biodata &amp; Akademik</h4>
          <div class="review-row"><span class="review-key">Nama</span><span class="review-val">${escapeHtml(item.personal.fullName)}</span></div>
          <div class="review-row"><span class="review-key">NIM</span><span class="review-val">${escapeHtml(item.personal.nim)}</span></div>
          <div class="review-row"><span class="review-key">Email / WA</span><span class="review-val">${escapeHtml(item.personal.email)}<br/>${escapeHtml(item.personal.phone)}</span></div>
          <div class="review-row"><span class="review-key">Kampus</span><span class="review-val">${escapeHtml(item.personal.university)}</span></div>
          <div class="review-row"><span class="review-key">Prodi / IPK</span><span class="review-val">${escapeHtml(item.personal.faculty)} · IPK ${escapeHtml(item.personal.gpa)}</span></div>
        </div>
        <div class="review-card">
          <h4>Rencana Program</h4>
          <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(programLabel(item.program.type))}</span></div>
          <div class="review-row"><span class="review-key">Bidang 1</span><span class="review-val">${escapeHtml(item.program.division1)}</span></div>
          <div class="review-row"><span class="review-key">Bidang 2</span><span class="review-val">${escapeHtml(item.program.division2 || '-')}</span></div>
          <div class="review-row"><span class="review-key">Lokasi</span><span class="review-val">${escapeHtml(item.program.locationPref)}</span></div>
          <div class="review-row"><span class="review-key">Jadwal</span><span class="review-val">${formatDateID(item.program.startDate)} – ${formatDateID(item.program.endDate)}</span></div>
          <div class="review-row"><span class="review-key">Anggota</span><span class="review-val">${membersHtml}</span></div>
        </div>
      </div>
      <div class="review-card" style="margin-bottom: 12px;">
        <h4>Topik / Judul Usulan</h4>
        <p style="font-size: 0.88rem; color: var(--p-navy);">${escapeHtml(item.program.topic)}</p>
      </div>
      <div class="review-card">
        <h4>Lampiran Berkas Persyaratan</h4>
        ${docsHtml}
      </div>
    `;

    ui.detailModal.classList.add('open');
  }

  function closeDetailModal() {
    ui.detailModal.classList.remove('open');
    activeDetailCode = '';
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!activeDetailCode) return;

    const nextStatus = ui.detailStatusSelect.value;
    const nextNote = ui.detailAdminNote.value.trim();

    const list = await getApplicants();
    const idx = list.findIndex((a) => a.regCode === activeDetailCode);
    if (idx === -1) return;

    const prevStatus = list[idx].status;
    const divName = list[idx].program.division1;

    list[idx].status = nextStatus;
    list[idx].adminNote = nextNote;
    list[idx].updatedAt = new Date().toISOString();
    const saved = await updateApplicant(list[idx]);

    if (!saved) {
      showToast('Gagal menyimpan perubahan status.');
      return;
    }
    if (prevStatus !== nextStatus) {
      const divisions = await getDivisions();
      const divIdx = divisions.findIndex((d) => d.name === divName);
      if (divIdx !== -1) {
        if (nextStatus === 'Diterima' && prevStatus !== 'Diterima') {
          divisions[divIdx].filled = Math.min(
            divisions[divIdx].quota,
            divisions[divIdx].filled + 1
          );
        } else if (prevStatus === 'Diterima' && nextStatus !== 'Diterima') {
          divisions[divIdx].filled = Math.max(0, divisions[divIdx].filled - 1);
        }
        await saveDivisions(divisions);
      }
    }

    closeDetailModal();
    await refreshAll();
    showToast(`Status ${list[idx].regCode} diperbarui menjadi "${nextStatus}".`);
  }

  async function openDocument(path) {
    const viewer = window.open('', '_blank');
    const { data, error } = await db.storage.from('berkas').createSignedUrl(path, 300);
    if (error || !data) {
      if (viewer) viewer.close();
      showToast('Berkas tidak bisa dibuka.');
      return;
    }
    if (viewer) viewer.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  }

  async function deleteApplicant(regCode) {
    if (!confirm(`Hapus data pendaftar ${regCode}?`)) return;

    const target = (await getApplicants()).find((a) => a.regCode === regCode);
    const files = Object.values((target && target.documents) || {})
      .map((d) => d && d.path)
      .filter(Boolean);

    const saved = await removeApplicant(regCode);

    if (!saved) {
      showToast('Gagal menghapus data pendaftar.');
      return;
    }

    if (files.length) await db.storage.from('berkas').remove(files);

    await refreshAll();
    showToast('Data pendaftar dihapus.');
  }

  async function renderQuotasTable() {
    const divisions = await getDivisions();
    const tbody = ui.quotasTbody;

    tbody.innerHTML = divisions
      .map((d) => {
        const rem = Math.max(0, d.quota - d.filled);
        return `
        <tr data-division="${escapeHtml(d.id)}">
          <td><strong>${escapeHtml(d.name)}</strong></td>
          <td>${escapeHtml(d.category)}</td>
          <td>${escapeHtml(d.location)}</td>
          <td><input type="number" min="0" max="50" class="form-control" style="width: 82px; padding: 6px 10px;" data-field="quota" value="${d.quota}" /></td>
          <td><input type="number" min="0" max="50" class="form-control" style="width: 82px; padding: 6px 10px;" data-field="filled" value="${d.filled}" /></td>
          <td class="quota-cell"><strong>${rem}</strong> <span style="color: var(--ink-muted); font-size: 0.76rem;">tersisa</span>
            <div class="quota-meter"><i style="--w: ${d.quota ? Math.min(100, (d.filled / d.quota) * 100) : 0}%; --mc: ${rem === 0 ? 'var(--p-red)' : d.quota && d.filled / d.quota > 0.7 ? '#f59e0b' : 'var(--p-green)'}"></i></div>
          </td>
          <td><button type="button" class="btn btn-primary btn-sm" data-action="save-quota">Simpan</button></td>
        </tr>
      `;
      })
      .join('');
  }

  async function saveDivisionQuota(row) {
    const id = row.dataset.division;
    const num = (field) => parseInt(row.querySelector(`[data-field="${field}"]`).value, 10) || 0;
    const total = Math.max(0, num('quota'));
    const filled = Math.max(0, Math.min(total, num('filled')));

    const divisions = await getDivisions();
    const idx = divisions.findIndex((d) => d.id === id);
    if (idx === -1) return;

    divisions[idx].quota = total;
    divisions[idx].filled = filled;
    const divisionSaved = await saveDivisions(divisions);

    if (!divisionSaved) {
      showToast('Gagal menyimpan perubahan kuota divisi.');
      return;
    }
    await renderQuotasTable();
    showToast(`Kuota "${divisions[idx].name}" diperbarui.`);
  }

  async function loadSettingsIntoForm() {
    const s = await getSettings();
    ui.setPeriodName.value = s.periodName;
    ui.setDeadlineDate.value = s.deadlineDate;
    ui.setAnnouncementDate.value = s.announcementDate;
    ui.setIsOpen.value = String(s.isOpen);
    ui.setContactEmail.value = s.contactEmail;
    ui.setOfficeAddress.value = s.officeAddress;
  }

  function bindSettingsForm() {
    ui.settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prev = await getSettings();
      const next = {
        ...prev,
        periodName: ui.setPeriodName.value.trim(),
        deadlineDate: ui.setDeadlineDate.value,
        announcementDate: ui.setAnnouncementDate.value,
        isOpen: ui.setIsOpen.value === 'true',
        contactEmail: ui.setContactEmail.value.trim(),
        officeAddress: ui.setOfficeAddress.value.trim()
      };
      const saved = await saveSettings(next);

      if (!saved) {
        showToast('Gagal menyimpan pengaturan portal.');
        return;
      }

      await refreshAll();
      showToast('Pengaturan portal berhasil disimpan.');
    });
  }

  const ADMIN_ERRORS = {
    email_exists: 'Email itu sudah terdaftar sebagai akun.',
    invalid_email: 'Format email tidak valid.',
    weak_password: 'Password minimal 8 karakter.',
    protected: 'Akun super admin dan akun sendiri tidak bisa diubah dari sini.',
    forbidden: 'Hanya super admin yang boleh mengelola admin.'
  };

  async function callAdminApi(body) {
    const { data, error } = await db.functions.invoke('manage-admins', { body });
    if (error || !data) return { ok: false, error: 'network' };
    return data;
  }

  function adminErrorText(code) {
    return ADMIN_ERRORS[code] || 'Permintaan gagal. Coba lagi.';
  }

  async function renderAdminsTable() {
    const res = await callAdminApi({ action: 'list' });
    if (!res.ok) {
      ui.adminsTbody.innerHTML =
        '<tr><td colspan="3" style="text-align:center; color: var(--ink-muted); padding: 24px;">Daftar admin gagal dimuat.</td></tr>';
      return;
    }
    ui.adminsTbody.innerHTML = res.admins
      .map((a) => {
        const actions =
          a.role === 'super'
            ? '<span style="font-size: 0.8rem; color: var(--ink-muted);">Tidak bisa diubah</span>'
            : `<div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button type="button" class="btn btn-outline btn-sm" data-action="reset-admin-pass" data-id="${escapeHtml(a.user_id)}" data-email="${escapeHtml(a.email)}">Ganti Password</button>
                <button type="button" class="btn btn-outline btn-sm" data-action="remove-admin" data-id="${escapeHtml(a.user_id)}" data-email="${escapeHtml(a.email)}">Hapus</button>
              </div>`;
        return `<tr>
          <td><strong>${escapeHtml(a.email)}</strong></td>
          <td><span class="badge ${a.role === 'super' ? 'badge-accepted' : 'badge-pending'}">${a.role === 'super' ? 'Super Admin' : 'Admin'}</span></td>
          <td>${actions}</td>
        </tr>`;
      })
      .join('');
  }

  function bindAdminForm() {
    ui.addAdminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await callAdminApi({
        action: 'create',
        email: ui.newAdminEmail.value.trim(),
        password: ui.newAdminPass.value
      });
      if (!res.ok) {
        showToast(adminErrorText(res.error));
        return;
      }
      ui.addAdminForm.reset();
      await renderAdminsTable();
      showToast('Admin baru ditambahkan.');
    });
  }

  async function resetAdminPassword(id, email) {
    const password = prompt(`Password baru untuk ${email} (min. 8 karakter):`);
    if (!password) return;
    const res = await callAdminApi({ action: 'set_password', user_id: id, password });
    showToast(res.ok ? 'Password diperbarui.' : adminErrorText(res.error));
  }

  async function removeAdmin(id, email) {
    if (!confirm(`Hapus akses admin ${email}? Akunnya akan dihapus.`)) return;
    const res = await callAdminApi({ action: 'remove', user_id: id });
    if (!res.ok) {
      showToast(adminErrorText(res.error));
      return;
    }
    await renderAdminsTable();
    showToast('Admin dihapus.');
  }

  async function exportCsv() {
    const list = await getFilteredApplicants();
    if (list.length === 0) {
      showToast('Tidak ada data untuk diekspor.');
      return;
    }

    const headers = [
      'Kode Registrasi',
      'Tanggal Daftar',
      'Nama Lengkap',
      'NIM',
      'Email',
      'WhatsApp',
      'Universitas',
      'Fakultas/Prodi',
      'Jenjang',
      'IPK',
      'Program',
      'Mode',
      'Bidang Utama',
      'Lokasi',
      'Mulai',
      'Selesai',
      'Topik',
      'Status'
    ];

    // cegah formula injection di Excel
    const csvCell = (val) => {
      let text = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = list.map((a) =>
      [
        a.regCode,
        a.createdAt,
        a.personal.fullName,
        a.personal.nim,
        a.personal.email,
        a.personal.phone,
        a.personal.university,
        a.personal.faculty,
        a.personal.degree,
        a.personal.gpa,
        programLabel(a.program.type),
        a.program.mode,
        a.program.division1,
        a.program.locationPref,
        a.program.startDate,
        a.program.endDate,
        a.program.topic,
        a.status
      ]
        .map(csvCell)
        .join(',')
    );

    // BOM agar UTF-8 terbaca, sep=, agar Excel semua locale memisah kolom dengan koma
    const csv = '\ufeffsep=,\r\n' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pendaftar-kpta-phkt-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('File CSV berhasil diunduh.');
  }
})();
