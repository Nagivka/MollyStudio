const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {generateKeyPairSync,sign,createHash}=require('node:crypto');
const {updateTarget,targetReleaseNames}=require('../../src/main/update-targets.cjs');
const {prepareRollback}=require('../../scripts/prepare-rollback.cjs');

test('rollback stages only a verified older installer and never overwrites an earlier copy',async t=>{
    const source=await fs.mkdtemp(path.join(os.tmpdir(),'molly-rollback-'));
    t.after(()=>fs.rm(source,{recursive:true,force:true}));
    const target=updateTarget('win32','x64'),version='1.4.6';
    const {privateKey,publicKey}=generateKeyPairSync('ed25519');
    const opts={target,output:source,key:publicKey};
    const bytes=Buffer.alloc(1000000);bytes.write('MZ');
    const files=targetReleaseNames(version,target).map((name,i)=>{
        const data=i?Buffer.from('aux'):bytes;
        return {name,size:data.length,sha256:createHash('sha256').update(data).digest('hex'),sha512:createHash('sha512').update(data).digest('base64')};
    });
    const payload=Buffer.from(JSON.stringify({...target,version,files,notes:'Previous'}));
    const manifest=JSON.stringify({schema:2,payload:payload.toString('base64'),signature:sign(null,payload,privateKey).toString('base64')});
    await fs.writeFile(path.join(source,target.manifest),manifest);
    const input=path.join(source,files[0].name);
    await fs.writeFile(input,bytes);
    await assert.rejects(prepareRollback('9.0.0',source,opts),/OLDER_RELEASE/);
    await assert.rejects(prepareRollback(version,source,{...opts,key:undefined}),/SIGNATURE/);
    const first=await prepareRollback(version,source,opts);
    assert.notEqual(first,await prepareRollback(version,source,opts));
    await fs.writeFile(input,Buffer.alloc(bytes.length));
    await assert.rejects(prepareRollback(version,source,opts),/DOWNLOAD/);
    assert.deepEqual(await fs.readFile(first),bytes);
});

test('verified rollback waits for normal close and rechecks the installer even after confirmation',async t=>{
    const {EventEmitter,once}=require('node:events');
    const {UpdateService}=require('../../src/main/updates.cjs');
    const root=await fs.mkdtemp(path.join(os.tmpdir(),'molly-rollback-app-'));
    t.after(()=>fs.rm(root,{recursive:true,force:true}));
    const main=Object.assign(new EventEmitter(),{id:1,close(){}});
    const app=Object.assign(new EventEmitter(),{isPackaged:true,getPath:()=>root,getVersion:()=> '1.5.0',quit(){this.emit('will-quit',{preventDefault(){}});}});
    const windows={get:()=>main,closing:new Map(),broadcast(){},create(){main.emit('reopened');}};
    const service=new UpdateService({app,windows,platform:'win32',arch:'x64'});
    await service.ready;t.after(()=>service.dispose());
    const destination=path.join(root,'previous.exe'),data=Buffer.from('MZ-test');
    await fs.writeFile(destination,data);
    let launches=0;
    const candidate={destination,expected:{name:'previous.exe',size:data.length,sha256:createHash('sha256').update(data).digest('hex'),sha512:createHash('sha512').update(data).digest('base64')},launch:async()=>{launches++;main.emit('launch');}};
    assert.ok(await service.install(candidate));main.emit('molly-close-cancelled');assert.equal(launches,0);
    assert.ok(await service.install(candidate));await fs.writeFile(destination,'MZ-xxxx');
    const reopened=once(main,'reopened');main.emit('closed');await reopened;assert.equal(launches,0);
    await fs.writeFile(destination,data);assert.ok(await service.install(candidate));
    const launched=once(main,'launch');main.emit('closed');await launched;assert.equal(launches,1);
});
