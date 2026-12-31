const encode = (s) => new TextEncoder().encode(s);
export function svgPixels(image) {
    const { width: w, height: h, data } = image;
    if (w * h > 1048576)
        throw RangeError('SVG ≤ 1 MP');
    const colors = new Map();
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w;) {
            const start = x, i = (x + y * w) * 4;
            while (++x < w && [0, 1, 2, 3].every(k => data[i + k] === data[(x + y * w) * 4 + k])) { }
            if (!data[i + 3])
                continue;
            const rgba = Array.from(data.subarray(i, i + 4), b => b.toString(16).padStart(2, '0')).join('');
            colors.set(rgba, (colors.get(rgba) || '') + 'M' + start + ' ' + y + 'h' + (x - start) + 'v1H' + start + 'Z');
            if (colors.size > 65536)
                throw RangeError('SVG ≤ 65536 colors');
        }
    return encode('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" shape-rendering="crispEdges">' +
        Array.from(colors, ([color, d]) => '<path fill="#' + color + '" d="' + d + '"/>').join('') + '</svg>');
}
