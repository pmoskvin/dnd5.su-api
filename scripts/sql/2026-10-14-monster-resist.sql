UPDATE monster SET resist='[{\"special\":\"один вид урона на выбор: кислота, холод, огонь, молния или яд\"}]' WHERE id='dragonfang';
UPDATE monster SET resist='[{\"special\":\"один вид урона на выбор: кислота, холод, огонь, молния или яд\"}]' WHERE id='dragonsoul';
UPDATE monster SET resist='[{\"special\":\"один вид урона на выбор: кислота, холод, огонь, молния или яд\"}]' WHERE id='dragonwing';
UPDATE monster SET resist='[{\"types\":[\"acid\",\"cold\",\"lightning\",\"poison\"],\"note\":\"пока носит {@magic-item mask-of-the-dragon-queen, Маску Королевы Драконов}\"},{\"types\":[\"bludgeoning\",\"piercing\",\"slashing\"],\"note\":\"урон немагических атак, пока носит {@magic-item mask-of-the-dragon-queen, Маску Королевы Драконов}\"}]' WHERE id='severin';
UPDATE monster SET immune='[{\"types\":[\"fire\"],\"note\":\"пока носит {@magic-item mask-of-the-dragon-queen, Маску Королевы Драконов}\"}]' WHERE id='severin';
UPDATE monster SET conditionImmune='[{\"special\":\"{@condition charmed, Очарованный}, {@condition frightened, Испуганный}, {@condition poisoned, Отравленный} (пока носит {@magic-item mask-of-the-dragon-queen, Маску Королевы Драконов})\"}]' WHERE id='severin';
UPDATE monster SET vulnerable='[{\"types\":[\"piercing\"],\"note\":\"урон от оружия существ под действием заклинания {@spell bless, Благословение}\"}]' WHERE id='rakshasa';
UPDATE monster SET senses='[{\"note\":\"пока носит Маску Королевы Драконов\",\"type\":\"darkvision\",\"value\":\"60 футов\"}]' WHERE id='severin';
