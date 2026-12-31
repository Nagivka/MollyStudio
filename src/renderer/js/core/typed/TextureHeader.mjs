// Bound allocations before decoding external texture files. The decoder
// still validates the full image and the caller checks its actual dimensions.
export function textureDimensions(bytes, type) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = (i) => v.getUint16(i);
    const u32 = (i) => v.getUint32(i);
    const size = (width, height) => {
        if (!width || !height || Math.max(width, height) > 4096)
            throw RangeError('1–4096 px');
        return { width, height };
    };
    if (bytes.length < 24)
        throw Error('PNG / JPEG / WebP');
    if (type === 'image/png' && u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a &&
        u32(8) === 13 && u32(12) === 0x49484452)
        return size(u32(16), u32(20));
    if (type === 'image/webp' && u32(0) === 0x52494646 && u32(8) === 0x57454250) {
        const tag = u32(12);
        if (tag === 0x56503858 && bytes.length >= 30) {
            const dim = (i) => 1 + v.getUint16(i, true) + (bytes[i + 2] << 16);
            return size(dim(24), dim(27));
        }
        if (tag === 0x5650384c && bytes[20] === 47 && bytes.length >= 25) {
            const bits = v.getUint32(21, true);
            return size(1 + (bits & 16383), 1 + ((bits >>> 14) & 16383));
        }
        if (tag === 0x56503820 && bytes.length >= 30 && bytes[23] === 157 && u16(24) === 0x012a)
            return size(v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383);
    }
    if (type === 'image/jpeg' && u16(0) === 0xffd8) {
        let i = 2;
        while (i + 9 < bytes.length && bytes[i] === 255) {
            while (bytes[i] === 255)
                i++;
            if (i + 8 >= bytes.length)
                break;
            const marker = bytes[i++], length = u16(i);
            if (marker === 218 || marker === 217 || length < 2 || i + length > bytes.length)
                break;
            if ([192, 193, 194].includes(marker) && length >= 8)
                return size(u16(i + 5), u16(i + 3));
            i += length;
        }
    }
    throw Error('PNG / JPEG / WebP');
}
