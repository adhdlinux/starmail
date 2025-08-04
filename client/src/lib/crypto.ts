export class ClientCrypto {
  static async generateAESKey(): Promise<CryptoKey> {
    return await crypto.subtle.generateKey(
      {
        name: "AES-GCM",
        length: 256,
      },
      true,
      ["encrypt", "decrypt"]
    );
  }

  static async exportKey(key: CryptoKey): Promise<ArrayBuffer> {
    return await crypto.subtle.exportKey("raw", key);
  }

  static async importKey(keyData: ArrayBuffer): Promise<CryptoKey> {
    return await crypto.subtle.importKey(
      "raw",
      keyData,
      {
        name: "AES-GCM",
        length: 256,
      },
      true,
      ["encrypt", "decrypt"]
    );
  }

  static async encryptAES(data: ArrayBuffer, key: CryptoKey): Promise<ArrayBuffer> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      key,
      data
    );

    // Prepend IV to encrypted data
    const result = new Uint8Array(iv.length + encrypted.byteLength);
    result.set(iv);
    result.set(new Uint8Array(encrypted), iv.length);
    return result.buffer;
  }

  static async decryptAES(encryptedData: ArrayBuffer, key: CryptoKey): Promise<ArrayBuffer> {
    const iv = encryptedData.slice(0, 12);
    const encrypted = encryptedData.slice(12);

    return await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      key,
      encrypted
    );
  }

  static createBinaryMessage(aesKey: ArrayBuffer, encryptedZip: ArrayBuffer): ArrayBuffer {
    const sofk = new TextEncoder().encode('sofk');
    const eofk = new TextEncoder().encode('eofk');
    const sofz = new TextEncoder().encode('sofz');
    const eofz = new TextEncoder().encode('eofz');

    const totalLength = sofk.length + aesKey.byteLength + eofk.length + 
                       sofz.length + encryptedZip.byteLength + eofz.length;
    
    const result = new Uint8Array(totalLength);
    let offset = 0;

    result.set(sofk, offset);
    offset += sofk.length;
    result.set(new Uint8Array(aesKey), offset);
    offset += aesKey.byteLength;
    result.set(eofk, offset);
    offset += eofk.length;
    result.set(sofz, offset);
    offset += sofz.length;
    result.set(new Uint8Array(encryptedZip), offset);
    offset += encryptedZip.byteLength;
    result.set(eofz, offset);

    return result.buffer;
  }

  static parseBinaryMessage(binaryData: ArrayBuffer): { aesKey: ArrayBuffer; encryptedZip: ArrayBuffer } {
    const data = new Uint8Array(binaryData);
    const sofk = new TextEncoder().encode('sofk');
    const eofk = new TextEncoder().encode('eofk');
    const sofz = new TextEncoder().encode('sofz');
    const eofz = new TextEncoder().encode('eofz');

    let sofkIndex = this.findBytes(data, sofk);
    let eofkIndex = this.findBytes(data, eofk, sofkIndex + sofk.length);
    let sofzIndex = this.findBytes(data, sofz, eofkIndex + eofk.length);
    let eofzIndex = this.findBytes(data, eofz, sofzIndex + sofz.length);

    if (sofkIndex === -1 || eofkIndex === -1 || sofzIndex === -1 || eofzIndex === -1) {
      throw new Error('Invalid binary message format');
    }

    const aesKey = data.slice(sofkIndex + sofk.length, eofkIndex).buffer;
    const encryptedZip = data.slice(sofzIndex + sofz.length, eofzIndex).buffer;

    return { aesKey, encryptedZip };
  }

  private static findBytes(data: Uint8Array, pattern: Uint8Array, startIndex: number = 0): number {
    for (let i = startIndex; i <= data.length - pattern.length; i++) {
      let found = true;
      for (let j = 0; j < pattern.length; j++) {
        if (data[i + j] !== pattern[j]) {
          found = false;
          break;
        }
      }
      if (found) return i;
    }
    return -1;
  }
}
