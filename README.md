# dnd-api

GraphQL API сайта [dnd5.su](https://dnd5.su): Express, Apollo Server, type-graphql, TypeORM, MySQL.
Фронтенд лежит в отдельном репозитории `dnd2`.

## Разработка

1. `npm i`
2. Скопировать `.env.example` в `.env` и заполнить.
3. `npm run dev`: API поднимется на порту `SERVER_PORT`, обычно `:4000`.

Фронтенд запускается в `dnd2` командой `npm run dev` на `:3000` и проксирует `/graphql` на API.

## Прод

Сервер `deploy@90.156.229.58`: Ubuntu 22.04, 1 vCPU, 2 ГБ памяти.

| Сервис | Что это | Где слушает | Каталог |
|---|---|---|---|
| `nginx` | TLS, кэш HTML, лимиты | `:80`, `:443` | `/etc/nginx` |
| `mysql` | базы `dnd`, `dnd_users` и неиспользуемая `legacy` | `:3306` | |
| `api` | этот репозиторий | `127.0.0.1:4000` | `/srv/api` |
| `site` | Next.js из `dnd2` | `127.0.0.1:8080` | `/srv/site` |

Старый сайт (legacy.dnd5.su, forgottenrealms.ru) удалён 17.12.2026: сервисов, каталога `/srv/legacy` и
сертификата больше нет, база `legacy` оставлена. Запросы на чужие домены и по IP закрывает
`/etc/nginx/sites-available/default-catchall` (ответ 444, без страницы).

### Настройки API

Файла `.env` на сервере нет, переменные задаёт systemd.

| Что | Где | После правки |
|---|---|---|
| Секреты: `DB_PASSWORD`, `USERS_DB_PASSWORD`, `RESEND_API_KEY`, `YANDEX_CLIENT_SECRET`, `SESSION_SECRET` | `/etc/dnd5/api.env`, владелец root, права 600 | `sudo systemctl restart api` |
| Остальное: порты, хосты баз, `SITE_URL`, `MAIL_FROM`… | строки `Environment=` в `/etc/systemd/system/api.service` | `sudo systemctl daemon-reload && sudo systemctl restart api` |
| `SERVER_HOST=127.0.0.1` | `/etc/systemd/system/api.service.d/localhost.conf` | то же |

Значение из `api.env` побеждает одноимённое `Environment=`. Секреты в юниты не возвращать: юниты читает любой
пользователь сервера, а `systemctl show -p Environment api` выводит их без sudo. Проверка, что секретов там нет
(ожидается `0`):

```bash
systemctl show -p Environment api | grep -cE "PASSWORD|SECRET|API_KEY"
```

Править секреты:

```bash
sudo nano /etc/dnd5/api.env
```

## Как поднять сайт

После перезагрузки сервера:

```bash
sudo systemctl start mysql nginx
```

```bash
sudo systemctl start api && sudo systemctl start site
```

Проверка: все сервисы `active`, в обеих строках `ss` адрес `127.0.0.1`, код ответа `200`.

```bash
systemctl is-active mysql nginx api site
```

```bash
ss -ltn | grep -E ':(8080|4000)\b'
```

```bash
curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" https://dnd5.su/
```

Все четыре сервиса включены в автозапуск (проверено 17.12.2026) и после перезагрузки поднимаются сами.
Если `systemctl is-enabled api site` покажет `disabled`, включить:

```bash
sudo systemctl enable api site
```

Перезапустить уже работающий сайт:

```bash
sudo systemctl restart api site
```

## Если сайт не отвечает

Сначала выяснить, что занимает сервер:

```bash
top -bn1 | head -15
```

```bash
sudo journalctl -u site -u api -n 100 --no-pager
```

```bash
sudo tail -50 /var/log/nginx/nginx.vhost.error.log
```

Что означают типичные случаи:

- `502`, в логе nginx `connect() failed (111)`: не запущен `site` или `api`.
- `worker_connections are not enough`: запросы копятся быстрее, чем SSR их обрабатывает.
- `429` в логе запросов: сработал лимит для роботов или лимит страниц с одного IP, это штатное поведение.
- Обрыв соединения (444) на чужом домене или по IP: так задумано, см. `default-catchall`.

Какие адреса и страницы дают нагрузку, видно в логе. Там же есть время ответа (`rt=`, `urt=`) и статус кэша:

```bash
sudo tail -500 /var/log/nginx/nginx.vhost.access.log | awk -F'"' '{print $6}' | sort | uniq -c | sort -rn | head
```

Загрузка CPU и памяти за прошлые часы:

```bash
sar -u
```

```bash
sar -r
```

## Кэш HTML

SSR на одном ядре дорогой, поэтому HTML страниц отдаёт кэш nginx (`proxy_cache dnd5`).

- `/etc/nginx/nginx.conf`: `proxy_cache_path /var/cache/nginx/dnd5 … keys_zone=dnd5:20m max_size=2g inactive=7d`.
  Страница хранится до 7 дней с последнего обращения, весь кэш не больше 2 ГБ.
- `/etc/nginx/sites-available/prod`, `location /`: `proxy_cache_valid 200 10m` и `404 10m`. Через 10 минут
  страница считается устаревшей, но посетитель получает её сразу, а свежая рендерится в фоне
  (`proxy_cache_use_stale updating`, `proxy_cache_background_update`). После релиза новые страницы
  появляются в течение 10 минут, по мере заходов.
- `/etc/nginx/conf.d/session-cache.conf`: вошедшие (кука `connect.sid`) получают справочник из того же кэша.
  Мимо кэша для них идут только `/sheets`, `/campaigns`, `/account`, `/staff`. В кэшируемый рендер кука не
  передаётся, поэтому личное в общий кэш попасть не может. Кто вошёл, сайт определяет в браузере.
- Заголовок ответа `X-Cache`: `HIT`, `MISS`, `STALE`, `UPDATING`, `BYPASS`.

Сбросить кэш целиком, если что-то нужно показать сразу после релиза:

```bash
sudo find /var/cache/nginx/dnd5 -type f -delete
```

## Защита от всплесков запросов

Введена после сбоя 31.10.2026, когда YandexBot перегрузил страницы `/items/*`, и дополнена 17.12.2026 после
скрейпера, который представлялся обычным Chrome.

- `/etc/nginx/conf.d/bot-limit.conf`: лимиты и формат лога `timing`.
  - Роботы по User-Agent: 120 запросов в минуту на группу и 30 в минуту на всех вместе для `/items/*`.
  - Все остальные, кроме вошедших: 20 страниц в минуту с одного IP, запас 40 (зона `pages_ip`).
    Считаются все запросы страниц, в том числе отданные из кэша; GraphQL и статика не считаются.
  - Лишние запросы получают `429`.
- `/etc/nginx/sites-available/prod`: `limit_req` и таймауты в `location /` и `location /graphql`,
  `deny` для отдельных адресов (сейчас `35.209.4.57`).
- `/etc/systemd/system/site.service.d/localhost.conf` и `api.service.d/localhost.conf`: сервисы слушают
  только `127.0.0.1`, иначе к ним можно обратиться напрямую в обход кэша и лимитов.

После правки конфигов nginx:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

Проверять лимит надо параллельными запросами, при последовательных окно успевает пополняться:

```bash
seq 1 40 | xargs -P 8 -I{} curl -s -o /dev/null -w "%{http_code}\n" -A "YandexBot" "https://dnd5.su/items/copper?nc={}" | sort | uniq -c
```

## Выкладка

Порядок: SQL → API → сайт. Синхронизация схемы на проде выключена, новые колонки и таблицы создаются
вручную в начале SQL релиза. Сайт выкладывать только после API: новые запросы сайта (например, `window` у
списков) старый API отклонит, и страницы упадут.

```bash
npm run deploy
```

Команда собирает API, копирует его в `/srv/api`, спрашивает пароль sudo и перезапускает сервис `api`.
Сайт выкладывается той же командой из `dnd2`.
