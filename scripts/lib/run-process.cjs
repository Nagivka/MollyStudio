const path = require('node:path');
const {spawn} = require('node:child_process');

function run(file, args, options = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(file, args, {stdio: 'inherit', windowsHide: true, ...options});
        child.once('error', reject);
        child.once('exit', (code, signal) => code === 0 ? resolve() : reject(Error(`${path.basename(file)} failed (${signal || code}).`)));
    });
}

module.exports = {run};
