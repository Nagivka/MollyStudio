module.exports = {
    appId: 'ua.nagivka.mollystudio',
    productName: 'MollyStudio',
    buildVersion: '1.5.0.0',
    copyright: 'Copyright © 2026 nagivka',
    directories: {output: 'dist'},
    files: ['src/main/**/*.cjs', 'src/preload/**/*.cjs', 'src/renderer/**/*', 'package.json', '!src/main/test-mode.cjs',
        // Platform packaging icons are read directly by electron-builder.
        '!src/renderer/assets/images/icon/*.icns',
        // Generation inputs are already compiled into the renderer catalogs.
        '!src/renderer/assets/{blocks_minecraft,entities_minecraft,title_generator}/manifest.json',
        '!src/renderer/assets/title_generator/material-catalog.json'],
    asar: true,
    electronFuses: {
        runAsNode: false,
        enableNodeOptionsEnvironmentVariable: false,
        enableNodeCliInspectArguments: false,
        enableEmbeddedAsarIntegrityValidation: true,
        onlyLoadAppFromAsar: true,
        grantFileProtocolExtraPrivileges: false
    },
    compression: 'maximum',
    electronLanguages: ['en-US', 'ru'],
    npmRebuild: false,
    forceCodeSigning: false,
    publish: {provider: 'generic', url: 'https://github.com/Nagivka/MollyStudio-Releases/releases/latest/download/'},
    win: {
        icon: 'src/renderer/assets/images/icon/app.ico',
        target: [{target: 'nsis', arch: ['x64']}],
        artifactName: 'MollyStudio-${buildVersion}-${arch}-setup.${ext}'
    },
    fileAssociations: [{ext: 'mlst', name: 'MollyStudio.Project', description: 'Проект MollyStudio',icon:'src/renderer/assets/images/icon/mlst.ico',mimeType:'application/x-mollystudio-project',role:'Editor'}],
    mac: {
        icon:'src/renderer/assets/images/icon/app.icns',category:'public.app-category.graphics-design',
        bundleVersion:require('./package.json').version,
        minimumSystemVersion:'13.0.0',hardenedRuntime:true,entitlements:'build-config/entitlements.mac.plist',entitlementsInherit:'build-config/entitlements.mac.plist',
        target:[{target:'dmg',arch:['x64','arm64']},{target:'zip',arch:['x64','arm64']}],
        artifactName:'MollyStudio-${buildVersion}-${arch}-mac.${ext}'
    },
    linux: {
        executableName:'mollystudio',syncDesktopName:true,icon:'src/renderer/assets/images/icon/icon512.png',category:'Graphics',maintainer:'nagivka',
        target:[{target:'AppImage',arch:['x64','arm64']},{target:'deb',arch:['x64','arm64']},{target:'rpm',arch:['x64','arm64']},{target:'tar.gz',arch:['x64','arm64']}],
        artifactName:'MollyStudio-${buildVersion}-${arch}-linux.${ext}'
    },
    // The default AppImage loader needs libfuse2, which current distributions no
    // longer install. This one is static.
    toolsets: {appimage:'1.0.3'},
    deb: {
        afterInstall:'scripts/packaging/linux-after-install.sh',
        // Real package names come first. Plain libasound2 is virtual in Ubuntu 24.04
        // and apt may satisfy it with the incompatible liboss4-salsa-asound2.
        depends:['libgtk-3-0t64 | libgtk-3-0','libnotify4','libnss3','libxss1','libxtst6','xdg-utils','libatspi2.0-0t64 | libatspi2.0-0','libuuid1','libsecret-1-0',
            'libasound2t64 | libasound2','libgbm1','libcups2t64 | libcups2','libxkbcommon0']
    },
    rpm: {
        afterInstall:'scripts/packaging/linux-after-install.sh',
        // Library names are the same in Fedora, openSUSE, RHEL and Mageia; package names are not.
        depends:['libgtk-3.so.0','libnss3.so','libasound.so.2','libgbm.so.1','libatk-bridge-2.0.so.0','libatspi.so.0','libcups.so.2','libxkbcommon.so.0','libuuid.so.1']
            .map(name=>name+'()(64bit)').concat('xdg-utils'),
        // Two Electron applications otherwise own the same /usr/lib/.build-id files.
        fpm:['--rpm-rpmbuild-define=_build_id_links none']
    },
    nsis: {oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true,
        include: 'scripts/installer/shortcuts.nsh',
        createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: 'MollyStudio',
        installerLanguages: ['ru_RU', 'en_US'], displayLanguageSelector: true, deleteAppDataOnUninstall: false}
};
