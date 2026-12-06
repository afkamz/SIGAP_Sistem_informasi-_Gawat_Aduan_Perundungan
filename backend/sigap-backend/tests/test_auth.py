"""
test_auth.py — Unit test modul Autentikasi SIGAP
Mencakup: login admin, login siswa, registrasi siswa, endpoint /me,
dan validasi token JWT (akses ditolak tanpa/token salah).
"""
import pytest


class TestAdminLogin:
    """Tes alur login Admin (Guru BK / Satgas PPKSP)."""

    def test_login_admin_valid(self, client, seed_db):
        """Login dengan NIP dan password valid harus mengembalikan access_token."""
        resp = client.post(
            "/api/auth/admin/login",
            data={"username": "198001012026", "password": "admin123"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert "access_token" in body
        assert body["token_type"] == "bearer"
        assert body["role"] == "admin"

    def test_login_admin_salah_password(self, client, seed_db):
        """Login dengan password salah harus ditolak 401."""
        resp = client.post(
            "/api/auth/admin/login",
            data={"username": "198001012026", "password": "passwordsalah"},
        )
        assert resp.status_code == 401

    def test_login_admin_nip_tidak_ada(self, client, seed_db):
        """Login dengan NIP tidak terdaftar harus ditolak 401."""
        resp = client.post(
            "/api/auth/admin/login",
            data={"username": "999999999999", "password": "admin123"},
        )
        assert resp.status_code == 401

    def test_login_admin_alias_endpoint(self, client, seed_db):
        """Endpoint alias /api/auth/login harus identik hasilnya."""
        resp = client.post(
            "/api/auth/login",
            data={"username": "198001012026", "password": "admin123"},
        )
        assert resp.status_code == 200
        assert "access_token" in resp.json()


class TestSiswaRegister:
    """Tes alur pendaftaran akun siswa baru."""

    def test_register_siswa_baru(self, client, seed_db):
        """Register siswa dengan NISN baru harus berhasil (201)."""
        resp = client.post(
            "/api/auth/siswa/register",
            json={
                "nisn": "9988776655",
                "nama": "Siswa Baru Uji Coba",
                "email": "siswa.baru@gmail.com",
                "sekolah": "SMA Negeri 2 Test",
                "password": "password123",
            },
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["nisn"] == "9988776655"
        assert body["nama"] == "Siswa Baru Uji Coba"
        assert body["email"] == "siswa.baru@gmail.com"
        assert "id" in body
        # Pastikan password tidak dikembalikan
        assert "password" not in body
        assert "password_hash" not in body

    def test_register_siswa_nisn_duplikat(self, client, seed_db):
        """Register dengan NISN yang sudah terdaftar harus ditolak 400."""
        # NISN 1234567890 sudah di-seed di conftest
        resp = client.post(
            "/api/auth/siswa/register",
            json={
                "nisn": "1234567890",
                "nama": "Duplikat",
                "email": "dup@gmail.com",
                "password": "pass1234",
            },
        )
        assert resp.status_code == 400

    def test_register_siswa_nisn_terlalu_pendek(self, client, seed_db):
        """Register dengan NISN < 4 karakter harus ditolak validasi Pydantic (422)."""
        resp = client.post(
            "/api/auth/siswa/register",
            json={"nisn": "ab", "nama": "Siswa X", "password": "pass1234"},
        )
        assert resp.status_code == 422

    def test_register_siswa_password_terlalu_pendek(self, client, seed_db):
        """Register dengan password < 4 karakter harus ditolak (422)."""
        resp = client.post(
            "/api/auth/siswa/register",
            json={"nisn": "1111222233", "nama": "Siswa Y", "password": "abc"},
        )
        assert resp.status_code == 422


class TestSiswaLogin:
    """Tes alur login Siswa."""

    def test_login_siswa_valid(self, client, seed_db):
        """Login dengan NISN dan password valid harus mengembalikan token."""
        resp = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "1234567890", "password": "siswa123"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert "access_token" in body
        assert body["role"] == "siswa"

    def test_login_siswa_salah_password(self, client, seed_db):
        """Login siswa dengan password salah harus ditolak 401."""
        resp = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "1234567890", "password": "salahtotal"},
        )
        assert resp.status_code == 401

    def test_login_siswa_tidak_terdaftar(self, client, seed_db):
        """Login dengan NISN tidak dikenal harus ditolak 401."""
        resp = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "0000000000", "password": "siswa123"},
        )
        assert resp.status_code == 401


class TestProtectedEndpoints:
    """Tes kontrol akses JWT di endpoint yang dilindungi."""

    def test_akses_me_tanpa_token(self, client):
        """GET /api/auth/me tanpa token harus ditolak 401."""
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401

    def test_akses_me_token_salah(self, client):
        """GET /api/auth/me dengan token palsu harus ditolak 401."""
        resp = client.get(
            "/api/auth/me",
            headers={"Authorization": "Bearer tokenpalsubanget"},
        )
        assert resp.status_code == 401

    def test_akses_me_token_valid(self, client, auth_admin):
        """GET /api/auth/me dengan token admin valid harus mengembalikan profil."""
        resp = client.get("/api/auth/me", headers=auth_admin)
        assert resp.status_code == 200
        body = resp.json()
        assert "nip" in body


class TestSiswaPasswordResetApproval:
    """Tes keamanan reset kata sandi siswa wajib persetujuan Admin/Guru BK."""

    def test_reset_password_wajib_persetujuan_admin(self, client, seed_db, auth_admin):
        # 1. Ajukan permohonan reset (kata sandi TIDAK boleh langsung berubah)
        req_resp = client.post(
            "/api/auth/siswa/reset-password",
            json={
                "nisn": "1234567890",
                "nama": "Siswa Test",
                "email": "siswa@gmail.com",
                "alasan": "Lupa password",
                "new_password": "passwordBaru123",
            },
        )
        assert req_resp.status_code == 200
        req_data = req_resp.json()
        assert req_data["pending_approval"] is True
        req_id = req_data["request_id"]

        # 2. Pastikan password baru belum aktif sebelum disetujui Admin/BK
        fail_login = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "1234567890", "password": "passwordBaru123"},
        )
        assert fail_login.status_code == 401

        # Password lama masih tetap berlaku
        old_login = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "1234567890", "password": "siswa123"},
        )
        assert old_login.status_code == 200

        # 3. Admin/BK melihat daftar dan menyetujui permohonan
        list_resp = client.get("/api/auth/admin/reset-requests", headers=auth_admin)
        assert list_resp.status_code == 200
        assert any(r["id"] == req_id and r["status"] == "pending" for r in list_resp.json())

        app_resp = client.post(f"/api/auth/admin/reset-requests/{req_id}/approve", headers=auth_admin)
        assert app_resp.status_code == 200

        # 4. Setelah disetujui, password baru aktif
        new_login = client.post(
            "/api/auth/siswa/login",
            json={"nisn": "1234567890", "password": "passwordBaru123"},
        )
        assert new_login.status_code == 200
        assert "access_token" in new_login.json()

