const {stageRollback}=require('../src/main/rollback.cjs');
async function prepareRollback(...args){
    const {destination}=await stageRollback(...args);
    return destination;
}
module.exports={prepareRollback};
if (require.main === module) {
    prepareRollback(process.argv[2], process.argv[3]).then(file => {
        console.log('Проверенный файл для ручного отката', file);
        console.log('Сохраните проекты и резервную копию профиля до установки.');
    }).catch(error => {console.error(error.message); process.exitCode = 1;});
}
