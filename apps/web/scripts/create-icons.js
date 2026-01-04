const fs = require('fs');
const path = require('path');

// Simple blue PNG icon (base64 encoded)
const iconBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAAAclBMVEUlY+f///8mZOgkYucjYeckYuf8/f0dX+YbXeUZW+UWWOUUU+T3+fz09/vy9fvo7fnl6/jc5Pba4vXP2fLK1PHF0O+7yO2ywuunueijtOektuiPqOWIo+N+muF5lt9xkN1sjtxghdlXftVOdtNEbc9IK3XNAAAC6klEQVR4nO3d25KiMBSF4QQIBORMOOqI7/+K0zVdU+VUK0I6e8n+r/qCyv9tIIQQulwAAAAAAAAAAAAAAAAAAAAAwP/G8u2p75/w3PeP/If1lZv3kJLytfrKnlK5srKVlP2VlY6UraQ7KdtJt1K2k+6kbCd1J2U76V7KdtK9lO2kWynbSbdStpNupWwn3UnZTupOynbXg5TtpO6kbHc9SNlOupeynXQvZTvpVsp20q2U7aTupGwndSdlO+lWynbSrZTtpO6kbHc9iNlOehSznfQoZjvpUcx2UndStpO6k7Ld9ShjO6k7KdtdjzK2k75HGdtJ36OM7aTvUcJ20vcoYTvp9yhgO+kxCthOeowCtpMeo4DtpMcoYTvpMSrfTnqcG7/+Sfr+fb26+vn7VPYn+jfvtf3zp6h2n6pX6fvvWG+fylbpR+imf53W2/X9q/Zyffv+7SV9//tL0/X9C7j56fbDuev9pOXb9/P364fSzff39dPv76fv54/T5+/X54fyzfr+fHYB35/d3vfbd+e39/0GAAAA/HtOnejm89/+DnXOFL9DnfN88zLz/RV2zj/RL1HnnF+izjm/RJ1zfgnqXKfE50fVOcc/oc45vhDPOb4Edc7xBahzji/BL7ZvfuL+2e3ninOmzzxPXC8XznnPE89Ofh9fnfO+8+TL9eHxeXLO+86LnPs5/umz+3rz5OOzy3yfvf7v5xpPe/zfX/7rxz3v20+//dPpC9c9bz39sOf6v78UPW/hv+Pt5+o/fbrnzef++6+/lP3fn/7reft5+77r7+U/d+f/ut5+69/VH/9pfKv3/e/++u/6P+35/q/N/HvN/G/9+P/+/v+T/X7u/nv+/P8/+v3/3n+/3b++/74/j99+vm+/u69/97t7+/73/d//6/lQAAAAAAAAAAAAAAAAAAAAAAAAONylawDVu/dJeAAAAABJRU5ErkJggg==';

const iconBuffer = Buffer.from(iconBase64, 'base64');

// Ensure icons directory exists
const iconsDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

// Write icon files
fs.writeFileSync(path.join(iconsDir, 'icon-192x192.png'), iconBuffer);
fs.writeFileSync(path.join(iconsDir, 'icon-512x512.png'), iconBuffer);

console.log('Icons created successfully!');
