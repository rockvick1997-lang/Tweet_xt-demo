/* Passphrase decryption, in the browser, with WebCrypto.
   AES-256-GCM with a PBKDF2-HMAC-SHA256 key: the same scheme the Actions job uses to
   encrypt data/latest.enc.json. Nothing here keeps the passphrase or the key. */

const AAD = "tweet_xt-latest-v1";

function b64ToBytes(value) {
  const binary = atob(String(value || ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase, salt, iterations) {
  const base = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );
}

/** True when the file holds a real ciphertext rather than the empty placeholder. */
export function hasData(envelope) {
  return !!(envelope && typeof envelope.ciphertext === "string" && envelope.ciphertext.length > 0);
}

/**
 * Decrypt the envelope with the passphrase.
 * Throws Error("wrong-passphrase") when the GCM tag does not verify, which is the only
 * thing a wrong passphrase can produce: no partial output, no oracle beyond "no".
 */
export async function decryptPayload(envelope, passphrase) {
  if (!hasData(envelope)) throw new Error("no-data");
  const kdf = envelope.kdf || {};
  const iterations = Number(kdf.iterations) || 600000;
  if (!kdf.salt) throw new Error("bad-envelope");
  const key = await deriveKey(String(passphrase), b64ToBytes(kdf.salt), iterations);

  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: b64ToBytes(envelope.nonce),
        additionalData: new TextEncoder().encode(envelope.aad || AAD),
      },
      key,
      b64ToBytes(envelope.ciphertext),
    );
  } catch {
    throw new Error("wrong-passphrase");
  }
  return JSON.parse(new TextDecoder().decode(plain));
}
