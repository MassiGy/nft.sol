import { keccak256, toHex } from "viem";

/** Same as contract: fingerprint = keccak256(JSON with name, description, image). */
export default function computeFingerprintFromMetadata(json: { name?: unknown; description?: unknown; image?: unknown }): `0x${string}` {
    const name = json.name != null ? String(json.name) : "";
    const description = json.description != null ? String(json.description) : "";
    const image = json.image != null ? String(json.image) : "";
    return keccak256(toHex(JSON.stringify({ name, description, image })));
  }
  