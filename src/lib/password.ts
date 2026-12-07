import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto"

const KEY_LENGTH = 64
const SALT_LENGTH = 16
const SCRYPT_COST = 32_768
const SCRYPT_BLOCK_SIZE = 8
const SCRYPT_PARALLELIZATION = 1
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024
const HASH_PREFIX = "scrypt$"
const HASH_PATTERN = /^scrypt\$32768\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELIZATION,
        maxmem: SCRYPT_MAX_MEMORY,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error)
          return
        }
        resolve(derivedKey)
      },
    )
  })
}

export function isPasswordHash(value: string) {
  return value.startsWith(HASH_PREFIX)
}

export async function hashPassword(password: string) {
  const salt = randomBytes(SALT_LENGTH).toString("hex")
  const derivedKey = await deriveKey(password, salt)
  return `${HASH_PREFIX}${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${salt}$${derivedKey.toString("hex")}`
}

export async function verifyPassword(password: string, storedPassword: string) {
  if (isPasswordHash(storedPassword)) {
    const match = HASH_PATTERN.exec(storedPassword)
    if (!match) return false

    const expectedKey = Buffer.from(match[2], "hex")
    const actualKey = await deriveKey(password, match[1])
    return timingSafeEqual(actualKey, expectedKey)
  }

  const actualDigest = createHash("sha256").update(password).digest()
  const storedDigest = createHash("sha256").update(storedPassword).digest()
  return timingSafeEqual(actualDigest, storedDigest)
}
