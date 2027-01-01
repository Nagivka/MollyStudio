const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const config=require('../../electron-builder.cjs'),yaml=require('js-yaml');
test('Linux packages cover both architectures and keep the Chromium sandbox',()=>{
 for(const target of ['deb','rpm','AppImage','tar.gz'])assert.deepEqual(config.linux.target.find(item=>item.target===target).arch,['x64','arm64']);
 assert.ok(!JSON.stringify(config).includes('--no-sandbox'));
});
test('Linux distro CI exercises several package families without running the app as root',()=>{
 const workflow=yaml.load(fs.readFileSync(path.join(__dirname,'../../.github/workflows/linux-distributions.yml'),'utf8'));
 const images=workflow.jobs.desktop.strategy.matrix.image;
 for(const prefix of ['ubuntu:','debian:','fedora:','archlinux:','opensuse/'])assert.ok(images.some(image=>image.startsWith(prefix)));
 assert.ok(workflow.jobs.desktop.needs==='build');
 const shell=fs.readFileSync(path.join(__dirname,'../../scripts/linux-distro-check.sh'),'utf8');
 assert.ok(shell.includes('runuser -u mollyqa -- xvfb-run'));
 assert.ok(shell.includes('test -u "$runtime/chrome-sandbox"'));
 assert.ok(!shell.includes('--no-sandbox'));
});
test('Linux packages start on distributions without libfuse2 and on hardened kernels',()=>{
 assert.ok(config.toolsets.appimage&&config.toolsets.appimage!=='0.0.0','The default AppImage loader needs libfuse2');
 assert.ok(config.rpm.depends.filter(name=>name!=='xdg-utils').every(name=>/^lib[\w.+-]+\.so[.\d]*\(\)\(64bit\)$/.test(name)),'RPM dependencies use distribution-neutral library names');
 for(const target of ['deb','rpm']){
  assert.ok(config[target].depends.some(name=>name.startsWith('libasound'))&&config[target].depends.some(name=>name.startsWith('libgbm')));
  const script=fs.readFileSync(path.join(__dirname,'../..',config[target].afterInstall),'utf8');
  assert.match(script,/chmod 4755 '\/opt\/\$\{sanitizedProductName\}\/chrome-sandbox'/);assert.doesNotMatch(script,/chmod 0755/);assert.doesNotMatch(script,/\r/);
  for(const [,name] of script.matchAll(/\$\{([a-zA-Z]+)\}/g))assert.ok(['executable','sanitizedProductName'].includes(name),name);
 }
});
test('DEB alternatives name the real package before its virtual predecessor',()=>{
 for(const entry of config.deb.depends.filter(name=>name.includes('|'))){const [first,second]=entry.split(' | ');assert.equal(first,second+'t64');}
});
