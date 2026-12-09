-- Ciudad y región del lead (si el archivo de Meta las trae o la persona las completa al reservar)
alter table leads add column if not exists ciudad text;
alter table leads add column if not exists region text;
