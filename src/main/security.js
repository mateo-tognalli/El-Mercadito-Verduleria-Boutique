const crypto = require('crypto');

function hashPassword(plain) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
    return `scrypt:${salt}:${hash}`;
}

function verifyPassword(plain, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;

    if (storedHash.startsWith('scrypt:')) {
        const parts = storedHash.split(':');
        if (parts.length !== 3) return false;
        const [, salt, originalHash] = parts;
        const derivedKey = crypto.scryptSync(String(plain), salt, 64);
        const originalBuf = Buffer.from(originalHash, 'hex');
        if (derivedKey.length !== originalBuf.length) return false;
        return crypto.timingSafeEqual(derivedKey, originalBuf);
    }

    return String(plain) === storedHash;
}

module.exports = {
    hashPassword,
    verifyPassword,
};