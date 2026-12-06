from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict

from app.models.enums import StatusLaporan, SumberKategori


# ---------- Kategori ----------

class KategoriOut(BaseModel):
    id: int
    nama: str

    model_config = ConfigDict(from_attributes=True)


# ---------- Bukti & Audit ----------

class BuktiOut(BaseModel):
    id: int
    file_path: str
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditTrailOut(BaseModel):
    id: int
    aksi: str
    keterangan: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditTrailItemOut(BaseModel):
    id: int
    pengaduan_id: int
    ticket_code: str | None = None
    pelaksana_nama: str | None = None
    pelaksana_role: str | None = None
    tipe_aksi: str
    keterangan: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------- Input dari Siswa ----------

class PengaduanCreate(BaseModel):
    kategori_id: int
    deskripsi: str = Field(..., min_length=10, description="Kronologi kejadian")
    mode_anonim: bool = True
    siswa_id: int | None = None


# ---------- Output publik (siswa, tanpa login) ----------

class PengaduanTicketOut(BaseModel):
    ticket_code: str
    status: StatusLaporan
    kategori_nama: str
    ai_kategori_rekomendasi_nama: str | None = None
    ai_confidence_score: float | None = None
    cluster_label: int | None = None
    is_noise: bool | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------- Output untuk Admin ----------

class PengaduanAdminOut(BaseModel):
    id: int
    ticket_code: str
    siswa_id: int | None = None
    reporter_name: str | None = None
    kategori_nama: str
    deskripsi: str | None = None
    ai_kategori_rekomendasi_nama: str | None = None
    ai_confidence_score: float | None = None
    sumber_kategori: SumberKategori
    status: StatusLaporan
    mode_anonim: bool
    cluster_label: int | None = None
    is_noise: bool | None = None
    counseling_appointment: dict | None = None
    bukti: list[BuktiOut] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PengaduanDetailOut(PengaduanAdminOut):
    updated_at: datetime
    audit_trail: list[AuditTrailOut] = []


class CounselingScheduleUpdate(BaseModel):
    scheduled_date: str
    scheduled_time: str
    location: str
    counselor_name: str | None = "Guru BK / Konselor Satgas PPKSP"
    notes: str | None = None
    status: str | None = "dijadwalkan"


# ---------- Update oleh Admin ----------

class StatusUpdateRequest(BaseModel):
    status_baru: StatusLaporan
    catatan: str | None = None


class KategoriUpdateRequest(BaseModel):
    kategori_id: int
    sumber: SumberKategori  # AI_DISETUJUI atau MANUAL_OVERRIDE
