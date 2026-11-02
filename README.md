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
| `nginx` | TLS, кэш HTML, лимиты для роботов | `:80`, `:443` | `/etc/nginx` |
| `mysql` | базы `dnd2` и `dnd_users` | `:3306` | |
| `api` | этот репозиторий | `127.0.0.1:4000` | `/srv/api` |
| `site` | Next.js из `dnd2` | `127.0.0.1:8080` | `/srv/site` |
| `legacy-api`, `legacy-site` | старый сайт: legacy.dnd5.su, forgottenrealms.ru | `:4040`, `:8088` | `/srv/legacy` |

Настройки API (пароли базы, ключи) лежат в `/etc/systemd/system/api.service` и каталоге `api.service.d`,
файла `.env` на сервере нет.

## Как поднять сайт

После перезагрузки сервера:

```bash
sudo systemctl start mysql nginx
```

```bash
sudo systemctl start api && sudo systemctl start site
```

Старый сайт, если он нужен:

```bash
sudo systemctl start legacy-api legacy-site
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

`mysql` и `nginx` стартуют при загрузке сами. На 2026-11-01 `api`, `site` и оба `legacy-*` в автозапуск не
включены, поэтому после перезагрузки сайт не откроется, пока их не запустить. Включить автозапуск:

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
- `429` в логе запросов: сработал лимит для роботов, это штатное поведение.
- Ошибки на `127.0.0.1:8088` или `:4040`: не запущен старый сайт, на dnd5.su это не влияет.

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

## Защита от всплесков запросов

Введена после сбоя 31.10.2026, когда YandexBot перегрузил страницы `/items/*`.

- `/etc/nginx/conf.d/bot-limit.conf`: лимиты и формат лога `timing`.
  120 запросов в минуту на группу роботов и 30 в минуту на всех роботов вместе для `/items/*`.
  Лишние запросы получают `429`, обычных посетителей лимиты не касаются.
- `/etc/nginx/sites-available/prod`: `limit_req` и таймауты в `location /` и `location /graphql`.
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
вручную в начале SQL релиза.

```bash
npm run deploy
```

Команда собирает API, копирует его в `/srv/api`, спрашивает пароль sudo и перезапускает сервис `api`.
Сайт выкладывается той же командой из `dnd2`.
