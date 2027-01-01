const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {saveDialogOptions}=require('../../src/main/ipc.cjs');
test('plain export filenames open in Documents rather than the process working folder',()=>{
 const directory=path.resolve('documents-fixture'),input={title:'Экспорт изображений',defaultPath:'Мой проект.png'};
 const options=saveDialogOptions(input,'en',directory);assert.equal(options.defaultPath,path.join(directory,input.defaultPath));assert.equal(input.defaultPath,'Мой проект.png');
 for(const value of ['C:\\Projects\\saved.mlst','C:/Projects/saved.png','folder/saved.png'])assert.equal(saveDialogOptions({defaultPath:value},'ru',directory).defaultPath,value);
 assert.equal(saveDialogOptions({},'ru',directory).defaultPath,undefined);
});
test('Linux saves receive the extension that other systems add themselves',()=>{
 const {completeSavePath,openFilters}=require('../../src/main/ipc.cjs');
 const filters=[{name:'MollyStudio',extensions:['mlst']},{name:'All',extensions:['*']}];
 assert.equal(completeSavePath('/home/me/Меню',filters,'linux'),'/home/me/Меню.mlst');
 assert.equal(completeSavePath('/home/me/menu.v2',filters,'linux'),'/home/me/menu.v2.mlst');
 assert.equal(completeSavePath('/home/me/menu.MLST',filters,'linux'),'/home/me/menu.MLST');
 assert.equal(completeSavePath('/home/me/menu',[{name:'All',extensions:['*']}],'linux'),'/home/me/menu');
 for(const platform of ['win32','darwin'])assert.equal(completeSavePath('/x/menu',filters,platform),'/x/menu');
 assert.deepEqual(openFilters(filters,'linux').map(f=>f.extensions),[['mlst','MLST'],['*']]);
 assert.equal(openFilters(filters,'win32'),filters);
});
