import { randomBytes, createCipheriv, createDecipheriv } from "crypto";

export class CryptoManager {
  static generateAESKey(): Buffer {
    return randomBytes(32); // 256-bit key for AES-256
  }

  static encryptAES(data: Buffer, key: Buffer): Buffer {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-cbc', key, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    return Buffer.concat([iv, encrypted]);
  }

  static decryptAES(encryptedData: Buffer, key: Buffer): Buffer {
    const iv = encryptedData.slice(0, 16);
    const encrypted = encryptedData.slice(16);
    const decipher = createDecipheriv('aes-256-cbc', key, iv);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  static createBinaryMessage(aesKey: Buffer, encryptedZip: Buffer): Buffer {
    const sofk = Buffer.from('sofk');
    const eofk = Buffer.from('eofk');
    const sofz = Buffer.from('sofz');
    const eofz = Buffer.from('eofz');

    return Buffer.concat([
      sofk,
      aesKey,
      eofk,
      sofz,
      encryptedZip,
      eofz
    ]);
  }

  static parseBinaryMessage(binaryData: Buffer): { aesKey: Buffer; encryptedZip: Buffer } {
    const sofk = Buffer.from('sofk');
    const eofk = Buffer.from('eofk');
    const sofz = Buffer.from('sofz');
    const eofz = Buffer.from('eofz');

    let sofkIndex = binaryData.indexOf(sofk);
    let eofkIndex = binaryData.indexOf(eofk, sofkIndex + sofk.length);
    let sofzIndex = binaryData.indexOf(sofz, eofkIndex + eofk.length);
    let eofzIndex = binaryData.indexOf(eofz, sofzIndex + sofz.length);

    if (sofkIndex === -1 || eofkIndex === -1 || sofzIndex === -1 || eofzIndex === -1) {
      throw new Error('Invalid binary message format');
    }

    const aesKey = binaryData.slice(sofkIndex + sofk.length, eofkIndex);
    const encryptedZip = binaryData.slice(sofzIndex + sofz.length, eofzIndex);

    return { aesKey, encryptedZip };
  }
}
