const fs = require('node:fs/promises');
const path = require('node:path');
const {compareVersions, readManifest, verifyFile, PUBLIC_KEY} = require('./update-security.cjs');
const {updateTarget} = require('./update-targets.cjs');
const current = require('../../package.json').version;

// Only a user-selected, signed offline release can be staged. The updater
// itself still rejects downgrades and this utility never executes a file.
async function prepareRollback(version, source, {
    target = updateTarget(process.platform, process.arch),
    key = PUBLIC_KEY, output = path.resolve(__dirname, '../../dist')
} = {}) {
    if (!source || !target || compareVersions(version, current) >= 0) throw Error('ROLLBACK_EXPECTED_OLDER_RELEASE');
    const directory = path.resolve(source);
    async function regularFile(name, limit) {
        const file = path.join(directory, name);
        const stat = await fs.lstat(file);
        if (!stat.isFile() || stat.size > limit) throw Error('ROLLBACK_INVALID_FILE');
        return file;
    }
    const manifest = await regularFile(target.manifest, 65536);
    const release = readManifest(await fs.readFile(manifest, 'utf8'), version, key, target);
    const expected = release.files[0];
    const installer = await regularFile(expected.name, expected.size);
    await verifyFile(installer, expected);
    await fs.mkdir(output, {recursive:true});
    const stage = await fs.mkdtemp(path.join(output, 'rollback-' + version + '-'));
    const destination = path.join(stage, expected.name);
    await fs.copyFile(installer, destination, fs.constants.COPYFILE_EXCL);
    try {
        await verifyFile(destination, expected);
    } catch (error) {
        await fs.unlink(destination);
        throw error;
    }
    return {destination, expected};
}
module.exports = {stageRollback:prepareRollback};
