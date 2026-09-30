-- Кто пробивает чек. Облачная касса («online») — безналичные расчёты без
-- пациента у стойки: оплата по ссылке, сверенный перевод и их возвраты.
-- Касса регистратуры («desk») — наличные, зачёт аванса при оказании услуги
-- и возврат наличными: эти чеки печатаются у стойки в момент расчёта (54-ФЗ),
-- мы их только учитываем, чтобы не пробить второй раз.
alter table receipts add column issuer text not null default 'online' check (issuer in ('online', 'desk'));
-- Фискальные данные от облачной кассы: ФН, ФД, ФП, ссылка на чек в ОФД.
alter table receipts add column fiscal jsonb;
alter table receipts add column checked_at timestamptz;
