import { useCallback, useEffect, useState } from 'react';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { BUCKET_NAME, isSupabaseConfigured } from './services/supabase';
import { fetchStoredPhotos, uploadPhotoToSupabase } from './services/storageService';
import './App.css';

function isUserCancelError(error) {
  const message = (error?.message || '').toLowerCase();
  return (
    message.includes('cancel') ||
    message.includes('user cancelled') ||
    message.includes('no image picked')
  );
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return 'Tamanho indisponível';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export default function App() {
  const [latestPhoto, setLatestPhoto] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isLoadingGallery, setIsLoadingGallery] = useState(false);
  const [status, setStatus] = useState({ type: 'idle', message: '' });

  const loadGallery = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    setIsLoadingGallery(true);
    try {
      const items = await fetchStoredPhotos();
      setPhotos(items);
      if (items.length > 0) {
        setLatestPhoto((current) => current || items[0]);
      }
    } finally {
      setIsLoadingGallery(false);
    }
  }, []);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  async function handleCaptureAndUpload(source) {
    setStatus({ type: 'info', message: 'Abrindo câmera...' });
    setIsCapturing(true);

    try {
      // Verifica ou solicita permissão da câmera em dispositivos nativos
      try {
        const permissions = await Camera.checkPermissions();
        if (permissions.camera === 'denied') {
          const requested = await Camera.requestPermissions({ permissions: ['camera', 'photos'] });
          if (requested.camera === 'denied') {
            throw new Error('Permissão de acesso à câmera negada pelo usuário.');
          }
        }
      } catch (permError) {
        // Em alguns navegadores checkPermissions pode não ser suportado; seguimos para getPhoto
        if (permError.message?.includes('negada')) {
          throw permError;
        }
      }

      const capturedPhoto = await Camera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source,
      });

      setStatus({
        type: 'info',
        message: `Convertendo imagem e enviando automaticamente para o bucket "${BUCKET_NAME}"...`,
      });

      const uploaded = await uploadPhotoToSupabase(capturedPhoto);

      setLatestPhoto(uploaded);
      setPhotos((prev) => [uploaded, ...prev.filter((item) => item.path !== uploaded.path)]);
      setStatus({
        type: 'success',
        message: `Foto "${uploaded.fileName}" enviada para a nuvem com sucesso!`,
      });
    } catch (error) {
      if (isUserCancelError(error)) {
        setStatus({ type: 'idle', message: '' });
      } else {
        setStatus({
          type: 'error',
          message: error?.message || 'Não foi possível capturar ou enviar a imagem.',
        });
      }
    } finally {
      setIsCapturing(false);
    }
  }

  return (
    <main className="app-container">
      <header className="app-header">
        <span className="app-badge">React + Capacitor + Supabase Storage</span>
        <h1>Armazenamento de Fotos na Nuvem</h1>
        <p>
          Capture uma foto com a câmera nativa e envie automaticamente para o bucket{' '}
          <strong>{BUCKET_NAME}</strong> no Supabase Storage.
        </p>
      </header>

      {!isSupabaseConfigured && (
        <div className="alert alert-warning" role="alert">
          <strong>Configuração pendente:</strong> Preencha as variáveis{' '}
          <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no arquivo{' '}
          <code>.env</code> na raiz do projeto e reinicie o servidor de desenvolvimento.
        </div>
      )}

      <section className="card">
        <h2 className="card-title">Capturar e Enviar Foto</h2>
        <p className="card-subtitle">
          Ao confirmar a foto, ela será convertida para Blob e salva automaticamente na nuvem.
        </p>

        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isCapturing}
            onClick={() => handleCaptureAndUpload(CameraSource.Camera)}
          >
            {isCapturing ? 'Processando...' : 'Tirar Foto com a Câmera'}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={isCapturing}
            onClick={() => handleCaptureAndUpload(CameraSource.Photos)}
          >
            Escolher da Galeria
          </button>
        </div>
      </section>

      {status.type !== 'idle' && (
        <div
          className={`alert ${
            status.type === 'success'
              ? 'alert-success'
              : status.type === 'error'
                ? 'alert-error'
                : 'alert-info'
          }`}
          role="status"
        >
          {status.message}
        </div>
      )}

      {latestPhoto && (
        <section className="card">
          <h2 className="card-title">Última Foto Enviada (URL Pública)</h2>
          <p className="card-subtitle">
            Imagem carregada diretamente do Supabase Storage via <code>getPublicUrl()</code>.
          </p>

          <div className="featured-photo">
            <img src={latestPhoto.publicUrl} alt={`Foto ${latestPhoto.fileName}`} />
            <div className="photo-meta">
              <span>
                <strong>Arquivo:</strong> {latestPhoto.path}
              </span>
              <span>
                <strong>Tipo MIME:</strong> {latestPhoto.mimeType} •{' '}
                <strong>Tamanho:</strong> {formatFileSize(latestPhoto.sizeBytes)}
              </span>
              <span>
                <strong>URL pública:</strong>{' '}
                <a href={latestPhoto.publicUrl} target="_blank" rel="noreferrer">
                  {latestPhoto.publicUrl}
                </a>
              </span>
            </div>
          </div>
        </section>
      )}

      <section className="card">
        <div className="gallery-header">
          <div>
            <h2 className="card-title">Fotos no Bucket ({photos.length})</h2>
            <p className="card-subtitle" style={{ marginBottom: 0 }}>
              Imagens armazenadas na pasta <code>capturas/</code>.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={loadGallery}
            disabled={isLoadingGallery || !isSupabaseConfigured}
          >
            {isLoadingGallery ? 'Atualizando...' : 'Atualizar Lista'}
          </button>
        </div>

        {photos.length === 0 ? (
          <p className="empty-state">
            Nenhuma foto exibida ainda. Tire uma foto acima para enviá-la ao Supabase Storage.
          </p>
        ) : (
          <div className="gallery-grid">
            {photos.map((photo) => (
              <a
                key={photo.path}
                href={photo.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="gallery-item"
                title={photo.fileName}
              >
                <img src={photo.publicUrl} alt={photo.fileName} loading="lazy" />
                <span className="gallery-caption">{photo.fileName}</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
