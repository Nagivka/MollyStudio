const fs = require('node:fs/promises');
const path = require('node:path');
const {isAppPage} = require('./protocol.cjs');
const {registerFileAssociation} = require('./file-association.cjs');
const {nativeEdits}=require('./native-menu.cjs');
const english = require('../renderer/locales/en.json');
const tabs = new Set(['appearance', 'effects', 'canvas', 'tools', 'export', 'backup', 'hotkeys', 'about']);
const text = (data, key) => {
    if (typeof data?.[key] !== 'string') throw Error(`Не задан параметр ${key}.`);
    return data[key];
};

function dialogOptions(input = {}, language = 'ru') {
    if (!input || typeof input !== 'object') input = {};
    const options = {};
    if (typeof input.title === 'string') options.title = input.title.slice(0, 256);
    if (typeof input.defaultPath === 'string') options.defaultPath = input.defaultPath;
    if (Array.isArray(input.filters)) options.filters = input.filters.slice(0, 32).map(filter => ({
        name: String(filter?.name || 'Файлы').slice(0, 128),
        extensions: Array.isArray(filter?.extensions) ? filter.extensions.filter(value => typeof value === 'string' && /^(?:[a-z0-9]+|\*)$/i.test(value)).slice(0, 32) : []
    })).filter(filter => filter.extensions.length);
    else options.filters = [{name: 'Проекты MollyStudio', extensions: ['mlst']}];
    if (language === 'en') {
        if (options.title && Object.hasOwn(english,options.title)) options.title = english[options.title];
        for (const filter of options.filters || []) if (Object.hasOwn(english,filter.name)) filter.name = english[filter.name];
    }
    return options;
}
function saveDialogOptions(input, language, directory) {
    const options = dialogOptions(input, language);
    // A filename alone must not inherit System32 as its folder when a project
    // was opened through a Windows file association.
    if (options.defaultPath && !/[\\/]/.test(options.defaultPath)) options.defaultPath = path.join(directory, options.defaultPath);
    return options;
}

// Windows and macOS add the extension themselves. Linux returns the name as typed.
function completeSavePath(file, filters = [], platform = process.platform) {
    const extensions = filters.flatMap(filter => filter.extensions).filter(value => value !== '*').map(value => value.toLowerCase());
    if (platform !== 'linux' || !extensions.length || extensions.includes(path.extname(file).slice(1).toLowerCase())) return file;
    return file + '.' + extensions[0];
}
// File name patterns are case-sensitive in some Linux file choosers.
function openFilters(filters, platform = process.platform) {
    return platform !== 'linux' ? filters : filters?.map(filter => ({...filter, extensions: [...new Set(filter.extensions.flatMap(value => [value, value.toUpperCase()]))]}));
}

function registerIpc(electron, runtime) {
    const {app, ipcMain, BrowserWindow, dialog, shell} = electron;
    const {windows, files, recovery, requests, testMode} = runtime;
    const ensureEditorOpen = () => {
        const main = windows.get('main');
        if (!main || windows.closing.has(main.id)) throw Error('Редактор закрывается. Отмените закрытие и повторите действие.');
    };
    let choosingRollback=false;
    async function dispatch(window, label, action, data = null) {
        switch (action) {
        case 'language-set':
            if (!['ru', 'en'].includes(data?.language)) throw Error('Unsupported interface language.');
            windows.language = data.language;
            runtime.refreshMenu?.();
            return true;
        case 'native-edit': {
            if(!Object.hasOwn(nativeEdits,data?.action))throw Error('Unsupported native edit command.');
            const method=nativeEdits[data.action];
            window.webContents[method]();return true;
        }
        case 'native-shortcuts':
            if(!runtime.shortcuts)return false;
            if(Buffer.byteLength(JSON.stringify(data))>16384)throw Error('Too many shortcut bindings.');
            windows.shortcutBindings=runtime.shortcuts.normalizeShortcutBindings(data?.bindings);
            runtime.refreshMenu?.();return true;
        case 'project-open-pending': return label === 'main' ? requests.pending() : [];
        case 'project-open-ack':
            if (label !== 'main' || !Number.isSafeInteger(data?.id)) throw Error('Некорректный запрос открытия проекта.');
            requests.acknowledge(data.id); return true;
        case 'register-file-association': return !testMode && registerFileAssociation(app);
        case 'window-minimize': window.minimize(); return null;
        case 'window-maximize':
            if (window.isFullScreen()) { window.setFullScreen(false); return window.isMaximized(); }
            if (window.isMaximized()) { window.unmaximize(); return false; }
            window.maximize(); return true;
        case 'window-toggle-fullscreen': { const next = !window.isFullScreen(); window.setFullScreen(next); return next; }
        case 'window-is-maximized': return window.isMaximized() || window.isFullScreen();
        case 'window-is-visible': return window.isVisible() && !window.isMinimized();
        case 'window-close': window.close(); return null;
        case 'recovery-drafts-flushed': return windows.completeClose(window, data);
        case 'window-open-settings': {
            const tab = tabs.has(data?.tab) ? data.tab : 'appearance';
            const existing = windows.get('settings');
            windows.create('settings', `settings.html?tab=${tab}`);
            if (existing) windows.send('settings', 'settings-tab-requested', tab);
            return true;
        }
        case 'window-open-new-project': windows.create('new-project'); return true;
        case 'window-open-button-generator': windows.create('buttons'); return true;
        case 'settings-broadcast':
            if (Buffer.byteLength(JSON.stringify(data)) > 1024 * 1024) throw Error('Слишком большие настройки.');
            windows.broadcast('settings-updated', data); return true;
        case 'button-generated':
            ensureEditorOpen();
            if (label !== 'buttons') throw Error('Запрос предназначен генератору кнопок.');
            if (Buffer.byteLength(JSON.stringify(data)) > 64 * 1024 * 1024) throw Error('Слишком большой результат генератора.');
            await runtime.transfers.request(windows.get('main'), window, action, data);
            windows.show(windows.get('main')); return true;
        case 'developer-sample': {
            if (label !== 'settings' || !['gui','canvas','prefix','title'].includes(data?.type)) throw Error('Invalid sample project');
            ensureEditorOpen();
            const names = {gui:'Пример GUI',canvas:'Пример холста',prefix:'Пример префикса',title:'Пример надписи'};
            windows.send('main', 'project-created', {type:data.type,name:names[data.type],width:64,height:64,template:'container/default/container_27.png'});
            windows.show(windows.get('main'));
            return true;
        }
        case 'project-created':
            ensureEditorOpen();
            if (label !== 'new-project') throw Error('Запрос предназначен окну нового проекта.');
            if (Buffer.byteLength(JSON.stringify(data)) > 1024 * 1024) throw Error('Слишком большие параметры проекта.');
            windows.send('main', action, data); windows.show(windows.get('main')); return true;
        case 'dialog-save': {
            const options = saveDialogOptions(data, windows.language, app.getPath('documents'));
            const result = testMode && !runtime.manual ? await runtime.testSavePath(options) : await dialog.showSaveDialog(window, options);
            if (!result.canceled && result.filePath) {
                const file = completeSavePath(result.filePath, options.filters);
                // The chooser asked about replacing the typed name, not this one.
                if (file !== result.filePath && await fs.stat(file).catch(() => null)) {
                    const en = windows.language === 'en', name = path.basename(file);
                    const answer = testMode && !runtime.manual ? {response: 0} : await dialog.showMessageBox(window, {type: 'warning', title: 'MollyStudio',
                        message: en ? `“${name}” already exists. Replace it?` : `Файл «${name}» уже существует. Заменить его?`,
                        buttons: en ? ['Cancel', 'Replace'] : ['Отмена', 'Заменить'], defaultId: 0, cancelId: 0, noLink: true});
                    if (answer.response !== 1) return {canceled: true, filePath: ''};
                }
                result.filePath = await files.grant(file, true);
            }
            return result;
        }
        case 'dialog-open': {
            const options = dialogOptions(data, windows.language);
            options.filters = openFilters(options.filters);
            const allowed = ['openFile', 'openDirectory', 'multiSelections', 'showHiddenFiles', 'createDirectory'];
            options.properties = Array.isArray(data?.properties) ? data.properties.filter(value => allowed.includes(value)) : ['openFile'];
            const result = testMode && !runtime.manual ? {canceled: true, filePaths: []} : await dialog.showOpenDialog(window, options);
            if (!result.canceled) result.filePaths = await Promise.all(result.filePaths.map(file => files.grant(file)));
            return result;
        }
        case 'file-read':
            if (testMode) await runtime.safeTestPath(text(data, 'filePath'));
            return files.read(text(data, 'filePath'), data.encoding);
        case 'file-write': case 'project-file-write':
            if (testMode) await runtime.safeTestPath(text(data, 'filePath'));
            return files.write(text(data, 'filePath'), text(data, 'data'), data.encoding,
                action === 'project-file-write' ? data.revision ?? null : null, action === 'project-file-write');
        case 'recovery-draft-write': return recovery.write(data);
        case 'recovery-draft-read': return recovery.read(text(data, 'draftId'));
        case 'recovery-draft-list': return recovery.list();
        case 'recovery-draft-delete': return recovery.delete(text(data, 'draftId'));
        case 'get-app-version': return app.getVersion();
        case 'update-status': await runtime.updates.ready; return runtime.updates.status();
        case 'update-check': return runtime.updates.check();
        case 'update-download': return runtime.updates.download();
        case 'update-cancel': return runtime.updates.cancelDownload();
        case 'update-install': return runtime.updates.install();
        case 'update-rollback': {
            const updates=runtime.updates;
            if (testMode || !app.isPackaged || !updates.supported || updates.target?.format!=='nsis' ||
                !['main','settings'].includes(label) || choosingRollback || updates.installing) return false;
            choosingRollback=true;
            const en=windows.language==='en';
            try {
                const selection=await dialog.showOpenDialog(window,{
                    title:en?'Choose a previous MollyStudio installer':'Выберите установщик предыдущей версии MollyStudio',
                    properties:['openFile'],filters:[{name:'MollyStudio',extensions:['exe']}]
                });
                if(selection.canceled)return null;
                const input=selection.filePaths[0];
                const match=/^MollyStudio-(\d+\.\d+\.\d+)\.0-x64-setup\.exe$/.exec(path.basename(input));
                if(!match)throw Error('UPDATE_INVALID_MANIFEST');
                const version=match[1];
                const {stageRollback}=require('./rollback.cjs');
                const staged=await stageRollback(version,path.dirname(input),{
                    output:path.join(app.getPath('userData'),'rollback')
                });
                const confirmation=await dialog.showMessageBox(window,{
                    type:'warning',defaultId:0,cancelId:0,
                    buttons:en?['Cancel','Install previous version']:['Отмена','Установить предыдущую версию'],
                    message:'MollyStudio '+app.getVersion()+' → '+version,
                    detail:en?'Signature verified. Back up projects before proceeding. Older versions may discard new properties.':
                        'Подпись проверена. Сохраните копии проектов. Старая версия может потерять новые свойства.'
                });
                if(confirmation.response!==1){await fs.unlink(staged.destination);return null;}
                return await updates.install({...staged,launch:async file=>{
                    if(await shell.openPath(file))throw Error('UPDATE_INSTALL_FAILED');
                }});
            } finally {choosingRollback=false;}
        }
        case 'update-configure': return runtime.updates.configure(data);
        case 'get-app-info': return {
            name: 'MollyStudio', version: app.getVersion(), buildVersion: app.getVersion() + '.0', author: 'nagivka', license: 'MIT',
            copyright: 'Copyright © 2026 nagivka', platform: process.platform, arch: process.arch, runtime: 'electron',
            electron: process.versions.electron, chromium: process.versions.chrome, node: process.versions.node,
            distribution: !app.isPackaged ? 'development' : 'installed'
        };
        case 'get-documents-path': return app.getPath('documents');
        case 'shell-show-in-folder': case 'shell-open-path': {
            if (testMode) return false;
            const file = await fs.realpath(text(data, 'filePath'));
            if (action === 'shell-show-in-folder') { shell.showItemInFolder(file); return true; }
            if (!(await fs.stat(file)).isDirectory()) throw Error('Открывать разрешено только папки.');
            return shell.openPath(file);
        }
        case 'shell-open-external': {
            const url = new URL(text(data, 'url'));
            if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw Error('Разрешены только ссылки HTTPS без учётных данных.');
            if (!testMode) await shell.openExternal(url.href);
            return true;
        }
        case 'test-control':
            if (!testMode || runtime.manual) throw Error('Неизвестная системная команда.');
            return runtime.testControl(data);
        default: throw Error('Неизвестная системная команда.');
        }
    }
    function senderWindow(event) {
        const window = BrowserWindow.fromWebContents(event.sender), label = windows.label(window);
        if (!label || !event.senderFrame || event.senderFrame !== event.sender.mainFrame || !isAppPage(event.senderFrame.url)) throw Error('Системный запрос из недоверенного окна.');
        return {window, label};
    }
    ipcMain.handle('molly:renderer-result', (event, result) => {
        const {label} = senderWindow(event);
        if (label !== 'main') throw Error('Подтверждение предназначено редактору.');
        return runtime.transfers.complete(event.sender, result);
    });
    ipcMain.handle('molly:invoke', async (event, action, data) => {
        try {
            const {window, label} = senderWindow(event);
            if (typeof action !== 'string' || action.length > 80) throw Error('Некорректная системная команда.');
            return {ok: true, value: await dispatch(window, label, action, data)};
        } catch (error) { return {ok: false, error: error.message || String(error)}; }
    });
    return dispatch;
}

module.exports = {registerIpc, dialogOptions, saveDialogOptions, completeSavePath, openFilters};
