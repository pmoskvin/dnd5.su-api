-- Вторая база для учёток, паролей и листов персонажей. Запускает заказчик на сервере.
-- Порядок выкладки описан в конце файла.

-- ШАГ 1. До деплоя: пустая база и права пользователю API.
CREATE DATABASE IF NOT EXISTS dnd_users CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
GRANT ALL PRIVILEGES ON dnd_users.* TO 'web2'@'localhost';
FLUSH PRIVILEGES;

-- ШАГ 1а. Таблицы: выполните users-db-schema.sql в базе dnd_users (IF NOT EXISTS, повторный запуск безопасен).

-- ШАГ 2. После деплоя API.
-- Копирует учётки и листы из dnd2. Повторный запуск безопасен (INSERT IGNORE), из dnd2 ничего не удаляется.
-- Ник берётся из имени и фамилии; если их нет — из части почты до «@».
-- updatedAt не указываем: его ставит MySQL.
INSERT IGNORE INTO dnd_users.`user` (id, email, password, isDeleted, createdAt, loginAt, isAdmin, nickname)
SELECT
	id,
	email,
	password,
	isDeleted,
	createdAt,
	loginAt,
	isAdmin,
	SUBSTRING(
		COALESCE(
			NULLIF(TRIM(CONCAT_WS(' ', NULLIF(TRIM(firstName), ''), NULLIF(TRIM(lastName), ''))), ''),
			SUBSTRING_INDEX(email, '@', 1)
		),
		1,
		50
	)
FROM dnd2.`user`;

INSERT IGNORE INTO dnd_users.character_sheet (id, userId, name, data, createdAt)
SELECT id, userId, name, data, createdAt FROM dnd2.character_sheet;

-- Проверка: количества должны совпасть.
SELECT
	(SELECT COUNT(*) FROM dnd2.`user`) AS users_old,
	(SELECT COUNT(*) FROM dnd_users.`user`) AS users_new,
	(SELECT COUNT(*) FROM dnd2.character_sheet) AS sheets_old,
	(SELECT COUNT(*) FROM dnd_users.character_sheet) AS sheets_new;

-- Порядок выкладки:
-- 1) ШАГ 1 выше;
-- 2) в /etc/systemd/system/api.service добавить переменные (список — в ответе), systemctl daemon-reload;
-- 3) npm run deploy для dnd-api (он же перезапускает сервис), затем сразу ШАГ 2;
-- 4) деплой фронта dnd2;
-- 5) проверка входа, регистрации, ключей, восстановления пароля;
-- 6) таблицы user и character_sheet в dnd2 пока не трогаем: удалим позже, когда убедимся, что всё работает.
