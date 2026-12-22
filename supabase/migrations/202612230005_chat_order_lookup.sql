-- Chatbot buyer: lacak pesanan aman.
-- Fungsi ini HANYA mengembalikan status ringkas bila nomor faktur DAN
-- nomor HP cocok. Tidak mengembalikan nama, alamat, atau detail item.
-- SECURITY DEFINER agar buyer tanpa akun bisa lacak tanpa membuka tabel
-- orders ke publik (RLS orders tetap tertutup).
-- Idempoten: aman di-Run ulang.

create or replace function public.chat_order_lookup(p_invoice text, p_phone text)
returns table (
  nomor_pesanan text,
  nomor_faktur text,
  status text,
  status_bayar text,
  total numeric
)
language sql
security definer
set search_path = public
as $$
  select
    to_jsonb(o) ->> 'nomor_pesanan',
    i.nomor_faktur::text,
    to_jsonb(o) ->> 'status',
    i.status_bayar::text,
    nullif(to_jsonb(o) ->> 'total', '')::numeric
  from public.invoices i
  join public.orders o on o.id = i.order_id
  where upper(trim(i.nomor_faktur::text)) = upper(trim(p_invoice))
    and right(regexp_replace(
          coalesce(to_jsonb(o) -> 'kontak' ->> 'no_wa',
                   to_jsonb(o) ->> 'no_wa_pelanggan', ''),
          '\D', '', 'g'), 9)
        = right(regexp_replace(p_phone, '\D', '', 'g'), 9)
    and length(regexp_replace(p_phone, '\D', '', 'g')) >= 9
  limit 1;
$$;

revoke all on function public.chat_order_lookup(text, text) from public;
grant execute on function public.chat_order_lookup(text, text) to anon, authenticated;

-- Cek hasil: fungsi terdaftar.
select proname from pg_proc
where proname = 'chat_order_lookup'
  and pronamespace = 'public'::regnamespace;
