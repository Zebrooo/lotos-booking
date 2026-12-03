# Развёртывание Лотоса

## Production

- Публичный сайт: `https://lotos-zapis.ru`.
- Приложение: `/opt/lotos-booking` на Ubuntu 24.04 и Node.js 22.22.
- Next.js запускается только на `127.0.0.1:3000` через `deploy/systemd/lotos-booking.service`.
- PostgreSQL запускается в Docker-контейнере `lotos-db-1` на `127.0.0.1:55432`.
- Nginx принимает HTTP/HTTPS и проксирует запросы в Next.js; его конфигурация — `deploy/nginx/lotos-zapis.ru`.
- Секреты приложения находятся только в `/etc/lotos-booking.env` с правами `root:dmitriieremin 640` и не входят в репозиторий.
- Публичный IP виртуальной машины сейчас динамический: после остановки VM он может измениться, и тогда нужно обновить A-записи домена.

Перед выкладкой выполнить локально `pnpm build`, скопировать `.next`, `src`, `scripts`, `migrations` и `package.json` в `/opt/lotos-booking`, применить новые миграции и перезапустить `lotos-booking`. Проверить `systemctl is-active lotos-booking nginx` и `https://lotos-zapis.ru/api/health`.

## L2TP к компьютеру с 1С

Подключение использует чистый L2TP без IPsec к `195.191.83.221`. Внутренний адрес компьютера с 1С — `192.168.0.199`. Настройки не содержат пароля: он хранится только в `/etc/ppp/chap-secrets` на сервере с правами 600.

Установка на Ubuntu:

```bash
apt-get install xl2tpd iproute2
cp deploy/l2tp/xl2tpd.conf /etc/xl2tpd/xl2tpd.conf
cp deploy/l2tp/options.l2tp /etc/ppp/options.lotos.l2tp
cp deploy/l2tp/lotos-l2tp-route.sh /usr/local/sbin/lotos-l2tp-route
chmod 755 /usr/local/sbin/lotos-l2tp-route
cp deploy/l2tp/lotos-l2tp-route.service /etc/systemd/system/lotos-l2tp-route.service
systemctl daemon-reload
systemctl enable --now xl2tpd lotos-l2tp-route
```

Перед запуском добавить учётные данные в `/etc/ppp/chap-secrets` в формате `<пользователь> lotos <пароль> *`. После запуска проверить `ip addr show ppp0`, `ip route get 192.168.0.199` и `nc -vz -w 10 192.168.0.199 3389`. Пароли RDP и VPN не добавлять в репозиторий.
