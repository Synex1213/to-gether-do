'use strict';
// Keep the optional browser workspace separate from the product website.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'widget/index.html'), 'utf8');
const web = source
  .replace(/(href|src)="(styles\.css|icon\.png|ui-state\.js|connection\.js|app\.js)"/g, '$1="/widget/$2"')
  .replace('</head>', '  <link rel="manifest" href="/manifest.webmanifest">\n</head>');
fs.mkdirSync(path.join(root, 'public/app'), { recursive:true });
fs.writeFileSync(path.join(root, 'public/app/index.html'), web);
