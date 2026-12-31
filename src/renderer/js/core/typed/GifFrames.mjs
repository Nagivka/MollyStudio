// GIF89a, local palettes, restore transparent background between frames.
// Reset LZW codes before the first code-width increase.
export function gifFrames(width, height, frames) {
    if (!frames.length || width < 1 || height < 1 || width * height * frames.length > 16777216)
        throw RangeError('GIF size');
    const out = new Uint8Array(64 + frames.length * (820 + Math.ceil(width * height * 1.2)));
    let n = 0;
    const put = (...bytes) => { out.set(bytes, n); n += bytes.length; };
    const word = (v) => put(v & 255, v >> 8);
    put(...new TextEncoder().encode('GIF89a'));
    word(width);
    word(height);
    put(240, 0, 0, 0, 0, 0, 255, 255, 255, 33, 255, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0);
    for (const { rgba, ticks } of frames) {
        if (rgba.length !== 4 * width * height)
            throw RangeError('Frame size');
        const colors = new Map(), table = new Uint8Array(768), indices = new Uint8Array(width * height);
        for (const quantize of [false, true]) {
            colors.clear();
            let overflow = false;
            for (let i = 0; i < indices.length; i++) {
                const j = 4 * i;
                if (rgba[j + 3] < 128)
                    continue;
                const step = quantize ? 51 : 1;
                const value = (k) => Math.round(rgba[j + k] / step) * step;
                const key = (value(0) << 16) | (value(1) << 8) | value(2);
                let index = colors.get(key);
                if (index === undefined) {
                    if (colors.size === 255) {
                        overflow = true;
                        break;
                    }
                    index = colors.size + 1;
                    colors.set(key, index);
                    table.set([key >> 16, key >> 8, key], index * 3);
                }
                indices[i] = index;
            }
            if (!overflow)
                break;
        }
        put(33, 249, 4, 9);
        word(Math.max(1, Math.min(65535, ticks * 5)));
        put(0, 0, 44, 0, 0, 0, 0);
        word(width);
        word(height);
        put(135, ...table, 8);
        let bits = 0, buffer = 0, block = n++;
        const emit = (b) => { out[n++] = b; out[block] = out[block] + 1; if (out[block] === 255)
            block = n++; };
        const code = (v) => { buffer |= v << bits; bits += 9; while (bits >= 8) {
            emit(buffer & 255);
            buffer >>>= 8;
            bits -= 8;
        } };
        for (let i = 0; i < indices.length; i++) {
            if (i % 250 === 0)
                code(256);
            code(indices[i]);
        }
        code(257);
        if (bits)
            emit(buffer);
        if (out[block])
            put(0);
    }
    put(59);
    return out.slice(0, n);
}
