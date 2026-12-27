(function (global) {
  const SUPABASE_URL = 'https://ymomnceeedxfftvzsnjc.supabase.co';
  // kunci publik, pengamanan data ada di RLS
  const SUPABASE_KEY = 'sb_publishable_JEIvA8SYzO4bUzF1BLHaFQ_Jlc-FUTE';

  const db = global.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const DRAFT_KEY = 'phkt_kpta_form_draft_v1';

  function collectRefs(root = document) {
    const found = new Map();
    root.querySelectorAll('[id]').forEach((el) => found.set(el.id, el));
    return new Proxy(found, {
      get(map, id) {
        if (id === 'has') return (name) => map.has(name);
        if (typeof id !== 'string') return undefined;
        const el = map.get(id);
        if (!el) throw new Error(`Elemen #${id} tidak ada di halaman ini`);
        return el;
      }
    });
  }

  function createToast(el) {
    let timer;
    return (msg) => {
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('show'), 3200);
    };
  }

  function onAction(handlers) {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const run = handlers[el.dataset.action];
      if (!run) return;
      e.preventDefault();
      run(el, e);
    });
  }

  async function getSettings() {
    const { data, error } = await db.from('site_settings').select('settings').limit(1).maybeSingle();
    if (error || !data) throw error || new Error('Pengaturan portal belum tersedia');
    return data.settings;
  }

  async function getDivisions() {
    const { data, error } = await db.from('divisions').select('data').limit(1).maybeSingle();
    if (error || !data) throw error || new Error('Data bidang belum tersedia');
    return Array.isArray(data.data) ? data.data : [];
  }

  async function submitApplication(payload) {
    const { data, error } = await db.rpc('submit_application', { p_data: payload });
    if (error) throw error;
    return data;
  }

  async function reserveUpload() {
    const { data, error } = await db.rpc('reserve_upload');
    if (error) throw error;
    return data;
  }

  const programLabel = (type) => String(type || '').replace('Praktik', 'Praktek');

  async function uploadFile(path, file) {
    const [token, name] = path.split('/');
    const { data: signed, error: signError } = await db.functions.invoke('verify-upload', {
      body: { token, action: 'sign', name }
    });
    if (signError || !signed || !signed.ok) throw signError || new Error('Izin unggah ditolak');
    const { error } = await db.storage
      .from('berkas')
      .uploadToSignedUrl(signed.path, signed.uploadToken, file, { contentType: file.type });
    if (error) throw error;
  }

  async function verifyUploads(token) {
    const { data, error } = await db.functions.invoke('verify-upload', { body: { token } });
    if (error || !data) throw error || new Error('Pemeriksaan berkas gagal');
    return data;
  }

  async function trackApplicant(regCode) {
    const { data, error } = await db.rpc('track_applicant', { p_reg_code: regCode });
    if (error) throw error;
    return data;
  }

  function formatDateID(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  const BADGES = {
    'Menunggu Verifikasi': 'badge-pending',
    'Seleksi Administrasi': 'badge-admin',
    'Review Fungsi': 'badge-user',
    Diterima: 'badge-accepted',
    Ditolak: 'badge-rejected'
  };

  function statusBadgeClass(status) {
    return BADGES[status] || 'badge-pending';
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  global.PHKT = {
    db,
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
  };
})(window);
