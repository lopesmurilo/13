import { BUCKET_NAME, isSupabaseConfigured, supabase } from './supabase';

const MIME_MAP = {
  jpg: { mimeType: 'image/jpeg', extension: 'jpg' },
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  png: { mimeType: 'image/png', extension: 'png' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
  gif: { mimeType: 'image/gif', extension: 'gif' },
};

function resolveFormatInfo(format, fallbackMime) {
  const normalized = (format || '').toLowerCase().trim();
  if (MIME_MAP[normalized]) {
    return MIME_MAP[normalized];
  }
  if (fallbackMime && fallbackMime.startsWith('image/')) {
    const ext = fallbackMime.split('/')[1]?.split(';')[0] || 'jpg';
    return {
      mimeType: fallbackMime,
      extension: ext === 'jpeg' ? 'jpg' : ext,
    };
  }
  return MIME_MAP.jpeg;
}

function base64ToBlob(base64Data, mimeType) {
  const binaryString = atob(base64Data);
  const length = binaryString.length;
  const bytes = new Uint8Array(length);

  for (let i = 0; i < length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  return new Blob([bytes], { type: mimeType });
}

/**
 * Converte a foto capturada pelo @capacitor/camera (DataUrl, Base64 ou URI/webPath)
 * em um Blob binário compatível com o Supabase Storage.
 */
export async function convertPhotoToBlob(photo) {
  if (!photo) {
    throw new Error('Nenhuma imagem foi recebida da câmera.');
  }

  if (photo.dataUrl) {
    const match = photo.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      throw new Error('Formato DataURL inválido retornado pela câmera.');
    }
    const [, dataMime, base64Body] = match;
    const { mimeType, extension } = resolveFormatInfo(photo.format, dataMime);
    const blob = base64ToBlob(base64Body, mimeType);
    return { blob, mimeType, extension };
  }

  if (photo.base64String) {
    const { mimeType, extension } = resolveFormatInfo(photo.format);
    const blob = base64ToBlob(photo.base64String, mimeType);
    return { blob, mimeType, extension };
  }

  if (photo.webPath) {
    const response = await fetch(photo.webPath);
    if (!response.ok) {
      throw new Error('Não foi possível ler o arquivo de imagem capturado.');
    }
    const fetchedBlob = await response.blob();
    const { mimeType, extension } = resolveFormatInfo(photo.format, fetchedBlob.type);
    const blob = fetchedBlob.type ? fetchedBlob : new Blob([fetchedBlob], { type: mimeType });
    return { blob, mimeType, extension };
  }

  throw new Error('A foto capturada não possui dados Base64 nem URI válida.');
}

function formatUploadError(error) {
  const rawMessage = error?.message || String(error || 'Erro desconhecido');
  const statusCode = error?.statusCode || error?.status;

  if (/bucket not found/i.test(rawMessage) || statusCode === 404) {
    return `Bucket "${BUCKET_NAME}" não encontrado no Supabase Storage. Verifique se ele foi criado no painel.`;
  }

  if (
    /row-level security|policy|permission|unauthorized|forbidden/i.test(rawMessage) ||
    statusCode === 401 ||
    statusCode === 403
  ) {
    return 'Permissão negada pelo Supabase (RLS). Verifique as políticas de INSERT e SELECT do bucket fotos-camera.';
  }

  if (/failed to fetch|network|fetch|timeout/i.test(rawMessage)) {
    return 'Falha de conexão com o Supabase. Verifique sua internet e a URL configurada no arquivo .env.';
  }

  return `Erro ao enviar imagem para o Supabase: ${rawMessage}`;
}

/**
 * Converte a foto capturada para Blob, faz upload automático no Bucket
 * 'fotos-camera' e retorna a URL pública gerada pelo Supabase Storage.
 */
export async function uploadPhotoToSupabase(photo) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env e reinicie o servidor.'
    );
  }

  const { blob, mimeType, extension } = await convertPhotoToBlob(photo);

  if (!blob || blob.size === 0) {
    throw new Error('O arquivo de imagem gerado está vazio.');
  }

  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fileName = `foto-${uniqueSuffix}.${extension}`;
  const storagePath = `capturas/${fileName}`;

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, blob, {
      contentType: mimeType,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(formatUploadError(uploadError));
  }

  const { data: publicUrlData } = supabase.storage
    .from(BUCKET_NAME)
    .getPublicUrl(uploadData.path);

  if (!publicUrlData?.publicUrl) {
    throw new Error('Upload concluído, mas não foi possível obter a URL pública.');
  }

  return {
    fileName,
    path: uploadData.path,
    mimeType,
    sizeBytes: blob.size,
    publicUrl: publicUrlData.publicUrl,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Lista as fotos já armazenadas na pasta 'capturas' do bucket 'fotos-camera'.
 */
export async function fetchStoredPhotos() {
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .list('capturas', {
      limit: 24,
      sortBy: { column: 'created_at', order: 'desc' },
    });

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data
    .filter((item) => item.name && !item.name.startsWith('.'))
    .map((item) => {
      const path = `capturas/${item.name}`;
      const { data: publicUrlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(path);

      return {
        fileName: item.name,
        path,
        mimeType: item.metadata?.mimetype || 'image/jpeg',
        sizeBytes: item.metadata?.size || 0,
        publicUrl: publicUrlData.publicUrl,
        uploadedAt: item.created_at || new Date().toISOString(),
      };
    });
}
