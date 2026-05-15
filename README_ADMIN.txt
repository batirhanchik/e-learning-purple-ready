ГОТОВАЯ ВЕРСИЯ E-Learning — тёмно‑фиолетовая тема

Что изменено:
1) Все основные синие цвета заменены на тёмно‑фиолетовые.
2) Файлы разложены правильно: assets/css и assets/js.
3) Главная страница входа: index.html.

Админ-аккаунт:
Логин: admin@gmail.com
Пароль: Admin123456

ВАЖНО: в Supabase пароль нельзя просто записать в SQL-таблицу users.
Чтобы этот логин реально работал, создай пользователя в Supabase:
Authentication → Users → Add user
Email: admin@gmail.com
Password: Admin123456
Auto Confirm User: включить

Потом в таблице public.users должна быть запись с role = admin.
Если запись не появилась автоматически, добавь её вручную в Table Editor → users:
id = UUID созданного auth-пользователя
full_name = Админ
email = admin@gmail.com
phone = +77000000000
role = admin

После этого входи на сайт через index.html этими данными.
