-- Заявки из кабинета (справка для вычета, добавить ребёнка) разбирает регистратура:
-- кто закрыл и чем кончилось.
alter table cabinet_requests
  add column handled_by bigint references admins (id) on delete set null,
  add column result text;
