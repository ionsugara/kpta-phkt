/* ==========================================================================
   ADMIN PANEL LOGIC — HUMAN CAPITAL PHKT
   ========================================================================== */

(function () {
  const {
   supabaseClient,
    STORAGE_KEYS,
    DEFAULT_SETTINGS,
    DEFAULT_DIVISIONS,
    DEFAULT_APPLICANTS,
    getSettings,
    saveSettings,
    getDivisions,
    saveDivisions,
    getApplicants,
    saveApplicants,
    formatDateID,
    formatBytes,
    statusBadgeClass,
    escapeHtml
  } = window.PHKT_DATA;

  const SESSION_KEY = 'phkt_kpta_admin_session_v1';
  let activeDetailCode = '';

  document.addEventListener('DOMContentLoaded', async () => {
    bindAuthEvents();
    bindNavTabs();
    bindToolbarEvents();
    bindSettingsForm();

   const { data: { session } } = await supabaseClient.auth.getSession();

if (session) {
  const { data: admin, error } = await supabaseClient
    .from('admin_users')
    .select('user_id')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (!error && admin) {
    enterAdminShell();
  } else {
    await supabaseClient.auth.signOut();
  }
}
  });

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  // ========================================================================
  // AUTH
  // ========================================================================
async function bindAuthEvents() {
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const pass = document.getElementById('loginPass').value;
    const errEl = document.getElementById('loginErr');

    errEl.classList.remove('visible');

    // 1. Login melalui Supabase Auth
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password: pass
    });

    if (error || !data.user) {
      errEl.classList.add('visible');
      return;
    }

    // 2. Periksa apakah akun terdaftar sebagai admin
    const { data: admin, error: adminError } = await supabaseClient
      .from('admin_users')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (adminError || !admin) {
      await supabaseClient.auth.signOut();
      errEl.classList.add('visible');
      return;
    }

    // 3. Admin berhasil masuk
    enterAdminShell();
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();

    document.getElementById('adminShell').classList.remove('active');
    document.getElementById('authWrap').style.display = 'flex';
  });
}
  function enterAdminShell() {
    document.getElementById('authWrap').style.display = 'none';
    document.getElementById('adminShell').classList.add('active');
    refreshAll();
  }

async function refreshAll() {
  const settings = await getSettings();

   document.getElementById('adminPeriodSubtitle').textContent =
  `${settings.periodName} · Status: ${settings.isOpen ? 'DIBUKA' : 'DITUTUP'}`;

  await renderKPIs();
  await renderApplicantsTable();
  await renderQuotasTable();
  await loadSettingsIntoForm();
}

  // ========================================================================
  // NAVIGATION TABS
  // ========================================================================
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

  // ========================================================================
  // KPI
  // ========================================================================
  async function renderKPIs() {
  const list = await getApplicants();

  const total = list.length;
  const pending = list.filter((a) => a.status === 'Menunggu Verifikasi').length;
  const review = list.filter((a) => a.status === 'Seleksi Administrasi' || a.status === 'Review Fungsi').length;
  const accepted = list.filter((a) => a.status === 'Diterima').length;
  const rejected = list.filter((a) => a.status === 'Ditolak').length;
    document.getElementById('kpiGrid').innerHTML = `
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

  // ========================================================================
  // APPLICANTS TABLE & FILTERING
  // ========================================================================
function bindToolbarEvents() {
  ['searchInput', 'filterStatus', 'filterProgram'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderApplicantsTable);
    document.getElementById(id).addEventListener('change', renderApplicantsTable);
  });

  document.getElementById('statusUpdateForm').addEventListener('submit', handleStatusUpdate);
  document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);

  document.getElementById('resetSeedBtn').addEventListener('click', async () => {
    if (!confirm('Kembalikan data pendaftar, kuota, dan pengaturan ke data awal demo?')) return;

    const applicantsSaved = await saveApplicants(DEFAULT_APPLICANTS);
    const divisionsSaved = await saveDivisions(DEFAULT_DIVISIONS);
    const settingsSaved = await saveSettings(DEFAULT_SETTINGS);

    if (!applicantsSaved || !divisionsSaved || !settingsSaved) {
      showToast('Gagal memulihkan sebagian data. Periksa koneksi dan izin Supabase.');
      return;
    }

    await refreshAll();
    showToast('Data demo berhasil dipulihkan.');
  });
}

 async function getFilteredApplicants() {
    const q = document.getElementById('searchInput').value.trim().toLowerCase();
    const st = document.getElementById('filterStatus').value;
    const pr = document.getElementById('filterProgram').value;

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
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

 async function renderApplicantsTable() {
  const list = await getFilteredApplicants()
    const tbody = document.getElementById('applicantsTbody');

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--ink-muted); padding: 28px;">Tidak ada data pendaftar yang cocok dengan filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((a) => `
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
            <button type="button" class="btn btn-primary btn-sm" onclick="openDetailModal('${escapeHtml(a.regCode)}')">Tinjau</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="deleteApplicant('${escapeHtml(a.regCode)}')">Hapus</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

window.openDetailModal = async function (regCode) {
  const applicants = await getApplicants();
  const item = applicants.find((a) => a.regCode === regCode);
    if (!item) return;
    activeDetailCode = regCode;

    document.getElementById('detailRegCode').textContent = item.regCode;
    document.getElementById('detailStatusSelect').value = item.status;
    document.getElementById('detailAdminNote').value = item.adminNote || '';

    const docLabels = {
      suratPengantar: 'Surat Pengantar Kampus',
      proposal: 'Proposal KP / TA',
      cvTranskrip: 'CV & Transkrip Nilai',
      ktmKtp: 'Scan KTM & KTP',
      bpjs: 'Bukti BPJS / Asuransi'
    };

    const docsHtml = Object.keys(docLabels).map((k) => {
      const d = item.documents && item.documents[k];
      return `
        <div class="review-row">
          <span class="review-key">${docLabels[k]}</span>
          <span class="review-val">${d ? `${escapeHtml(d.name)} (${formatBytes(d.size)})` : 'Tidak tersedia'}</span>
        </div>
      `;
    }).join('');

    const membersHtml = (item.program.members && item.program.members.length > 0)
      ? item.program.members.map((m) => `${escapeHtml(m.name)} (${escapeHtml(m.nim)} - ${escapeHtml(m.major)})`).join('<br />')
      : 'Individu';

    document.getElementById('detailContent').innerHTML = `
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

    document.getElementById('detailModal').classList.add('open');
  };

  window.closeDetailModal = function () {
    document.getElementById('detailModal').classList.remove('open');
    activeDetailCode = '';
  };

 async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!activeDetailCode) return;

    const nextStatus = document.getElementById('detailStatusSelect').value;
    const nextNote = document.getElementById('detailAdminNote').value.trim();

    const list = await getApplicants();
    const idx = list.findIndex((a) => a.regCode === activeDetailCode);
    if (idx === -1) return;

    const prevStatus = list[idx].status;
    const divName = list[idx].program.division1;

    list[idx].status = nextStatus;
    list[idx].adminNote = nextNote;
    list[idx].updatedAt = new Date().toISOString();
    const saved = await saveApplicants(list);

if (!saved) {
  showToast('Gagal menyimpan perubahan status.');
  return;
}
    // Sinkronkan kuota terisi jika status berubah ke/dari Diterima
    if (prevStatus !== nextStatus) {
      const divisions = await getDivisions();
      const divIdx = divisions.findIndex((d) => d.name === divName);
      if (divIdx !== -1) {
        if (nextStatus === 'Diterima' && prevStatus !== 'Diterima') {
          divisions[divIdx].filled = Math.min(divisions[divIdx].quota, divisions[divIdx].filled + 1);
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

 window.deleteApplicant = async function (regCode) {
  if (!confirm(`Hapus data pendaftar ${regCode}?`)) return;

  const applicants = await getApplicants();
  const list = applicants.filter((a) => a.regCode !== regCode);

  const saved = await saveApplicants(list);

  if (!saved) {
    showToast('Gagal menghapus data pendaftar.');
    return;
  }

  await refreshAll();
  showToast('Data pendaftar dihapus.');
};

  // ========================================================================
  // QUOTAS MANAGEMENT
  // ========================================================================
  async function renderQuotasTable() {
    const divisions = await getDivisions();
    const tbody = document.getElementById('quotasTbody');

    tbody.innerHTML = divisions.map((d) => {
      const rem = Math.max(0, d.quota - d.filled);
      return `
        <tr>
          <td><strong>${escapeHtml(d.name)}</strong></td>
          <td>${escapeHtml(d.category)}</td>
          <td>${escapeHtml(d.location)}</td>
          <td><input type="number" min="0" max="50" class="form-control" style="width: 82px; padding: 6px 10px;" id="q-total-${d.id}" value="${d.quota}" /></td>
          <td><input type="number" min="0" max="50" class="form-control" style="width: 82px; padding: 6px 10px;" id="q-filled-${d.id}" value="${d.filled}" /></td>
          <td><strong>${rem}</strong></td>
          <td><button type="button" class="btn btn-primary btn-sm" onclick="saveDivisionQuota('${d.id}')">Simpan</button></td>
        </tr>
      `;
    }).join('');
  }

  window.saveDivisionQuota = async function (id) {
    const total = Math.max(0, parseInt(document.getElementById(`q-total-${id}`).value, 10) || 0);
    const filled = Math.max(0, Math.min(total, parseInt(document.getElementById(`q-filled-${id}`).value, 10) || 0));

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
  };

  // ========================================================================
  // SETTINGS
  // ========================================================================
async function loadSettingsIntoForm() {
    const s = await getSettings();
    document.getElementById('setPeriodName').value = s.periodName;
    document.getElementById('setDeadlineDate').value = s.deadlineDate;
    document.getElementById('setAnnouncementDate').value = s.announcementDate;
    document.getElementById('setIsOpen').value = String(s.isOpen);
    document.getElementById('setContactEmail').value = s.contactEmail;
    document.getElementById('setOfficeAddress').value = s.officeAddress;
  }

  function bindSettingsForm() {
    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const prev = await getSettings();
      const next = {
        ...prev,
        periodName: document.getElementById('setPeriodName').value.trim(),
        deadlineDate: document.getElementById('setDeadlineDate').value,
        announcementDate: document.getElementById('setAnnouncementDate').value,
        isOpen: document.getElementById('setIsOpen').value === 'true',
        contactEmail: document.getElementById('setContactEmail').value.trim(),
        officeAddress: document.getElementById('setOfficeAddress').value.trim()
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

  // ========================================================================
  // CSV EXPORT
  // ========================================================================
async function exportCsv() {
    const list = await getFilteredApplicants();
    if (list.length === 0) {
      showToast('Tidak ada data untuk diekspor.');
      return;
    }

    const headers = [
      'Kode Registrasi', 'Tanggal Daftar', 'Nama Lengkap', 'NIM', 'Email',
      'WhatsApp', 'Universitas', 'Fakultas/Prodi', 'Jenjang', 'IPK',
      'Program', 'Mode', 'Bidang Utama', 'Lokasi', 'Mulai', 'Selesai',
      'Topik', 'Status'
    ];

    const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = list.map((a) => [
      a.regCode, a.createdAt, a.personal.fullName, a.personal.nim, a.personal.email,
      a.personal.phone, a.personal.university, a.personal.faculty, a.personal.degree, a.personal.gpa,
      a.program.type, a.program.mode, a.program.division1, a.program.locationPref,
      a.program.startDate, a.program.endDate, a.program.topic, a.status
    ].map(csvCell).join(','));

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
