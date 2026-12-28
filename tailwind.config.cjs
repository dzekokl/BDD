// Configuration de build : réutilise le thème de js/tailwind.config.js (source unique des couleurs, polices et tailles).
const fs = require('fs');
const vm = require('vm');
const ctx = { globalThis: {}, module: undefined };
ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(__dirname + '/js/tailwind.config.js', 'utf8'), ctx);
const theme = ctx.tailwind.config;
module.exports = {
  ...theme,
  content: ['./*.html', './js/**/*.js', '!./js/vendor/**', './scripts/class-safelist.txt'],
  plugins: [require('@tailwindcss/forms'), require('@tailwindcss/container-queries')],
};
