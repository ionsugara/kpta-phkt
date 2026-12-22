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
    escapeHtml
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
      ui.authWrap.style.display = 'flex';
    });
  }

  function playWelcome() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div');
    el.className = 'welcome';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <canvas class="w-rain"></canvas>
      <div class="w-stage">
        <div class="w-row w-hello"></div>
        <div class="w-title-wrap">
          <div class="w-row w-title"></div>
          <div class="w-line"></div>
        </div>
        <div class="w-sub">Portal Administrasi KPTA PHKT</div>
      </div>`;
    document.body.appendChild(el);

    let frame = 0;
    let timer = 0;
    const close = () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      el.remove();
    };
    el.addEventListener('click', close);
    el.addEventListener('animationend', (e) => {
      if (e.target === el && e.animationName === 'w-exit') close();
    });

    const GLYPHS = '01<>/\\|[]{}#$%&*+=?~:;ABCDEF0123456789';
    const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

    const makeRow = (row, text, startAt, step) =>
      [...text].map((ch, i) => {
        const span = document.createElement('span');
        span.className = 'w-ch';
        span.textContent = '\u00a0';
        row.appendChild(span);
        return { span, ch, at: startAt + i * step, state: 0 };
      });

    const t0 = performance.now();
    const chars = [
      ...makeRow(el.querySelector('.w-hello'), 'SELAMAT DATANG', 0.5, 0.06),
      ...makeRow(el.querySelector('.w-title'), 'SUPER ADMIN', 1.35, 0.1)
    ];

    const paint = (now) => {
      const t = reduce ? 99 : (now - t0) / 1000;
      chars.forEach((c) => {
        if (c.state === 2) return;
        if (c.ch === ' ') {
          c.state = 2;
          return;
        }
        if (t >= c.at) {
          c.span.textContent = c.ch;
          c.span.classList.add('pop');
          c.state = 1;
          if (t >= c.at + 0.18) {
            c.span.classList.remove('pop');
            c.span.classList.add('done');
            c.state = 2;
          }
        } else if (t >= 0.15 && t >= c.at - 0.95) {
          c.span.textContent = randomGlyph();
        }
      });
    };

    const rain = () => {
      const canvas = el.querySelector('.w-rain');
      const ctx = canvas.getContext('2d');
      const size = 18;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const drops = Array.from({ length: Math.ceil(canvas.width / size) }, () => ({
        y: -Math.random() * 40,
        v: 0.5 + Math.random() * 0.9
      }));
      ctx.font = `${size}px ui-monospace, Menlo, Consolas, monospace`;
      timer = setInterval(() => {
        ctx.fillStyle = 'rgba(1, 11, 20, 0.14)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drops.forEach((d, i) => {
          const x = i * size;
          const y = d.y * size;
          ctx.fillStyle = '#d9ff9e';
          ctx.fillText(randomGlyph(), x, y);
          ctx.fillStyle = 'rgba(120, 190, 32, 0.85)';
          ctx.fillText(randomGlyph(), x, y - size);
          d.y += d.v;
          if (y > canvas.height && Math.random() > 0.96) d.y = -Math.random() * 12;
        });
      }, 45);
    };

    const loop = (now) => {
      paint(now);
      frame = requestAnimationFrame(loop);
    };
    if (!reduce) rain();
    loop(t0);
  }

  function enterAdminShell(role) {
    isSuper = role === 'super';
    ui.navAdmins.style.display = isSuper ? '' : 'none';
    document.querySelector('.admin-nav-btn[data-tab="applicants"]').click();
    ui.authWrap.style.display = 'none';
    ui.adminShell.classList.add('active');
    refreshAll();
  }

  async function refreshAll() {
    const settings = await getSettings();

    ui.adminPeriodSubtitle.textContent =
      `${settings.periodName} · Status: ${settings.isOpen ? 'DIBUKA' : 'DITUTUP'}`;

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
    ui.kpiGrid.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Total Pendaftar</div>
        <div class="kpi-val">${total}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Menunggu Verifikasi</div>
        <div class="kpi-val" style="color: #3730A3;">${pending}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Proses Seleksi</div>
        <div class="kpi-val" style="color: var(--p-blue);">${review}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Diterima (LoA)</div>
        <div class="kpi-val" style="color: var(--p-green-dark);">${accepted}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Ditolak</div>
        <div class="kpi-val" style="color: var(--p-red-dark);">${rejected}</div>
      </div>
    `;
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
        <td><strong>${escapeHtml(a.regCode)}</strong><div style="font-size: 0.74rem; color: var(--ink-muted);">${formatDateID(a.createdAt)}</div></td>
        <td>
          <strong>${escapeHtml(a.personal.fullName)}</strong>
          <div style="font-size: 0.78rem; color: var(--ink-muted);">${escapeHtml(a.personal.nim)} · ${escapeHtml(a.personal.university)}</div>
        </td>
        <td>${escapeHtml(a.program.type)}<div style="font-size: 0.75rem; color: var(--ink-muted);">${escapeHtml(a.program.mode)}</div></td>
        <td>${escapeHtml(a.program.division1)}</td>
        <td><strong>${escapeHtml(a.personal.gpa)}</strong></td>
        <td><span class="badge ${statusBadgeClass(a.status)}">${escapeHtml(a.status)}</span></td>
        <td>
          <div style="display: flex; gap: 6px;">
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
          <span class="review-val">${d ? `${escapeHtml(d.name)} (${formatBytes(d.size)})` : 'Tidak tersedia'}</span>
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
          <div class="review-row"><span class="review-key">NIM / NIK</span><span class="review-val">${escapeHtml(item.personal.nim)} / ${escapeHtml(item.personal.nik)}</span></div>
          <div class="review-row"><span class="review-key">Email / WA</span><span class="review-val">${escapeHtml(item.personal.email)}<br/>${escapeHtml(item.personal.phone)}</span></div>
          <div class="review-row"><span class="review-key">Kampus</span><span class="review-val">${escapeHtml(item.personal.university)}</span></div>
          <div class="review-row"><span class="review-key">Prodi / IPK</span><span class="review-val">${escapeHtml(item.personal.faculty)} · IPK ${escapeHtml(item.personal.gpa)}</span></div>
        </div>
        <div class="review-card">
          <h4>Rencana Program</h4>
          <div class="review-row"><span class="review-key">Program</span><span class="review-val">${escapeHtml(item.program.type)}</span></div>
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

  async function deleteApplicant(regCode) {
    if (!confirm(`Hapus data pendaftar ${regCode}?`)) return;

    const saved = await removeApplicant(regCode);

    if (!saved) {
      showToast('Gagal menghapus data pendaftar.');
      return;
    }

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
          <td><strong>${rem}</strong></td>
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
    ui.setContactPhone.value = s.contactPhone;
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
        contactPhone: ui.setContactPhone.value.trim(),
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
        a.program.type,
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

    const csv = [headers.map(csvCell).join(','), ...rows].join('\r\n');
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
