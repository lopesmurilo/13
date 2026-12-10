# Armazenamento de Fotos na Nuvem com React, Capacitor e Supabase Storage

Aplicativo mobile/web desenvolvido com **React**, **Capacitor** e **Supabase Storage** que captura imagens pela câmera nativa (ou navegador) e realiza o upload automático para a nuvem, recuperando a URL pública para exibição imediata na interface.

---

## Tecnologias utilizadas

- **React 18** + **Vite** (interface web e build)
- **Capacitor 6** + **`@capacitor/camera`** (acesso à câmera nativa e galeria)
- **`@ionic/pwa-elements`** (suporte à interface de câmera no navegador)
- **Supabase JS (`@supabase/supabase-js`)** (integração com Supabase Storage)

---

## Pré-requisitos

- **Node.js** 18 ou superior e **npm**
- Conta gratuita no [Supabase](https://supabase.com/)
- *(Opcional para rodar em smartphone/emulador)* **Android Studio** (Android) ou **Xcode** (iOS)

---

## Instalação das dependências

1. Clone ou baixe este repositório e acesse a pasta do projeto:

```bash
npm install
```

---

## Configuração das variáveis de ambiente (`.env`)

1. Copie o arquivo `.env.example` para criar o arquivo `.env` na raiz do projeto:

```bash
cp .env.example .env
```

*(No Windows PowerShell: `Copy-Item .env.example .env`)*

2. Abra o arquivo `.env` e preencha com as credenciais do seu projeto no Supabase (**Project Settings -> API**):

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica-aqui
```

> **Segurança:** O arquivo `.env` está listado no `.gitignore` para garantir que suas credenciais nunca sejam enviadas para o GitHub.

---

## Configuração do Bucket no Supabase

No painel do Supabase:

1. Acesse **Storage** no menu lateral e clique em **New bucket**.
2. Crie um bucket chamado `fotos-camera`.
3. Marque a opção **Public bucket** (para que `getPublicUrl()` retorne URLs acessíveis na tag `<img>`).
4. Em **Policies** do bucket `fotos-camera`, adicione políticas permitindo **`INSERT`** e **`SELECT`** para o papel público (`anon` / `public`) na tabela `storage.objects` com a condição `bucket_id = 'fotos-camera'`.

---

## Como executar o projeto

### 1. Executar no navegador (modo desenvolvimento)

```bash
npm run dev
```

Acesse a URL exibida no terminal (por padrão `http://localhost:5173`).

### 2. Gerar build e sincronizar com Capacitor (Android / iOS)

```bash
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

---

## Como funciona a integração com o Supabase Storage

1. **Captura (`src/App.jsx`):** Ao clicar em **Tirar Foto com a Câmera** (ou **Escolher da Galeria**), o método `Camera.getPhoto()` do `@capacitor/camera` retorna a imagem em formato `DataUrl`.
2. **Conversão (`src/services/storageService.js`):** A função `convertPhotoToBlob()` decodifica o Base64/URI para um objeto binário `Blob` com o tipo MIME correto (`image/jpeg`, `image/png`, etc.) e gera um nome único (`capturas/foto-<timestamp>-<id>.jpg`).
3. **Upload automático:** O método `supabase.storage.from('fotos-camera').upload(...)` envia o `Blob` diretamente para o Bucket na nuvem.
4. **Exibição via URL pública:** Após o upload, `supabase.storage.from('fotos-camera').getPublicUrl(...)` retorna a URL pública da imagem, que é salva no estado do React e renderizada imediatamente com a tag `<img>`.
