import json
import tempfile
import unittest
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from scripts.aksi_proof import create_proof, verify_proof


class ProofOfOriginTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.private_path = self.root / "private.pem"
        self.public_path = self.root / "public.pem"
        self.proof_path = self.root / ".aksi" / "proof.json"
        key = Ed25519PrivateKey.generate()
        self.private_path.write_bytes(key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ))
        self.public_path.write_bytes(key.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        ))
        (self.root / "artifact.txt").write_text("AKSI test artifact\n", encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_round_trip_verifies(self):
        create_proof(self.root, self.private_path, self.public_path, self.proof_path, ["artifact.txt"])
        verify_proof(self.root, self.public_path, self.proof_path)

    def test_tampered_file_is_rejected(self):
        create_proof(self.root, self.private_path, self.public_path, self.proof_path, ["artifact.txt"])
        (self.root / "artifact.txt").write_text("tampered\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            verify_proof(self.root, self.public_path, self.proof_path)

    def test_tampered_signature_payload_is_rejected(self):
        create_proof(self.root, self.private_path, self.public_path, self.proof_path, ["artifact.txt"])
        envelope = json.loads(self.proof_path.read_text(encoding="utf-8"))
        envelope["payload"]["created_at"] = "2000-01-01T00:00:00Z"
        self.proof_path.write_text(json.dumps(envelope), encoding="utf-8")
        with self.assertRaises(Exception):
            verify_proof(self.root, self.public_path, self.proof_path)

    def test_wrong_public_key_is_rejected(self):
        create_proof(self.root, self.private_path, self.public_path, self.proof_path, ["artifact.txt"])
        other = Ed25519PrivateKey.generate().public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        wrong = self.root / "wrong.pem"
        wrong.write_bytes(other)
        with self.assertRaisesRegex(ValueError, "fingerprint mismatch"):
            verify_proof(self.root, wrong, self.proof_path)


if __name__ == "__main__":
    unittest.main()
