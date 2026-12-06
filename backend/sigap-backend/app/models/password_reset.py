from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime
from sqlalchemy.sql import func

from app.database import Base


class PasswordResetRequest(Base):
    """Permohonan reset kata sandi siswa yang wajib disetujui Admin/Guru BK sebelum aktif."""
    __tablename__ = "password_reset_requests"

    id = Column(Integer, primary_key=True, index=True)
    siswa_id = Column(Integer, ForeignKey("siswa.id"), nullable=False, index=True)
    nisn = Column(String(20), nullable=False, index=True)
    nama_diminta = Column(String(150), nullable=False)
    email_pemohon = Column(String(150), nullable=False)
    alasan = Column(Text, nullable=True)
    new_password_hash = Column(String(255), nullable=False)
    status = Column(String(30), default="pending", nullable=False, index=True)  # pending | approved | rejected
    catatan_admin = Column(String(255), nullable=True)
    reviewed_by = Column(String(150), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
