# UZ SMART TV 1.0.0
Android 5+, Media3 1.3.1, HTTPS HLS. Исходники, не готовый APK. Сборка и воспроизведение на реальном ТВ не проверены.

## APK
Загрузите содержимое этой папки в корень нового GitHub-репозитория (включая скрытую .github). Actions → Build APK → Run workflow → Artifacts → UZ-SMART-TV-APK. Установите debug APK на ТВ. Для публикации нужна собственная release-подпись.

## Cloudflare из Debian proot
```
cd worker
npx wrangler d1 create uz-smart-tv-db
```
Подставьте выданный database_id в wrangler.toml.
```
npx wrangler d1 execute uz-smart-tv-db --remote --file=schema.sql
npx wrangler d1 execute uz-smart-tv-db --remote --file=seed.sql
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```
Откройте /admin на выданном адресе Worker, добавьте разрешённые потоки. В приложении выберите импорт и укажите https://ВАШ-WORKER/playlist.m3u. Повторный импорт добавляет источники; не удаляет старые. Видео не проксируется.

## Источники
Стартовый список: 11 уникальных каналов и 12 потоков. Источники взяты из публичных списков https://github.com/iptv-org/iptv/blob/master/streams/ru.m3u и https://github.com/iptv-org/iptv/blob/master/streams/by.m3u. Доступность и права на распространение не подтверждены. Перед публичным запуском согласуйте права. Не обходите геоблокировки. Для поиска дополнительных бесплатных каналов: https://github.com/Free-TV/IPTV и https://github.com/iptv-org/iptv. Импортируйте только разрешённые HTTPS HLS плейлисты. Узбекистан и остальные страны пока не заполнены.

## Ограничения
Эконом-режим предпочитает 480p и 1.2 Мбит/с, но если низкого варианта нет, плеер может выбрать более высокий. Нет транскодирования. Пять повторов на ошибку; переключение резервного URL при наличии. Нет EPG, логотипов, поиска, локализации на узбекский, фоновой проверки источников или автоматической синхронизации. Админка добавляет каналы, удаление/отключение через D1. HTTPS-only; старые ТВ могут иметь проблемы TLS. Размер APK и расход памяти требуют измерения.
