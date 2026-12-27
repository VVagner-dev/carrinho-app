import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const servidor = process.env.CARRINHO_SERVIDOR ?? 'http://localhost:5173';
const icones = Object.fromEntries([16, 32, 48, 128].map((n) => [n, `icones/${n}.png`]));

export default defineConfig({
  root: 'src/extensao',
  base: './',
  publicDir: 'publico',
  define: { 'import.meta.env.VITE_SERVIDOR': JSON.stringify(servidor) },
  build: { outDir: process.env.CARRINHO_SAIDA ?? '../../extensao-pronta', emptyOutDir: true, rolldownOptions: { input: 'src/extensao/popup.html' } },
  plugins: [
    react(),
    {
      name: 'manifesto',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.json',
          source: JSON.stringify({
            manifest_version: 3,
            name: 'Carrinho',
            version: '1.0.1',
            description: 'Salva na lista de casa o produto da página aberta.',
            icons: icones,
            action: { default_popup: 'popup.html', default_title: 'Salvar no Carrinho', default_icon: icones },
            // Só lê a página quando a pessoa clica no ícone.
            permissions: ['activeTab', 'scripting'],
            host_permissions: [`${servidor}/*`],
          }, null, 2),
        });
      },
    },
  ],
});
