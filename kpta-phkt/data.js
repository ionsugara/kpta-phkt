/* ==========================================================================
   DATA STORE & SHARED CONFIGURATION — PORTAL KPTA PHKT
   ========================================================================== */

(function (global) {

   const SUPABASE_URL = 'https://ymomnceeedxfftvzsnjc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JEIvA8SYzO4bUzF1BLHaFQ_Jlc-FUTE';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
   
  const STORAGE_KEYS = {
    APPLICANTS: 'phkt_kpta_applicants_v1',
    DIVISIONS:  'phkt_kpta_divisions_v1',
    SETTINGS:   'phkt_kpta_settings_v1',
    DRAFT:      'phkt_kpta_form_draft_v1'
  };

  const DEFAULT_SETTINGS = {
    periodName: 'Batch I — Tahun 2027 (Januari – Juni 2027)',
    deadlineDate: '2026-12-31',
    announcementDate: '2027-01-12',
    isOpen: true,
    minGpa: 3.0,
    contactEmail: 'hc.kpta@phkt-pertamina.example.id',
    contactPhone: '(0542) 555-0192',
    officeAddress: 'Jl. Yos Sudarso No. 1, Balikpapan, Kalimantan Timur 76111'
  };

  const DEFAULT_DIVISIONS = [
    {
      id: 'pe-res',
      name: 'Petroleum & Reservoir Engineering',
      category: 'Teknik & Operasi',
      location: 'Balikpapan Office & Lapangan Attaka',
      quota: 6,
      filled: 2,
      majors: ['Teknik Perminyakan', 'Teknik Geofisika', 'Teknik Geologi'],
      desc: 'Analisis performa sumur, pemodelan reservoir, optimasi produksi migas, dan studi EOR.'
    },
    {
      id: 'prod-ops',
      name: 'Production & Surface Facilities',
      category: 'Teknik & Operasi',
      location: 'Terminal Santan / Sepinggan',
      quota: 5,
      filled: 3,
      majors: ['Teknik Kimia', 'Teknik Mesin', 'Teknik Perminyakan'],
      desc: 'Monitoring fasilitas pemisahan fluida, sistem perpipaan, kompresor, dan keandalan operasi.'
    },
    {
      id: 'maint-rel',
      name: 'Maintenance, Reliability & Electrical',
      category: 'Teknik & Operasi',
      location: 'Lapangan Sepinggan / Balikpapan',
      quota: 4,
      filled: 2,
      majors: ['Teknik Elektro', 'Teknik Mesin', 'Teknik Fisika / Instrumentasi'],
      desc: 'Predictive maintenance peralatan putar, sistem kontrol DCS/PLC, dan keandalan kelistrikan.'
    },
    {
      id: 'hsse',
      name: 'HSSE (Health, Safety, Security & Environment)',
      category: 'HSSE',
      location: 'Balikpapan Office & Area Operasi',
      quota: 4,
      filled: 1,
      majors: ['K3 / Kesehatan Masyarakat', 'Teknik Lingkungan', 'Teknik Kimia'],
      desc: 'Pengelolaan risiko K3, manajemen limbah operasi migas, inspeksi keselamatan kerja, dan audit CSMS.'
    },
    {
      id: 'ict',
      name: 'Information & Communication Technology (ICT)',
      category: 'Korporat & Penunjang',
      location: 'Balikpapan Office',
      quota: 3,
      filled: 1,
      majors: ['Informatika', 'Sistem Informasi', 'Teknik Komputer'],
      desc: 'Pengembangan aplikasi internal, otomasi dashboard operasi, serta infrastruktur jaringan korporat.'
    },
    {
      id: 'scm-hc',
      name: 'Human Capital, Relations & Supply Chain',
      category: 'Korporat & Penunjang',
      location: 'Balikpapan Office',
      quota: 4,
      filled: 2,
      majors: ['Manajemen', 'Teknik Industri', 'Ilmu Komunikasi', 'Akuntansi'],
      desc: 'Pengelolaan talenta, program CSR/Comdev, pengadaan material operasi, dan manajemen logistik.'
    }
  ];

  const DEFAULT_APPLICANTS = [
    {
      regCode: 'KPTA-PHKT-2026-0001',
      createdAt: '2026-11-28T09:15:00+07:00',
      updatedAt: '2026-12-06T14:20:00+07:00',
      status: 'Diterima',
      adminNote: 'Berkas lengkap dan disetujui oleh Fungsi Petroleum Engineering. Surat Penerimaan (LoA) telah dikirim ke email kampus & mahasiswa.',
      personal: {
        fullName: 'Raka Pratama Wijaya',
        nim: '12221045',
        nik: '6471021504040003',
        email: 'raka.pratama@itk.ac.id',
        phone: '081254339011',
        university: 'Institut Teknologi Kalimantan (ITK)',
        faculty: 'Teknologi Industri dan Proses / Teknik Kimia',
        degree: 'S1',
        semester: '7',
        gpa: '3.68',
        address: 'Jl. Soekarno Hatta Km. 15, Balikpapan'
      },
      program: {
        type: 'Kerja Praktik (KP)',
        division1: 'Production & Surface Facilities',
        division2: 'HSSE (Health, Safety, Security & Environment)',
        locationPref: 'Terminal Santan / Sepinggan',
        startDate: '2027-02-01',
        endDate: '2027-03-31',
        mode: 'Individu',
        topic: 'Evaluasi Efisiensi Separator Tiga Fasa pada Fasilitas Produksi Lapangan Sepinggan',
        members: []
      },
      documents: {
        suratPengantar: { name: 'Surat_Pengantar_ITK_Raka.pdf', size: 412000 },
        proposal: { name: 'Proposal_KP_Separator_PHKT.pdf', size: 845000 },
        cvTranskrip: { name: 'CV_Transkrip_Raka.pdf', size: 520000 },
        ktmKtp: { name: 'KTP_KTM_Raka.pdf', size: 310000 },
        bpjs: { name: 'BPJS_Aktif_Raka.pdf', size: 225000 }
      }
    },
    {
      regCode: 'KPTA-PHKT-2026-0002',
      createdAt: '2026-12-02T11:40:00+07:00',
      updatedAt: '2026-12-08T10:05:00+07:00',
      status: 'Review Fungsi',
      adminNote: 'Lolos seleksi administrasi HC. Proposal sedang ditinjau oleh Mentor ICT Balikpapan.',
      personal: {
        fullName: 'Nadia Kusuma Putri',
        nim: '2109106024',
        nik: '6472056108040001',
        email: 'nadia.putri@unmul.ac.id',
        phone: '085247118822',
        university: 'Universitas Mulawarman',
        faculty: 'Teknik / Informatika',
        degree: 'S1',
        semester: '7',
        gpa: '3.82',
        address: 'Jl. Pramuka No. 18, Samarinda'
      },
      program: {
        type: 'Tugas Akhir (TA)',
        division1: 'Information & Communication Technology (ICT)',
        division2: 'Human Capital, Relations & Supply Chain',
        locationPref: 'Balikpapan Office',
        startDate: '2027-02-15',
        endDate: '2027-06-15',
        mode: 'Individu',
        topic: 'Sistem Prediksi Anomali Peralatan Operasi Berbasis Machine Learning pada Data Sensor SCADA',
        members: []
      },
      documents: {
        suratPengantar: { name: 'Surat_Pengantar_Unmul_Nadia.pdf', size: 389000 },
        proposal: { name: 'Proposal_TA_ML_SCADA.pdf', size: 1120000 },
        cvTranskrip: { name: 'CV_Transkrip_Nadia.pdf', size: 460000 },
        ktmKtp: { name: 'KTM_KTP_Nadia.jpg', size: 295000 },
        bpjs: { name: 'Kartu_BPJS_Nadia.pdf', size: 198000 }
      }
    },
    {
      regCode: 'KPTA-PHKT-2026-0003',
      createdAt: '2026-12-05T15:10:00+07:00',
      updatedAt: '2026-12-07T09:00:00+07:00',
      status: 'Seleksi Administrasi',
      adminNote: 'Sedang dilakukan pengecekan kelengkapan surat pengantar dan masa aktif BPJS oleh tim HC.',
      personal: {
        fullName: 'Dimas Bagus Santoso',
        nim: '12222019',
        nik: '3578041002050002',
        email: 'dimas.bagus@itb.ac.id',
        phone: '081349007733',
        university: 'Institut Teknologi Bandung (ITB)',
        faculty: 'FTTM / Teknik Perminyakan',
        degree: 'S1',
        semester: '6',
        gpa: '3.54',
        address: 'Jl. Ganesha No. 10, Bandung'
      },
      program: {
        type: 'Kerja Praktik (KP)',
        division1: 'Petroleum & Reservoir Engineering',
        division2: 'Production & Surface Facilities',
        locationPref: 'Balikpapan Office & Lapangan Attaka',
        startDate: '2027-05-01',
        endDate: '2027-06-30',
        mode: 'Kelompok',
        topic: 'Optimasi Artificial Lift (Gas Lift) untuk Peningkatan Laju Alir Sumur Mature di Lapangan Attaka',
        members: [
          { name: 'Fajar Ramadhan', nim: '12222041', major: 'Teknik Perminyakan' }
        ]
      },
      documents: {
        suratPengantar: { name: 'Surat_Pengantar_FTTM_ITB.pdf', size: 450000 },
        proposal: { name: 'Proposal_KP_GasLift_Attaka.pdf', size: 960000 },
        cvTranskrip: { name: 'CV_Transkrip_Kelompok.pdf', size: 730000 },
        ktmKtp: { name: 'Identitas_Dimas_Fajar.pdf', size: 420000 },
        bpjs: { name: 'BPJS_Dimas_Fajar.pdf', size: 310000 }
      }
    }
  ];

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

async function getSettings() {
  const { data, error } = await supabaseClient
    .from('site_settings')
    .select('settings')
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Gagal mengambil settings:', error);
    return clone(DEFAULT_SETTINGS);
  }

  if (!data) {
    const { error: insertError } = await supabaseClient
      .from('site_settings')
      .insert({ settings: DEFAULT_SETTINGS });

    if (insertError) {
      console.error('Gagal membuat settings:', insertError);
      return clone(DEFAULT_SETTINGS);
    }

    return clone(DEFAULT_SETTINGS);
  }

  return {
    ...clone(DEFAULT_SETTINGS),
    ...data.settings
  };
}

  async function saveSettings(next) {
  const { data: existing, error: readError } = await supabaseClient
    .from('site_settings')
    .select('id')
    .limit(1)
    .maybeSingle();

  if (readError) {
    console.error('Gagal memeriksa settings:', readError);
    return false;
  }

  let result;

  if (existing) {
    result = await supabaseClient
      .from('site_settings')
      .update({
        settings: next,
        updated_at: new Date().toISOString()
      })
      .eq('id', existing.id);
  } else {
    result = await supabaseClient
      .from('site_settings')
      .insert({
        settings: next,
        updated_at: new Date().toISOString()
      });
  }

  if (result.error) {
    console.error('Gagal menyimpan settings:', result.error);
    return false;
  }

  return true;
}

  async function getDivisions() {
  const { data, error } = await supabaseClient
    .from('divisions')
    .select('data')
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Gagal mengambil divisions:', error);
    return clone(DEFAULT_DIVISIONS);
  }

  if (!data || !Array.isArray(data.data) || data.data.length === 0) {
    return clone(DEFAULT_DIVISIONS);
  }

  return data.data;
}

 async function saveDivisions(list) {
  const { data: existing, error: readError } = await supabaseClient
    .from('divisions')
    .select('id')
    .limit(1)
    .maybeSingle();

  if (readError) {
    console.error('Gagal memeriksa divisions:', readError);
    return false;
  }

  let result;

  if (existing) {
    result = await supabaseClient
      .from('divisions')
      .update({
        data: list,
        updated_at: new Date().toISOString()
      })
      .eq('id', existing.id);
  } else {
    result = await supabaseClient
      .from('divisions')
      .insert({
        data: list,
        updated_at: new Date().toISOString()
      });
  }

  if (result.error) {
    console.error('Gagal menyimpan divisions:', result.error);
    return false;
  }

  return true;
}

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

  function applicantToRow(record) {
    const { regCode, status, createdAt, updatedAt, ...data } = record;
    return { reg_code: regCode, status, applicant_data: data };
  }

  // Khusus admin (dibatasi oleh RLS)
  async function getApplicants() {
    const { data, error } = await supabaseClient
      .from('applicants')
      .select('reg_code, status, applicant_data, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gagal mengambil applicants:', error);
      return [];
    }
    return data.map(rowToApplicant);
  }

  // Tanpa .select(): pendaftar publik boleh INSERT, tapi tidak boleh membaca tabel
  async function addApplicant(record) {
    const { error } = await supabaseClient
      .from('applicants')
      .insert(applicantToRow(record));

    if (error) {
      console.error('Gagal menyimpan applicant:', error);
      throw error;
    }
    return record;
  }

  async function updateApplicant(record) {
    const { data, error } = await supabaseClient
      .from('applicants')
      .update({ ...applicantToRow(record), updated_at: new Date().toISOString() })
      .eq('reg_code', record.regCode)
      .select('reg_code');

    if (error || !data || data.length === 0) {
      console.error('Gagal memperbarui applicant:', error);
      return false;
    }
    return true;
  }

  async function removeApplicant(regCode) {
    const { data, error } = await supabaseClient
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

  // Menambah/memulihkan data demo saja; pendaftar asli tidak disentuh
  async function seedApplicants(list) {
    const { error } = await supabaseClient
      .from('applicants')
      .upsert(list.map(applicantToRow), { onConflict: 'reg_code' });

    if (error) {
      console.error('Gagal memulihkan applicants:', error);
      return false;
    }
    return true;
  }

  // Cek status publik lewat fungsi database (hanya kolom yang aman)
  async function trackApplicant(regCode) {
    const { data, error } = await supabaseClient
      .rpc('track_applicant', { p_reg_code: regCode });

    if (error) {
      console.error('Gagal mengecek status:', error);
      throw error;
    }
    return data;
  }

  function generateRegCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const rand = Array.from(bytes, (b) => chars[b % chars.length]).join('');
    return `KPTA-PHKT-${new Date().getFullYear()}-${rand}`;
  }

  function formatDateID(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function statusBadgeClass(status) {
    switch (status) {
      case 'Menunggu Verifikasi': return 'badge-pending';
      case 'Seleksi Administrasi': return 'badge-admin';
      case 'Review Fungsi': return 'badge-user';
      case 'Diterima': return 'badge-accepted';
      case 'Ditolak': return 'badge-rejected';
      default: return 'badge-pending';
    }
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

  global.PHKT_DATA = {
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
    addApplicant,
    updateApplicant,
    removeApplicant,
    seedApplicants,
    trackApplicant,
    generateRegCode,
    formatDateID,
    formatBytes,
    statusBadgeClass,
    escapeHtml
  };
})(window);
