#!/usr/bin/env python3
"""AKSI Proof-of-Origin: detached Ed25519 signatures over canonical file digests."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

SCHEMA = "aksi-proof-of-origin/v1"


def canonical_json(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def public_fingerprint(public_key: Ed25519PublicKey) -> str:
    raw = public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return hashlib.sha256(raw).hexdigest()


def load_private(path: Path) -> Ed25519PrivateKey:
    key = serialization.load_pem_private_key(path.read_bytes(), password=None)
    if not isinstance(key, Ed25519PrivateKey):
        raise ValueError("Private key must be Ed25519")
    return key


def load_public(path: Path) -> Ed25519PublicKey:
    key = serialization.load_pem_public_key(path.read_bytes())
    if not isinstance(key, Ed25519PublicKey):
        raise ValueError("Public key must be Ed25519")
    return key


def file_digests(root: Path, names: list[str]) -> dict[str, str]:
    if not names:
        raise ValueError("At least one --file must be supplied")
    result: dict[str, str] = {}
    for name in sorted(set(names)):
        candidate = (root / name).resolve()
        base = root.resolve()
        if candidate == base or base not in candidate.parents:
            raise ValueError(f"File path escapes proof root: {name}")
        if not candidate.is_file():
            raise FileNotFoundError(f"Not a regular file: {name}")
        result[name] = hashlib.sha256(candidate.read_bytes()).hexdigest()
    return result


def create_proof(root: Path, private_path: Path, public_path: Path, output: Path, names: list[str]) -> dict[str, Any]:
    private_key = load_private(private_path)
    public_key = load_public(public_path)
    if public_fingerprint(private_key.public_key()) != public_fingerprint(public_key):
        raise ValueError("Private and public keys do not match")
    payload = {
        "schema": SCHEMA,
        "algorithm": "Ed25519",
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "public_key_sha256": public_fingerprint(public_key),
        "files": file_digests(root, names),
    }
    signature = private_key.sign(canonical_json(payload))
    envelope = {
        "payload": payload,
        "signature_base64": base64.b64encode(signature).decode("ascii"),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(envelope, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return envelope


def verify_proof(root: Path, public_path: Path, proof_path: Path) -> None:
    public_key = load_public(public_path)
    envelope = json.loads(proof_path.read_text(encoding="utf-8"))
    payload = envelope["payload"]
    if payload.get("schema") != SCHEMA or payload.get("algorithm") != "Ed25519":
        raise ValueError("Unsupported proof schema or algorithm")
    if payload.get("public_key_sha256") != public_fingerprint(public_key):
        raise ValueError("Public-key fingerprint mismatch: trust anchor differs")
    public_key.verify(base64.b64decode(envelope["signature_base64"], validate=True), canonical_json(payload))
    expected = payload.get("files")
    if not isinstance(expected, dict) or not expected:
        raise ValueError("Proof contains no file digests")
    actual = file_digests(root, list(expected))
    if actual != expected:
        raise ValueError("File digest mismatch: content changed since signing")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    keygen = commands.add_parser("keygen", help="Generate an Ed25519 key pair")
    keygen.add_argument("--private-key", type=Path, required=True)
    keygen.add_argument("--public-key", type=Path, required=True)

    create = commands.add_parser("create", help="Hash files and sign the canonical proof")
    create.add_argument("--root", type=Path, default=Path("."))
    create.add_argument("--private-key", type=Path, required=True)
    create.add_argument("--public-key", type=Path, required=True)
    create.add_argument("--output", type=Path, default=Path(".aksi/proof.json"))
    create.add_argument("--file", action="append", required=True, dest="files")

    verify = commands.add_parser("verify", help="Verify signature, trust anchor and file digests")
    verify.add_argument("--root", type=Path, default=Path("."))
    verify.add_argument("--public-key", type=Path, required=True)
    verify.add_argument("--proof", type=Path, default=Path(".aksi/proof.json"))

    args = parser.parse_args()
    if args.command == "keygen":
        args.private_key.parent.mkdir(parents=True, exist_ok=True)
        args.public_key.parent.mkdir(parents=True, exist_ok=True)
        private = Ed25519PrivateKey.generate()
        private_bytes = private.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        public_bytes = private.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        args.private_key.write_bytes(private_bytes)
        try:
            os.chmod(args.private_key, 0o600)
        except OSError:
            pass
        args.public_key.write_bytes(public_bytes)
        print(f"Generated Ed25519 key pair; public fingerprint: {public_fingerprint(private.public_key())}")
    elif args.command == "create":
        proof = create_proof(args.root, args.private_key, args.public_key, args.output, args.files)
        print(f"Signed {len(proof['payload']['files'])} file(s); proof: {args.output}")
    else:
        verify_proof(args.root, args.public_key, args.proof)
        print("AKSI PROOF VERIFIED: signature, pinned public-key fingerprint and file digests match")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
