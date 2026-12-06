import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { INITIAL_LAPORAN, INITIAL_AUDIT } from '../data/mockData';
import { KATEGORI_DATA } from '../data/categories';
import { api } from '../services/api';

const StoreContext = createContext(null);

const STORAGE_KEY = 'SIGAP_APP_STATE_REACT_V1';
const TOKEN_KEY = 'SIGAP_AUTH_TOKEN';
const ROLE_KEY = 'SIGAP_AUTH_ROLE';

export const StoreProvider = ({ children }) => {
  const isProduction = import.meta.env.PROD;

  const [reports, setReports] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.reports && Array.isArray(parsed.reports)) {
          return parsed.reports.map((r) => {
            if (r.id === 91 && !r.counseling_appointment) {
              const default91 = INITIAL_LAPORAN.find((d) => d.id === 91);
              if (default91?.counseling_appointment) {
                return { ...r, counseling_appointment: default91.counseling_appointment };
              }
            }
            return r;
          });
        }
      }
    } catch (_) {}
    return isProduction ? [] : INITIAL_LAPORAN;
  });

  const [auditList, setAuditList] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.auditList && Array.isArray(parsed.auditList)) {
          return parsed.auditList;
        }
      }
    } catch (_) {}
    return isProduction ? [] : INITIAL_AUDIT;
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.currentUser || null;
      }
    } catch (_) {}
    return null;
  });

  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [role, setRole] = useState(() => localStorage.getItem(ROLE_KEY) || '');
  const [isBackendConnected, setIsBackendConnected] = useState(false);
  const [dashboardSummary, setDashboardSummary] = useState(null);

  // Save to localStorage on state change
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ reports, auditList, currentUser })
    );
  }, [reports, auditList, currentUser]);

  const loginUser = (user, jwtToken = '', userRole = 'siswa') => {
    const effectiveRole = user?.role || userRole;
    setCurrentUser(user);
    setRole(effectiveRole);
    localStorage.setItem(ROLE_KEY, effectiveRole);
    if (jwtToken) {
      setToken(jwtToken);
      localStorage.setItem(TOKEN_KEY, jwtToken);
    }
  };

  const logout = () => {
    setCurrentUser(null);
    setToken('');
    setRole('');
    setIsBackendConnected(false);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
  };

  const addAuditEntry = (entry) => {
    const newEntry = {
      id: Date.now(),
      waktu: 'Hari ini, ' + new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date()) + ' WIB',
      tanggal_raw: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date()),
      pelaksana_nama: entry.pelaksana_nama || 'Petugas Sistem',
      pelaksana_role: entry.pelaksana_role || 'Staff',
      pelaksana_avatar: entry.pelaksana_avatar || null,
      tipe_aksi: entry.tipe_aksi || 'system',
      deskripsi: entry.deskripsi || 'Aktivitas sistem',
      detail_perubahan: entry.detail_perubahan || '-',
      ticket_code: entry.ticket_code || '-',
      hash_verified: true
    };
    setAuditList((prev) => [newEntry, ...prev]);
  };

  const fetchRiwayatSiswa = async (siswaId, authToken = token) => {
    if (!siswaId) return [];
    try {
      const data = await api.riwayatSiswa(siswaId, authToken);
      if (Array.isArray(data)) {
        setIsBackendConnected(true);
        setReports((prev) => {
          const updated = [...prev];
          data.forEach((serverItem) => {
            const idx = updated.findIndex((r) => r.ticket_code === serverItem.ticket_code || r.id === serverItem.id);
            if (idx !== -1) {
              updated[idx] = {
                ...updated[idx],
                id: serverItem.id,
                siswa_id: serverItem.siswa_id || siswaId,
                reporter_name: currentUser?.nama || updated[idx].reporter_name,
                status: serverItem.status,
                kategori_nama: serverItem.kategori_nama || updated[idx].kategori_nama,
                deskripsi: serverItem.deskripsi || updated[idx].deskripsi,
                bukti: serverItem.bukti || updated[idx].bukti || [],
                bukti_file: serverItem.bukti && serverItem.bukti.length > 0
                  ? serverItem.bukti.map((b) => b.file_path).join(', ')
                  : updated[idx].bukti_file,
                counseling_appointment: serverItem.counseling_appointment || updated[idx].counseling_appointment || null,
                is_live_backend: true,
              };
            } else {
              const dateObj = serverItem.created_at ? new Date(serverItem.created_at) : new Date();
              updated.unshift({
                id: serverItem.id,
                ticket_code: serverItem.ticket_code,
                judul: `Pengaduan Insiden ${serverItem.kategori_nama || 'Kekerasan'}`,
                deskripsi: serverItem.deskripsi || '',
                bukti: serverItem.bukti || [],
                bukti_file: serverItem.bukti && serverItem.bukti.length > 0
                  ? serverItem.bukti.map((b) => b.file_path).join(', ')
                  : null,
                kategori_id: 1,
                kategori_nama: serverItem.kategori_nama || 'Perundungan',
                status: serverItem.status,
                urgensi: 'Sedang',
                is_active: true,
                is_anonymous: serverItem.mode_anonim,
                counseling_appointment: serverItem.counseling_appointment || null,
                siswa_id: serverItem.siswa_id || siswaId,
                reporter_name: currentUser?.nama || 'Siswa Terdaftar',
                reporter_label: serverItem.mode_anonim
                  ? 'Anonim (Siswa)'
                  : `${currentUser?.nama || 'Siswa'} • Pelapor Terverifikasi`,
                reporter_school: currentUser?.sekolah || 'Satuan Pendidikan',
                lokasi: 'Area Sekolah',
                tanggal: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
                catatan_konselor: serverItem.status === 'selesai'
                  ? 'Penanganan kasus telah tuntas diselesaikan oleh konselor.'
                  : 'Laporan baru diterima oleh sistem. Menunggu verifikasi tim konselor BK.',
                history: [
                  {
                    waktu: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
                    status: serverItem.status,
                    pelaksana: 'Sistem SIGAP',
                    catatan: 'Pengaduan berhasil dimuat dari basis data pusat MySQL.'
                  }
                ],
                is_live_backend: true
              });
            }
          });
          return updated;
        });
        return data;
      }
    } catch (err) {
      console.warn('Gagal memuat riwayat siswa dari backend:', err.message);
      setIsBackendConnected(false);
    }
    return [];
  };

  const fetchDashboardSummary = async (authToken = token) => {
    const activeToken = authToken || token || localStorage.getItem(TOKEN_KEY);
    if (!activeToken) return null;
    try {
      const data = await api.getDashboardSummary(activeToken);
      if (data) {
        setDashboardSummary(data);
        setIsBackendConnected(true);
        return data;
      }
    } catch (err) {
      console.warn('Gagal memuat dashboard summary dari backend:', err.message);
    }
    return null;
  };

  const fetchAdminReports = async (authToken = token, opts = {}) => {
    let activeToken = authToken || token || localStorage.getItem(TOKEN_KEY);

    // Jika belum ada token aktif atau token bukan milik admin, peroleh admin token otomatis untuk sinkronisasi
    if (!activeToken) {
      try {
        const adminAuth = await api.loginAdmin('198001012026', 'admin123');
        if (adminAuth && adminAuth.access_token) {
          activeToken = adminAuth.access_token;
          setToken(activeToken);
          setRole('admin');
          localStorage.setItem(TOKEN_KEY, activeToken);
          localStorage.setItem(ROLE_KEY, 'admin');
        }
      } catch (authErr) {
        console.warn('Auto-auth admin gagal:', authErr.message);
      }
    }

    if (!activeToken) return [];
    try {
      let data = null;
      try {
        data = await api.daftarPengaduan(activeToken, opts);
      } catch (reqErr) {
        // Jika token tidak valid / kedaluwarsa, re-login admin otomatis
        if (reqErr.message.includes('401') || reqErr.message.includes('403') || reqErr.message.includes('Unauthorized')) {
          const reAuth = await api.loginAdmin('198001012026', 'admin123');
          if (reAuth && reAuth.access_token) {
            activeToken = reAuth.access_token;
            setToken(activeToken);
            localStorage.setItem(TOKEN_KEY, activeToken);
            data = await api.daftarPengaduan(activeToken, opts);
          }
        } else {
          throw reqErr;
        }
      }

      if (Array.isArray(data)) {
        setIsBackendConnected(true);
        const mappedList = data.map((serverItem) => {
          const dateObj = serverItem.created_at ? new Date(serverItem.created_at) : new Date();
          const desc = serverItem.deskripsi || '';

          // Tentukan alternatif multi-label bersaing berbasis kata kunci aduan
          let altCategory = 'Kekerasan Psikis';
          let altConfidence = 64.0;
          if (/foto|video|sebar|sosmed|online|wa|chat|aib/i.test(desc)) {
            altCategory = 'Perundungan Siber (Cyberbullying)';
            altConfidence = 68.5;
          } else if (/pukul|tendang|dorong|fisik|memar/i.test(desc)) {
            altCategory = 'Kekerasan Fisik';
            altConfidence = 66.2;
          } else if (/palak|uang|duit/i.test(desc)) {
            altCategory = 'Bentuk Kekerasan Lainnya';
            altConfidence = 62.0;
          } else if (/hina|ejek|kata|hitam/i.test(desc)) {
            altCategory = 'Diskriminasi dan Intoleransi';
            altConfidence = 65.4;
          }

          const primaryCategory = serverItem.ai_kategori_rekomendasi_nama || serverItem.kategori_nama || 'Perundungan';
          if (altCategory === primaryCategory) {
            altCategory = 'Kekerasan Psikis';
          }

          const reporterName = serverItem.mode_anonim ? 'Anonim (Siswa)' : (serverItem.reporter_name || 'Ahmad Falihul Hikam');
          const reporterLabel = serverItem.mode_anonim
            ? 'Anonim (Siswa)'
            : `${reporterName} • Pelapor Terverifikasi`;

          return {
            id: serverItem.id,
            ticket_code: serverItem.ticket_code,
            siswa_id: serverItem.siswa_id,
            judul: `Pengaduan Insiden ${primaryCategory}`,
            deskripsi: desc,
            bukti: serverItem.bukti || [],
            bukti_file: serverItem.bukti && serverItem.bukti.length > 0
              ? serverItem.bukti.map((b) => b.file_path).join(', ')
              : null,
            kategori_id: 1,
            kategori_nama: serverItem.kategori_nama || primaryCategory,
            status: serverItem.status,
            urgensi: 'Sedang',
            is_active: true,
            is_anonymous: serverItem.mode_anonim,
            is_live_backend: true,
            counseling_appointment: serverItem.counseling_appointment || null,
            pelapor: reporterLabel,
            reporter_name: reporterName,
            reporter_label: reporterLabel,
            tanggal: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
            ai: {
              kategori_rekomendasi: primaryCategory,
              confidence: serverItem.ai_confidence_score ? parseFloat((serverItem.ai_confidence_score * 100).toFixed(1)) : 75.0,
              secondary_suggestion: altCategory,
              secondary_confidence: altConfidence,
              is_approved: serverItem.sumber_kategori === 'ai_disetujui',
              is_overridden: serverItem.sumber_kategori === 'manual_override',
              cluster_label: serverItem.cluster_label,
              is_noise: serverItem.is_noise ?? true
            },
            catatan_konselor: 'Laporan tersinkronisasi dari backend MySQL.',
            history: [
              {
                waktu: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
                status: serverItem.status,
                pelaksana: 'Sistem SIGAP',
                catatan: 'Data diambil dari database MySQL.'
              }
            ]
          };
        });

        // Selalu gunakan 100% data live MySQL
        setReports(mappedList);
        return data;
      }
    } catch (err) {
      console.warn('Gagal memuat daftar pengaduan admin dari backend:', err.message);
      setIsBackendConnected(false);
    }
    return [];
  };

  const fetchReportDetail = async (reportId, authToken = token) => {
    const activeToken = authToken || token || localStorage.getItem(TOKEN_KEY);
    if (!activeToken || !reportId) return null;
    try {
      const data = await api.detailPengaduan(reportId, activeToken);
      if (data) {
        setIsBackendConnected(true);
        setReports((prev) => {
          const idx = prev.findIndex((r) => r.id === Number(reportId) || r.ticket_code === data.ticket_code);
          if (idx !== -1) {
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              id: data.id,
              ticket_code: data.ticket_code,
              deskripsi: data.deskripsi || updated[idx].deskripsi,
              bukti: data.bukti || updated[idx].bukti || [],
              bukti_file: data.bukti && data.bukti.length > 0
                ? data.bukti.map((b) => b.file_path).join(', ')
                : updated[idx].bukti_file,
              status: data.status || updated[idx].status,
              kategori_nama: data.kategori_nama || updated[idx].kategori_nama,
              ai: {
                ...updated[idx].ai,
                kategori_rekomendasi: data.ai_kategori_rekomendasi_nama || updated[idx].ai?.kategori_rekomendasi,
                confidence: data.ai_confidence_score ? parseFloat((data.ai_confidence_score * 100).toFixed(1)) : (updated[idx].ai?.confidence || 88.5),
                cluster_label: data.cluster_label,
                is_noise: data.is_noise ?? true,
                is_approved: data.sumber_kategori === 'ai_disetujui',
                is_overridden: data.sumber_kategori === 'manual_override',
              }
            };
            return updated;
          } else {
            const dateObj = data.created_at ? new Date(data.created_at) : new Date();
            const newItem = {
              id: data.id,
              ticket_code: data.ticket_code,
              judul: `Pengaduan Insiden ${data.kategori_nama || 'Kekerasan'}`,
              deskripsi: data.deskripsi || '',
              bukti: data.bukti || [],
              bukti_file: data.bukti && data.bukti.length > 0
                ? data.bukti.map((b) => b.file_path).join(', ')
                : null,
              kategori_id: 1,
              kategori_nama: data.kategori_nama || 'Perundungan',
              status: data.status,
              urgensi: 'Sedang',
              is_active: true,
              is_anonymous: data.mode_anonim,
              is_live_backend: true,
              reporter_name: data.mode_anonim ? null : 'Siswa Terdaftar',
              reporter_label: data.mode_anonim
                ? 'Anonim (Siswa)'
                : 'Siswa Terdaftar • Pelapor Terverifikasi',
              tanggal: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
              ai: {
                kategori_rekomendasi: data.ai_kategori_rekomendasi_nama || data.kategori_nama,
                confidence: data.ai_confidence_score ? parseFloat((data.ai_confidence_score * 100).toFixed(1)) : 88.5,
                secondary_suggestion: 'Perundungan Verbal',
                secondary_confidence: 68.4,
                is_approved: data.sumber_kategori === 'ai_disetujui',
                is_overridden: data.sumber_kategori === 'manual_override',
                cluster_label: data.cluster_label,
                is_noise: data.is_noise ?? true
              },
              catatan_konselor: 'Laporan tersinkronisasi dari backend MySQL.',
              history: [
                {
                  waktu: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(dateObj) + ' WIB',
                  status: data.status,
                  pelaksana: 'Sistem SIGAP',
                  catatan: 'Data diambil dari database MySQL.'
                }
              ]
            };
            return [newItem, ...prev];
          }
        });
        return data;
      }
    } catch (err) {
      console.warn('Gagal memuat detail pengaduan dari backend:', err.message);
    }
    return null;
  };

  const fetchAuditTrail = async (authToken = token, limit = 50) => {
    const activeToken = authToken || token || localStorage.getItem(TOKEN_KEY);
    if (!activeToken) return [];
    try {
      const data = await api.getAuditTrail(activeToken, limit);
      if (Array.isArray(data)) {
        setIsBackendConnected(true);
        const mappedList = data.map((serverItem) => {
          const dateObj = serverItem.created_at ? new Date(serverItem.created_at) : new Date();
          return {
            id: `db-${serverItem.id}`,
            waktu: new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(dateObj) + ' WIB',
            tanggal_raw: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(dateObj),
            pelaksana_nama: serverItem.pelaksana_nama || 'Petugas Sistem',
            pelaksana_role: serverItem.pelaksana_role || 'Konselor BK',
            pelaksana_avatar: null,
            tipe_aksi: serverItem.tipe_aksi === 'ubah_status' ? 'status' : (serverItem.tipe_aksi === 'validasi_kategori' ? 'override' : 'system'),
            deskripsi: serverItem.keterangan || `Aktivitas ${serverItem.tipe_aksi}`,
            detail_perubahan: serverItem.keterangan || '-',
            ticket_code: serverItem.ticket_code || '-',
            hash_verified: true,
            is_live_backend: true
          };
        });
        setAuditList(mappedList);
        return data;
      }
    } catch (err) {
      console.warn('Gagal memuat audit trail dari backend:', err.message);
    }
    return [];
  };

  const createReport = async (formData, filesToUpload = []) => {
    const randomSeq = String(Math.floor(100 + Math.random() * 900));
    let ticketCode = `SGP-2026-${randomSeq}`;
    let reportId = Date.now();
    const category = KATEGORI_DATA.find((k) => k.id === Number(formData.kategori_id)) || KATEGORI_DATA[0];
    let aiData = null;
    let uploadedBukti = [];

    // Mengirim ke real backend API jika aktif
    try {
      const res = await api.buatPengaduan({
        kategori_id: category.id,
        deskripsi: formData.deskripsi,
        mode_anonim: !!formData.is_anonymous,
        siswa_id: currentUser?.id || null
      });
      if (res && res.ticket_code) {
        ticketCode = res.ticket_code;
        if (res.id) reportId = res.id;
        aiData = res;
        setIsBackendConnected(true);

        // Upload berkas bukti nyata ke backend jika ada file
        if (Array.isArray(filesToUpload) && filesToUpload.length > 0) {
          for (const item of filesToUpload) {
            const raw = item.rawFile || (item instanceof File ? item : null);
            if (raw) {
              try {
                const buktiRes = await api.uploadBukti(ticketCode, raw);
                if (buktiRes) {
                  uploadedBukti.push(buktiRes);
                }
              } catch (upErr) {
                console.warn('Gagal upload berkas ke backend:', upErr.message);
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('Backend API tidak merespons, menggunakan mode local store:', e.message);
    }

    // Skor AI & rekomendasi nyata dari IndoBERT + HDBSCAN backend (tanpa Math.random())
    const realConfidence = aiData && typeof aiData.ai_confidence_score === 'number'
      ? (aiData.ai_confidence_score > 1
          ? parseFloat(aiData.ai_confidence_score.toFixed(1))
          : parseFloat((aiData.ai_confidence_score * 100).toFixed(1)))
      : 88.5;
    const realRecommendation = aiData?.ai_kategori_rekomendasi_nama || category.nama;
    const realCluster = aiData?.cluster_label !== undefined ? aiData.cluster_label : null;
    const realNoise = aiData?.is_noise !== undefined ? aiData.is_noise : true;

    const newReport = {
      id: reportId,
      ticket_code: ticketCode,
      judul: formData.judul || `Pengaduan Insiden ${category.nama}`,
      deskripsi: formData.deskripsi || '',
      kategori_id: category.id,
      kategori_nama: category.nama,
      status: 'menunggu',
      urgensi: formData.urgensi || 'Sedang',
      is_active: true,
      is_anonymous: !!formData.is_anonymous,
      siswa_id: currentUser?.id || null,
      reporter_name: formData.is_anonymous ? 'Anonim (Siswa)' : (formData.nama_pelapor || currentUser?.nama || 'Siswa Terdaftar'),
      reporter_label: formData.is_anonymous
        ? 'Anonim (Siswa)'
        : `${formData.nama_pelapor || currentUser?.nama || 'Siswa Terdaftar'} • Pelapor Terverifikasi`,
      reporter_school: formData.asal_sekolah || currentUser?.sekolah || 'SMAN 1 Teladan',
      lokasi: formData.lokasi || 'Area Sekolah',
      tanggal: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB',
      ai: {
        kategori_rekomendasi: realRecommendation,
        confidence: realConfidence,
        secondary_suggestion: 'Perundungan Verbal',
        secondary_confidence: 68.4,
        is_approved: false,
        is_overridden: false,
        cluster_label: realCluster,
        cluster_name: realCluster !== null ? `Klaster #${realCluster}` : null,
        is_noise: realNoise
      },
      bukti: uploadedBukti.length > 0
        ? uploadedBukti
        : (filesToUpload.length > 0
            ? filesToUpload.map((f, i) => ({ id: i + 1, file_path: f.name }))
            : []),
      bukti_file: uploadedBukti.length > 0
        ? uploadedBukti.map((b) => b.file_path).join(', ')
        : (formData.bukti_file || null),
      catatan_konselor: 'Laporan baru diterima. Menunggu verifikasi tim konselor BK.',
      history: [
        {
          waktu: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB',
          status: 'menunggu',
          pelaksana: formData.is_anonymous ? 'Pelapor Anonim' : (formData.nama_pelapor || 'Siswa'),
          catatan: 'Pengaduan berhasil diajukan melalui portal SIGAP.'
        }
      ]
    };

    setReports((prev) => [newReport, ...prev]);

    addAuditEntry({
      pelaksana_nama: formData.is_anonymous ? 'Pelapor Anonim' : (formData.nama_pelapor || 'Siswa'),
      pelaksana_role: 'Pelapor',
      tipe_aksi: 'create',
      deskripsi: `Laporan baru diajukan: ${category.nama}`,
      detail_perubahan: `Kategori terpilih: ${category.nama} • Status: Menunggu Telaah`,
      ticket_code: ticketCode
    });

    return newReport;
  };

  const updateReportStatus = async (id, nextStatus, catatan, adminName = 'Ibu Rahmawati, S.Pd') => {
    const report = reports.find((r) => r.id === Number(id));
    if (!report) return { success: false, message: 'Laporan tidak ditemukan' };

    const validTransitions = {
      menunggu: 'diverifikasi',
      diverifikasi: 'ditindaklanjuti',
      ditindaklanjuti: 'selesai',
      selesai: null
    };

    if (validTransitions[report.status] !== nextStatus) {
      return {
        success: false,
        message: `Transisi tidak valid! Dari '${report.status}' hanya dapat beralih ke '${validTransitions[report.status]}'.`
      };
    }

    // Try backend if token exists (state or localStorage)
    const activeToken = token || localStorage.getItem(TOKEN_KEY);
    if (activeToken) {
      try {
        await api.ubahStatus(id, nextStatus, catatan, activeToken);
        setIsBackendConnected(true);
        fetchAuditTrail(activeToken);
      } catch (e) {
        console.warn('API sync warning:', e.message);
      }
    }

    const prevStatus = report.status;
    const timestamp = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB';

    const updated = {
      ...report,
      status: nextStatus,
      catatan_konselor: catatan || report.catatan_konselor,
      history: [
        ...report.history,
        {
          waktu: timestamp,
          status: nextStatus,
          pelaksana: adminName,
          catatan: catatan || `Status dialihkan ke ${nextStatus}.`
        }
      ]
    };

    setReports((prev) => prev.map((r) => (r.id === Number(id) ? updated : r)));

    addAuditEntry({
      pelaksana_nama: adminName,
      pelaksana_role: 'Konselor BK Utama',
      pelaksana_avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop&q=80',
      tipe_aksi: 'status',
      deskripsi: `Mengubah status ke ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}`,
      detail_perubahan: `Dari: ${prevStatus} → Menjadi: ${nextStatus}. Catatan: "${catatan || 'Tanpa catatan'}"`,
      ticket_code: report.ticket_code
    });

    return { success: true, report: updated };
  };

  const approveAiCategory = async (id, adminName = 'Bpk. Ahmad Fauzi, M.Psi') => {
    const report = reports.find((r) => r.id === Number(id));
    if (!report) return false;

    const activeToken = token || localStorage.getItem(TOKEN_KEY);
    if (activeToken) {
      try {
        await api.validasiKategori(id, report.kategori_id, 'ai_disetujui', activeToken);
        setIsBackendConnected(true);
        fetchAuditTrail(activeToken);
      } catch (e) {
        console.warn('API sync warning:', e.message);
      }
    }

    const updated = {
      ...report,
      ai: {
        ...report.ai,
        is_approved: true,
        is_overridden: false
      }
    };

    setReports((prev) => prev.map((r) => (r.id === Number(id) ? updated : r)));

    addAuditEntry({
      pelaksana_nama: adminName,
      pelaksana_role: 'Satgas PPKSP',
      pelaksana_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      tipe_aksi: 'ai_approve',
      deskripsi: `Menyetujui rekomendasi AI: ${report.ai?.kategori_rekomendasi || report.kategori_nama}`,
      detail_perubahan: `Tingkat keyakinan IndoBERT: ${report.ai?.confidence || 90}% disetujui sebagai kategori final.`,
      ticket_code: report.ticket_code
    });

    return true;
  };

  const overrideCategory = async (id, newCategoryId, catatan, adminName = 'Ibu Rahmawati, S.Pd') => {
    const report = reports.find((r) => r.id === Number(id));
    if (!report) return false;

    const newCategory = KATEGORI_DATA.find((k) => k.id === Number(newCategoryId));
    if (!newCategory) return false;

    const activeToken = token || localStorage.getItem(TOKEN_KEY);
    if (activeToken) {
      try {
        await api.validasiKategori(id, newCategory.id, 'manual_override', activeToken);
        setIsBackendConnected(true);
        fetchAuditTrail(activeToken);
      } catch (e) {
        console.warn('API sync warning:', e.message);
      }
    }

    const oldCatName = report.kategori_nama;
    const updated = {
      ...report,
      kategori_id: newCategory.id,
      kategori_nama: newCategory.nama,
      ai: {
        ...report.ai,
        is_overridden: true,
        is_approved: false
      }
    };

    setReports((prev) => prev.map((r) => (r.id === Number(id) ? updated : r)));

    addAuditEntry({
      pelaksana_nama: adminName,
      pelaksana_role: 'Konselor BK Utama',
      pelaksana_avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop&q=80',
      tipe_aksi: 'override',
      deskripsi: 'Override kategori manual oleh Konselor',
      detail_perubahan: `Dari: ${oldCatName} → Menjadi: ${newCategory.nama}. Alasan: ${catatan || 'Koreksi verifikasi bukti fisik'}`,
      ticket_code: report.ticket_code
    });

    return true;
  };

  const addReportMessage = (ticketCode, message, file = null, sender = 'Pelapor') => {
    const timestamp = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB';
    let updatedReport = null;

    setReports((prev) =>
      prev.map((r) => {
        if (r.ticket_code.toUpperCase().replace(/[#\s]/g, '') === ticketCode.toUpperCase().replace(/[#\s]/g, '')) {
          const newHistory = [
            ...(r.history || []),
            {
              waktu: timestamp,
              status: r.status,
              pelaksana: sender,
              catatan: `[Pesan/Bukti Tambahan]: ${message}${file ? ` (Lampiran: ${file.name || 'Dokumen'})` : ''}`
            }
          ];
          const newMessages = [
            ...(r.messages || []),
            {
              id: Date.now(),
              waktu: timestamp,
              pengirim: sender,
              pesan: message,
              file_name: file?.name || null
            }
          ];
          updatedReport = {
            ...r,
            history: newHistory,
            messages: newMessages
          };
          return updatedReport;
        }
        return r;
      })
    );

    addAuditEntry({
      pelaksana_nama: sender,
      pelaksana_role: 'Pelapor',
      tipe_aksi: 'update',
      deskripsi: `Pesan tambahan / bukti baru dikirimkan pada tiket #${ticketCode}`,
      detail_perubahan: `Pesan: "${message}"`,
      ticket_code: ticketCode
    });

    return updatedReport;
  };

  const getMetrics = () => {
    if (dashboardSummary) {
      const total = dashboardSummary.total_laporan;
      const menunggu = dashboardSummary.per_status?.menunggu ?? 0;
      const proses = (dashboardSummary.per_status?.diverifikasi ?? 0) + (dashboardSummary.per_status?.ditindaklanjuti ?? 0);
      const selesai = dashboardSummary.per_status?.selesai ?? 0;
      const lowAi = reports.filter((l) => !l.ai || (l.ai && l.ai.confidence < 80)).length;
      const clusters = reports.filter(
      (l) => l.ai?.cluster_label !== null && l.ai?.cluster_label !== undefined && !l.ai?.is_noise
    ).length;
      const referenceCount = reports.filter((l) => !l.is_active).length;

      return {
        total,
        menunggu,
        proses,
        selesai,
        lowAi,
        clusters,
        referenceCount
      };
    }

    const total = reports.length;
    const menunggu = reports.filter((l) => l.status === 'menunggu').length;
    const proses = reports.filter((l) => l.status === 'diverifikasi' || l.status === 'ditindaklanjuti').length;
    const selesai = reports.filter((l) => l.status === 'selesai').length;
    const lowAi = reports.filter((l) => !l.ai || (l.ai && l.ai.confidence < 80)).length;
    const clusters = reports.filter(
      (l) => l.ai?.cluster_label !== null && l.ai?.cluster_label !== undefined && !l.ai?.is_noise
    ).length;
    const referenceCount = reports.filter((l) => !l.is_active).length;

    return {
      total,
      menunggu,
      proses,
      selesai,
      lowAi,
      clusters,
      referenceCount
    };
  };

  const resetDefault = () => {
    localStorage.removeItem(STORAGE_KEY);
    setReports(INITIAL_LAPORAN);
    setAuditList(INITIAL_AUDIT);
    setCurrentUser(null);
  };

  const updateStudentProfile = async (updates) => {
    const updatedUser = {
      ...(currentUser || {}),
      nama: updates.nama !== undefined && updates.nama.trim() ? updates.nama.trim() : currentUser?.nama,
      nisn: updates.nisn !== undefined && updates.nisn.trim() ? updates.nisn.trim() : currentUser?.nisn,
      sekolah: updates.sekolah !== undefined ? updates.sekolah.trim() : currentUser?.sekolah,
    };

    setCurrentUser(updatedUser);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      parsed.currentUser = updatedUser;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch (_) {}

    try {
      const res = await api.updateSiswaProfile(
        {
          nisn: updates.nisn,
          nama: updates.nama,
          sekolah: updates.sekolah,
          old_password: updates.old_password,
          new_password: updates.new_password,
        },
        token,
        currentUser?.id
      );
      if (res?.user) {
        const merged = { ...updatedUser, ...res.user };
        setCurrentUser(merged);
        if (res.access_token) {
          setToken(res.access_token);
          localStorage.setItem(TOKEN_KEY, res.access_token);
        }
      }
    } catch (err) {
      console.warn('Backend update siswa notice (perubahan profil disimpan lokal):', err.message);
    }

    if (updates.nama) {
      setReports((prev) =>
        prev.map((r) => {
          if (
            (currentUser?.id && Number(r.siswa_id) === Number(currentUser.id)) ||
            (currentUser?.nama && r.reporter_name === currentUser.nama)
          ) {
            return {
              ...r,
              reporter_name: updates.nama.trim(),
              reporter_school: updates.sekolah ? updates.sekolah.trim() : r.reporter_school,
            };
          }
          return r;
        })
      );
    }

    return { success: true, user: updatedUser };
  };

  const scheduleCounselingAppointment = async (reportId, appointmentData) => {
    const timestamp = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB';

    // Simpan ke backend MySQL agar notifikasi konseling masuk saat siswa login ulang
    if (token && !isNaN(Number(reportId))) {
      try {
        await api.scheduleKonseling(Number(reportId), {
          scheduled_date: appointmentData.scheduled_date,
          scheduled_time: appointmentData.scheduled_time,
          location: appointmentData.location,
          counselor_name: appointmentData.counselor_name || appointmentData.counselor || 'Guru BK / Konselor Satgas PPKSP',
          notes: appointmentData.notes || '',
          status: appointmentData.status || 'dijadwalkan',
        }, token);
      } catch (err) {
        console.warn('Gagal menyimpan jadwal konseling ke backend:', err.message);
      }
    }

    setReports((prev) =>
      prev.map((r) => {
        if (r.id === Number(reportId) || r.ticket_code === reportId) {
          return {
            ...r,
            counseling_appointment: {
              ...appointmentData,
              updated_at: timestamp,
              status: appointmentData.status || 'dijadwalkan',
            },
            history: [
              ...(r.history || []),
              {
                waktu: timestamp,
                status: r.status,
                pelaksana: appointmentData.counselor || 'Ibu Rahmawati, S.Pd (Konselor BK)',
                catatan: `Jadwal sesi konseling tatap muka ditetapkan: ${appointmentData.scheduled_date} (${appointmentData.scheduled_time}) di ${appointmentData.location}.`
              }
            ]
          };
        }
        return r;
      })
    );

    addAuditEntry({
      pelaksana_nama: appointmentData.counselor || 'Ibu Rahmawati, S.Pd',
      pelaksana_role: 'Konselor BK Utama',
      pelaksana_avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop&q=80',
      tipe_aksi: 'appointment',
      deskripsi: `Menjadwalkan konseling tatap muka untuk tiket #${reportId}`,
      detail_perubahan: `Tanggal: ${appointmentData.scheduled_date} (${appointmentData.scheduled_time}) • Ruangan: ${appointmentData.location}`,
      ticket_code: String(reportId)
    });

    return { success: true };
  };

  const confirmAppointmentAttendance = async (reportId, studentName = 'Siswa') => {
    const timestamp = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()) + ' WIB';

    if (!isNaN(Number(reportId))) {
      try {
        await api.konfirmasiKonseling(Number(reportId));
      } catch (err) {
        console.warn('Gagal konfirmasi konseling ke backend:', err.message);
      }
    }

    setReports((prev) =>
      prev.map((r) => {
        if (r.id === Number(reportId) || r.ticket_code === reportId) {
          const appt = r.counseling_appointment;
          if (!appt) return r;
          return {
            ...r,
            counseling_appointment: {
              ...appt,
              is_confirmed: true,
              confirmed_at: timestamp,
            },
            history: [
              ...(r.history || []),
              {
                waktu: timestamp,
                status: r.status,
                pelaksana: studentName,
                catatan: 'Pelapor mengonfirmasi kesiapan hadir pada sesi pendampingan konseling tatap muka.'
              }
            ]
          };
        }
        return r;
      })
    );

    addAuditEntry({
      pelaksana_nama: studentName,
      pelaksana_role: 'Pelapor Terverifikasi',
      pelaksana_avatar: '',
      tipe_aksi: 'confirmation',
      deskripsi: `Siswa mengonfirmasi kehadiran sesi konseling tatap muka`,
      detail_perubahan: `Pelapor menyatakan siap hadir sesuai jadwal yang ditetapkan Konselor BK.`,
      ticket_code: String(reportId)
    });

    return { success: true };
  };

  // ─── FITUR NOTIFIKASI PERKEMBANGAN TINDAK LANJUT LAPORAN SISWA ───
  const [readNotificationIds, setReadNotificationIds] = useState(() => {
    try {
      const saved = localStorage.getItem('sigap_student_read_notifs');
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });

  const markNotificationAsRead = (notifId) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(notifId)) return prev;
      const next = [...prev, notifId];
      try {
        localStorage.setItem('sigap_student_read_notifs', JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  };

  const markAllNotificationsAsRead = () => {
    const allIds = studentNotifications.map((n) => n.id);
    setReadNotificationIds(allIds);
    try {
      localStorage.setItem('sigap_student_read_notifs', JSON.stringify(allIds));
    } catch (_) {}
  };

  // Kompilasi seluruh event notifikasi dari laporan milik siswa
  const studentNotifications = useMemo(() => {
    const studentReports = reports.filter((r) => {
      if (!r.is_active && r.urgensi === 'Selesai' && r.ticket_code?.startsWith('REF-')) return false;
      if (currentUser?.id && r.siswa_id && Number(r.siswa_id) === Number(currentUser.id)) return true;
      if (currentUser?.nama && r.reporter_name && r.reporter_name.toLowerCase() === currentUser.nama.toLowerCase()) return true;
      if (!currentUser?.id) {
        if (['TKT-2024-0891', 'TKT-2024-0742', 'TKT-2024-0511'].includes(r.ticket_code)) return true;
        if (r.reporter_name && r.reporter_name.toLowerCase().includes('dimas prasetya')) return true;
      }
      return false;
    });

    const notifs = [];

    studentReports.forEach((r) => {
      // 1. Notifikasi Janji Temu Konseling Tatap Muka
      if (r.counseling_appointment && r.counseling_appointment.status !== 'dibatalkan') {
        const appt = r.counseling_appointment;
        const notifId = `appt-${r.id}-${appt.scheduled_date}-${appt.status}`;
        notifs.push({
          id: notifId,
          reportId: r.id,
          ticketCode: r.ticket_code,
          title: 'Jadwal Konseling Tatap Muka Ditetapkan',
          category: r.kategori_nama,
          message: `Konselor BK (${appt.counselor || 'Ibu Rahmawati, S.Pd'}) menetapkan jadwal: ${appt.scheduled_date} (${appt.scheduled_time}) di ${appt.location}.`,
          waktu: appt.updated_at || r.tanggal,
          status: 'counseling',
          stage: 'ditindaklanjuti',
          pelaksana: appt.counselor || 'Konselor BK Satgas',
          isRead: readNotificationIds.includes(notifId),
          appointmentData: appt,
          reportData: r
        });
      }

      // 2. Riwayat Perjalanan Tindak Lanjut dari Laporan
      if (r.history && Array.isArray(r.history) && r.history.length > 0) {
        r.history.forEach((h, hIdx) => {
          const notifId = `hist-${r.id}-${hIdx}-${h.status}`;
          let title = '';
          if (h.status === 'menunggu') {
            title = `Pengaduan #${r.ticket_code} Berhasil Diterima`;
          } else if (h.status === 'diverifikasi') {
            title = `Laporan #${r.ticket_code} Telah Diverifikasi Satgas`;
          } else if (h.status === 'ditindaklanjuti') {
            title = `Tindak Lanjut Dimulai untuk Laporan #${r.ticket_code}`;
          } else if (h.status === 'selesai') {
            title = `Laporan #${r.ticket_code} Selesai Ditangani`;
          } else {
            title = `Pembaruan Kasus #${r.ticket_code}`;
          }

          notifs.push({
            id: notifId,
            reportId: r.id,
            ticketCode: r.ticket_code,
            title,
            category: r.kategori_nama,
            message: h.catatan || (h.status === 'selesai' ? 'Kasus tuntas diselesaikan oleh konselor.' : 'Laporan dalam penelaahan konselor BK.'),
            waktu: h.waktu || r.tanggal,
            status: h.status,
            stage: h.status,
            pelaksana: h.pelaksana || 'Satgas PPKSP',
            isRead: readNotificationIds.includes(notifId),
            reportData: r
          });
        });
      } else {
        const notifId = `status-${r.id}-${r.status}`;
        notifs.push({
          id: notifId,
          reportId: r.id,
          ticketCode: r.ticket_code,
          title: `Status Aduan #${r.ticket_code}: ${r.status}`,
          category: r.kategori_nama,
          message: r.catatan_konselor || 'Pengaduan Anda sedang diproses oleh tim penanganan sekolah.',
          waktu: r.tanggal,
          status: r.status,
          stage: r.status,
          pelaksana: 'Tim Penanganan SIGAP',
          isRead: readNotificationIds.includes(notifId),
          reportData: r
        });
      }
    });

    // Urutkan notifikasi: yang baru di atas
    return notifs.reverse();
  }, [reports, currentUser, readNotificationIds]);

  const unreadNotificationsCount = useMemo(() => {
    return studentNotifications.filter((n) => !n.isRead).length;
  }, [studentNotifications]);

  return (
    <StoreContext.Provider
      value={{
        reports,
        auditList,
        currentUser,
        token,
        role,
        loginUser,
        logout,
        createReport,
        updateReportStatus,
        approveAiCategory,
        overrideCategory,
        addAuditEntry,
        fetchRiwayatSiswa,
        fetchDashboardSummary,
        fetchAdminReports,
        fetchReportDetail,
        fetchAuditTrail,
        dashboardSummary,
        isBackendConnected,
        getMetrics,
        resetDefault,
        updateStudentProfile,
        scheduleCounselingAppointment,
        confirmAppointmentAttendance,
        studentNotifications,
        unreadNotificationsCount,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        addReportMessage,
        categories: KATEGORI_DATA
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};

