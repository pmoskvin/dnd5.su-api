-- Предметы: в type остаётся книжный тип (как он написан под названием), уточнение для фильтров уходит в subType.
-- requires и excludes не меняются: по ним строится уточнение типа под названием.
-- Колонку item.subType создаёт, а typeAlt и typeText удаляет synchronize при выкладке API — запускать сразу после неё:
-- до миграции старые коды type не входят в enum и список предметов не отдаётся.
-- Порядок важен: subType считается по старым кодам type, поэтому type меняется только после него.

START TRANSACTION;

-- хвосты импорта вида «M|XPHB»
UPDATE item SET type = SUBSTRING_INDEX(type, '|', 1) WHERE type LIKE '%|%';

-- 1. subType обычных предметов — прямо из старого кода
UPDATE item SET subType = type WHERE type IN ('M', 'R', 'A', 'LA', 'MA', 'HA', 'S', '$A', '$G', 'SHP', 'AIR', 'INS');
UPDATE item SET subType = 'R' WHERE type = 'BF';
UPDATE item SET subType = 'A' WHERE type = 'AF';
-- у «Жезла Оркуса» был альтернативный тип «M|XPHB» — булава; колонка typeAlt к этому моменту уже удалена
UPDATE item SET subType = 'M' WHERE id = 'wand-of-orcus';

-- 2. «Любая броня» и «любое оружие» с перечнем типов: {"types": ["LA", "MA", "HA"]}, «любой боеприпас» AA → A
UPDATE item
SET subType = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(JSON_EXTRACT(requires, '$.types'), '"AA"', '"A"'), '[', ''), ']', ''), '"', ''), ' ', '')
WHERE type IN ('AR', 'AW') AND JSON_EXTRACT(requires, '$.types') IS NOT NULL;

-- 3. С перечнем конкретных предметов: подтипы — это старые типы перечисленных предметов
CREATE TEMPORARY TABLE item_sub_type_by_items AS
SELECT owner.id, GROUP_CONCAT(DISTINCT base.type ORDER BY FIELD(base.type, 'M', 'R', 'A', 'LA', 'MA', 'HA', 'S')) AS subType
FROM item owner
JOIN JSON_TABLE(owner.requires, '$.items[*]' COLUMNS (baseId VARCHAR(255) PATH '$')) listed
JOIN item base ON BINARY base.id = BINARY listed.baseId
WHERE owner.type IN ('AR', 'AW')
GROUP BY owner.id;

UPDATE item JOIN item_sub_type_by_items derived ON derived.id = item.id SET item.subType = derived.subType;
DROP TEMPORARY TABLE item_sub_type_by_items;

-- 4. «Любое простое или воинское оружие» — и ближнего боя, и дистанционное
UPDATE item SET subType = 'M,R' WHERE type = 'AW' AND JSON_EXTRACT(requires, '$.weaponCategories') IS NOT NULL;

-- 5. Книжный тип
UPDATE item SET type = 'W' WHERE type IN ('M', 'R', 'A', 'AA', 'AF', 'AW', 'BF');
UPDATE item SET type = 'ARM' WHERE type IN ('LA', 'MA', 'HA', 'S', 'AR');
UPDATE item SET type = '$' WHERE type IN ('$A', '$G');
UPDATE item SET type = 'SH' WHERE type IN ('SHP', 'AIR');
UPDATE item SET type = 'T' WHERE type = 'INS';
UPDATE item SET type = 'SCF' WHERE type IS NULL AND id IN ('arcane-focus', 'druidic-focus');

COMMIT;
