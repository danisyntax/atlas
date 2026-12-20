from __future__ import annotations

import hashlib
import io
import zipfile

from app import db, ingestion


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _zip_bytes(entries: dict[str, bytes | str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for path, body in entries.items():
            z.writestr(path, body)
    return buf.getvalue()


def test_check_hashes_detects_existing_and_ignores_unknown(client):
    pack = client.post("/api/library/packs", json={"name": "Hash test", "kind": "upload"}).json()["pack"]
    content = b"Unique checksum test payload for Atlas library dedupe."
    up = client.post(
        f"/api/library/packs/{pack['id']}/files",
        files={"file": ("checksum_demo.txt", content, "text/plain")},
        data={"rel_path": "checksum_demo.txt"},
    )
    assert up.status_code == 200
    fid = up.json()["files"][0]["id"]
    known_sha = _sha256(content)
    unknown_sha = _sha256(b"definitely not in library")

    res = client.post("/api/library/check-hashes", json={
        "files": [
            {"name": "renamed_copy.txt", "sha256": known_sha, "size": len(content)},
            {"name": "brand_new.txt", "sha256": unknown_sha, "size": 25},
        ],
    })
    assert res.status_code == 200
    dups = res.json()["duplicates"]
    assert len(dups) == 1
    assert dups[0]["sha256"] == known_sha
    assert dups[0]["existing"]["id"] == fid
    assert dups[0]["existing"]["name"] == "checksum_demo.txt"

    client.delete(f"/api/library/files/{fid}")


def test_duplicate_only_zip_removes_empty_pack_and_links_entries(client):
    pack1 = client.post("/api/library/packs", json={"name": "First archive", "kind": "zip"}).json()["pack"]
    member_a = b"Unit 4 flowchart alpha notes for archive dedupe testing. " * 3
    member_b = b"Unit 3 gantt chart beta schedule for archive dedupe testing. " * 3
    zip1 = _zip_bytes({"docs/alpha.txt": member_a, "docs/beta.txt": member_b})

    r1 = client.post(
        f"/api/library/packs/{pack1['id']}/files",
        files={"file": ("bundle_one.zip", zip1, "application/zip")},
        data={"rel_path": "bundle_one.zip"},
    ).json()
    assert r1["outcome"]["added"] == 3  # zip + 2 files
    fin1 = client.post(f"/api/library/packs/{pack1['id']}/finalize").json()
    assert fin1["removed_empty_pack"] is False
    assert fin1["pack"]["file_count"] == 3

    zip1_id = next(f["id"] for f in r1["files"] if f["ext"] == "zip")
    detail1 = client.get(f"/api/library/files/{zip1_id}").json()["file"]
    assert detail1["archive_summary"]["total"] == 2
    assert detail1["archive_summary"]["in_library"] == 2
    names = {e["name"] for e in detail1["archive_files"]}
    assert names == {"alpha.txt", "beta.txt"}
    assert all(e["file_id"] for e in detail1["archive_files"])

    # Simulate legacy archive without recorded meta.archive_entries -> fallback reads stored zip on disk
    with db.get_db() as conn:
        conn.execute("UPDATE files SET meta='{}' WHERE id=?", (zip1_id,))
    legacy_detail = client.get(f"/api/library/files/{zip1_id}").json()["file"]
    assert legacy_detail["archive_summary"]["total"] == 2
    assert legacy_detail["archive_summary"]["in_library"] == 2
    assert {e["name"] for e in legacy_detail["archive_files"]} == {"alpha.txt", "beta.txt"}

    # Re-uploading an identical ZIP drops the empty 0-file pack on finalize
    pack_dup = client.post("/api/library/packs", json={"name": "Reupload dup", "kind": "zip"}).json()["pack"]
    r_dup = client.post(
        f"/api/library/packs/{pack_dup['id']}/files",
        files={"file": ("bundle_one.zip", zip1, "application/zip")},
        data={"rel_path": "bundle_one.zip"},
    ).json()
    assert r_dup["outcome"]["added"] == 0
    assert r_dup["outcome"]["duplicates"] == 3
    fin_dup = client.post(f"/api/library/packs/{pack_dup['id']}/finalize").json()
    assert fin_dup["removed_empty_pack"] is True
    assert fin_dup["pack"] is None
    assert fin_dup["duplicates"] == 3
    overview_packs = client.get("/api/library/overview").json()["packs"]
    assert all(p["id"] != pack_dup["id"] for p in overview_packs)

    # A NEW zip containing one duplicate and one brand-new file links the duplicate to its existing file_id
    member_c = b"Unit 4 brand new python testing notes gamma. " * 3
    zip2 = _zip_bytes({"docs/alpha.txt": member_a, "docs/gamma.txt": member_c})
    pack2 = client.post("/api/library/packs", json={"name": "Mixed archive", "kind": "zip"}).json()["pack"]
    r2 = client.post(
        f"/api/library/packs/{pack2['id']}/files",
        files={"file": ("bundle_two.zip", zip2, "application/zip")},
        data={"rel_path": "bundle_two.zip"},
    ).json()
    assert r2["outcome"]["added"] == 2  # bundle_two.zip + gamma.txt
    assert r2["outcome"]["duplicates"] == 1
    client.post(f"/api/library/packs/{pack2['id']}/finalize")
    zip2_id = next(f["id"] for f in r2["files"] if f["ext"] == "zip")
    detail2 = client.get(f"/api/library/files/{zip2_id}").json()["file"]
    by_name = {e["name"]: e for e in detail2["archive_files"]}
    assert by_name["alpha.txt"]["status"] == "duplicate"
    assert by_name["alpha.txt"]["file_id"] is not None
    assert by_name["gamma.txt"]["status"] == "in_library"
    assert by_name["gamma.txt"]["file_id"] is not None

    # Clean up uploaded test files
    for f in client.get(f"/api/library/files?pack_id={pack1['id']}").json()["files"]:
        client.delete(f"/api/library/files/{f['id']}")
    for f in client.get(f"/api/library/files?pack_id={pack2['id']}").json()["files"]:
        client.delete(f"/api/library/files/{f['id']}")


def test_full_textbook_routes_to_inbox_and_is_searchable_by_tutor(client):
    # Single-unit guide stays in Unit 3
    single = ingestion.heuristic_classify(
        "Unit 3 Revision Guide.pdf",
        "Unit 3 Revision Guide.pdf",
        "pdf",
        "Unit 3 Planning and Management of Computing Projects. Unit 1 mentioned once.",
    )
    assert single["unit_id"] == "unit3"

    # Full multi-unit student book routes to Inbox (General)
    book_text = (
        "BTEC National Computing Complete Course Contents:\n"
        "Unit 1 Principles of Computer Science\n"
        "Unit 2 Fundamentals of Computer Systems\n"
        "Unit 3 Planning and Management of Computer Projects\n"
        "Unit 4 Software Design and Development Project\n"
        "Unit 7 IT Systems Security and Encryption\n"
        "Quantumkeyxplainer asymmetric cipher handshake protects transmitted frames across insecure networks.\n"
    )
    cls_book = ingestion.heuristic_classify("Main Student book.pdf", "Main Student book.pdf", "pdf", book_text)
    assert cls_book["unit_id"] == "inbox"
    assert cls_book["doc_type"] == "Textbook / Reference"

    pack = client.post("/api/library/packs", json={"name": "Textbook upload", "kind": "upload"}).json()["pack"]
    up = client.post(
        f"/api/library/packs/{pack['id']}/files",
        files={"file": ("Main Student book.txt", book_text.encode("utf-8"), "text/plain")},
        data={"rel_path": "Main Student book.txt"},
    ).json()
    fid = up["files"][0]["id"]
    fdetail = client.get(f"/api/library/files/{fid}").json()["file"]
    assert fdetail["unit_id"] == "inbox"
    assert fdetail["sort_status"] == "inbox"
    assert fdetail["chunk_count"] >= 1

    # Tutor retrieves Inbox textbook both in 'all' and when scoped to 'unit3'
    for ufilter in ("all", "unit3"):
        chat = client.post("/api/tutor/chat", json={
            "message": "What does quantumkeyxplainer say about asymmetric cipher?",
            "unit_filter": ufilter,
            "use_web": False,
        }).json()
        sources = chat["message"]["sources"]
        assert any(s.get("file_id") == fid and s.get("scope") == "general" and s.get("unit_id") is None for s in sources), sources
        client.delete(f"/api/tutor/conversations/{chat['conversation_id']}")

    # Re-index endpoint works cleanly
    ri = client.post(f"/api/library/files/{fid}/reindex")
    assert ri.status_code == 200
    assert ri.json()["chunk_count"] >= 1
    assert ri.json()["text_length"] > 100

    client.delete(f"/api/library/files/{fid}")


def test_zip_skips_office_temp_lock_files(client):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("~$stplan.docx", b"temp office lock file")
        zf.writestr("desktop.ini", b"[ShellClassInfo]")
        zf.writestr("Thumbs.db", b"thumbs")
        zf.writestr("real_notes.txt", b"Unit 4 flowchart validation notes and test plan table.")
    zip_bytes = buf.getvalue()

    pack = client.post("/api/library/packs", json={"name": "Office junk test", "kind": "zip"}).json()["pack"]
    up = client.post(
        f"/api/library/packs/{pack['id']}/files",
        files={"file": ("office_junk.zip", zip_bytes, "application/zip")},
        data={"rel_path": "office_junk.zip"},
    ).json()
    names = [f["name"] for f in up["files"]]
    assert "real_notes.txt" in names
    assert "~$stplan.docx" not in names
    assert "desktop.ini" not in names
    assert "Thumbs.db" not in names

    for f in client.get(f"/api/library/files?pack_id={pack['id']}").json()["files"]:
        client.delete(f"/api/library/files/{f['id']}")
