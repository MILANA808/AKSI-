# AKSI Proof-of-Origin 1.0

A small, reproducible provenance format for signing exact file contents. It uses SHA-256 for file digests and Ed25519 for a detached signature over canonical JSON.

## What this proves — and does not prove

A successful verification establishes that:
1. the proof payload has a valid Ed25519 signature under the supplied public key;
2. the proof names the same public-key fingerprint as the supplied key;
3. every listed file currently has the SHA-256 digest recorded in the signed payload.

It does **not** by itself prove who controlled the private key, when the signature was created, that the files are safe, or that the public key is trustworthy. Establish the public-key fingerprint through an independent trusted channel (for example, a separately published release announcement or a transparency log). A timestamp inside the JSON is signer-asserted, not a trusted timestamp authority.

## Quick start

Install the dependency:

```sh
python -m pip install cryptography
```

Generate a key pair locally. Keep the private key outside the repository and back it up securely:

```sh
python scripts/aksi_proof.py keygen \
  --private-key "$HOME/.aksi/keys/release_ed25519.pem" \
  --public-key .aksi/aksi_public_ed25519.pem
```

Create a proof for an explicit list of files:

```sh
python scripts/aksi_proof.py create \
  --private-key "$HOME/.aksi/keys/release_ed25519.pem" \
  --public-key .aksi/aksi_public_ed25519.pem \
  --file README.md --file agent.js
```

Verify it independently:

```sh
python scripts/aksi_proof.py verify \
  --public-key .aksi/aksi_public_ed25519.pem \
  --proof .aksi/proof.json
```

Commit the public key and proof, never the private key. Publish the SHA-256 fingerprint of the public key somewhere independent of the repository. For stronger release provenance, use a trusted timestamping or transparency-log service; this tool does not implement one.

## File format

`.aksi/proof.json` contains a versioned payload with the algorithm, signer-asserted UTC creation time, public-key fingerprint, and a sorted map of relative file paths to SHA-256 digests. The Ed25519 signature is calculated over UTF-8 canonical JSON (sorted keys, compact separators, no ASCII escaping) of the payload.

## CI behavior

Unsigned development snapshots are reported as unsigned; they are not described as cryptographically verified. If a proof artifact exists, CI must verify it and fail on any mismatch. The test suite includes valid round-trip, modified-file, modified-payload, and wrong-public-key cases.
