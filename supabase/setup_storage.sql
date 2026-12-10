-- IMPORTANTE:
-- 1. Antes de rodar este SQL, crie o bucket manualmente no painel do Supabase:
--    Storage -> New bucket -> Nome: fotos-camera -> Ative "Public bucket" -> Create bucket.
--    (Inserir direto em storage.buckets via SQL pode falhar por permissão interna do Supabase.)
--
-- 2. Depois, cole e execute apenas as políticas abaixo no SQL Editor:

CREATE POLICY "Permitir upload publico fotos-camera"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (bucket_id = 'fotos-camera');

CREATE POLICY "Permitir leitura publica fotos-camera"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'fotos-camera');
