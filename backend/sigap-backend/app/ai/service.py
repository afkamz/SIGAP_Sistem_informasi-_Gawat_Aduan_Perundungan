"""
Orkestrator integrasi Modul AI Pipeline ke dalam siklus hidup laporan pengaduan SIGAP.
"""
from typing import Optional
from sqlalchemy.orm import Session

from app.models.pengaduan import Pengaduan
from app.models.kategori import Kategori
from app.ai.classifier import classify_text
from app.ai.clustering import cluster_reports


def analyze_report(pengaduan: Pengaduan, db: Session) -> Pengaduan:
    """
    Eksekusi alur AI lengkap untuk sebuah pengaduan:
    1. Ekstraksi embedding teks narasi
    2. Rekomendasi kategori Permendikbud via Cosine Similarity
    3. Kalkulasi confidence score (0.00 - 1.00)
    4. Evaluasi keterhubungan klaster kejadian berulang (HDBSCAN / Density Graph) vs Noise/Outlier
    5. Penyimpanan hasil ke database (termasuk memperbarui label klaster laporan terdahulu yang berpasangan)
    """
    if not pengaduan.deskripsi:
        return pengaduan

    # 1 & 2 & 3. Klasifikasi & Cosine Similarity
    ai_result = classify_text(pengaduan.deskripsi)
    rekomendasi_nama = ai_result.get("kategori_rekomendasi")
    confidence = ai_result.get("confidence_score", 0.0)
    embedding = ai_result.get("embedding")

    if rekomendasi_nama:
        kategori_db = db.query(Kategori).filter(Kategori.nama == rekomendasi_nama).first()
        if kategori_db:
            pengaduan.ai_kategori_rekomendasi_id = kategori_db.id
            pengaduan.ai_confidence_score = confidence

    if embedding:
        pengaduan.embedding = embedding
        db.add(pengaduan)
        db.flush()

        # 4. Klasterisasi seluruh laporan ber-embedding agar laporan pertama & berulang saling terhubung
        all_reports = (
            db.query(Pengaduan)
            .filter(Pengaduan.embedding.isnot(None))
            .order_by(Pengaduan.id.asc())
            .all()
        )
        valid_reports = [r for r in all_reports if isinstance(r.embedding, list) and len(r.embedding) > 0]
        if valid_reports:
            cluster_results = cluster_reports([r.embedding for r in valid_reports])
            for r_obj, c_info in zip(valid_reports, cluster_results):
                r_obj.cluster_label = c_info.get("cluster_label")
                r_obj.is_noise = c_info.get("is_noise", True)
                db.add(r_obj)

    db.add(pengaduan)
    db.commit()
    db.refresh(pengaduan)
    return pengaduan

