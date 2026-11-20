# Образцы заполнения

Реальные записи из базы dnd2 (ноябрь 2026). Свежие версии смотреть через `scripts/dump.js`.

## Включаемый эффект с ресурсом и длительностью: Ярость

```json
{"bonusAction": {"usage": "{table:Ярость}", "recharge": "longRest", "regainsOnShortRest": 1,
  "duration": {"amount": 10, "unit": "minute", "upTo": true},
  "props": {"resists": ["bludgeoning", "piercing", "slashing"], "damageBonus": "{table:Урон от ярости}", "savingThrowAdvantage": ["Strength"]}}}
```

## Действует, только пока включена другая особенность: Фанатичная сосредоточенность

```json
{"whileActive": "barbarian-rage",
 "rollOption": [{"timing": "after", "kind": ["save"], "reroll": true, "rerollBonus": "{table:Урон от ярости}", "condition": "при провале, один раз за Ярость"}]}
```

## Ресурс в одной особенности, трата в другой: Кость превосходства

Боевое превосходство объявляет ресурс:

```json
{"resources": [{"id": "superiority-die", "die": "{dice:1d8}", "max": 4, "recharge": "shortOrLongRest"}],
 "levels": {"7": {"resources": [{"id": "superiority-die", "max": 5}]}}}
```

Манёвр «Атака-подсечка» тратит его на урон:

```json
{"extraDice": [{"on": ["weaponDamage", "unarmedDamage"], "dice": "resource", "spend": {"resource": "superiority-die"},
  "condition": "Подсечка: цель не больше Крупной проходит испытание Силы, при провале Распластана"}]}
```

## Изменение d20 после броска: Неукротимость

```json
{"resources": [{"id": "indomitable", "max": 1, "recharge": "longRest"}],
 "levels": {"13": {"resources": [{"id": "indomitable", "max": 2}]}},
 "rollOption": [{"timing": "after", "kind": ["save"], "reroll": true, "rerollBonus": "{level}", "condition": "при провале", "spend": {"resource": "indomitable"}}]}
```

## Кости к урону по решению игрока: Атака исподтишка и Хитроумный удар

```json
{"extraDice": [{"on": ["weaponDamage"], "dice": "{table:Атака исподтишка}", "weapon": {"properties": ["Finesse"], "ranged": true},
  "oncePerTurn": true, "withAdvantage": true,
  "condition": "при Преимуществе к атаке или если союзник в 5 футах от цели и не Выведен из строя, а у вас нет Помехи"}]}
```

```json
{"extraDiceRider": [{"feature": "rogue-sneak-attack", "title": "Подсечка", "cost": 1, "note": "цель не больше Крупной проходит испытание Ловкости, при провале Распластана"}]}
```

## Выбор с props у вариантов: Защита от энергии (заклинание)

```json
"props": {"resists": ["{protection-from-energy-type}"]},
"choose": [[{"key": "protection-from-energy-type", "type": "option", "label": "Вид урона",
  "options": [[{"key": "acid", "label": "Кислота"}, {"key": "fire", "label": "Огонь"}]]}]]
```

## Выбор при включении эффекта: Звёздный облик

```json
"props": {"bonusAction": {"resource": "wild-shape", "props": {}, "duration": {"amount": 10, "unit": "minute"}}},
"choose": [[{"key": "starry-form-constellation", "label": "Созвездие", "change": "effect", "options": [[
  {"key": "archer", "label": "Стрелец", "props": {"whileActive": "circle-of-the-stars-starry-form",
    "bonusAction": {"title": "Светящаяся стрела", "attackRoll": {"ability": "Wisdom"}, "damage": "{dice:1d8} + {Wis}", "damageType": "radiant", "area": "60 футов"},
    "levels": {"10": {"bonusAction": {"damage": "{dice:2d8} + {Wis}"}}}}},
  {"key": "chalice", "label": "Ковш", "props": {"whileActive": "circle-of-the-stars-starry-form",
    "extraDice": [{"on": ["spellHealing"], "title": "Ковш", "dice": "{dice:1d8} + {Wis}"}]}}]]}]]
```

## Предмет: драконья маска

```json
{"attuned": {"resists": ["acid"], "darkvisionBonus": 60, "languages": ["draconic"],
  "unarmoredDefense": {"base": 10, "abilities": ["Charisma"]},
  "rollMode": [{"kind": "check", "mode": "advantage", "ability": "Charisma", "condition": "к драконам того же цвета, что маска"}],
  "resources": [{"id": "legendary-resistance", "max": 1, "title": "Легендарная устойчивость", "recharge": "dawn"}],
  "free": {"title": "Драконье зрение: слепозрение", "usage": 1, "recharge": "dawn", "duration": {"amount": 5, "unit": "minute"}, "props": {"blindsight": 30}}}}
```

## Предмет с зарядами и заклинаниями: Посох огня

```json
{"attuned": {"resists": ["fire"], "resources": [{"id": "charges", "max": 10, "regain": "1d6+4", "recharge": "dawn"}],
  "spells": [{"spell": "burning-hands", "resource": "charges"}, {"spell": "fireball", "resource": "charges", "cost": 3}, {"spell": "wall-of-fire", "resource": "charges", "cost": 4}]}}
```

## Кость другому персонажу: Бардовское вдохновение

```json
{"resources": [{"id": "bardic-inspiration", "die": "{table:Бардовское вдохновение}", "max": "{Cha}", "min": 1, "recharge": "longRest"}],
 "bonusAction": {"resource": "bardic-inspiration", "grantDie": {"kind": "bardic-inspiration", "title": "Бардовское вдохновение", "die": "resource"}}}
```

## Улучшение варианта на уровне: Улучшенные благословенные удары

Особенность 14-го уровня своих props не получает: `levels` дописывается в вариант выбора родительской особенности через `patch` с проверкой ключа на прод.

```json
["feature", "cleric-blessed-strikes", "choose", "$[0][0].options[0][0].props.levels",
 {"14": {"extraDice": [{"on": ["weaponDamage"], "dice": "2d8", "damageTypes": ["radiant", "necrotic"], "oncePerTurn": true}]}},
 "JSON_EXTRACT(choose, '$[0][0].options[0][0].key') = 'divine-strike'"]
```

## Модификатор к урону заклинаний: Усиленная эвокация

```json
{"extraDice": [{"on": ["spellDamage"], "title": "Усиление эвокаций", "dice": "{Int}", "condition": "заклинание Волшебника школы Эвокации; к одному броску урона"}]}
```

## Дополнение заполненного предмета без затирания: Дварфийский пояс

`merge` дописывает к `attuned`, не трогая `resists` и `abilityIncrease`:

```json
{"belt-of-dwarvenkind": {"merge": {"attuned": {"languages": ["dwarvish"], "darkvision": 60, "savingThrowConditionAdvantage": ["poisoned"],
  "rollMode": [{"kind": "check", "mode": "advantage", "skill": "Persuasion", "condition": "при общении с дварфами и двергарами"}]}}}}
```

Если `merge` заменяет уже заполненный массив (`attuned.spells`), к правке добавляется `guard` с текущим значением этого массива на деве.

## Защита на цели заклинания без поля: Размытый образ

```json
{"sheetNotes": {"defenses": "Помеха к броскам атаки по вам (кроме атакующих со Слепозрением или Истинным зрением)"}}
```

## Чего полями не выразить: в отчёт, не в props

- Действует только на союзников, фамильяра или призванных существ.
- Таблица случайных эффектов (Порыв дикой магии).
- Знание, а не число (Знания охотника).
- Пробивание Устойчивости цели. Пока для этого нет поля, достаточно `sheetNotes`, если игроку полезно видеть это в листе.
- Плоский бонус к броску d20: Бдительность (+БУ к Инициативе), Перчатки воровства (+5), Бесследное передвижение (+10). `rollBonus` и `addDie` берут только кости.
- Изворотливость, Помеха атакующим, снижение получаемого урона, игнорирование Укрытия: только `sheetNotes`.
- Траты Костей здоровья, перезарядка в днях, выбранное заклинание предмета (свитки, заговорённое оружие).
