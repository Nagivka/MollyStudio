const clamp = (n) => Math.max(0, Math.min(1, n));
const byte = (n) => Math.round(clamp(n) * 255).toString(16).padStart(2, '0');
const gamma = (v) => v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055;
const linear = (v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const hue = (v) => (v % 360 + 360) % 360;
export function toHex(space, h, a, b) {
    const output = (r, g, b) => ('#' + byte(r) + byte(g) + byte(b)).toUpperCase();
    h = hue(h);
    if (space === 'OKLCH') {
        const L = b / 100, x = a * Math.cos(h * Math.PI / 180), y = a * Math.sin(h * Math.PI / 180);
        const l = (L + .3963377774 * x + .2158037573 * y) ** 3, m = (L - .1055613458 * x - .0638541728 * y) ** 3, s = (L - .0894841775 * x - 1.291485548 * y) ** 3;
        return output(gamma(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s), gamma(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s), gamma(-.0041960863 * l - .7034186147 * m + 1.707614701 * s));
    }
    const v = b / 100, c = (space === 'HSV' ? v : 1 - Math.abs(2 * v - 1)) * a / 100;
    const f = (n) => v - (space === 'HSV' ? c : c / 2) + c * clamp(Math.abs((h / 60 + n) % 6 - 3) - 1);
    return output(f(0), f(4), f(2));
}
export function coordinates(hex, space) {
    const component = (i) => parseInt(hex.slice(i, i + 2), 16) / 255;
    const r = component(1), g = component(3), b = component(5);
    if (space === 'OKLCH') {
        const mix = (x, y, z) => Math.cbrt(x * linear(r) + y * linear(g) + z * linear(b));
        const l = mix(.4122214708, .5363325363, .0514459929), m = mix(.2119034982, .6806995451, .1073969566), s = mix(.0883024619, .2817188376, .6299787005);
        const x = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, y = .0259040371 * l + .7827717662 * m - .808675766 * s;
        return [hue(Math.atan2(y, x) * 180 / Math.PI), Math.hypot(x, y), 100 * (.2104542553 * l + .793617785 * m - .0040720468 * s)];
    }
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, L = (hi + lo) / 2;
    return [d ? hue(60 * (hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d)) : 0, d ? 100 * d / (space === 'HSV' ? hi : 1 - Math.abs(2 * L - 1)) : 0, 100 * (space === 'HSV' ? hi : L)];
}
