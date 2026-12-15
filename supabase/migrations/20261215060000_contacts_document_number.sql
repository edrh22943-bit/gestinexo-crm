-- Contact document number (DNI / CE / pasaporte) for Shalom recipient_document.
-- Nullable: contact can be saved without it; Shalom enqueue requires it (or panel override).
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

alter table public.contacts
  add column if not exists document_number text;

comment on column public.contacts.document_number is
  'Documento del destinatario (DNI 8 dígitos, o CE/pasaporte 8–12 alfanum). Usado al encolar Shalom.';
