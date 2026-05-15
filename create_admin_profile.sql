-- ДОБАВЛЕНИЕ ПРОФИЛЯ АДМИНА ПОСЛЕ СОЗДАНИЯ AUTH USER В SUPABASE
-- 1) Сначала создайте пользователя в Authentication → Users:
-- Email: admin@gmail.com
-- Password: Admin123456
-- 2) Скопируйте UUID созданного пользователя и вставьте вместо UUID_АДМИНА ниже.

INSERT INTO public.users (id, full_name, email, phone, role)
VALUES ('UUID_АДМИНА', 'Админ', 'admin@gmail.com', '+77000000000', 'admin')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  phone = EXCLUDED.phone,
  role = 'admin';
