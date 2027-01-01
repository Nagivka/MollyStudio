<div align="center">
  <img src="docs/images/logo.png" alt="MollyStudio" width="460">

  <p><b>Редактор GUI для Minecraft Java Edition, пиксельной графики, префиксов и 3D-надписей.</b></p>

  <p><a href="https://github.com/Nagivka/MollyStudio-Releases/releases/latest"><img alt="Последняя версия" src="https://img.shields.io/github/v/release/Nagivka/MollyStudio-Releases?label=%D0%B2%D0%B5%D1%80%D1%81%D0%B8%D1%8F&color=0b57d0"></a> <a href="#скачать"><img alt="Системы: Windows, macOS, Linux" src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-3c4043"></a> <a href="LICENSE"><img alt="Лицензия MIT" src="https://img.shields.io/badge/%D0%BB%D0%B8%D1%86%D0%B5%D0%BD%D0%B7%D0%B8%D1%8F-MIT-188038"></a></p>

  <p><a href="https://github.com/Nagivka/MollyStudio-Releases/releases/latest"><b>Скачать</b></a> · <a href="#возможности">Возможности</a> · <a href="docs/install.md">Установка</a> · <a href="#разработка">Разработка</a></p>
</div>

![Меню сервера в редакторе MollyStudio](docs/images/editor.png)

## Возможности

| Раздел | Что можно делать |
| --- | --- |
| **Меню и контейнеры** | Заготовки контейнеров, 100 готовых оформлений, слои, текст и библиотека предметов Minecraft. Результат можно посмотреть на фоне игры. |
| **3D-надписи** | 13 шрифтов, материалы и градиенты. Буквы двигаются, вращаются и масштабируются по отдельности. |
| **Префиксы** | Пиксельные плашки с градиентом, фасками и тенью, 44 готовых оформления. |
| **Кнопки** | Кнопки по сетке слотов с выбором стиля и цвета, готовые к вставке в меню. |
| **Пиксель-арт** | Обычный холст с кистями, выделением, фигурами, заливкой и палитрами. |

Проекты сохраняются в **.mlst** и остаются редактируемыми, готовые изображения экспортируются в **PNG**. Интерфейс на русском и английском.

### Предпросмотр меню в игре

![Меню на фоне мира Minecraft](docs/images/gui-preview.png)

### 3D-генератор надписей

![Объёмная надпись в редакторе](docs/images/title.png)

<details>
<summary><b>Ещё скриншоты</b>: префиксы, кнопки, готовые оформления</summary>

**Редактор префиксов**

![Редактор префиксов](docs/images/prefix.png)

**Генератор кнопок**

![Генератор кнопок](docs/images/buttons.png)

**Готовые оформления**

![Галерея оформлений GUI](docs/images/designs.png)

</details>

## Скачать

**[Открыть последнюю версию](https://github.com/Nagivka/MollyStudio-Releases/releases/latest)** и выбрать файл для своей системы в разделе Assets:

| Система | Файл |
| --- | --- |
| Windows 10/11, x64 | `*-x64-setup.exe` |
| macOS, Apple Silicon (M1 и новее) | `*-arm64-mac.dmg` |
| macOS, Intel | `*-x64-mac.dmg` |
| Linux, универсальный запуск | `*-x64-linux.AppImage` или `*-arm64-linux.AppImage` |
| Ubuntu, Debian, Linux Mint | `*-x64-linux.deb` или `*-arm64-linux.deb` |
| Fedora, openSUSE и системы с RPM | `*-x64-linux.rpm` или `*-arm64-linux.rpm` |

Для обычного компьютера с Intel или AMD нужен **x64**, для ARM — **arm64**.

Сборки для macOS не имеют подписи Apple Developer ID, поэтому система может запросить разрешение на запуск. В Linux для AppImage разрешите выполнение в свойствах файла.

<details>
<summary>Остальные файлы в релизе</summary>

- `.yml`, `.blockmap` и `release-manifest*.json` нужны автообновлению, вручную их скачивать не требуется.
- `SHA256SUMS.txt` служит для проверки загрузки.
- Архивы **Source code** не содержат готовую программу.

</details>

Новые версии программа находит сама: «Настройки → О программе». Подробнее: [установка](docs/install.md), [совместимость и ограничения](docs/platform-compatibility.md).

## Разработка

Нужен Node.js 22.12 или новее.

```sh
npm ci
npm start
```

Тесты запускаются командой `npm test`. Сборка и публикация описаны в [порядке выпуска](docs/releases.md).

## Лицензия

Собственный код MollyStudio распространяется по [лицензии MIT](LICENSE). Для шрифтов, текстур и моделей действуют [их собственные условия](THIRD_PARTY_NOTICES.md).

MollyStudio не является официальным продуктом Minecraft и не связан с Mojang или Microsoft.
