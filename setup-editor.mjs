import { mkdir, copyFile } from 'node:fs/promises';

const target = 'public/vendor/quill';
await mkdir(target, { recursive: true });
for (const name of ['quill.js', 'quill.js.LICENSE.txt', 'quill.snow.css']) {
  await copyFile('node_modules/quill/dist/' + name, target + '/' + name);
}
await copyFile('node_modules/quill/LICENSE', target + '/LICENSE');
