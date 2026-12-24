/** White or dark text, whichever is easier to read on this colour (#rrggbb). */
export function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
        const value = parseInt(hex.slice(i, i + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0B1016' : '#fff';
}
