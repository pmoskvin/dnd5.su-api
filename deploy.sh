#!/bin/bash

timestamp=$(date +%s)
echo "deploy: Разворачиваю проект"
git pull
echo "deploy: Ставлю пакеты"
export NODE_ENV=production
sudo npm install
echo "deploy: Копирую"
sudo rsync -arz -e 'ssh ' --delete * /srv/apiTmp
sudo rsync -ar --delete /srv/apiTmp/ /srv/api
echo "deploy: Запуск сервиса"
sudo systemctl restart api
sudo rm -rf /srv/apiTmp/

END=$(date +%s)
DIFF=$(( $END - $timestamp ))
echo "-------------------------------------------"
echo "deploy: Готово за $DIFF секунд"
echo "-------------------------------------------"