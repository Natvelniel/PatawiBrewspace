-- 007_product_images_storage.sql
-- Supabase Storage bucket for Admin product image uploads (JPG, PNG, WebP, max 2 MB).
-- Safe/idempotent to re-run. Review before executing in production.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "product_images_public_read" on storage.objects;
drop policy if exists "product_images_admin_insert" on storage.objects;
drop policy if exists "product_images_admin_update" on storage.objects;
drop policy if exists "product_images_admin_delete" on storage.objects;

create policy "product_images_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'product-images');

create policy "product_images_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

create policy "product_images_admin_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

create policy "product_images_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'owner')
    )
  );

commit;
