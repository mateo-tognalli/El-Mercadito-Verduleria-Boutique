const { safeStorage } = require('electron');

const DPAPI_PREFIX = 'dpapi:';

function isEncryptedSecret(value) {
    return typeof value === 'string' && value.startsWith(DPAPI_PREFIX);
}

function encryptSecret(plainText) {
    if (plainText === null || plainText === undefined) return '';
    const str = String(plainText);
    if (!str) return '';
    if (isEncryptedSecret(str)) return str;

    try {
        if (safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
            const encryptedBuf = safeStorage.encryptString(str);
            return DPAPI_PREFIX + encryptedBuf.toString('base64');
        }
    } catch (err) {
        console.warn('[SECRETS] No se pudo cifrar con safeStorage:', err.message);
    }
    return str;
}

function decryptSecret(storedValue) {
    if (storedValue === null || storedValue === undefined) return '';
    const str = String(storedValue);
    if (!str) return '';
    if (!isEncryptedSecret(str)) return str;

    try {
        if (safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable()) {
            const b64 = str.slice(DPAPI_PREFIX.length);
            const buf = Buffer.from(b64, 'base64');
            return safeStorage.decryptString(buf);
        }
    } catch (err) {
        console.warn('[SECRETS] No se pudo descifrar secreto (posible origen en otra terminal):', err.message);
    }
    return '';
}

module.exports = { encryptSecret, decryptSecret, isEncryptedSecret };